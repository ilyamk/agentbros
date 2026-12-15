import { Easing, random } from "remotion";
import type { Cue } from "../../types";

/**
 * Pure numbers of `type-condense` (docs/type-effects-plan.md, group A): which glyph condenses when, how far along its
 * own window it is, the plume after the word lands and the evaporating exit. No React, so tests import it directly.
 */

export const CONDENSE_ORDERS = ["left", "right", "centre-out", "edges-in", "seeded"] as const;
export type CondenseOrder = (typeof CONDENSE_ORDERS)[number];

/** Settle with no overshoot (the library's ARRIVE curve), and the lift of the exit (EXIT). */
const ARRIVE = Easing.bezier(0.16, 1, 0.3, 1);
const EXIT = Easing.bezier(0.6, 0, 0.9, 0.35);
/** How the haze clears inside a glyph's window: slow start, gentle landing. */
const CLEAR = Easing.bezier(0.45, 0, 0.25, 1);

const isBlank = (glyph: string) => glyph.trim() === "";

/**
 * Slot of every glyph, line by line: the glyph condenses `slot * stagger` frames after the first. Spaces get -1 and
 * never animate. Symmetric glyphs share a slot in `centre-out` and `edges-in`, so every line works from its own centre
 * (or edges) at once; `seeded` is a fixed shuffle of the reading order.
 */
export const condenseSlots = (
  lines: readonly (readonly string[])[],
  order: CondenseOrder,
  seed: string,
): number[][] => {
  const keys: { line: number; col: number; key: number }[] = [];
  let reading = 0;
  lines.forEach((glyphs, line) => {
    const centre = (glyphs.length - 1) / 2;
    glyphs.forEach((glyph, col) => {
      if (isBlank(glyph)) return;
      const distance = Math.abs(col - centre);
      const key =
        order === "left"
          ? reading
          : order === "right"
            ? -reading
            : order === "centre-out"
              ? distance
              : order === "edges-in"
                ? -distance
                : random(`${seed}-condense-${reading}`);
      keys.push({ line, col, key });
      reading++;
    });
  });
  const distinct = [...new Set(keys.map((k) => k.key))].sort((a, b) => a - b);
  const rank = new Map(distinct.map((key, index) => [key, index]));
  const slots = lines.map((glyphs) => glyphs.map(() => -1));
  for (const k of keys) slots[k.line]![k.col] = rank.get(k.key)!;
  return slots;
};

export type CondenseTiming = {
  startFrame: number;
  /** Frames between neighbouring slots. */
  stagger: number;
  /** Frames one glyph takes from haze to ink. */
  glyphFrames: number;
  /** Frames the plume over the finished word takes to fade. */
  plumeFrames: number;
  holdFrames: number;
  exit: "none" | "evaporate";
};

export type CondenseFrames = {
  slotCount: number;
  /** Frame the last glyph settles: the word is readable. */
  reveal: number;
  /** Frame the plume has gone and the still end state begins. */
  still: number;
  /** Frame the evaporating exit starts; equals `end` without an exit. */
  exitAt: number;
  /** Duration of the block in frames. */
  end: number;
};

export const condenseFrames = (slotCount: number, t: CondenseTiming): CondenseFrames => {
  const span = Math.max(slotCount - 1, 0) * t.stagger;
  const reveal = Math.round(t.startFrame + span + t.glyphFrames);
  const still = reveal + t.plumeFrames;
  const exitAt = still + t.holdFrames;
  const end = t.exit === "evaporate" ? Math.round(exitAt + span + t.glyphFrames + 6) : exitAt;
  return { slotCount, reveal, still, exitAt, end };
};

export type GlyphHaze = {
  /** 0 fully haze, 1 fully ink. */
  ink: number;
  /** 0..1 haze amount that drives warp, blur, stretch and tint; 0 means draw the glyph plain. */
  haze: number;
  /** Vertical offset in em: positive below its place (rising in), negative above it (lifting off). */
  rise: number;
  opacity: number;
};

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1);

/** State of one glyph at a frame. Before its window it is invisible haze; after it, plain ink until the exit. */
export const glyphHaze = (frame: number, slot: number, t: CondenseTiming, frames: CondenseFrames): GlyphHaze => {
  const start = t.startFrame + slot * t.stagger;
  const raw = clamp01((frame - start) / t.glyphFrames);
  if (t.exit === "evaporate" && frame >= frames.exitAt) {
    const out = clamp01((frame - (frames.exitAt + slot * t.stagger)) / t.glyphFrames);
    const lift = EXIT(out);
    return { ink: 1 - lift, haze: lift, rise: -0.7 * lift, opacity: 1 - clamp01((out - 0.15) / 0.85) };
  }
  if (raw <= 0) return { ink: 0, haze: 1, rise: 0.6, opacity: 0 };
  if (raw >= 1) return { ink: 1, haze: 0, rise: 0, opacity: 1 };
  const settle = ARRIVE(raw);
  // The vapour clears more slowly than the glyph rises: it stays soft through most of the window and turns to ink late.
  const ink = CLEAR(raw);
  // The smear arrives quickly at a third of full strength, then the rest of the opacity comes with the ink.
  const opacity = Math.min(1, 0.34 * clamp01(raw / 0.25) + 0.66 * ink ** 0.8);
  return { ink, haze: 1 - ink, rise: 0.6 * (1 - settle), opacity };
};

/**
 * Strength (0..1) and rise (0..1) of the faint plume over the word: it grows as glyphs settle, then thins out over
 * `plumeFrames` after the reveal. Zero from `still` on, so the end state is clean.
 */
export const plumeAt = (frame: number, settledShare: number, t: CondenseTiming, frames: CondenseFrames) => {
  if (frame >= frames.still || frame < t.startFrame) return { strength: 0, rise: 0 };
  if (frame < frames.reveal) return { strength: 0.6 * settledShare, rise: 0.25 * settledShare };
  const p = clamp01((frame - frames.reveal) / Math.max(t.plumeFrames, 1));
  return { strength: 0.6 * (1 - p) ** 1.5, rise: 0.25 + 0.75 * p };
};

export const condenseCues = (frames: CondenseFrames, t: CondenseTiming): Cue[] => [
  { frame: t.startFrame, kind: "peak", sfx: "whoosh", weight: "support", label: "haze drifts in" },
  { frame: frames.reveal, kind: "reveal", sfx: "none", weight: "hero", label: "last glyph settles" },
  ...(t.exit === "evaporate"
    ? [{ frame: frames.exitAt, kind: "exit" as const, sfx: "whoosh" as const, weight: "support" as const }]
    : []),
];
