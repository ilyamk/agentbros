import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { z } from "zod";
import { LocalTextRequestSchema } from "../../types/local-capabilities";
import { atomicJson, boundedFile, digest, fileHash, objectHash } from "../apple/runtime";
import { checkVoiceAudio } from "../apple/tasks";
import { acquireLock } from "../campaigns/production/files";
import { cacheRoot } from "../cache-dir";
import { CliErrorObject, emitProgress } from "../cli";
import { PYTHON_ROOT, pythonArgs, pythonEnvironment, pythonUv } from "../python";
import { directLine } from "./tone";
import { loadVoiceCard, referenceFile } from "./voice-card";

/**
 * A registered voice read on this machine: free, offline after `--prepare`, on Apple Silicon through mlx-audio. The
 * runtime and the weights arrive only when a task needs them (`--prepare`), at pinned revisions. The words of each
 * take are timed by forced alignment against the line itself, so a misheard name cannot shift a click.
 */
const PROFILE = "voice-clone";
const WORKER = path.join(PYTHON_ROOT, "scripts/workers/voice-clone.py");
const MANIFEST = path.join(PYTHON_ROOT, "scripts/workers/voice-clone-models.json");
const CLONE_LANGUAGES = ["en", "ru", "zh", "ja", "ko", "de", "fr", "es", "it", "pt"];

const PinnedFile = z
  .object({
    path: z.string().min(1),
    bytes: z.number().int().positive(),
    sha256: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    gitSha1: z
      .string()
      .regex(/^[a-f0-9]{40}$/)
      .optional(),
  })
  .strict()
  .refine((file) => Boolean(file.sha256) !== Boolean(file.gitSha1), "one pin per file");
const CloneModel = z
  .object({
    id: z.string(),
    label: z.string(),
    licence: z.string(),
    /** `creator-grant`: free for the creator's own published videos, with the acknowledgement beside each one. */
    commercial: z.enum(["allowed", "creator-grant"]),
    acknowledgement: z.string().optional(),
    watermark: z.string().optional(),
    repos: z
      .array(
        z
          .object({ repo: z.string(), revision: z.string().regex(/^[a-f0-9]{40}$/), files: z.array(PinnedFile).min(1) })
          .strict(),
      )
      .min(1),
  })
  .strict()
  .refine(
    (model) => model.commercial === "allowed" || Boolean(model.acknowledgement),
    "a grant names its acknowledgement",
  );
export const CLONE_MODELS = z.array(CloneModel).parse(JSON.parse(readFileSync(MANIFEST, "utf8")));
export const CLONE_MODEL_IDS = ["voxcpm2", "qwen3-tts", "chatterbox", "zonos3", "higgs3"] as const;
export type CloneModelId = (typeof CLONE_MODEL_IDS)[number];
export const DEFAULT_CLONE_MODEL: CloneModelId = "voxcpm2";

export const cloneModel = (id: string) => {
  const model = CLONE_MODELS.find((entry) => entry.id === id);
  if (!model || !CLONE_MODEL_IDS.some((known) => known === id))
    throw new CliErrorObject({
      code: "INVALID_INPUT",
      message: `No cloning model ${id}; use ${CLONE_MODEL_IDS.join(", ")}`,
    });
  return model as typeof model & { id: CloneModelId };
};

const weights = () => path.resolve(cacheRoot(), PROFILE);
const snapshot = (repo: { repo: string; revision: string }) =>
  path.join(weights(), `models--${repo.repo.replaceAll("/", "--")}`, "snapshots", repo.revision);
const missing = (id: string) =>
  CLONE_MODELS.filter((model) => model.id === id || model.id === "aligner").flatMap((model) =>
    model.repos.flatMap((repo) =>
      repo.files.filter((file) => !existsSync(path.join(snapshot(repo), file.path))).map((file) => file.bytes),
    ),
  );
export const clonePrepareCommand = (id: string) => `pnpm voiceover:local --engine clone --model ${id} --prepare`;

/** A model whose licence carries a duty is used only after the user has taken that duty on. */
function requireLicence(model: ReturnType<typeof cloneModel>, accepted: boolean) {
  if (model.commercial === "allowed" || accepted) return;
  throw new CliErrorObject({
    code: "VALIDATION",
    message: `${model.label} (${model.licence}) is free only for the user's own published content, with this beside it: "${model.acknowledgement}". Ask the user; on their yes pass --accept-licence`,
  });
}

function requireMac() {
  if (process.platform !== "darwin" || process.arch !== "arm64")
    throw new CliErrorObject({
      code: "STAGE_INCOMPLETE",
      message:
        "Local cloning runs on Apple Silicon only. Elsewhere use --engine portable (no cloning) or pnpm voice:take (paid)",
    });
}

