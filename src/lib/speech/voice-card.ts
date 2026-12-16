import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { z } from "zod";
import { inspectAsset } from "../assets/inspect";
import { hashFile } from "../assets/registry";
import { CliErrorObject } from "../cli";

/**
 * A voice to clone: a short clean recording, the words said in it and the speaker's recorded consent. Cards are
 * personal, so they live in git-ignored `memory/voices/`, outside `public/` and every project. No card, no cloning.
 */
export const VoiceCardSchema = z
  .object({
    version: z.literal(1),
    id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,47}$/),
    language: z.string().min(2).max(12),
    transcript: z.string().min(1),
    reference: z
      .object({
        file: z.literal("reference.wav"),
        sha256: z.string().regex(/^[a-f0-9]{64}$/),
        durationSec: z.number().positive(),
      })
      .strict(),
    consent: z
      .object({
        /** Whose voice it is. */
        speaker: z.string().min(1).max(200),
        /** Their permission, in the user's own words. */
        statement: z.string().min(10).max(4000),
        recordedAt: z.iso.datetime(),
      })
      .strict(),
    /** The same voice registered with a paid service. */
    remote: z
      .object({ fish: z.string().min(1).optional() })
      .strict()
      .default({}),
  })
  .strict();
export type VoiceCard = z.infer<typeof VoiceCardSchema>;

export const REFERENCE_SEC = { min: 5, max: 30 } as const;
export const voicesRoot = () => path.resolve(process.env.AGENTBROS_VOICES_DIR ?? "memory/voices");
const cardFile = (id: string) => path.join(voicesRoot(), id, "card.json");
export const referenceFile = (card: Pick<VoiceCard, "id">) => path.join(voicesRoot(), card.id, "reference.wav");

export function loadVoiceCard(id: string): VoiceCard {
  if (!/^[a-z0-9][a-z0-9-]{0,47}$/.test(id) || !existsSync(cardFile(id)))
    throw new CliErrorObject({
      code: "FILE_NOT_FOUND",
      message: `No voice ${id}; register it first: pnpm voice:register --voice ${id} --from <recording> --speaker <name> --consent "<their permission>"`,
    });
  const card = VoiceCardSchema.parse(JSON.parse(readFileSync(cardFile(id), "utf8")));
  if (!existsSync(referenceFile(card)) || hashFile(referenceFile(card)) !== card.reference.sha256)
    throw new CliErrorObject({
      code: "VALIDATION",
      message: `Voice ${id}: reference.wav is not the one the consent was given for`,
    });
  return card;
}

export const listVoiceCards = (): VoiceCard[] =>
  existsSync(voicesRoot())
    ? readdirSync(voicesRoot(), { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && existsSync(cardFile(entry.name)))
        .map((entry) => loadVoiceCard(entry.name))
    : [];

export function saveVoiceCard(card: VoiceCard): void {
  const file = cardFile(card.id);
  writeFileSync(`${file}.tmp`, `${JSON.stringify(VoiceCardSchema.parse(card), null, 2)}\n`, { mode: 0o600 });
  renameSync(`${file}.tmp`, file);
}

/** Cuts the chosen part, drops the silence at both ends and levels it: mono 24 kHz, 5–30 s. */
export function prepareReference(from: string, output: string, window: { start?: number; end?: number } = {}): number {
  const trim = "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.1";
  const run = spawnSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-y",
      ...(window.start === undefined ? [] : ["-ss", String(window.start)]),
      ...(window.end === undefined ? [] : ["-to", String(window.end)]),
      "-i",
      from,
      "-vn",
      "-af",
      `${trim},areverse,${trim},areverse,loudnorm=I=-20:TP=-2:LRA=11`,
      "-ac",
      "1",
      "-ar",
      "24000",
      "-c:a",
      "pcm_s16le",
      output,
    ],
    { encoding: "utf8" },
  );
  if (run.error)
    throw new CliErrorObject({ code: "FFMPEG_MISSING", message: "Install ffmpeg with: brew install ffmpeg" });
  if (run.status !== 0)
    throw new CliErrorObject({ code: "FFMPEG_FAILED", message: `Cannot read ${from}: ${run.stderr}` });
  const seconds = inspectAsset(output).media?.durationSec ?? 0;
  if (seconds < REFERENCE_SEC.min || seconds > REFERENCE_SEC.max)
    throw new CliErrorObject({
      code: "INVALID_INPUT",
      message: `The reference holds ${seconds.toFixed(1)} s of speech; give ${REFERENCE_SEC.min}–${REFERENCE_SEC.max} s of one clean voice (--start and --end pick the part)`,
    });
  return seconds;
}

export function registerVoice(input: {
  id: string;
  from: string;
  language: string;
  speaker: string;
  statement: string;
  window?: { start?: number; end?: number };
  replace?: boolean;
  /** Gives the words said in the prepared clip. */
  transcribe: (reference: string) => string;
}): VoiceCard {
  if (existsSync(cardFile(input.id)) && !input.replace)
    throw new CliErrorObject({ code: "FILE_EXISTS", message: `Voice ${input.id} exists; --force replaces it` });
  const work = path.join(voicesRoot(), `.${input.id}.tmp`);
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true, mode: 0o700 });
  try {
    const clip = path.join(work, "reference.wav");
    const durationSec = prepareReference(input.from, clip, input.window);
    const card = VoiceCardSchema.parse({
      version: 1,
      id: input.id,
      language: input.language,
      transcript: input.transcribe(clip).trim(),
      reference: { file: "reference.wav", sha256: hashFile(clip), durationSec },
      consent: { speaker: input.speaker, statement: input.statement, recordedAt: new Date().toISOString() },
    });
    mkdirSync(path.dirname(cardFile(input.id)), { recursive: true, mode: 0o700 });
    copyFileSync(clip, referenceFile(card));
    saveVoiceCard(card);
    return card;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
