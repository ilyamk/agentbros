/**
 * Pure numbers of `type-slice-fall` (docs/type-effects-plan.md, Group F): the schedule of the cut, the fall and the
 * rebuild, the two clip polygons either side of the cut line, and the poses of the falling and rising piece. No React;
 * tested in tests/type-fx-breakup.test.ts.
 */
import { Easing } from "remotion";

export const SLICE = {
  /** Frames the cut line takes to draw across. */
  drawFrames: 6,
  /** Frames the lower piece slides along the cut before gravity wins. */
  slipFrames: 6,
  /** Frames from the cut until the fallen piece has faded. */
  fallFrames: 24,
  /** Frames the cut line glows on after the cut. */
  lineFade: 8,
  /** Frames the lower piece takes to rise back. */
  riseFrames: 11,
  /** Frames of the seam flash on the snap. */
  flashFrames: 2,
  /** Gravity in em per frame². */
  gravity: 0.016,
  /** Slide acceleration along the cut, em per frame². */
  slip: 0.014,
  /** Where the rising piece starts, em below its place. */
  riseFromEm: 0.9,
} as const;

export type SliceSchedule = {
  /** First frame of the line drawing. */
  cut: number;
  /** Frame the line is complete and the piece starts to slip (the hit). */
  hit: number;
  /** Frame the fallen piece is gone. */
  gone: number;
  /** Frame the rise starts, or null without a rebuild. */
  rise: number | null;
  /** Frame the piece is back in place (the land), or null without a rebuild. */
  land: number | null;
  /** Frame the readable end state starts. */
  settled: number;
};

export const sliceSchedule = (startFrame: number, restFrames: number, rebuild: boolean): SliceSchedule => {
  const hit = startFrame + SLICE.drawFrames;
  const gone = hit + SLICE.fallFrames;
  if (!rebuild) return { cut: startFrame, hit, gone, rise: null, land: null, settled: gone };
  const rise = gone + restFrames;
  const land = rise + SLICE.riseFrames;
  return { cut: startFrame, hit, gone, rise, land, settled: land + SLICE.flashFrames };
};

/**
 * True while the word shows uncut: before the hit and, with a rebuild, once the piece is back. Without a rebuild the
 * cut stays: only the clipped top piece remains after the lower one has gone.
 */
export const sliceWhole = (frame: number, s: SliceSchedule): boolean =>
  frame < s.hit || (s.land !== null && frame >= s.settled);

/** Share (0..1) of the cut line drawn at a frame. */
export const lineDrawn = (frame: number, s: SliceSchedule): number => {
  if (frame < s.cut) return 0;
  if (frame >= s.hit) return 1;
  return Easing.out(Easing.cubic)((frame - s.cut + 1) / SLICE.drawFrames);
};

export type Point = { x: number; y: number };

/**
 * The cut line through `centre` at `angleDeg` (negative rises to the right, as CSS rotations read) and the polygons of
 * the part above and below it inside the box `[x0, x1] × [y0, y1]`.
 */
export const cutPolygons = (
  box: { x0: number; x1: number; y0: number; y1: number },
  centre: Point,
  angleDeg: number,
): { top: Point[]; bottom: Point[]; left: Point; right: Point } => {
  const slope = Math.tan((angleDeg * Math.PI) / 180);
  const yAt = (x: number) => centre.y + slope * (x - centre.x);
  const left = { x: box.x0, y: yAt(box.x0) };
  const right = { x: box.x1, y: yAt(box.x1) };
  return {
    top: [{ x: box.x0, y: box.y0 }, { x: box.x1, y: box.y0 }, right, left],
    bottom: [left, right, { x: box.x1, y: box.y1 }, { x: box.x0, y: box.y1 }],
    left,
    right,
  };
};

export type PiecePose = { x: number; y: number; rot: number; opacity: number };

const REST: PiecePose = { x: 0, y: 0, rot: 0, opacity: 1 };

/**
 * The lower piece `local` frames after the hit: it slides downhill along the cut (accelerating), then falls under
 * gravity with a slight tip toward the side it slides to, fading over the last third. Positions in em.
 */
export const fallPose = (local: number, angleDeg: number): PiecePose => {
  if (local <= 0) return REST;
  const a = (angleDeg * Math.PI) / 180;
  // Downhill along the line: for a line rising to the right that is left and down.
  const sign = angleDeg <= 0 ? -1 : 1;
  const dir = { x: sign * Math.cos(a), y: sign * Math.sin(a) };
  const t = Math.min(local, SLICE.fallFrames);
  const slide = 0.5 * SLICE.slip * Math.min(t, SLICE.slipFrames) ** 2;
  const free = Math.max(0, t - SLICE.slipFrames);
  const slideSpeed = SLICE.slip * SLICE.slipFrames;
  const x = dir.x * (slide + slideSpeed * free);
  const y = dir.y * (slide + slideSpeed * free) + 0.5 * SLICE.gravity * free * free;
  const rot = sign * (0.4 * t + 0.012 * t * t);
  const opacity =
    t >= SLICE.fallFrames ? 0 : Math.max(0, Math.min(1, 1 - (t - SLICE.fallFrames * 0.55) / (SLICE.fallFrames * 0.45)));
  return { x, y, rot, opacity };
};

/** The lower piece `local` frames into its rise: up from below, fading in, easing into place; exact rest at the end. */
export const risePose = (local: number): PiecePose => {
  if (local >= SLICE.riseFrames) return REST;
  if (local < 0) return { x: 0, y: SLICE.riseFromEm, rot: 0, opacity: 0 };
  const t = local / SLICE.riseFrames;
  const e = Easing.bezier(0.2, 0.9, 0.25, 1)(t);
  return { x: 0, y: SLICE.riseFromEm * (1 - e), rot: 0, opacity: Math.min(1, t * 2.2) };
};

/** The upper piece recoils up a hair on the cut and settles back within four frames. */
export const recoil = (local: number): number => (local <= 0 || local >= 4 ? 0 : -0.03 * (1 - local / 4) ** 2);

/** Strength of the seam flash on the snap: full, then half, then nothing. */
export const seamFlash = (frame: number, s: SliceSchedule): number =>
  s.land === null || frame < s.land || frame >= s.land + SLICE.flashFrames ? 0 : frame === s.land ? 1 : 0.5;