function invoke(args: string[], offline: boolean): unknown {
  const command = pythonArgs(PROFILE, [WORKER, ...args]);
  if (offline) command.splice(1, 0, "--offline", "--no-sync");
  const run = spawnSync(pythonUv(), command, {
    env: pythonEnvironment(PROFILE),
    encoding: "utf8",
    maxBuffer: 24 * 1024 * 1024,
    timeout: 2 * 60 * 60_000,
    stdio: ["ignore", "pipe", offline ? "pipe" : "inherit"],
  });
  if (run.status !== 0)
    throw new CliErrorObject({
      code: "STAGE_INCOMPLETE",
      message: `Voice cloning failed: ${(run.error?.message ?? run.stderr ?? "see the progress above").trim().slice(-600)}`,
    });
  return JSON.parse(run.stdout.trim().split("\n").at(-1)!) as unknown;
}

export function prepareCloneVoice(options: { model: string; dryRun: boolean; acceptLicence: boolean }) {
  const model = cloneModel(options.model);
  const bytes = missing(model.id).reduce((sum, size) => sum + size, 0);
  const metadata = {
    model: model.id,
    licence: model.licence,
    commercial: model.commercial,
    ...(model.acknowledgement ? { acknowledgement: model.acknowledgement } : {}),
    downloadBytes: bytes,
    cache: weights(),
    apiCalls: 0,
  };
  if (options.dryRun) return { metadata: { ...metadata, dryRun: true } };
  requireMac();
  requireLicence(model, options.acceptLicence);
  mkdirSync(weights(), { recursive: true });
  const release = acquireLock(path.join(weights(), "prepare.lock"));
  if (!release) throw new CliErrorObject({ code: "VALIDATION", message: "Voice weights are already being prepared" });
  try {
    emitProgress(`Preparing ${model.label}: ${(bytes / 1e9).toFixed(1)} GB of weights to download`);
    invoke(["prepare", weights(), model.id, "aligner"], false);
  } finally {
    release();
  }
  return { metadata: { ...metadata, downloadBytes: 0, downloadedBytes: bytes } };
}

const Row = z.object({
  id: z.string(),
  durationSec: z.number().positive(),
  sampleRate: z.number().int().positive(),
  words: z.array(z.object({ text: z.string(), start: z.number().nonnegative(), end: z.number().nonnegative() })),
});

/**
 * Forced alignment places every word somewhere, also one the voice skipped: such a word gets no length. Many of them,
 * or a pace no one speaks at, mean the take does not say the line.
 */
export function takeProblem(text: string, row: Pick<z.infer<typeof Row>, "durationSec" | "words">): string | undefined {
  const count = text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
  const pressed = row.words.filter((word) => word.end - word.start < 0.02).length;
  if (pressed > Math.max(1, row.words.length * 0.2))
    return `${pressed} of ${row.words.length} words have no length: the voice skipped part of the line`;
  const spoken = row.words.length ? row.words.at(-1)!.end - row.words[0]!.start : 0;
  if (count >= 4 && spoken > 0 && count / spoken > 6) return `spoken at ${(count / spoken).toFixed(1)} words a second`;
  if (row.durationSec > 4 + count * 1.2)
    return `${row.durationSec.toFixed(1)} s for ${count} words: the voice rambled on`;
  return undefined;
}

