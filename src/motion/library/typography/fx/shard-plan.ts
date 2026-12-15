/**
 * Pure numbers of `type-shard-assemble` (docs/type-effects-plan.md, Group C): a seeded fan cut of each glyph box into
 * 4–7 triangles, their scattered start poses, the landing curve with its small overshoot and the shatter flight. No
 * React here, so tests/type-fx-physical.test.ts can import it.
 */
import { random } from "remotion";

export type Point = { x: number; y: number };

/** One shard of a glyph: a triangle in unit coordinates of the glyph's padded box (0..1 on both axes). */
export type Shard = {
  points: [Point, Point, Point];
  centroid: Point;
  /** Start pose: offset in em, rotations in degrees, delay in frames before it flies. */
  dx: number;
  dy: number;
  rotZ: number;
  rotX: number;
  rotY: number;
  delay: number;
  /** Shatter: seeded speed factor and spin. */
  burst: number;
  spin: number;
  tumble: number;
};

export type GlyphCut = {
  /** The interior point every cut runs from. */
  core: Point;
  /** Boundary points in perimeter order (corners included); the cut lines run from `core` to the edge points. */
  rim: Point[];
  shards: Shard[];
};

export const SHARD_LIMITS = {
  /** Scatter radius of a shard's start, in em. */
  scatterEm: 1.8,
  /** Largest start rotation in the picture plane, degrees. */
  spinDeg: 70,
  /** Largest start tilt about x and y, degrees. */
  tiltDeg: 38,
  /** Frames a glyph takes from first shard leaving to last shard landing. */
  flyFrames: 18,
  /** Frames between neighbouring glyphs. */
  glyphStagger: 2,
  /** Largest per-shard delay inside a glyph. */
  shardDelay: 4,
  /** Overshoot past the rest pose, as a share of the travel. */
  overshoot: 0.015,
  /** Frames the seam glint lasts after a glyph lands. */
  glintFrames: 8,
  /** Frames the shatter takes to fade. */
  shatterFrames: 20,
} as const;

const area2 = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);

/** Shoelace area of a polygon (absolute). */
export const polygonArea = (points: readonly Point[]): number => {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
};

/** Position along the unit-box perimeter (0..4, clockwise from the top-left corner) to a point. */
const perimeterPoint = (s: number): Point => {
  const t = ((s % 4) + 4) % 4;
  if (t < 1) return { x: t, y: 0 };
  if (t < 2) return { x: 1, y: t - 1 };
  if (t < 3) return { x: 3 - t, y: 1 };
  return { x: 0, y: 4 - t };
};

/**
 * The seeded cut of one glyph box: an interior core point, the four corners plus 0–3 edge points, and one triangle per
 * neighbouring pair of boundary points. The triangles tile the box exactly (their areas sum to 1) and never overlap,
 * since the box is convex and the core lies inside it.
 */
export const cutGlyph = (seed: string): GlyphCut => {
  const r = (key: string) => random(`${seed}-${key}`);
  const core = { x: 0.36 + r("cx") * 0.28, y: 0.38 + r("cy") * 0.24 };
  const extra = Math.floor(r("count") * 4); // 0..3 edge points: 4..7 shards
  const positions = [0, 1, 2, 3];
  const offset = r("offset") * 4;
  for (let i = 0; i < extra; i++) {
    // Spread the edge points over the perimeter and keep them off the corners, so no shard is a sliver.
    const s = (offset + (i + 0.5 + (r(`edge-${i}`) - 0.5) * 0.5) * (4 / extra)) % 4;
    const side = Math.floor(s);
    positions.push(side + Math.min(0.8, Math.max(0.2, s - side)));
  }
  const rim = positions.sort((a, b) => a - b).map(perimeterPoint);
  const shards: Shard[] = rim.map((a, i) => {
    const b = rim[(i + 1) % rim.length];
    const points: [Point, Point, Point] = [core, a, b];
    const centroid = { x: (core.x + a.x + b.x) / 3, y: (core.y + a.y + b.y) / 3 };
    const k = (key: string) => r(`${key}-${i}`);
    // Start out along the shard's own direction from the core, so pieces read as flying in from where they broke.
    const away = Math.atan2(centroid.y - core.y, centroid.x - core.x) + (k("dir") - 0.5) * 1.6;
    const reach = SHARD_LIMITS.scatterEm * (0.45 + 0.55 * k("reach"));
    return {
      points,
      centroid,
      dx: Math.cos(away) * reach,
      dy: Math.sin(away) * reach,
      rotZ: (k("rz") * 2 - 1) * SHARD_LIMITS.spinDeg,
      rotX: (k("rx") * 2 - 1) * SHARD_LIMITS.tiltDeg,
      rotY: (k("ry") * 2 - 1) * SHARD_LIMITS.tiltDeg,
      delay: Math.round(k("delay") * SHARD_LIMITS.shardDelay),
      burst: 0.75 + k("burst") * 0.5,
      spin: (k("spin") * 2 - 1) * 16,
      tumble: (k("tumble") * 2 - 1) * 22,
    };
  });
  return { core, rim, shards };
};

