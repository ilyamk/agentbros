import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { PointerEvent } from "../../motion/library/screen/cursor-path";
import { textFor, type Walkthrough } from "../../types/walkthrough";
import { describeTarget } from "./package";
import type { ChapterTimeline } from "./time";

/**
 * The screens a finished video was made from (`<stem>.screens.json`), so a later run can tell which of them the
 * product has since changed (walkthrough:drift). For every beat: where it sits in the video, the product state it
 * started from (URL, scenario, data hash), the controls it names, a 64-bit difference hash (dHash) of the captured
 * screen at the beat's middle frame, and the box of every element the pointer acted on. Drift re-captures the chapter
 * from the same script and compares: a missing control, a moved box or a changed picture marks the beat stale.
 */

export const SCREENS_VERSION = 1;

export type ScreenBeat = {
  beat: string;
  /** Seconds in the finished video. */
  startSec: number;
  endSec: number;
  line: string;
  /** Capture frame the hash was taken from. */
  keyframe: number;
  /** Tiled dHash of the keyframe (frameDhash). */
  dhash: string;
  /** Hash of the page's visible text at the keyframe, when the capture recorded it. */
  text?: string;
  targets: string[];
  /** A chapter of several apps: the segment (app) the beat plays in, and the frame in that segment's capture. */
  segment?: string;
  segmentFrame?: number;
  /** Pointer events in this beat: action, capture frame and element box in CSS px. */
  events: { action: string; frame: number; box?: [number, number, number, number] }[];
};

export type ScreensManifest = {
  version: typeof SCREENS_VERSION;
  project: string;
  chapter: string;
  locale: string;
  video: string;
  scriptHash: string;
  product: { name: string; build?: string };
  url: string;
  scenario?: string;
  dataHash: string;
  /** public/-relative capture the hashes were taken from, and its sha256. */
  capture: { file: string; sha256: string; fps: number; viewport: [number, number] };
  /** A chapter of several apps: each segment's page and capture, on the video's frames. */
  segments?: {
    id: string;
    from: number;
    to: number;
    url: string;
    file: string;
    sha256: string;
    viewport: [number, number];
  }[];
  capturedAt: string;
  beats: ScreenBeat[];
};

/** The screen is hashed as a 4x4 grid of tiles, so a change in one corner is not averaged away by the rest. */
export const TILES = 4;

/**
 * Tiled dHash: the frame shrunk to 36x32 grey, cut into 4x4 tiles of 9x8, and in each tile one bit per pixel for
 * whether it is brighter than its right neighbour: 16 hashes of 64 bits, joined as hex. Robust to re-encoding and
 * scaling; a changed label or row flips the bits of its tile. Only edges count, so a small flat block without content
 * can stay under the threshold; the visible-text hash covers words.
 */
export const frameDhash = (input: string, frame: number): string => {
  const image = /\.png$/i.test(input);
  const [w, h] = [9 * TILES, 8 * TILES];
  const run = spawnSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-nostdin",
      "-i",
      input,
      "-vf",
      `${image ? "" : `select=eq(n\\,${frame}),`}scale=${w}:${h}:flags=area,format=gray`,
      "-frames:v",
      "1",
      "-f",
      "rawvideo",
      "-",
    ],
    { maxBuffer: 1024 * 1024 },
  );
  const px = run.stdout as Buffer;
  if (run.status !== 0 || !px || px.length < w * h) throw new Error(`no frame ${frame} in ${input}`);
  const tiles: string[] = [];
  for (let ty = 0; ty < TILES; ty++)
    for (let tx = 0; tx < TILES; tx++) {
      let bits = 0n;
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++) {
          const at = (ty * 8 + y) * w + tx * 9 + x;
          bits = (bits << 1n) | (px[at]! > px[at + 1]! ? 1n : 0n);
        }
      tiles.push(bits.toString(16).padStart(16, "0"));
    }
  return tiles.join("");
};

/** Differing bits per 64-bit tile of two tiled hashes. */
export const tileDistances = (a: string, b: string): number[] =>
  Array.from({ length: Math.min(a.length, b.length) / 16 }, (_, i) =>
    hamming(a.slice(i * 16, i * 16 + 16), b.slice(i * 16, i * 16 + 16)),
  );

export const hamming = (a: string, b: string) => {
  let x = BigInt(`0x${a}`) ^ BigInt(`0x${b}`);
  let n = 0;
  while (x) {
    n += Number(x & 1n);
    x >>= 1n;
  }
  return n;
};

/** The visible-text hash in force at a frame, from a capture's runs. */
export const textAt = (texts: readonly { from: number; hash: string }[] | undefined, frame: number) =>
  texts?.filter((t) => t.from <= frame).at(-1)?.hash;

export const sha256File = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");