export function runCloneVoice(options: {
  input: string;
  output: string;
  voice: string;
  model?: string;
  language?: string;
  seed?: number;
  acceptLicence: boolean;
  dryRun: boolean;
  force: boolean;
}) {
  const model = cloneModel(options.model ?? DEFAULT_CLONE_MODEL);
  const card = loadVoiceCard(options.voice);
  const source = boundedFile(options.input);
  const request = LocalTextRequestSchema.parse(JSON.parse(source.toString("utf8")));
  const language = (options.language ?? request.sourceLanguage).toLowerCase().split("-")[0]!;
  if (!CLONE_LANGUAGES.includes(language))
    throw new CliErrorObject({ code: "INVALID_INPUT", message: `Cloned voices read ${CLONE_LANGUAGES.join(", ")}` });
  if (!options.output.endsWith(".json"))
    throw new CliErrorObject({ code: "INVALID_INPUT", message: "--output must end in .json" });
  const units = request.units
    .filter((unit) => unit.text.trim())
    .map((unit) => ({ ...unit, direction: directLine(model.id, unit.text.trim(), unit.tone) }));
  if (!units.length || units.some((unit) => unit.text.length > 1200))
    throw new CliErrorObject({ code: "INVALID_INPUT", message: "Give lines of at most 1200 characters each" });
  const toneless = units.filter((unit) => unit.direction.dropped).map((unit) => unit.id);
  const warnings = [
    ...(toneless.length ? [`${model.label} cannot act on the tone of ${toneless.join(", ")}; read plainly`] : []),
    ...(card.language.split("-")[0] === language
      ? []
      : [`the voice was recorded in ${card.language} and reads ${language}: expect an accent`]),
  ];
  const need = missing(model.id).reduce((sum, size) => sum + size, 0);
  const seed = options.seed ?? 7;
  const plan = {
    model: model.id,
    voice: card.id,
    language,
    units: units.length,
    licence: model.licence,
    ...(model.acknowledgement ? { acknowledgement: model.acknowledgement } : {}),
    ...(model.watermark ? { watermark: model.watermark } : {}),
    apiCalls: 0,
  };
  if (options.dryRun)
    return {
      metadata: {
        ...plan,
        dryRun: true,
        ...(need ? { downloadBytes: need, prepare: clonePrepareCommand(model.id) } : {}),
        warnings,
      },
    };
  requireMac();
  requireLicence(model, options.acceptLicence);
  if (need)
    throw new CliErrorObject({
      code: "ASSET_MISSING",
      message: `${model.label} needs ${(need / 1e9).toFixed(1)} GB of weights. With the user's yes: ${clonePrepareCommand(model.id)}`,
    });
  const output = path.resolve(options.output);
  if (existsSync(output) && !options.force)
    throw new CliErrorObject({
      code: "FILE_EXISTS",
      message: `${options.output} exists; name another or pass --force`,
    });

  const work = mkdtempSync(path.join(tmpdir(), "voice-clone-"));
  try {
    writeFileSync(
      path.join(work, "request.json"),
      JSON.stringify({
        model: model.id,
        language,
        reference: referenceFile(card),
        transcript: card.transcript,
        seed,
        units: units.map(({ id, text, direction }) => ({
          id,
          text: direction.text,
          words: text.trim(),
          ...(direction.exaggeration === undefined ? {} : { exaggeration: direction.exaggeration }),
        })),
      }),
    );
    emitProgress(`Reading ${units.length} line(s) in ${card.id} with ${model.label}`);
    const rows = z.array(Row).parse(invoke(["synthesise", weights(), path.join(work, "request.json"), work], true));
    if (rows.length !== units.length || rows.some((row, i) => row.id !== units[i]!.id))
      throw new CliErrorObject({ code: "INTERNAL", message: "The voice returned a different set of lines" });
    const assets = `${output}.assets`;
    mkdirSync(assets, { recursive: true });
    const result = rows.map((row, i) => {
      const unit = units[i]!;
      const file = path.join(assets, `${row.id}.wav`);
      copyFileSync(path.join(work, `${row.id}.wav`), file);
      const words = path.join(assets, `${row.id}.words.json`);
      atomicJson(words, { words: row.words, timing: "forced-alignment", method: "qwen3-forced-aligner" });
      const problem = takeProblem(unit.text, row);
      if (problem) warnings.push(`${row.id}: ${problem}; listen to it and retake with another --seed`);
      return {
        id: row.id,
        file,
        words,
        voice: card.id,
        language,
        durationSec: row.durationSec,
        sampleRate: row.sampleRate,
        audioChecks: checkVoiceAudio(file),
        sourceTextHash: digest(Buffer.from(unit.text)),
      };
    });
    atomicJson(output, {
      version: 1,
      task: "speech.synthesise",
      backend: `mlx-audio:${model.id}`,
      createdAt: new Date().toISOString(),
      source: { file: path.resolve(options.input), sha256: digest(source) },
      identity: objectHash({
        model: model.repos.map(({ repo, revision }) => `${repo}@${revision}`),
        worker: fileHash(WORKER),
        reference: card.reference.sha256,
        seed,
      }),
      // What a publisher may be asked to show later.
      rights: {
        speaker: card.consent.speaker,
        consentRecordedAt: card.consent.recordedAt,
        licence: model.licence,
        ...(model.acknowledgement ? { acknowledgement: model.acknowledgement } : {}),
        ...(model.watermark ? { watermark: model.watermark } : {}),
      },
      result: { units: result, voice: card.id, language, reviewRequired: true },
      warnings,
    });
    return {
      outputs: [output, ...result.flatMap((unit) => [unit.file, unit.words])],
      metadata: { ...plan, seed, warnings },
    };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
