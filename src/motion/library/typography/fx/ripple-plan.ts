/**
 * Pure numbers of `type-glyph-ripple` (docs/type-effects-plan.md, Group F): the seeded drop points, the rings each drop
 * sends out, a cell's ripple strength at a frame, the glyph it shows on the density ramp and the frame the field is
 * calm. No React; tested in tests/type-fx-breakup.test.ts.
 */
import { random } from "remotion";

export const RIPPLE = {
  /** Ring speed in cells per frame. */
  speed: 0.6,
  /** Half-width of a ring's crest, in cells. */
  crest: 1.3,
  /** Frames between the rings of one drop. */
  ringGap: 7,
  /** Strength of each ring of a drop. */
  ringStrength: [1, 0.62, 0.36, 0.2],
  /** Below this strength a field cell shows its dot. */
  threshold: 0.12,
  /** Below this strength a text cell keeps its letter (only brightened and lifted), so words stay readable. */
  textThreshold: 0.4,
  /** Lift of a cell at full strength, in em. */
  liftEm: 0.2,
  /** Cells over which a ring fades to a quarter of its strength. */
  reach: 9,
  /** Density ramp from light to heavy. */
  ramp: ".:-=+*#%@",
} as const;

export type Drop = { frame: number; x: number; y: number };

/**
 * Drop points in grid cells: seeded inside the text block `[c0, c1] × [r0, r1]`, the first near its middle and each
 * later one at least a third of the block away from the one before, so rings cross rather than repeat.
 */
export const dropPoints = (
  frames: readonly number[],
  seed: string,
  block: { c0: number; c1: number; r0: number; r1: number },
): Drop[] => {
  const w = block.c1 - block.c0;
  const h = block.r1 - block.r0;
  const drops: Drop[] = [];
  [...frames].sort((a, b) => a - b).forEach((frame, i) => {
    let x = block.c0 + w * (0.3 + 0.4 * random(`${seed}-dx-${i}`));
    let y = block.r0 + h * (0.25 + 0.5 * random(`${seed}-dy-${i}`));
    const prev = drops.at(-1);
    if (prev) {
      for (let k = 0; k < 6 && Math.hypot(x - prev.x, (y - prev.y) * 2) < w / 3; k++) {
        x = block.c0 + w * random(`${seed}-dx-${i}-${k}`);
        y = block.r0 + h * random(`${seed}-dy-${i}-${k}`);
      }
    }
    drops.push({ frame, x, y });
  });
  return drops;
};

/** Distance from a drop to a cell in cells, rows scaled by the cell's aspect (`rowScale` = pitchY / pitchX). */
export const cellDistance = (drop: Drop, col: number, row: number, rowScale: number): number =>
  Math.hypot(col - drop.x, (row - drop.y) * rowScale);

/** How far a ring of strength 1 keeps its strength: it fades to a quarter by `reach` cells. */
const fade = (radius: number, reach: number) => Math.exp((-radius / Math.max(reach, 1)) * 1.4);

/** Strength (0..1) of the ripple at a cell and frame: the strongest crest passing over it from any ring of any drop. */
export const cellStrength = (
  drops: readonly Drop[],
  col: number,
  row: number,
  frame: number,
  rings: number,
  rowScale: number,
  reach: number,
): number => {
  let best = 0;
  for (const drop of drops) {
    const d = cellDistance(drop, col, row, rowScale);
    for (let k = 0; k < rings; k++) {
      const age = frame - drop.frame - k * RIPPLE.ringGap;
      if (age < 0) break;
      const radius = age * RIPPLE.speed;
      const across = Math.abs(d - radius) / RIPPLE.crest;
      if (across >= 1) continue;
      const shape = 0.5 + 0.5 * Math.cos(across * Math.PI);
      best = Math.max(best, (RIPPLE.ringStrength[k] ?? 0.15) * fade(radius, reach) * shape);
    }
  }
  return best;
};

/** Frame the first ring of the first drop reaches a cell: before it, a text cell is still blank. */
export const arrivalFrame = (drops: readonly Drop[], col: number, row: number, rowScale: number): number => {
  const first = drops[0];
  if (!first) return 0;
  return first.frame + Math.floor(cellDistance(first, col, row, rowScale) / RIPPLE.speed);
};

/** The glyph a cell shows: its own below the threshold, else a step on the density ramp by strength. */
export const rampGlyph = (strength: number, own: string, threshold: number = RIPPLE.threshold): string => {
  if (strength < threshold) return own;
  const t = (strength - threshold) / (1 - threshold);
  return RIPPLE.ramp[Math.min(RIPPLE.ramp.length - 1, Math.floor(t * RIPPLE.ramp.length))]!;
};

/**
 * First frame from which every cell within `farthest` cells of every drop is below the threshold: each ring is either
 * past the farthest cell or too faded to show.
 */
export const calmFrame = (drops: readonly Drop[], rings: number, farthest: number, reach: number): number => {
  let calm = 0;
  for (const drop of drops) {
    for (let k = 0; k < rings; k++) {
      const strength = RIPPLE.ringStrength[k] ?? 0.15;
      // Radius beyond which this ring is below the threshold everywhere.
      const faded = strength <= RIPPLE.threshold ? 0 : (Math.log(strength / RIPPLE.threshold) * Math.max(reach, 1)) / 1.4;
      const radius = Math.min(farthest + RIPPLE.crest, faded + RIPPLE.crest);
      calm = Math.max(calm, drop.frame + k * RIPPLE.ringGap + Math.ceil(radius / RIPPLE.speed) + 1);
    }
  }
  return calm;
};

/**
 * Strength that drives a cell's lift, tint and field brightness: zero below the field threshold and rising from there
 * to 1, so once `calmFrame` has passed every cell is exactly at rest and the final hold is still.
 */
export const rippleEffect = (strength: number): number =>
  strength <= RIPPLE.threshold ? 0 : Math.min(1, (strength - RIPPLE.threshold) / (1 - RIPPLE.threshold));
