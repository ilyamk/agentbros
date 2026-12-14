/**
 * Pure numbers of `type-text-cube`: where the cube stands at a frame (in quarter turns), the small tilt on the other
 * axis that rises during a turn and settles back, which word each of the four turning faces carries, how far each face
 * turns from the viewer, and the cue frames. No React; tested in tests/type-fx-solid.test.ts.
 */
import { arriveEase, stateEase } from "./cylinder-plan";

export type CubeTiming = {
  /** Number of words (2 to 6). */
  count: number;
  startFrame: number;
  /** Frames the cube takes to swing in and land on the first word. */
  enterFrames: number;
  /** Frames each word holds facing the viewer. */
  holdFrames: number;
  /** Frames of one quarter turn (STATE ease). */
  turnFrames: number;
  /** Frames the last word holds still (at least 20). */
  endHold: number;
};

/** Quarter turns the cube comes in from before landing on word 0. */
export const CUBE_ENTRY_TURNS = 0.45;
/** Frames after a turn lands during which the tilt settles back to zero. */
export const TILT_SETTLE = 8;

/** Frame each word lands facing the viewer; index 0 is the entry landing. */
export const cubeLandFrames = (t: CubeTiming): number[] => {
  const frames = [t.startFrame + t.enterFrames];
  for (let k = 1; k < t.count; k++) frames.push(frames[k - 1]! + t.holdFrames + t.turnFrames);
  return frames;
};

/** Frame each turn (to word k, k ≥ 1) starts. */
export const cubeTurnStarts = (t: CubeTiming): number[] => cubeLandFrames(t).slice(1).map((land) => land - t.turnFrames);

export const cubeDuration = (t: CubeTiming): number => cubeLandFrames(t).at(-1)! + Math.max(20, t.endHold);

/** Position in quarter turns: k when word k faces the viewer. Never wraps. */
export const cubePosition = (frame: number, t: CubeTiming): number => {
  const lands = cubeLandFrames(t);
  if (frame <= t.startFrame) return -CUBE_ENTRY_TURNS;
  if (frame < lands[0]!) return -CUBE_ENTRY_TURNS * (1 - arriveEase((frame - t.startFrame) / Math.max(1, t.enterFrames)));
  for (let k = 1; k < lands.length; k++) {
    const from = lands[k]! - t.turnFrames;
    if (frame < from) return k - 1;
    if (frame < lands[k]!) return k - 1 + stateEase((frame - from) / t.turnFrames);
  }
  return lands.length - 1;
};

/** Entry share 0 → 1 (scale and opacity of the cube coming in). */
export const cubeEntry = (frame: number, t: CubeTiming): number =>
  arriveEase(Math.min(1, Math.max(0, (frame - t.startFrame) / Math.max(1, t.enterFrames))));

/**
 * Tilt on the other axis, in units of the full tilt: rises with each turn and settles back to exactly 0 within
 * `TILT_SETTLE` frames of the landing, so every hold is square to the viewer.
 */
export const cubeTilt = (frame: number, t: CubeTiming): number => {
  const span = t.turnFrames + TILT_SETTLE;
  const entrySpan = t.enterFrames + TILT_SETTLE;
  const entryLocal = (frame - t.startFrame) / entrySpan;
  if (entryLocal > 0 && entryLocal < 1) return -0.8 * Math.sin(Math.PI * entryLocal) * (1 - entryLocal);
  for (const start of cubeTurnStarts(t)) {
    const u = (frame - start) / span;
    if (u > 0 && u < 1) return Math.sin(Math.PI * u) ** 1.2;
  }
  return 0;
};

/**
 * Word on ring face `j` (0..3) at a position: the word k ≡ j (mod 4) nearest the position, or -1 (a blank face) when
 * that k is not a word. A face changes word only when it passes the back (two quarter turns from the front).
 */
export const faceWord = (j: number, position: number, count: number): number => {
  const k = j + 4 * Math.round((position - j) / 4);
  return k >= 0 && k < count ? k : -1;
};

/** Angle of ring face `j` from the viewer, in degrees (0 facing, ±90 edge-on, 180 at the back). */
export const faceAngle = (j: number, position: number): number => {
  const a = (((position - j) * 90) % 360) + 360;
  const wrapped = a % 360;
  return wrapped > 180 ? wrapped - 360 : wrapped;
};

/** Cue frames: a whoosh at each turn (two frames in, where it reads as moving) and the reveal at the last landing. */
export const cubeCueFrames = (t: CubeTiming): { whooshes: number[]; reveal: number } => ({
  whooshes: cubeTurnStarts(t).map((start) => start + 2),
  reveal: cubeLandFrames(t).at(-1)!,
});
