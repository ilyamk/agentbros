/**
 * Beat check of an episode (RFC 0006 §8.2, G5): sample a frame every `everySec`, lay the samples against the beat
 * sheet's windows, draw one contact sheet and record each beat's frames for a reviewer. A reviewer's verdicts
 * (present, partial, missing) merge in; a missing turn or cliffhanger fails the check. Schema: src/types/beats-check.ts.
 * Deterministic: integer frame indices, no clock, no randomness.
 */
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CliErrorObject } from "../cli";
import { hashFile } from "../assets/registry";
import { projectDir } from "../pipeline/paths";
import { probeVideo, writeImage, type VideoInfo } from "../vision/media";
import { buildReviewSheet, MAX_TILES, round } from "../vision/sheets";
import {
  BeatsCheckSchema,
  BeatsFileSchema,
  BeatVerdictsFileSchema,
  CRITICAL_BEAT_KINDS,
  type Beat,
  type BeatsCheck,
  type BeatVerdicts,
} from "../../types/beats-check";
import { parseWith, readJsonFile } from "./bible";

const EPSILON = 1e-6;

export type FrameTiming = Pick<VideoInfo, "fps" | "frameCount" | "durationSec">;
type BeatReport = BeatsCheck["beats"][number];

/** The sampled frames and each beat's frames: a frame belongs to a beat when expectedStartSec <= t < expectedEndSec. */
export function planBeatFrames(info: FrameTiming, beats: readonly Beat[], everySec: number) {
  if (!Number.isFinite(everySec) || everySec <= 0)
    throw new CliErrorObject({ code: "INVALID_INPUT", message: `--every must be a positive number of seconds.` });
  if (everySec * info.fps < 1 - EPSILON)
    throw new CliErrorObject({
      code: "INVALID_INPUT",
      message: `--every ${everySec} is shorter than one frame at ${round(info.fps, 3)} fps.`,
    });
  const last = info.frameCount - 1;
  const frameAt = (seconds: number) => Math.min(last, Math.max(0, Math.floor(seconds * info.fps + EPSILON)));
  const timeOf = (frame: number) => round(frame / info.fps);
  const inside = (beat: Beat, frame: number) => {
    const t = frame / info.fps;
    return t >= beat.expectedStartSec - EPSILON && t < beat.expectedEndSec - EPSILON;
  };
  const selected = new Set<number>();
  for (let k = 0; ; k++) {
    const frame = Math.floor(k * everySec * info.fps + EPSILON);
    if (frame > last) break;
    selected.add(frame);
  }
  selected.add(last); // the final frame: the cover and loop point
  const warnings: string[] = [];
  for (const beat of beats) {
    if (beat.expectedStartSec >= info.durationSec - EPSILON) {
      warnings.push(
        `Beat ${beat.id} starts at ${beat.expectedStartSec}s, after the ${round(info.durationSec)}s video ends.`,
      );
      continue;
    }
    if (beat.expectedEndSec > info.durationSec + 1 / info.fps + EPSILON)
      warnings.push(
        `Beat ${beat.id} ends at ${beat.expectedEndSec}s, after the ${round(info.durationSec)}s video ends.`,
      );
    if ([...selected].some((frame) => inside(beat, frame))) continue;
    // A beat shorter than the interval still gets a frame: the middle of its window.
    const middle = frameAt((beat.expectedStartSec + Math.min(beat.expectedEndSec, info.durationSec)) / 2);
    const first = Math.ceil(beat.expectedStartSec * info.fps - EPSILON);
    const candidate = inside(beat, middle) ? middle : first <= last && inside(beat, first) ? first : undefined;
    if (candidate === undefined) warnings.push(`Beat ${beat.id} is shorter than one frame; no frame falls inside it.`);
    else selected.add(candidate);
  }
  const frames = [...selected]
    .sort((a, b) => a - b)
    .map((frame) => ({
      frame,
      timeSec: timeOf(frame),
      beats: beats.filter((beat) => inside(beat, frame)).map((beat) => beat.id),
    }));
  if (frames.length > MAX_TILES)
    throw new CliErrorObject({
      code: "INVALID_INPUT",
      message: `${frames.length} frames exceed the sheet's ${MAX_TILES} tiles; raise --every to at least ${Math.ceil((info.durationSec / Math.max(1, MAX_TILES - beats.length - 1)) * 10) / 10}.`,
    });
  const report: BeatReport[] = beats.map((beat) => ({
    id: beat.id,
    description: beat.description,
    kind: beat.kind,
    expectedStartSec: beat.expectedStartSec,
    expectedEndSec: beat.expectedEndSec,
    frames: frames.filter((entry) => entry.beats.includes(beat.id)).map(({ frame, timeSec }) => ({ frame, timeSec })),
    status: "unreviewed",
  }));
  return { frames, beats: report, warnings };
}