/** Signed area check used by tests: every shard is a proper counter-clockwise or clockwise triangle. */
export const shardArea = (shard: Shard) => Math.abs(area2(...shard.points)) / 2;

/**
 * Landing curve: 0 at t=0, rises fast, passes 1 by `overshoot` near t=0.72 and settles to exactly 1 at t=1, where it
 * is clamped, so a landed shard sits at the identity transform on its landing frame.
 */
export const landCurve = (t: number, overshoot: number = SHARD_LIMITS.overshoot): number => {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const peak = 0.72;
  if (t < peak) {
    const u = t / peak;
    return (1 + overshoot) * (1 - (1 - u) ** 3);
  }
  const u = (t - peak) / (1 - peak);
  return 1 + overshoot * (1 - u * u * (3 - 2 * u));
};

export type ShardPose = { x: number; y: number; rotZ: number; rotX: number; rotY: number; opacity: number };

/** Frames a single shard flies: the glyph's window minus the largest shard delay. */
export const shardFlyFrames = () => SHARD_LIMITS.flyFrames - SHARD_LIMITS.shardDelay;

/** Pose of a shard `local` frames after its glyph starts assembling. */
export const assemblePose = (shard: Shard, local: number): ShardPose => {
  const fly = shardFlyFrames();
  const t = (local - shard.delay) / fly;
  const e = landCurve(t);
  const left = 1 - e;
  const opacity = t <= 0 ? 0 : Math.min(1, 0.18 + (t / 0.5) * 0.82);
  return {
    x: shard.dx * left,
    y: shard.dy * left,
    rotZ: shard.rotZ * left,
    rotX: shard.rotX * left,
    rotY: shard.rotY * left,
    opacity,
  };
};

/** Frame (relative to the block) a glyph starts assembling and the frame it has landed. */
export const glyphWindow = (startFrame: number, order: number) => {
  const start = startFrame + order * SHARD_LIMITS.glyphStagger;
  return { start, land: start + SHARD_LIMITS.flyFrames };
};

/** Frame the last glyph lands, for `count` glyphs. */
export const lastLandFrame = (startFrame: number, count: number) =>
  glyphWindow(startFrame, Math.max(count - 1, 0)).land;

/**
 * Pose of a shard `local` frames after the shatter. `from` is the shard's centre relative to the impact point in em:
 * shards near the impact leave first and fastest, fly outward, spin and fall under quadratic gravity, fading out.
 */
export const shatterPose = (shard: Shard, from: Point, local: number): ShardPose => {
  const distance = Math.hypot(from.x, from.y);
  const lag = Math.min(4, distance * 1.4);
  const t = Math.max(0, local - lag);
  if (t <= 0) return { x: 0, y: 0, rotZ: 0, rotX: 0, rotY: 0, opacity: 1 };
  const direction = distance > 1e-6 ? { x: from.x / distance, y: from.y / distance } : { x: 0, y: -1 };
  const speed = (0.11 + 0.16 / (1 + distance)) * shard.burst;
  const gravity = 0.011;
  const opacity = Math.max(0, 1 - (t / SHARD_LIMITS.shatterFrames) ** 1.6);
  return {
    x: direction.x * speed * t,
    y: direction.y * speed * t - 0.05 * t + 0.5 * gravity * t * t,
    rotZ: shard.spin * t,
    rotX: shard.tumble * t,
    rotY: shard.tumble * 0.7 * t,
    opacity,
  };
};

/** Frames from the shatter until every shard has faded. */
export const shatterSpan = () => SHARD_LIMITS.shatterFrames + 4;

/** Seeded impact point of the shatter, as shares of the text block (x, y in 0..1). */
export const impactPoint = (seed: string): Point => ({
  x: 0.3 + random(`${seed}-impact-x`) * 0.4,
  y: 0.35 + random(`${seed}-impact-y`) * 0.3,
});
