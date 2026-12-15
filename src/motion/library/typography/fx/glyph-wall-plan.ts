/**
 * Pure numbers of `type-glyph-wall`: the grid, each cell's seeded re-roll clock, where the phrases sit and when each of
 * their cells settles. No React; tested in tests/type-fx-glyph.test.ts.
 */
import { random } from "remotion";
import type { Cue } from "../../types";

export const WALL_GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*+=<>/:;?";
/** Frames the wall takes to fill in, row by row from the top. */
export const WALL_FILL = 10;
/** Frames the wall takes to dim once the first phrase starts. */
export const WALL_DIM = 18;
/** Share of its own speed the wall keeps once dimmed. */
export const WALL_SLOW = 0.3;
/** Frames the cleared wall takes to fade out. */
export const WALL_CLEAR = 12;

export type WallGrid = { cols: number; rows: number; x0: number; y0: number; pitchX: number; pitchY: number };

/** A grid that covers the frame with whole cells, centred, so no column is cut at one edge only. */
export const wallGrid = (width: number, height: number, pitchX: number, pitchY: number): WallGrid => {
  const cols = Math.ceil(width / pitchX) + 1;
  const rows = Math.ceil(height / pitchY) + 1;
  return { cols, rows, pitchX, pitchY, x0: (width - cols * pitchX) / 2, y0: (height - rows * pitchY) / 2 };
};

/** Seeded re-roll period of a cell, 2 to 6 frames. */
export const cellPeriod = (seed: string, cell: number): number => 2 + Math.floor(random(`${seed}-p-${cell}`) * 5);

/**
 * The wall's own clock: frames until `slowFrom`, then a speed that falls to WALL_SLOW over WALL_DIM frames and stays.
 * Monotonic, so a cell slowing down never steps back to an older glyph.
 */
export const wallClock = (frame: number, slowFrom: number): number => {
  if (frame <= slowFrom) return frame;
  const t = Math.min(frame - slowFrom, WALL_DIM);
  // Integral of a speed falling linearly from 1 to WALL_SLOW over WALL_DIM frames.
  const ramp = t - ((1 - WALL_SLOW) * t * t) / (2 * WALL_DIM);
  const after = Math.max(0, frame - slowFrom - WALL_DIM) * WALL_SLOW;
  return slowFrom + ramp + after;
};

/** The glyph a wall cell shows at a clock time. */
export const wallGlyph = (seed: string, cell: number, clock: number, glyphs: string = WALL_GLYPHS): string => {
  const period = cellPeriod(seed, cell);
  const phase = random(`${seed}-o-${cell}`) * period;
  const epoch = Math.floor((clock + phase) / period);
  const list = [...glyphs];
  return list[Math.floor(random(`${seed}-g-${cell}-${epoch}`) * list.length) % list.length]!;
};

export type PhrasePlacement = { row: number; col: number };

/**
 * Rows and the shared left column of the phrases, inside the safe rows and columns. Given rows win when they fit;
 * otherwise the block of phrases sits near the middle, no or one empty row apart (seeded), and the column is seeded.
 */
export const placePhrases = (
  lengths: readonly number[],
  {
    seed,
    rows: given,
    safeRows,
    safeCols,
  }: { seed: string; rows: readonly number[]; safeRows: [number, number]; safeCols: [number, number] },
): PhrasePlacement[] => {
  const longest = Math.max(1, ...lengths);
  const colSpan = Math.max(0, safeCols[1] - safeCols[0] + 1 - longest);
  const col = safeCols[0] + Math.floor(random(`${seed}-col`) * (colSpan + 1));
  const fits = given.length >= lengths.length && given.every((r) => r >= safeRows[0] && r <= safeRows[1]);
  if (fits) return lengths.map((_, i) => ({ row: given[i]!, col }));
  const gaps = lengths.map((_, i) => (i === 0 ? 0 : Math.floor(random(`${seed}-gap-${i}`) * 2)));
  const block = lengths.length + gaps.reduce((a, b) => a + b, 0);
  const room = Math.max(0, safeRows[1] - safeRows[0] + 1 - block);
  const middle = safeRows[0] + Math.floor(room / 2);
  const wobble = Math.round((random(`${seed}-row`) - 0.5) * Math.min(room, 4));
  let row = Math.min(Math.max(safeRows[0], middle + wobble), safeRows[0] + room);
  return lengths.map((_, i) => {
    row += gaps[i]!;
    const r = row;
    row += 1;
    return { row: r, col };
  });
};

/** Frame each phrase starts settling: one frame a cell, `phraseGap` frames between phrases. */
export const phraseStarts = (lengths: readonly number[], firstAt: number, phraseGap: number): number[] => {
  let at = firstAt;
  return lengths.map((length) => {
    const start = at;
    at += length + phraseGap;
    return start;
  });
};

/** Frame the last phrase's last cell is set. */
export const wallSetFrame = (lengths: readonly number[], firstAt: number, phraseGap: number): number => {
  const starts = phraseStarts(lengths, firstAt, phraseGap);
  return (starts.at(-1) ?? firstAt) + Math.max(0, (lengths.at(-1) ?? 1) - 1);
};

export const wallCues = (lengths: readonly number[], firstAt: number, phraseGap: number): Cue[] => [
  ...phraseStarts(lengths, firstAt, phraseGap).map((frame, i): Cue => ({
    frame,
    kind: "type",
    sfx: "tick",
    weight: "support",
    label: `phrase ${i + 1} sets`,
  })),
  {
    frame: wallSetFrame(lengths, firstAt, phraseGap),
    kind: "reveal",
    sfx: "none",
    weight: "hero",
    label: "last phrase set",
  },
];
