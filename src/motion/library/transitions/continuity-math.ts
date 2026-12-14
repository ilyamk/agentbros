export const clampUnit = (value: number): number => Math.max(0, Math.min(1, value));

/** Clamped cubic easing with zero speed at both ends. */
export const smoothStep = (value: number): number => {
  const t = clampUnit(value);
  return t * t * (3 - 2 * t);
};

export const lerp = (from: number, to: number, progress: number): number => from + (to - from) * progress;

/** Track a value and its slope through a key. Slopes are per frame. */
export const hermite = (
  from: number,
  to: number,
  inVelocity: number,
  outVelocity: number,
  frames: number,
  t: number,
) => {
  const u = 1 - t;
  return {
    value: lerp(from, to, smoothStep(t)) + t * u * frames * (u * inVelocity - t * outVelocity),
    velocity: ((to - from) * 6 * t * u) / frames + u * (1 - 3 * t) * inVelocity + t * (3 * t - 2) * outVelocity,
  };
};

/** Area covered by an aperture centred anywhere on a rectangular stage. */
export const farthestCorner = (x: number, y: number, width: number, height: number): number =>
  Math.hypot(Math.max(x, width - x), Math.max(y, height - y));

/** The smallest centred zoom that fills a translated frame. */
export const coverTranslation = (x: number, y: number, width: number, height: number): number =>
  1 + 2 * Math.max(Math.abs(x) / width, Math.abs(y) / height);

/** Vertical contact line from a passing foreground blade. Positive travel reveals the screen from left to right. */
export const wipeEdge = (progress: number, bevel: number): number => lerp(-bevel, 1 + bevel, smoothStep(progress));

/** A single momentum envelope spans both scenes so the two sides sample the same camera track. */
export const motionMatchPose = (progress: number, distance: number, heading: number, width: number, height: number) => {
  const t = clampUnit(progress);
  const peak = 0.6 ** 3 * 0.4 ** 2;
  const offset = (t ** 3 * (1 - t) ** 2 * distance) / peak;
  const velocity = (t ** 2 * (1 - t) * (3 - 5 * t) * distance) / peak;
  const angle = (heading * Math.PI) / 180;
  const x = offset * Math.cos(angle);
  const y = offset * Math.sin(angle);
  return { x, y, scale: coverTranslation(x, y, width, height), velocity };
};