/** Merges a reviewer's verdicts; returns the beats, summary and failures (a missing turn or cliffhanger). */
export function applyVerdicts(beats: readonly BeatReport[], verdicts: BeatVerdicts | undefined) {
  const byId = new Map<string, BeatVerdicts["verdicts"][number]>();
  for (const verdict of verdicts?.verdicts ?? []) {
    if (!beats.some((beat) => beat.id === verdict.beatId))
      throw new CliErrorObject({ code: "VALIDATION", message: `Verdict for unknown beat "${verdict.beatId}".` });
    if (byId.has(verdict.beatId))
      throw new CliErrorObject({ code: "VALIDATION", message: `Two verdicts for beat "${verdict.beatId}".` });
    byId.set(verdict.beatId, verdict);
  }
  const merged: BeatReport[] = beats.map((beat) => {
    const verdict = byId.get(beat.id);
    if (!verdict) return { ...beat, status: "unreviewed" as const };
    return {
      ...beat,
      status: verdict.status,
      ...(verdict.note ? { note: verdict.note } : {}),
      ...(verdict.frames ? { evidenceFrames: [...verdict.frames] } : {}),
    };
  });
  const summary = { unreviewed: 0, present: 0, partial: 0, missing: 0 };
  for (const beat of merged) summary[beat.status]++;
  const failures = merged
    .filter((beat) => beat.status === "missing" && CRITICAL_BEAT_KINDS.includes(beat.kind))
    .map((beat) => ({
      beatId: beat.id,
      kind: beat.kind,
      reason: `The ${beat.kind} beat is missing: regenerate or insert it (RFC 0006 §7); it is not a polish note.`,
    }));
  const warnings =
    verdicts === undefined
      ? []
      : merged
          .filter((beat) => beat.status === "unreviewed")
          .map((beat) => `Beat ${beat.id} (${beat.kind}) has no verdict.`);
  return { beats: merged, summary, failures, warnings };
}

function writeAtomic(file: string, text: string): void {
  mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${randomUUID()}.tmp`;
  writeFileSync(temporary, text, { flag: "wx" });
  try {
    renameSync(temporary, file);
  } catch (error) {
    rmSync(temporary, { force: true });
    throw error;
  }
}

const NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const checkName = (video: string) =>
  path
    .basename(video, path.extname(video))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64) || "episode";

const display = (file: string, rootDir: string) => {
  const relative = path.relative(rootDir, path.resolve(rootDir, file));
  return relative && !relative.startsWith("..") && !path.isAbsolute(relative) ? relative : path.resolve(file);
};

/** Builds the frame sheet and beats-check.json under public/projects/<id>/pipeline/beats-check/<name>/. */
export function runBeatsCheck(options: {
  projectId: string;
  video: string;
  beats: string;
  everySec: number;
  verdicts?: string;
  name?: string;
  rootDir?: string;
}) {
  const rootDir = options.rootDir ?? process.cwd();
  let relativeProject: string;
  try {
    relativeProject = projectDir(options.projectId);
  } catch (error) {
    throw new CliErrorObject({ code: "INVALID_INPUT", message: (error as Error).message });
  }
  const project = path.resolve(rootDir, relativeProject);
  if (!existsSync(project) || !statSync(project).isDirectory())
    throw new CliErrorObject({ code: "PROJECT_NOT_FOUND", message: `Project not found: ${relativeProject}` });
  const name = options.name ?? checkName(options.video);
  if (!NAME.test(name))
    throw new CliErrorObject({
      code: "INVALID_INPUT",
      message: `--name must be lowercase letters, digits and hyphens.`,
    });
  const video = path.resolve(rootDir, options.video);
  const beatsFile = path.resolve(rootDir, options.beats);
  const beats = parseWith(BeatsFileSchema, readJsonFile(beatsFile, "Beats file"), "Beats file");
  const verdicts = options.verdicts
    ? parseWith(
        BeatVerdictsFileSchema,
        readJsonFile(path.resolve(rootDir, options.verdicts), "Verdicts file"),
        "Verdicts file",
      )
    : undefined;
  const info = probeVideo(video);
  const plan = planBeatFrames(info, beats, options.everySec);
  const reviewed = applyVerdicts(plan.beats, verdicts);

  const directory = path.join(project, "pipeline", "beats-check", name);
  const sheetFile = path.join(directory, "contact-sheet.png");
  const reportFile = path.join(directory, "beats-check.json");
  const kinds = new Map(beats.map((beat) => [beat.id, beat.kind]));
  const sheet = buildReviewSheet(video, info, {
    times: plan.frames.map((entry) => entry.frame / info.fps),
    captions: plan.frames.map((entry) =>
      entry.beats
        .map((id) => (kinds.get(id) === "beat" || kinds.get(id) === id ? id : `${id} (${kinds.get(id)})`))
        .join(" / "),
    ),
    marks: [...new Set(beats.map((beat) => beat.expectedStartSec))].filter((seconds) => seconds > 0),
  });
  const decoded = sheet.frames.map((entry) => entry.frame);
  const shifted = plan.frames.filter((entry, index) => decoded[index] !== entry.frame);
  mkdirSync(directory, { recursive: true });
  writeImage(sheet.image, sheetFile);

  const report: BeatsCheck = BeatsCheckSchema.parse({
    version: 1,
    project: options.projectId,
    video: {
      path: display(options.video, rootDir),
      sha256: hashFile(video),
      width: info.width,
      height: info.height,
      fps: round(info.fps, 6),
      frameCount: info.frameCount,
      durationSec: round(info.durationSec),
    },
    beatsSha256: createHash("sha256").update(readFileSync(beatsFile)).digest("hex"),
    everySec: options.everySec,
    sheet: "contact-sheet.png",
    frames: plan.frames,
    beats: reviewed.beats,
    ...(verdicts
      ? {
          verdicts: {
            sha256: createHash("sha256")
              .update(readFileSync(path.resolve(rootDir, options.verdicts!)))
              .digest("hex"),
            ...(verdicts.reviewer ? { reviewer: verdicts.reviewer } : {}),
          },
        }
      : {}),
    summary: reviewed.summary,
    failures: reviewed.failures,
    warnings: [
      ...plan.warnings,
      ...reviewed.warnings,
      ...shifted.map((entry) => `Frame ${entry.frame} could not be decoded; the sheet shows an earlier frame.`),
    ],
  });
  writeAtomic(reportFile, `${JSON.stringify(report, null, 2)}\n`);
  return {
    report,
    outputs: [path.relative(rootDir, sheetFile), path.relative(rootDir, reportFile)],
  };
}
