/**
 * Pure numbers of `type-silk-banner`: the cloth's amplitude through entry, gust and calm, the wave phase (which runs
 * faster in the gust and brakes as the cloth calms), the displacement of each column of cloth, and the shade its slope
 * gives. No React; noise from `@remotion/noise`. Tested in tests/type-fx-solid.test.ts.
 */
import { noise2D } from "@remotion/noise";
import { stateEase } from "./cylinder-plan";

export type SilkTiming = {
  startFrame: number;
  /** Frame the gust starts. */
  gustFrame: number;
  /** Settle to flat for the final hold. */
  calm: boolean;
  /** Frame the cloth starts calming. */
  calmStart: number;
  /** Frames it takes to settle flat. */
  calmFrames: number;
  /** Frames the end holds (at least 20; still when `calm`). */
  endHold: number;
};

/** Frames the gust takes to peak; it then decays over `GUST_DECAY`. */
export const GUST_RISE = 5;
export const GUST_DECAY = 15;
/** Frames the cloth takes to unfurl from left to right. */
export const SILK_UNFURL = 18;
/** Wave phase per frame at base speed, radians. */
const PHASE_RATE = 0.16;

/**
 * Frame the calm really starts: `calmStart`, but never before the cloth has finished unfurling, so a late `startFrame`
 * still shows the unfurl and the ripple before it settles.
 */
export const silkCalmStart = (t: SilkTiming): number => Math.max(t.calmStart, t.startFrame + SILK_UNFURL);

export const silkDuration = (t: SilkTiming): number => silkCalmStart(t) + t.calmFrames + Math.max(20, t.endHold);

/** Frame the cloth is flat and still (only with `calm`). */
export const silkStillFrame = (t: SilkTiming): number => silkCalmStart(t) + t.calmFrames;

/** Gust envelope 0 → 1 → 0: rises over 5 frames, decays to exactly 0 fifteen frames later (20 in all). */
export const gustEnvelope = (frame: number, t: SilkTiming): number => {
  const l = frame - t.gustFrame;
  if (l <= 0) return 0;
  if (l < GUST_RISE) return Math.sin((Math.PI / 2) * (l / GUST_RISE));
  const d = (l - GUST_RISE) / GUST_DECAY;
  return d >= 1 ? 0 : (1 - d) ** 2;
};

/** Calm factor 1 → 0 on the STATE ease from `silkCalmStart`; always 1 without `calm`. */
export const calmFactor = (frame: number, t: SilkTiming): number =>
  t.calm ? 1 - stateEase(Math.min(1, Math.max(0, (frame - silkCalmStart(t)) / Math.max(1, t.calmFrames)))) : 1;

/** Amplitude multiplier of the wave: doubled at the gust's peak, exactly 0 once calm. */
export const silkAmplitude = (frame: number, t: SilkTiming): number =>
  (1 + gustEnvelope(frame, t)) * calmFactor(frame, t);

/**
 * Wave phase at a frame: the sum of per-frame steps from the start, each faster in the gust and slower as the cloth
 * calms, so the wave speeds up and brakes without jumps. A pure function of the frame.
 */
export const silkPhase = (frame: number, t: SilkTiming): number => {
  let phase = 0;
  const last = Math.floor(frame);
  for (let f = t.startFrame; f < last; f++) phase += PHASE_RATE * (1 + 0.8 * gustEnvelope(f, t)) * calmFactor(f, t);
  const frac = frame - last;
  if (frac > 0 && last >= t.startFrame)
    phase += frac * PHASE_RATE * (1 + 0.8 * gustEnvelope(last, t)) * calmFactor(last, t);
  return phase;
};

/**
 * Displacement of the cloth at `s` (0 left edge, 1 right edge), in units of the base amplitude: a travelling sine plus
 * slow noise, held a little more at the left edge as if pinned there.
 */
export const silkWave = (s: number, phase: number, waves: number, seed: string): number => {
  const pin = 0.45 + 0.55 * s;
  const sine = Math.sin(2 * Math.PI * waves * s - phase);
  const drift = noise2D(seed, s * 1.6 - phase * 0.12, phase * 0.05);
  return pin * (0.72 * sine + 0.42 * drift);
};

/** Shade of a column from its slope (dy/dx): positive lightens (a rising fold), negative darkens; within ±0.12. */
export const silkShade = (slope: number): number => Math.max(-1, Math.min(1, -slope * 2.4)) * 0.12;

/** Unfurl share 0 → 1 of the column at `s`. */
export const silkUnfurl = (frame: number, s: number, t: SilkTiming): number =>
  Math.min(1, Math.max(0, (frame - t.startFrame - s * (SILK_UNFURL - 8)) / 8));
