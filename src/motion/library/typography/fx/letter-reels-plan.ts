/**
 * Pure numbers of `type-letter-reels`: per-slot lock frames, seeded strips that end on the target glyph, and the strip's
 * position and speed at a frame. No React; tested in tests/type-fx-glyph.test.ts.
 */
import { random } from "remotion";
import type { Cue } from "../../types";

export const REEL_CHARSETS = ["letters", "digits", "alnum", "symbols"] as const;
export type ReelCharset = (typeof REEL_CHARSETS)[number];

/** Top speed of a strip, in cells a frame. */
export const REEL_TOP_SPEED = 0.9;
/** Speed at the moment of lock, in cells a frame: slow enough to read the last few glyphs pass. */
export const REEL_LOCK_SPEED = 0.22;
/** Frames a strip takes to reach top speed, and to slow from it into the lock. */
export const REEL_RAMP = 3;
export const REEL_BRAKE = 10;

const LATIN = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const CYRILLIC = "АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЩЭЮЯ";
const DIGITS = "0123456789";
const SYMBOLS = "#$%&*+=?@<>/\\{}[]";

const hasCyrillic = (text: string) => /[Ѐ-ӿ]/u.test(text);

/** Glyphs a strip passes through, in the target's script and case: Cyrillic letters for a Russian word. */
export const reelCharset = (kind: ReelCharset, target: string): string[] => {
  const letters = hasCyrillic(target) ? CYRILLIC : LATIN;
  const lower = target === target.toLocaleLowerCase() && target !== target.toLocaleUpperCase();
  const cased = lower ? letters.toLocaleLowerCase() : letters;
  const pool = kind === "letters" ? cased : kind === "digits" ? DIGITS : kind === "alnum" ? cased + DIGITS : SYMBOLS;
  return [...pool];
};

/** Lock frame of each glyph; spaces get null and do not take a turn. */
export const reelLockFrames = (
  glyphs: readonly string[],
  { startFrame, firstLock, lockStagger }: { startFrame: number; firstLock: number; lockStagger: number },
): (number | null)[] => {
  let turn = 0;
  return glyphs.map((glyph) =>
    glyph.trim() === "" ? null : Math.round(startFrame + firstLock + lockStagger * turn++),
  );
};

/** Distance a strip has travelled `t` frames after it starts, when it locks `span` frames after it starts. */
const travelled = (t: number, span: number): number => {
  const brake = Math.min(REEL_BRAKE, span * 0.6);
  const ramp = Math.min(REEL_RAMP, Math.max(0, span - brake));
  const cruiseEnd = span - brake;
  const v = REEL_TOP_SPEED;
  const tt = Math.min(Math.max(t, 0), span);
  let d = 0;
  // Ramp up.
  const r = Math.min(tt, ramp);
  d += ramp > 0 ? (v * r * r) / (2 * ramp) : 0;
  if (tt <= ramp) return d;
  // Cruise.
  const c = Math.min(tt, cruiseEnd) - ramp;
  if (c > 0) d += v * c;
  if (tt <= cruiseEnd) return d;
  // Brake: speed falls linearly from v to the lock speed.
  const b = tt - cruiseEnd;
  return d + v * b - ((v - REEL_LOCK_SPEED) * b * b) / (2 * brake);
};

/** Cells a strip runs from its start frame to its lock; the target sits at this index. */
export const reelLength = (startFrame: number, lockFrame: number): number =>
  Math.max(1, Math.ceil(travelled(lockFrame - startFrame, lockFrame - startFrame)));

/** Overshoot shape after the lock: out to 1 at a third of the way, back to 0 at the end. */
export const settleBump = (u: number): number => (u <= 0 || u >= 1 ? 0 : 6.75 * u * (1 - u) * (1 - u));

/**
 * Strip position at a frame, in cells: the index of the cell centred in the slot, fractional while it moves. At the lock
 * it is exactly `reelLength`; for `settle` frames after, `overshoot` (in cells) carries it past and back.
 */
export const reelPosition = (
  frame: number,
  startFrame: number,
  lockFrame: number,
  settle: number,
  overshoot: number,
): number => {
  const span = lockFrame - startFrame;
  const n = reelLength(startFrame, lockFrame);
  if (frame >= lockFrame) return n + overshoot * settleBump((frame - lockFrame) / Math.max(1, settle));
  return n - (travelled(span, span) - travelled(frame - startFrame, span));
};

/** Speed of the strip in cells a frame, for the motion blur: the distance to the next frame. */
export const reelSpeed = (
  frame: number,
  startFrame: number,
  lockFrame: number,
  settle: number,
  overshoot: number,
): number =>
  frame < startFrame
    ? 0
    : Math.abs(
        reelPosition(frame + 0.5, startFrame, lockFrame, settle, overshoot) -
          reelPosition(frame - 0.5, startFrame, lockFrame, settle, overshoot),
      );

/** Glyph in cell `k` of a slot's strip: the target at `length`, seeded glyphs elsewhere, never the target beside it. */
export const reelCell = (
  k: number,
  { target, length, charset, seed }: { target: string; length: number; charset: readonly string[]; seed: string },
): string => {
  if (k === length) return target;
  const pool = Math.abs(k - length) <= 1 ? charset.filter((c) => c !== target) : charset;
  const list = pool.length > 0 ? pool : charset;
  return list[Math.floor(random(`${seed}-${k}`) * list.length) % list.length]!;
};

/** `tick` per lock, never two within `minGap` frames, and `reveal` at the last lock. */
export const reelCues = (locks: readonly (number | null)[], minGap = 2): Cue[] => {
  const frames = locks.filter((f): f is number => f !== null).sort((a, b) => a - b);
  const ticks: Cue[] = [];
  let last = Number.NEGATIVE_INFINITY;
  for (const frame of frames) {
    if (frame - last < minGap) continue;
    ticks.push({ frame, kind: "land", sfx: "tick", weight: "support", label: "letter locks" });
    last = frame;
  }
  const end = frames.at(-1);
  return end === undefined
    ? ticks
    : [...ticks, { frame: end, kind: "reveal", sfx: "none", weight: "hero", label: "last letter locks" }];
};
