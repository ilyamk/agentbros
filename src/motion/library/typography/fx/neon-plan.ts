import { random } from "remotion";
import type { Cue } from "../../types";

/**
 * Pure numbers of `type-neon-ignite` (docs/type-effects-plan.md, group A): every letter's seeded strike-on schedule
 * (two to four short flickers, then lit), the tick cues collapsed to one per three frames, and the one stutter. No React.
 */

export type NeonTiming = {
  startFrame: number;
  /** Frames from the first strike to the last letter lit; letters start across its first 60 %. */
  igniteFrames: number;
  holdFrames: number;
  seed: string;
  stutter: boolean;
};

export type NeonFlicker = { from: number; to: number; level: number };
export type NeonLetter = {
  /** Frame of the first flicker. */
  start: number;
  /** Half-open on-intervals before the letter holds. */
  flickers: NeonFlicker[];
  /** Frame from which the letter stays lit. */
  litFrom: number;
};

export type NeonPlan = {
  letters: NeonLetter[];
  /** All letters lit. */
  reveal: number;
  /** A lit letter drops out for two frames once, before the reveal; null when off or no room. */
  stutter: { letter: number; from: number; to: number } | null;
  end: number;
};

const START_SHARE = 0.6;
const MIN_WINDOW = 10;
const MAX_WINDOW = 18;

export const neonPlan = (count: number, t: NeonTiming): NeonPlan => {
  const order = Array.from({ length: count }, (_, i) => i).sort(
    (a, b) => random(`${t.seed}-neon-order-${a}`) - random(`${t.seed}-neon-order-${b}`),
  );
  const spread = Math.max(0, t.igniteFrames * START_SHARE);
  const letters: NeonLetter[] = Array.from({ length: count }, () => ({ start: 0, flickers: [], litFrom: 0 }));
  order.forEach((letter, rank) => {
    const start = Math.round(t.startFrame + (count > 1 ? (rank / (count - 1)) * spread : 0));
    const room = Math.max(MIN_WINDOW, Math.min(MAX_WINDOW, t.startFrame + t.igniteFrames - start));
    const window = Math.round(MIN_WINDOW + random(`${t.seed}-neon-win-${letter}`) * (room - MIN_WINDOW));
    const flickerCount = 2 + Math.floor(random(`${t.seed}-neon-n-${letter}`) * 3);
    const flickers: NeonFlicker[] = [];
    let at = start;
    for (let k = 0; k < flickerCount; k++) {
      if (k >= 2 && at + 2 > start + window) break;
      const on = 1 + Math.floor(random(`${t.seed}-neon-on-${letter}-${k}`) * 3);
      const off = 1 + Math.floor(random(`${t.seed}-neon-off-${letter}-${k}`) * 3);
      // Later flickers catch more fully, as a tube warming up does.
      const level = 0.45 + 0.4 * random(`${t.seed}-neon-lv-${letter}-${k}`) + (0.15 * k) / flickerCount;
      flickers.push({ from: at, to: at + on, level: Math.min(1, level) });
      at += on + off;
    }
    letters[letter] = { start, flickers, litFrom: Math.max(at, start + window) };
  });
  const reveal = count > 0 ? Math.max(...letters.map((l) => l.litFrom)) : t.startFrame;
  let stutter: NeonPlan["stutter"] = null;
  if (t.stutter && count > 1) {
    const early = letters
      .map((l, i) => ({ i, litFrom: l.litFrom }))
      .filter((l) => l.litFrom + 4 <= reveal - 3)
      .sort((a, b) => a.litFrom - b.litFrom || a.i - b.i);
    if (early.length > 0) {
      const pick = early[Math.floor(random(`${t.seed}-neon-stutter`) * early.length)]!;
      const lo = pick.litFrom + 4;
      const hi = reveal - 3;
      const from = Math.round(lo + random(`${t.seed}-neon-stutter-at`) * (hi - lo));
      stutter = { letter: pick.i, from, to: from + 2 };
    }
  }
  return { letters, reveal, stutter, end: reveal + t.holdFrames };
};

/** Brightness of one letter at a frame: 0 unlit glass, up to 1 lit. */
export const neonLevel = (plan: NeonPlan, index: number, frame: number): number => {
  const letter = plan.letters[index];
  if (!letter) return 0;
  if (plan.stutter && plan.stutter.letter === index && frame >= plan.stutter.from && frame < plan.stutter.to)
    return 0.08;
  if (frame >= letter.litFrom) return 1;
  const flicker = letter.flickers.find((f) => frame >= f.from && frame < f.to);
  return flicker ? flicker.level : 0;
};

/** Each letter's first flicker, collapsed so that no two ticks fall within three frames. */
export const neonTicks = (plan: NeonPlan): number[] => {
  const firsts = plan.letters.map((l) => l.start).sort((a, b) => a - b);
  const ticks: number[] = [];
  for (const f of firsts) if (ticks.length === 0 || f - ticks.at(-1)! >= 3) ticks.push(f);
  return ticks;
};

/** The ±4 % hum on the glow: full while lighting, fading out so the last 20 frames hold still. */
export const humDepth = (plan: NeonPlan, frame: number): number => {
  const stillFrom = plan.end - 20;
  const fadeFrom = Math.min(plan.reveal + 12, stillFrom);
  if (frame <= fadeFrom) return 1;
  if (frame >= stillFrom) return 0;
  return 1 - (frame - fadeFrom) / Math.max(stillFrom - fadeFrom, 1);
};

export const neonCues = (plan: NeonPlan): Cue[] => [
  ...neonTicks(plan).map((frame) => ({
    frame,
    kind: "hit" as const,
    sfx: "tick" as const,
    weight: "support" as const,
    label: "letter strikes",
  })),
  { frame: plan.reveal, kind: "reveal", sfx: "none", weight: "hero", label: "all letters lit" },
];
