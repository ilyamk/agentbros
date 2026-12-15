/**
 * Pure numbers of `type-glitch-hit` (docs/type-effects-plan.md, Group F): the hit windows, the seeded horizontal bands
 * that jump on twos, the red and cyan split, the scrambled band and the scan line. Outside a window the state is null:
 * the word is one plain, still copy. No React; tested in tests/type-fx-breakup.test.ts.
 */
import { random } from "remotion";

export const GLITCH = {
  /** Shortest and longest hit, frames. */
  minFrames: 6,
  maxFrames: 9,
  /** Largest sideways jump of a band, in em, at intensity 3. */
  shiftEm: 0.4,
  /** Largest red/cyan separation, in em, at intensity 3. */
  splitEm: 0.08,
  /** Frames the word holds clean after the last hit, at least (the thumbnail). */
  cleanTail: 20,
  /** Frames the scrambled band lasts. */
  scrambleFrames: 2,
  /** Glyphs a scrambled band is made of. */
  scrambleSet: "#%&@$?!<>/=+*01",
} as const;

/** Scale of offsets for intensity 1, 2, 3. */
const INTENSITY_SCALE = [0.5, 0.75, 1] as const;

export type HitWindow = { start: number; end: number };

/** Length of hit `index`, 6–9 frames, seeded. */
export const hitLength = (seed: string, index: number): number =>
  GLITCH.minFrames + Math.floor(random(`${seed}-len-${index}`) * (GLITCH.maxFrames - GLITCH.minFrames + 1));

/** Hit windows `[start, end)` in order; a hit that would overlap the previous one starts when it ends. */
export const hitWindows = (hits: readonly number[], seed: string): HitWindow[] => {
  const sorted = [...new Set(hits.map((h) => Math.max(0, Math.round(h))))].sort((a, b) => a - b);
  const windows: HitWindow[] = [];
  sorted.forEach((at, index) => {
    const start = Math.max(at, windows.at(-1)?.end ?? 0);
    windows.push({ start, end: start + hitLength(seed, index) });
  });
  return windows;
};

/** First clean frame after the last hit. */
export const glitchCleanFrame = (hits: readonly number[], seed: string): number => hitWindows(hits, seed).at(-1)?.end ?? 0;

/** One horizontal band of the word, as shares (0..1) of the padded text box, and its jump in em. */
export type Band = { top: number; bottom: number; shift: number };

export type GlitchState = {
  /** Which hit and how far into it. */
  hit: number;
  local: number;
  bands: Band[];
  /** Red copy sits at -split, cyan at +split (em), on every band. */
  split: number;
  /** Band index showing scrambled glyphs this frame, or -1. */
  scramble: number;
  /** Scan line position (share of the box height) and strength, or null. */
  scan: { y: number; alpha: number } | null;
};

/** Band count for an intensity and a random draw: 3–4, 4–5 or 5–6. */
export const bandCount = (intensity: number, draw: number): number =>
  Math.min(6, Math.max(3, 2 + intensity + (draw < 0.5 ? 0 : 1)));

/** Bands of one step (two frames) of one hit: seeded cuts, at least a seventh of the box apart, and jumps. */
export const stepBands = (seed: string, hit: number, step: number, intensity: number, envelope: number): Band[] => {
  const r = (key: string) => random(`${seed}-${hit}-${step}-${key}`);
  const count = bandCount(intensity, r("count"));
  // Cuts: an even split jittered by up to 40 % of a band, so no band is a sliver.
  const cuts = [0];
  for (let i = 1; i < count; i++) cuts.push((i + (r(`cut-${i}`) - 0.5) * 0.8) / count);
  cuts.push(1);
  const scale = INTENSITY_SCALE[Math.min(2, Math.max(0, intensity - 1))];
  // One band always jumps hard, so every step reads as a tear; about a third of the others stay put.
  const lead = Math.floor(r("lead") * count);
  return Array.from({ length: count }, (_, i) => {
    const still = i !== lead && r(`still-${i}`) < 0.34;
    const magnitude = i === lead ? 0.75 + 0.25 * r(`mag-${i}`) : 0.2 + 0.8 * r(`mag-${i}`);
    const sign = r(`sign-${i}`) < 0.5 ? -1 : 1;
    return {
      top: cuts[i]!,
      bottom: cuts[i + 1]!,
      shift: still ? 0 : sign * magnitude * GLITCH.shiftEm * scale * envelope,
    };
  });
};

/** The glitch at a frame, or null when the word is clean. */
export const glitchState = (
  frame: number,
  hits: readonly number[],
  seed: string,
  intensity: number,
): GlitchState | null => {
  const windows = hitWindows(hits, seed);
  const hit = windows.findIndex((w) => frame >= w.start && frame < w.end);
  if (hit < 0) return null;
  const { start, end } = windows[hit]!;
  const local = frame - start;
  const length = end - start;
  const step = Math.floor(local / 2);
  // Strong on the first step, easing to a third by the last, so the hit reads as a strike that dies away.
  const envelope = 1 - 0.65 * Math.min(1, (step * 2) / Math.max(1, length - 2));
  const scale = INTENSITY_SCALE[Math.min(2, Math.max(0, intensity - 1))];
  const bands = stepBands(seed, hit, step, intensity, envelope);
  const r = (key: string) => random(`${seed}-${hit}-${key}`);
  const splitSign = random(`${seed}-${hit}-${step}-split`) < 0.5 ? -1 : 1;
  const split = splitSign * GLITCH.splitEm * scale * (0.55 + 0.45 * envelope);
  // Scramble: one band, for two frames, starting on an even frame of the hit's middle.
  const scrambleAt = 2 + 2 * Math.floor(r("scramble-at") * Math.max(1, Math.floor((length - 4) / 2)));
  const scrambles = r("scramble") < 0.85;
  const scramble =
    scrambles && local >= scrambleAt && local < scrambleAt + GLITCH.scrambleFrames
      ? Math.floor(r("scramble-band") * bands.length)
      : -1;
  // Scan line: flashes on the first two frames, and once more briefly mid-hit at another height.
  const scan =
    local < 2
      ? { y: 0.18 + r("scan-y") * 0.64, alpha: local === 0 ? 1 : 0.45 }
      : local === scrambleAt + 1
        ? { y: 0.18 + r("scan-y2") * 0.64, alpha: 0.6 }
        : null;
  return { hit, local, bands, split, scramble, scan };
};

/** A scrambled copy of a line: every visible glyph swapped for a seeded one, spaces kept. */
export const scrambleLine = (glyphs: readonly string[], seed: string): string =>
  glyphs
    .map((g, i) =>
      g.trim() === ""
        ? g
        : GLITCH.scrambleSet[Math.floor(random(`${seed}-s-${i}`) * GLITCH.scrambleSet.length)]!,
    )
    .join("");
