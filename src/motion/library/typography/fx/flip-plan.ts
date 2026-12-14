/**
 * Pure numbers of `type-flip-swap`: when each change runs, when each letter card starts its flip, the flip angle with
 * its small bounce past 180°, and how wide each card is on the way. No React; tested in tests/type-fx-solid.test.ts.
 */
import { stateEase } from "./cylinder-plan";

/** Frames between two neighbouring cards starting their flip. */
export const FLIP_STAGGER = 2;
/** Frames one card takes to flip, bounce included. */
export const FLIP_FRAMES = 10;
/** Overshoot of the bounce (0.06 is about 11° past 180°). */
const FLIP_BACK = 1.25;

export type FlipTiming = {
  startFrame: number;
  /** Frames each word rests before the next change starts. */
  holdFrames: number;
  /** Frames the last word holds still at the end (at least 20: it is the thumbnail). */
  endHold: number;
  /** Glyph counts of the words, in order. */
  lengths: readonly number[];
};

/** Cards in change k: change 0 brings the first word in from blank, change k (k ≥ 1) turns word k-1 into word k. */
export const changeCells = (t: FlipTiming, k: number): number =>
  k === 0 ? t.lengths[0]! : Math.max(t.lengths[k - 1]!, t.lengths[k]!);

/** Frames from a change's start until its last card is at rest. */
export const changeSpan = (cells: number): number => FLIP_STAGGER * Math.max(0, cells - 1) + FLIP_FRAMES;

/** Start frame of every change (one per word, the first being the entry). */
export const changeStarts = (t: FlipTiming): number[] => {
  const starts: number[] = [];
  let at = t.startFrame;
  for (let k = 0; k < t.lengths.length; k++) {
    starts.push(at);
    at += changeSpan(changeCells(t, k)) + t.holdFrames;
  }
  return starts;
};

/** Frame the last word is fully at rest. */
export const flipSettleFrame = (t: FlipTiming): number => {
  const last = t.lengths.length - 1;
  return changeStarts(t)[last]! + changeSpan(changeCells(t, last));
};

export const flipDuration = (t: FlipTiming): number => flipSettleFrame(t) + Math.max(20, t.endHold);

/** Ease 0 → 1 with a small overshoot past 1 and back (a back-out curve). */
export const backOut = (u: number): number => {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const v = u - 1;
  return 1 + (FLIP_BACK + 1) * v * v * v + FLIP_BACK * v * v;
};

/** Flip angle in degrees of a card `local` frames after its start: 0 → past 180 → 180. */
export const flipAngle = (local: number): number => 180 * backOut(local / FLIP_FRAMES);

/** Progress 0 → 1 of a card's width change, on the STATE ease, over the flip. */
export const widthProgress = (local: number): number => stateEase(Math.min(1, Math.max(0, local / FLIP_FRAMES)));

/** Which change is current at a frame (-1 before the entry starts) and frames since it began. */
export const flipPhase = (frame: number, t: FlipTiming): { change: number; local: number } => {
  const starts = changeStarts(t);
  for (let k = starts.length - 1; k >= 0; k--) if (frame >= starts[k]!) return { change: k, local: frame - starts[k]! };
  return { change: -1, local: 0 };
};

export type FlipCell = {
  /** Glyph on the front (old word) and back (new word); "" when the cell has none on that side. */
  from: string;
  to: string;
  /** Width now, in px. */
  width: number;
  /** Left edge relative to the line's centre, in px. */
  x: number;
  /** Flip angle in degrees (0 shows `from`, 180 shows `to`). */
  angle: number;
  /** Whether this cell flips at all in this change (its glyph changes). */
  flips: boolean;
};

/**
 * Cards of the line at a frame. `glyphs[k]` are word k's graphemes and `advances[k]` their advance widths in px (from
 * prefix measurement, so kerning is included). Cells are laid out by cumulative width and the line is centred, so as
 * cards fold in or out the line re-centres smoothly.
 */
export const flipCells = (
  frame: number,
  t: FlipTiming,
  glyphs: readonly (readonly string[])[],
  advances: readonly (readonly number[])[],
): FlipCell[] => {
  const { change, local } = flipPhase(frame, t);
  if (change < 0) return [];
  const before = change === 0 ? [] : glyphs[change - 1]!;
  const beforeW = change === 0 ? [] : advances[change - 1]!;
  const after = glyphs[change]!;
  const afterW = advances[change]!;
  const count = Math.max(before.length, after.length);
  const cells: FlipCell[] = [];
  for (let i = 0; i < count; i++) {
    const from = before[i] ?? "";
    const to = after[i] ?? "";
    const flips = from !== to;
    const own = local - FLIP_STAGGER * i;
    const p = flips ? widthProgress(own) : 1;
    const w0 = beforeW[i] ?? 0;
    const w1 = afterW[i] ?? 0;
    cells.push({ from, to, width: w0 + (w1 - w0) * p, x: 0, angle: flips ? flipAngle(own) : 180, flips });
  }
  const total = cells.reduce((sum, cell) => sum + cell.width, 0);
  let x = -total / 2;
  for (const cell of cells) {
    cell.x = x;
    x += cell.width;
  }
  return cells;
};

/** Frames a card starts flipping (one `tick` each), for cells whose glyph changes; never two within 2 frames. */
export const flipTickFrames = (t: FlipTiming, glyphs: readonly (readonly string[])[]): number[] => {
  const starts = changeStarts(t);
  const ticks: number[] = [];
  starts.forEach((at, k) => {
    const before = k === 0 ? [] : glyphs[k - 1]!;
    const after = glyphs[k]!;
    for (let i = 0; i < Math.max(before.length, after.length); i++) {
      const from = before[i] ?? "";
      const to = after[i] ?? "";
      if (from === to || (from.trim() === "" && to.trim() === "")) continue;
      const frame = at + FLIP_STAGGER * i;
      if (ticks.length === 0 || frame - ticks.at(-1)! >= FLIP_STAGGER) ticks.push(frame);
    }
  });
  return ticks;
};