export const dataHash = (script: Walkthrough, chapterId: string) => {
  const chapter = script.chapters.find((c) => c.id === chapterId)!;
  return createHash("sha256")
    .update(
      JSON.stringify({
        source: script.source.data ?? null,
        chapter: chapter.data ?? null,
        mocks: chapter.mocks ?? null,
        // A chapter of several apps: each segment's own source, data and mocks (absent for one app: same hash as before).
        ...(chapter.segments
          ? {
              segments: chapter.segments.map((s) => ({
                source: s.source ?? null,
                data: s.data ?? null,
                mocks: s.mocks ?? null,
              })),
            }
          : {}),
      }),
    )
    .digest("hex")
    .slice(0, 16);
};

/**
 * The beats of one chapter with their keyframes, hashes and acted boxes. `captureVideo` is the capture, or for a
 * chapter of several apps a function from a chapter frame to the segment's capture and its own frame there.
 */
export const screenBeats = (
  script: Walkthrough,
  chapterId: string,
  locale: string,
  timeline: ChapterTimeline,
  captureVideo: string | ((frame: number) => { file: string; frame: number; segment: string }),
  events: readonly PointerEvent[],
  captureFrames: number,
  texts?: readonly { from: number; hash: string }[],
): ScreenBeat[] => {
  const chapter = script.chapters.find((c) => c.id === chapterId)!;
  return timeline.beats.map((tb) => {
    const beat = chapter.beats.find((b) => b.id === tb.id)!;
    const keyframe = Math.min(captureFrames - 1, Math.max(0, Math.round((tb.from + tb.to) / 2)));
    const targets = [
      ...beat.actions.flatMap((a) => ("target" in a && a.target ? [describeTarget(a.target, locale)] : [])),
      ...(beat.focus ? [describeTarget(beat.focus.target, locale)] : []),
      ...beat.marks.map((m) => describeTarget(m.target, locale)),
    ];
    const source =
      typeof captureVideo === "string"
        ? { file: captureVideo, frame: keyframe, segment: undefined }
        : captureVideo(keyframe);
    return {
      beat: tb.id,
      startSec: tb.from / timeline.fps,
      endSec: tb.to / timeline.fps,
      line: textFor(beat.say, locale) ?? "",
      keyframe,
      ...(source.segment ? { segment: source.segment, segmentFrame: source.frame } : {}),
      dhash: frameDhash(source.file, source.frame),
      ...(textAt(texts, keyframe) ? { text: textAt(texts, keyframe) } : {}),
      targets,
      events: events
        .filter((e) => e.frame >= tb.from && e.frame < tb.to && e.action !== "move")
        .map((e) => ({ action: e.action, frame: e.frame, ...(e.box ? { box: e.box } : {}) })),
    };
  });
};

export type DriftBeat = {
  beat: string;
  startSec: number;
  endSec: number;
  status: "same" | "changed" | "moved" | "broken";
  reasons: string[];
};

/** Thresholds: a tile differing in more than this many of its 64 bits is a changed screen; a box moving this far, a moved control. */
export const DRIFT = { bits: 12, boxPx: 6 } as const;

/**
 * Compares a fresh capture's beats with the manifest's. `broken` beats are those at or after the frame where the
 * fresh capture stopped (a control could not be found); the rest are `moved` (a control's box), `changed` (the visible
 * text or a tile of the picture) or `same`.
 */
export const compareScreens = (
  before: readonly ScreenBeat[],
  after: readonly ScreenBeat[] | undefined,
  failure?: { frame?: number; message: string },
): DriftBeat[] =>
  before.map((old) => {
    const base = { beat: old.beat, startSec: old.startSec, endSec: old.endSec };
    const fresh = after?.find((b) => b.beat === old.beat);
    const failed =
      failure &&
      (failure.frame === undefined ||
        old.keyframe >= failure.frame ||
        old.events.some((e) => e.frame >= failure.frame!));
    if (!fresh || failed)
      return { ...base, status: "broken", reasons: [failure?.message ?? "beat missing from the fresh capture"] };
    const moved: string[] = [];
    old.events.forEach((e, i) => {
      const now = fresh.events[i];
      if (!e.box || !now?.box) return;
      const shift = Math.max(...e.box.map((v, k) => Math.abs(v - now.box![k]!)));
      if (shift > DRIFT.boxPx) moved.push(`${e.action} target moved ${shift.toFixed(0)} px`);
    });
    if (moved.length) return { ...base, status: "moved", reasons: moved };
    const changed: string[] = [];
    if (old.text && fresh.text && old.text !== fresh.text) changed.push("visible text differs");
    const tiles = tileDistances(old.dhash, fresh.dhash);
    const over = tiles.filter((bits) => bits > DRIFT.bits).length;
    if (over) changed.push(`${over} of ${tiles.length} screen tiles differ (most: ${Math.max(...tiles)} of 64 bits)`);
    if (changed.length) return { ...base, status: "changed", reasons: changed };
    return { ...base, status: "same", reasons: [] };
  });
