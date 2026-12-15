/**
 * Pure numbers of `type-elastic-stretch` (docs/type-effects-plan.md, Group F): the pull curve, the damped elastic
 * release, the frame the wobble is under 1 % and each letter's stretch and place along the word. No React; tested in
 * tests/type-fx-breakup.test.ts.
 */
import { Easing } from "remotion";

export const ELASTIC = {
  /** Largest stretch of the grabbed letter along the pull. */
  maxScale: 1.6,
  /** How much a fully stretched letter thins across the pull. */
  thin: 0.14,
  /** Total extra gap the fully pulled line opens between its letters, as a share of its rest width. */
  gapShare: 0.2,
  /** Period of one wobble after the release, frames. */
  period: 9,
  /** Decay rate of the wobble per frame; 0.24 leaves about a third after each half swing. */
  decay: 0.24,
  /** The wobble counts as still under this share of the pull. */
  still: 0.01,
  /** Shape of the fall-off from the grabbed end (1 linear; higher keeps the anchored end stiffer). */
  falloff: 1.25,
  /** Stretch never drops below this when the word compresses past rest. */
  minScale: 0.78,
} as const;

/** The pull: slow to start, gathering, easing into full tension at `pullFrames`. */
export const pullCurve = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : Easing.bezier(0.45, 0, 0.3, 1)(t));

/** Damped elastic release: 1 at the release, crossing rest, compressing past it once clearly, then dying away. */
export const releaseCurve = (t: number): number =>
  t <= 0 ? 1 : Math.exp(-ELASTIC.decay * t) * Math.cos((2 * Math.PI * t) / ELASTIC.period);

/** Frames after the release until the wobble's envelope is under `ELASTIC.still`. */
export const settleFrames = (): number => Math.ceil(Math.log(1 / ELASTIC.still) / ELASTIC.decay);

export type ElasticSchedule = { grab: number; release: number; land: number };

export const elasticSchedule = (startFrame: number, pullFrames: number): ElasticSchedule => {
  const release = startFrame + pullFrames;
  return { grab: startFrame, release, land: release + settleFrames() };
};

/** Tension at a frame: 0 at rest, 1 at full pull, negative when compressed past rest; exactly 0 from the land on. */
export const tensionAt = (frame: number, s: ElasticSchedule): number => {
  if (frame <= s.grab || frame >= s.land) return 0;
  if (frame <= s.release) return pullCurve((frame - s.grab) / (s.release - s.grab));
  return releaseCurve(frame - s.release);
};

export type LetterStretch = { offset: number; scaleAlong: number; scaleAcross: number };

/**
 * Stretch of every letter along a line of `widths` (em) at `tension`. The anchored end is index 0; each letter's
 * weight rises toward the grabbed end, it widens by up to `maxScale` and the gaps open (a fixed share of the line in all), so later letters are
 * pushed along by the sum of the stretch before them. `offset` is the shift of the letter's leading edge, in em.
 */
export const stretchLine = (widths: readonly number[], tension: number, maxScale: number = ELASTIC.maxScale): LetterStretch[] => {
  const total = widths.reduce((sum, w) => sum + w, 0) || 1;
  let rest = 0;
  const weights = widths.map((w) => {
    const u = (rest + w / 2) / total;
    rest += w;
    return u ** ELASTIC.falloff;
  });
  const weightSum = weights.reduce((sum, k) => sum + k, 0) || 1;
  let pushed = 0;
  return widths.map((w, i) => {
    const weight = weights[i]!;
    const scaleAlong = Math.max(ELASTIC.minScale, 1 + (maxScale - 1) * tension * weight);
    const scaleAcross = 1 - ELASTIC.thin * tension * weight;
    const letter = { offset: pushed, scaleAlong, scaleAcross };
    pushed += w * (scaleAlong - 1) + ((ELASTIC.gapShare * total * weight) / weightSum) * tension;
    return letter;
  });
};

/** How far the grabbed end travels at full pull, in em, for a line of `widths`. */
export const fullReach = (widths: readonly number[], maxScale: number = ELASTIC.maxScale): number => {
  const letters = stretchLine(widths, 1, maxScale);
  const last = letters.at(-1);
  return last ? last.offset + (widths.at(-1) ?? 0) * (last.scaleAlong - 1) : 0;
};
