/**
 * Pure numbers of `type-wave-lines`: the travelling swell that lifts each glyph, the focus band that sharpens rows near
 * it, the horizontal drift that brakes to a stop, and the settle that calms everything onto the hero row. No React.
 */

export type WaveTiming = {
  startFrame: number;
  /** Frames the swell runs at full height before settling. */
  swellFrames: number;
  /** Frames the settle takes (swell to zero, focus to the hero row, drift to a stop). */
  settleFrames: number;
  /** Frames the settled hero row holds still. */
  holdFrames: number;
  /** false: the swell never settles and the block ends after `swellFrames`. */
  settle: boolean;
};

export const waveDuration = (t: WaveTiming): number =>
  t.startFrame + t.swellFrames + (t.settle ? t.settleFrames + t.holdFrames : 0);

/** Frame the settle starts. */
export const settleStart = (t: WaveTiming): number => t.startFrame + t.swellFrames;

/** Frame the hero row is settled and readable (`reveal`). */
export const settleEnd = (t: WaveTiming): number => settleStart(t) + t.settleFrames;

const smooth = (x: number): number => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};

/** Settle progress 0 (full swell) to 1 (still), eased; always 0 when `settle` is false. */
export const settleProgress = (frame: number, t: WaveTiming): number =>
  t.settle ? smooth((frame - settleStart(t)) / Math.max(1, t.settleFrames)) : 0;

/** Swell amplitude multiplier at a frame: rises in over the first 12 frames, falls to exactly 0 on settle. */
export const swellEnvelope = (frame: number, t: WaveTiming): number => {
  const rise = smooth((frame - t.startFrame) / 12);
  return rise * (1 - settleProgress(frame, t));
};

export type Swell = {
  /** Amplitude in em. */
  amplitude: number;
  /** Wavelength in em. */
  wavelength: number;
  /** Phase speed, in wavelengths per second at 30 fps. */
  speed: number;
  /** Phase difference from one row to the next, in radians. */
  rowPhase: number;
};

/**
 * Time a pure clock that brakes: runs at one unit a frame until the settle starts, then slows linearly to a stop over
 * the settle; never moves after. The swell phase and the drift both run on it, so both come to rest exactly.
 */
export const brakingClock = (frame: number, t: WaveTiming): number => {
  const elapsed = frame - t.startFrame;
  if (!t.settle) return elapsed;
  const s = t.swellFrames;
  const d = Math.max(1, t.settleFrames);
  if (elapsed <= s) return elapsed;
  const into = Math.min(elapsed - s, d);
  return s + into - (into * into) / (2 * d);
};

/** Final reading of the braking clock, once settled. */
export const brakingClockEnd = (t: WaveTiming): number =>
  t.settle ? t.swellFrames + Math.max(1, t.settleFrames) / 2 : Number.POSITIVE_INFINITY;

/**
 * Vertical lift of a glyph in em (positive is down): a sine travelling along the row by the glyph's own x (in em), so
 * letters ride the wave, with each row's phase shifted.
 */
export const glyphLift = (xEm: number, row: number, clock: number, envelope: number, swell: Swell): number => {
  if (envelope === 0) return 0;
  const k = (2 * Math.PI) / swell.wavelength;
  const omega = (2 * Math.PI * swell.speed) / 30;
  return swell.amplitude * envelope * Math.sin(k * xEm - omega * clock + row * swell.rowPhase);
};

/** Slope of the swell at a glyph (d lift / d x), for a slight tilt of the letter along the wave. */
export const glyphSlope = (xEm: number, row: number, clock: number, envelope: number, swell: Swell): number => {
  if (envelope === 0) return 0;
  const k = (2 * Math.PI) / swell.wavelength;
  const omega = (2 * Math.PI * swell.speed) / 30;
  return swell.amplitude * envelope * k * Math.cos(k * xEm - omega * clock + row * swell.rowPhase);
};

/**
 * Centre of the focus band in rows (fractional): wanders slowly over the rows while swelling, then glides to the hero
 * row during the settle.
 */
export const focusRow = (frame: number, t: WaveTiming, rows: number, heroRow: number): number => {
  const elapsed = Math.max(0, frame - t.startFrame);
  const middle = (rows - 1) / 2;
  const wander = middle + (rows - 1) * 0.32 * Math.sin(elapsed / 26 + 0.6);
  const p = settleProgress(frame, t);
  return wander + (heroRow - wander) * p;
};

/** Focus band half-width in rows: wide while swelling, narrows onto one row as it settles. */
export const focusWidth = (frame: number, t: WaveTiming): number => 1.6 - 1.0 * settleProgress(frame, t);

/** How a row looks by its distance from the focus band: blur in px and opacity. Exactly sharp inside the band. */
export const rowFocus = (
  row: number,
  focus: number,
  width: number,
  maxBlur: number,
  floor: number,
): { blur: number; opacity: number } => {
  const d = Math.max(0, Math.abs(row - focus) - width * 0.5) / Math.max(0.2, width);
  const f = Math.min(1, d);
  const blur = maxBlur * f;
  return { blur: blur < 0.2 ? 0 : blur, opacity: 1 - (1 - floor) * f };
};

/** Horizontal drift of a row in em at a clock reading: rows slide at their own speeds, alternate directions. */
export const rowSpeed = (row: number, base: number): number =>
  (row % 2 === 0 ? 1 : -1) * base * (0.75 + 0.5 * ((row * 0.618) % 1));

/** Entry opacity of a row: rows fade in one after another, a frame apart. */
export const rowEntry = (frame: number, t: WaveTiming, row: number): number =>
  smooth((frame - t.startFrame - row) / 14);

export type HeroBand = { height: number; pitch: number; safeTop: number; safeBottom: number; half: number };

/**
 * The hero row's offset from the middle row, clamped so the whole row (`pitch` tall, rows centred on `height / 2`) lies
 * inside the safe band `[safeTop, safeBottom]` and within the `half` rows drawn either side of the middle. Falls back
 * to the middle row when no offset fits.
 */
export const heroRowOffset = (requested: number, { height, pitch, safeTop, safeBottom, half }: HeroBand): number => {
  const lo = Math.max(-half, Math.ceil((safeTop - height / 2) / pitch + 0.5 - 1e-9));
  const hi = Math.min(half, Math.floor((safeBottom - height / 2) / pitch - 0.5 + 1e-9));
  if (lo > hi) return 0;
  return Math.min(hi, Math.max(lo, Math.round(requested)));
};
