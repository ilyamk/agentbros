import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  CliErrorObject,
  emitProgress,
  parseArgs,
  relativisePath,
  requireFile,
  requireProject,
  runScript,
} from "../src/lib/cli";
import { MINIMAX_TTS, runFalVoiceover } from "../src/lib/speech/fal-run";
import { fishClone, fishQuote, fishTake } from "../src/lib/speech/fish";
import { directLine, isMinimaxEmotion } from "../src/lib/speech/tone";
import { listVoiceCards, loadVoiceCard, registerVoice } from "../src/lib/speech/voice-card";

/**
 * One paid narrator take (Fish Audio or MiniMax), and the voice cards cloning starts from. Plans and quotes unless
 * `--execute --max-cost-usd` carries the user's authorised bound.
 */
runScript(async () => {
  const args = parseArgs([
    {
      name: "action",
      required: true,
      choices: ["take", "register", "clone", "list"],
      description: "Fixed by the command alias",
    },
    { name: "engine", choices: ["fish", "minimax"], default: "fish", description: "take: who reads the line" },
    { name: "project", short: "p", description: "Project whose budget pays" },
    { name: "voice", description: "Provider voice id, or the id of a registered voice card" },
    { name: "text", description: "take: the words; or --text-file" },
    { name: "text-file", description: "take: a UTF-8 file with the words" },
    { name: "tone", description: "take: how it is read, in plain words (warm, quiet)" },
    { name: "emotion", description: "take, minimax: its own emotion value, instead of --tone" },
    { name: "language", description: "Language of the words (en, ru)" },
    { name: "output", description: "take: the MP3 to write" },
    { name: "operation-id", description: "Stable operation id; the same id never pays twice" },
    { name: "retake", type: "number", description: "A new paid attempt of the same take" },
    { name: "from", description: "register: the recording of the voice" },
    { name: "start", type: "number", description: "register: first second of the part to use" },
    { name: "end", type: "number", description: "register: last second of the part to use" },
    { name: "transcript", description: "register: the exact words said; recognised locally when absent" },
    { name: "speaker", description: "register: whose voice it is" },
    { name: "consent", description: "register: the speaker's permission to clone, in the user's words" },
    { name: "execute", type: "boolean", description: "Spend; without it only a plan and a quote" },
    { name: "max-cost-usd", type: "number", description: "The user's authorised bound for this one request" },
    { name: "force", type: "boolean", description: "register: replace the voice" },
  ] as const);
  const need = (name: "voice" | "from" | "language" | "speaker" | "consent" | "output" | "project") => {
    const value = args[name];
    if (!value) throw new CliErrorObject({ code: "INVALID_INPUT", message: `--${name} is required here` });
    return value;
  };
  const bound = args["max-cost-usd"];
  if (args.execute && !(bound !== undefined && bound > 0))
    throw new CliErrorObject({
      code: "INVALID_INPUT",
      message: "--execute needs --max-cost-usd: the user's authorised bound",
    });

  if (args.action === "list")
    return {
      outputs: [],
      metadata: {
        voices: listVoiceCards().map(({ id, language, reference, remote }) => ({
          id,
          language,
          durationSec: reference.durationSec,
          remote,
        })),
      },
    };

  if (args.action === "register") {
    const from = need("from");
    requireFile(from);
    const language = need("language");
    const card = registerVoice({
      id: need("voice"),
      from,
      language,
      speaker: need("speaker"),
      statement: need("consent"),
      window: { start: args.start, end: args.end },
      replace: args.force === true,
      transcribe: (reference) => args.transcript ?? recognise(reference, language),
    });
    return {
      outputs: [],
      metadata: {
        voice: card.id,
        language: card.language,
        durationSec: card.reference.durationSec,
        transcript: card.transcript,
        next: "Check the transcript word for word against the recording: a wrong word spoils every clone",
      },
    };
  }

  const project = need("project");
  requireProject(project);
  const paid = { projectId: project, maxCostUsd: bound };

  if (args.action === "clone") {
    const card = loadVoiceCard(need("voice"));
    if (!args.execute)
      return {
        outputs: [],
        metadata: {
          voice: card.id,
          state: card.remote.fish ? "published" : "planned",
          quote: null,
          next: "Uploads the recording to Fish Audio as a private voice; the service publishes no price. With the user's yes: --execute --max-cost-usd <usd>",
        },
      };
    const done = await fishClone(card, {
      paid: { ...paid, operationId: `voice-${card.id}${args.retake ? `-r${args.retake}` : ""}` },
    });
    return { outputs: [], metadata: { voice: done.id, state: "published", fish: done.remote.fish } };
  }

  const output = path.resolve(need("output"));
  const text = (args["text-file"] ? readFileSync(args["text-file"], "utf8") : (args.text ?? "")).trim();
  if (!text) throw new CliErrorObject({ code: "INVALID_INPUT", message: "--text or --text-file is required" });
  const language = args.language?.split("-")[0];
  if (args.execute && existsSync(output))
    throw new CliErrorObject({ code: "FILE_EXISTS", message: `${relativisePath(output)} exists; name another file` });
  const operationId = args["operation-id"] && `${args["operation-id"]}${args.retake ? `-r${args.retake}` : ""}`;

  if (args.engine === "minimax") {
    if (args.emotion && !isMinimaxEmotion(args.emotion))
      throw new CliErrorObject({ code: "INVALID_INPUT", message: `MiniMax has no emotion ${args.emotion}` });
    const direction = directLine("minimax", text, args.tone);
    const emotion = isMinimaxEmotion(args.emotion) ? args.emotion : direction.emotion;
    const result = await runFalVoiceover({
      endpoint: MINIMAX_TTS,
      output,
      text,
      voice: args.voice,
      ...(emotion ? { emotion } : {}),
      language,
      projectId: project,
      operationId,
      maxCostUsd: bound,
      dryRun: !args.execute,
    });
    return {
      outputs: args.execute ? result.outputs : [],
      metadata: {
        engine: "minimax",
        state: args.execute ? "published" : "planned",
        quote: result.metadata["quote"],
        ...(direction.dropped
          ? { warning: `MiniMax has no emotion for "${args.tone}"; the line is read plainly` }
          : {}),
      },
    };
  }

  const named = need("voice");
  const card = listVoiceCards().find((entry) => entry.id === named);
  if (card && !card.remote.fish)
    throw new CliErrorObject({
      code: "STAGE_INCOMPLETE",
      message: `Voice ${named} is not with Fish Audio yet: pnpm voice:clone --voice ${named} --project ${project}`,
    });
  const spoken = directLine("fish", text, args.tone).text;
  const quote = fishQuote(spoken);
  if (args.execute)
    await fishTake({
      text: spoken,
      voice: card?.remote.fish ?? named,
      language,
      output,
      paid: { ...paid, operationId },
    });
  return {
    outputs: args.execute ? [relativisePath(output)] : [],
    metadata: {
      engine: "fish",
      state: args.execute ? "published" : "planned",
      quote,
      bytes: Buffer.byteLength(spoken, "utf8"),
    },
  };
});

function recognise(reference: string, language: string): string {
  emitProgress("Recognising the words of the reference locally");
  const work = mkdtempSync(path.join(tmpdir(), "voice-card-"));
  try {
    const words = path.join(work, "words.json");
    const run = spawnSync(
      process.execPath,
      [
        "--import",
        "tsx",
        "scripts/speech-local.ts",
        "--input",
        reference,
        "--output",
        words,
        "--language",
        language,
        "--no-diarize",
      ],
      { encoding: "utf8" },
    );
    if (run.status !== 0)
      throw new CliErrorObject({
        code: "STAGE_INCOMPLETE",
        message: `Cannot recognise the recording (${run.stdout.trim().slice(-300)}); pass --transcript`,
      });
    const heard = JSON.parse(readFileSync(words, "utf8")) as { words: { text: string }[] };
    return heard.words.map((word) => word.text.trim()).join(" ");
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
