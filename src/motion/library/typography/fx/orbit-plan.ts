/**
 * Pure numbers of `type-orbit-rings`: a circle of glyphs in 3D (radius, tilt, yaw, roll) projected with perspective, so
 * the far side sits behind the globe, smaller and dimmer; ring entry timing; and the cue frames. No React.
 */
import { arriveEase } from "./cylinder-plan";

export type RingPose = {
  /** Radius in px. */
  radius: number;
  /** Tilt about the screen's horizontal axis, degrees: 90 would show the ring edge-on as a line, 0 face-on. */
  tilt: number;
  /** Turn about the vertical axis, degrees. */
  yaw: number;
  /** Roll in the screen plane, degrees: slants the ellipse. */
  roll: number;
};

export type Projected = {
  x: number;
  y: number;
  /** Depth: positive toward the viewer, negative behind the globe's centre plane. */
  z: number;
  /** Perspective scale (1 at the centre plane). */
  scale: number;
};

const rad = (deg: number) => (deg * Math.PI) / 180;

/**
 * A point on a ring at angle `phi` (radians), in screen space relative to the globe's centre. The ring starts in the
 * horizontal plane (phi = 90° nearest the viewer); `tilt` 0 shows it edge-on and 90 face-on, a small tilt drops the
 * near side below the centre; then it is yawed and rolled and projected with a camera `camera` px away.
 */
export const ringPoint = (phi: number, pose: RingPose, camera: number): Projected => {
  // Horizontal circle: x right, y down, z toward the viewer.
  let x = pose.radius * Math.cos(phi);
  let y = 0;
  let z = pose.radius * Math.sin(phi);
  // Tilt about the x axis: the near side drops, the far side rises (looking down on the ring).
  const t = rad(pose.tilt);
  [y, z] = [y * Math.cos(t) + z * Math.sin(t), -y * Math.sin(t) + z * Math.cos(t)];
  // Yaw about the y axis.
  const w = rad(pose.yaw);
  [x, z] = [x * Math.cos(w) + z * Math.sin(w), -x * Math.sin(w) + z * Math.cos(w)];
  // Roll in the screen plane.
  const r = rad(pose.roll);
  [x, y] = [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
  const scale = camera / Math.max(1, camera - z);
  return { x: x * scale, y: y * scale, z, scale };
};

/** On-screen angle of the ring's tangent at `phi`, in degrees, folded into (-90, 90] so glyphs never turn upside down. */
export const tangentAngle = (phi: number, pose: RingPose, camera: number): number => {
  const e = 1e-3;
  const a = ringPoint(phi - e, pose, camera);
  const b = ringPoint(phi + e, pose, camera);
  // Glyphs read along decreasing phi on the near side (left to right), so the reading direction is a - b.
  let deg = (Math.atan2(a.y - b.y, a.x - b.x) * 180) / Math.PI;
  while (deg > 90) deg -= 180;
  while (deg <= -90) deg += 180;
  return deg;
};

/**
 * How square-on the ring faces the viewer at `phi`: projected arc length per radian over the radius times the
 * perspective scale, 1 where the ring runs across the screen and toward 0 at the ellipse's ends. Glyphs are narrowed by
 * it so they keep their spacing as the ring turns away.
 */
export const tangentStretch = (phi: number, pose: RingPose, camera: number): number => {
  const e = 1e-3;
  const a = ringPoint(phi - e, pose, camera);
  const b = ringPoint(phi + e, pose, camera);
  const mid = ringPoint(phi, pose, camera);
  const len = Math.hypot(a.x - b.x, a.y - b.y) / (2 * e);
  return Math.min(1, len / Math.max(1e-6, pose.radius * mid.scale));
};

/** Opacity of a glyph by depth: full at the nearest point, `floor` at the farthest. */
export const depthOpacity = (z: number, radius: number, floor: number): number => {
  const t = (z / Math.max(1, radius) + 1) / 2;
  return floor + (1 - floor) * Math.min(1, Math.max(0, t));
};

/**
 * Angles (radians) of each glyph's centre round the ring: the phrase is repeated `copies` times and the slack is
 * spread evenly over the advances, so the seam is invisible. Order runs by decreasing angle so the near side reads
 * left to right.
 */
export const glyphAngles = (
  advances: readonly number[],
  circumference: number,
): { angles: number[]; spread: number } => {
  const total = advances.reduce((a, b) => a + b, 0);
  const spread = total > 0 ? circumference / total : 1;
  const angles: number[] = [];
  let s = 0;
  for (const a of advances) {
    const centre = s + (a * spread) / 2;
    angles.push(-(centre / circumference) * 2 * Math.PI);
    s += a * spread;
  }
  return { angles, spread };
};

/** How many times a phrase (with separator) of `unit` px goes round a ring of `circumference` px. At least one. */
export const ringCopies = (unit: number, circumference: number): number =>
  Math.max(1, Math.floor(circumference / Math.max(1, unit)));

export type OrbitTiming = {
  startFrame: number;
  rings: number;
  /** Frames the globe takes to come in before the first ring. */
  globeLead: number;
  /** Frames each ring's entry takes, and the stagger between rings. */
  ringFrames: number;
  stagger: number;
  holdFrames: number;
};

export const ringStart = (t: OrbitTiming, ring: number): number => t.startFrame + t.globeLead + ring * t.stagger;

/** Entry of a ring: scale 0.4 to 1 and opacity 0 to 1 over `ringFrames`. */
export const ringEntry = (frame: number, t: OrbitTiming, ring: number): { scale: number; opacity: number } => {
  const p = Math.min(1, Math.max(0, (frame - ringStart(t, ring)) / Math.max(1, t.ringFrames)));
  const e = arriveEase(p);
  return { scale: 0.4 + 0.6 * e, opacity: Math.min(1, p * 1.6) };
};

/** Frame the last ring is fully in (`reveal`). */
export const orbitRevealFrame = (t: OrbitTiming): number => ringStart(t, t.rings - 1) + t.ringFrames;

export const orbitDuration = (t: OrbitTiming): number => orbitRevealFrame(t) + t.holdFrames;

/** Frames the block ends still on (the thumbnail). */
export const ORBIT_STILL = 20;

/**
 * Spin phase of a ring in radians: turns at `speed` (turns a second at 30 fps) and, over `brake` frames before the
 * last `ORBIT_STILL` frames, slows linearly to a stop so the end holds still. `brake` 0 never stops.
 */
export const spinPhase = (frame: number, t: OrbitTiming, speed: number, brake: number): number => {
  const omega = (speed * 2 * Math.PI) / 30;
  const f = frame - t.startFrame;
  if (brake <= 0) return omega * f;
  const stopAt = orbitDuration(t) - ORBIT_STILL - t.startFrame;
  const b = stopAt - brake;
  if (f <= b) return omega * f;
  const into = Math.min(f - b, brake);
  return omega * (b + into - (into * into) / (2 * brake));
};
