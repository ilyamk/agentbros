/**
 * Pure numbers of `type-scatter-return` (docs/type-effects-plan.md, Group F): each letter's seeded burst away from an
 * impulse point, the drag that slows it, the spring that brings it home and the frame everything is back. No React;
 * tested in tests/type-fx-breakup.test.ts.
 */
import { measureSpring, random, spring } from "remotion";

export type Point = { x: number; y: number };
export type ScatterMode = "burst" | "breath";

export const SCATTER = {
  /** Largest flight of a letter, in em. */
  reachEm: 2.5,
  /** Distance from the point (em) at which the flight has halved. */
  falloffEm: 2.4,
  /** Shortest flight, as a share of the reach, so far letters still move. */
  floor: 0.35,
  /** Expansion of the whole word about the point, as a share of each letter's offset from it. */
  expand: 0.55,
  /** Largest per-letter delay of the return, frames. */
  delayMax: 4,
  /** Frames the residual of the spring must be under before a letter counts as home. */
  fps: 30,
} as const;

/** Motion constants of each mode. */
export const SCATTER_MODES = {
  burst: { outFrames: 9, tau: 3, spinDeg: 220, lift: 0.28, damping: 12, stiffness: 110, mass: 0.9 },
  breath: { outFrames: 16, tau: 7, spinDeg: 8, lift: 0.04, damping: 20, stiffness: 70, mass: 1 },
} as const;

export type ScatterGlyph = { dx: number; dy: number; spin: number; scale: number; delay: number };

/** Seeded point of the burst, as shares (0..1) of the text block. */
export const burstPoint = (seed: string): Point => ({
  x: 0.3 + random(`${seed}-px`) * 0.4,
  y: 0.35 + random(`${seed}-py`) * 0.3,
});

/**
 * Flight of one letter whose centre lies at `centre` (em, relative to the block centre). In `burst` it flies away from
 * `origin` (em, same frame), farther the nearer it is; in `breath` every letter drifts outward from the block centre
 * in proportion to its offset (`halfWidth` em), a little.
 */
export const scatterGlyph = (
  seed: string,
  index: number,
  centre: Point,
  origin: Point,
  halfWidth: number,
  mode: ScatterMode,
): ScatterGlyph => {
  const r = (key: string) => random(`${seed}-${index}-${key}`);
  const delay = Math.round(r("delay") * SCATTER.delayMax);
  if (mode === "breath") {
    const share = centre.x / Math.max(halfWidth, 0.01);
    return {
      dx: share * 0.42 + (r("bx") - 0.5) * 0.08,
      dy: (r("by") - 0.5) * 0.22,
      spin: (r("spin") - 0.5) * 2 * SCATTER_MODES.breath.spinDeg,
      scale: 1 + (r("scale") - 0.5) * 0.06,
      delay,
    };
  }
  const vx = centre.x - origin.x;
  const vy = centre.y - origin.y;
  const distance = Math.hypot(vx, vy);
  // A letter on the point itself flies up and to a seeded side.
  // Lines are wide and short, so a flight leans away from the line's own axis: the direction is taken with the
  // vertical offset weighted up, and the seeded jitter below fans neighbours apart.
  const base = distance > 0.05 ? Math.atan2(vy * 2.5 + (r("up") - 0.5) * 1.2, vx) : -Math.PI / 2 + (r("side") - 0.5) * 1.2;
  const angle = base + (r("dir") - 0.5) * 1.8;
  const falloff = 1 / (1 + (distance / SCATTER.falloffEm) ** 2);
  const reach = SCATTER.reachEm * (SCATTER.floor + (1 - SCATTER.floor) * falloff) * (0.85 + 0.15 * r("reach"));
  const side = Math.cos(angle) >= 0 ? 1 : -1;
  return {
    // Plus a gentle expansion of the whole word about the point, so letters that the impulse sends farther do not
    // overtake their outer neighbours and pile up.
    dx: Math.cos(angle) * reach + vx * SCATTER.expand,
    dy: Math.sin(angle) * reach + vy * SCATTER.expand - SCATTER_MODES.burst.lift * falloff,
    spin: side * (0.35 + 0.65 * r("spin")) * SCATTER_MODES.burst.spinDeg * (0.4 + 0.6 * falloff),
    scale: 1 + 0.3 * falloff,
    delay,
  };
};

/** Frames the spring of a mode takes to settle within 0.2 % of its travel. */
export const returnFrames = (mode: ScatterMode): number => {
  const m = SCATTER_MODES[mode];
  return measureSpring({
    fps: SCATTER.fps,
    threshold: 0.002,
    config: { damping: m.damping, stiffness: m.stiffness, mass: m.mass },
  });
};

/** Frame (relative to the block) the last letter is home and every pose is exactly the rest pose. */
export const scatterLandFrame = (burstFrame: number, mode: ScatterMode): number =>
  burstFrame + SCATTER_MODES[mode].outFrames + SCATTER.delayMax + returnFrames(mode);

export type ScatterPose = { x: number; y: number; rot: number; scale: number };

const REST: ScatterPose = { x: 0, y: 0, rot: 0, scale: 1 };

/**
 * Pose of a letter `local` frames after the burst: out under drag (`1 - e^(-t/tau)`, so it starts fast and slows), then
 * a spring home that overshoots a little in `burst`. From the land frame on it is exactly the rest pose.
 */
export const scatterPose = (g: ScatterGlyph, local: number, mode: ScatterMode): ScatterPose => {
  const m = SCATTER_MODES[mode];
  if (local <= 0) return REST;
  if (local >= m.outFrames + SCATTER.delayMax + returnFrames(mode)) return REST;
  const turn = m.outFrames + g.delay;
  const out = (t: number) => 1 - Math.exp(-t / m.tau);
  const share =
    local <= turn
      ? out(local)
      : out(turn) *
        (1 -
          spring({
            frame: local - turn,
            fps: SCATTER.fps,
            config: { damping: m.damping, stiffness: m.stiffness, mass: m.mass },
          }));
  return { x: g.dx * share, y: g.dy * share, rot: g.spin * share, scale: 1 + (g.scale - 1) * share };
};
