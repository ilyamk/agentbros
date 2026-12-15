/**
 * Pure numbers of `type-domino-topple` (docs/type-effects-plan.md, Group C). Letters stand as slabs that tip about
 * their bottom-right corner on the baseline. Two halves:
 *
 * - The schedule (push, contacts, landing, rebuild, reveal) depends only on the text and the timing props, so `cues`
 *   and the duration are known without fonts. Every slab follows the same accelerating fall, and the gap between two
 *   slabs is set from the slab height so the contact always happens at `contactDeg` (`wordDeg` across a space).
 * - The poses depend on the measured letter widths: each slab's angle is its own free fall or spring, capped by the
 *   angle at which it touches its neighbour, solved with a separating-axis test, so a slab never passes into the next.
 *
 * Units: lengths in em, angles in degrees (positive tips right, clockwise on screen), time in frames at 30 fps.
 */
import { spring } from "remotion";

export const DOMINO = {
  /** Angle at which a slab meets its neighbour inside a word. */
  contactDeg: 25,
  /** Angle at which the last letter of a word meets the first of the next: a wider gap reads as the space. */
  wordDeg: 44,
  /** Angular speed of the first push, degrees per frame. */
  pushSpeed: 2.6,
  /** Share of the striking slab's angular speed passed on at a contact. */
  transfer: 0.82,
  /** Fall acceleration: theta'' = gain * (sin(theta) + lean), radians per frame squared. */
  gain: 0.0105,
  lean: 0.32,
  /** The last slab's bounce when it lands flat, degrees, and its period in frames. */
  bounceDeg: 3.2,
  bouncePeriod: 3.4,
  /** Rebuild springs (damping about 14, small overshoot) and the frames between neighbours rising. */
  damping: 14,
  stiffness: 100,
  riseStagger: 3,
  /** Frames the old chain takes to fade on a swap. */
  swapFade: 7,
  /** At most one contact tick per this many frames. */
  tickSpacing: 2,
} as const;

const RAD = Math.PI / 180;
const SUBSTEPS = 16;

export type DominoTiming = {
  /** Slabs in reading order (spaces are not slabs). */
  count: number;
  /** Indexes of slabs that start a new word (a space before them). */
  wordStarts: readonly number[];
  pushFrame: number;
  /** Frames the fallen chain rests before it rebuilds. */
  restFrames: number;
  /** Slabs that rise in the rebuild when it differs from `count` (a swap to another word). */
  riseCount?: number;
};

export type DominoSchedule = {
  /** Frame (fractional) each slab starts to tip; slab 0 at the push, slab i+1 at slab i's contact. */
  starts: number[];
  /** Free-fall angle of each slab at every integer frame from 0 to `landFrame + 1`, capped at 90. */
  free: number[][];
  /** Contact angle between slab i and i+1 (the last entry is 90: it falls flat). */
  contactDeg: number[];
  /** Frame (fractional) the last slab lies flat. */
  land: number;
  /** Frame the rebuild starts. */
  rebuild: number;
  /** Frame slab i starts to rise (reverse order: the last letter first). */
  riseStarts: number[];
  /** Frame the word stands still again. */
  reveal: number;
};

/** Slab count and word starts of a text (graphemes; spaces separate words and are not slabs). */
export const dominoSlots = (glyphs: readonly string[]) => {
  const wordStarts: number[] = [];
  let count = 0;
  let space = false;
  for (const glyph of glyphs) {
    if (glyph.trim() === "") {
      space = count > 0;
      continue;
    }
    if (space) wordStarts.push(count);
    space = false;
    count += 1;
  }
  return { count, wordStarts };
};

const riseSpring = (frames: number) =>
  frames <= 0
    ? 0
    : spring({ frame: frames, fps: 30, config: { damping: DOMINO.damping, stiffness: DOMINO.stiffness, mass: 1 } });

/** Frames from a rise's start until the spring stays within 0.3 % of upright; from then the slab is exactly upright. */
export const riseSettleFrames = (): number => {
  let last = 0;
  for (let f = 0; f < 120; f++) if (Math.abs(1 - riseSpring(f)) > 0.003) last = f + 1;
  return last;
};

const SETTLE = riseSettleFrames();

/**
 * The fall and rebuild schedule. Each slab accelerates from its start (theta'' = gain * (sin(theta) + lean)) with the
 * speed it was struck with; when it reaches its contact angle the next slab starts with `transfer` of that speed.
 */
export const dominoSchedule = (timing: DominoTiming): DominoSchedule => {
  const count = Math.max(1, timing.count);
  const contactDeg = Array.from({ length: count }, (_, i) =>
    i === count - 1 ? 90 : timing.wordStarts.includes(i + 1) ? DOMINO.wordDeg : DOMINO.contactDeg,
  );
  const starts: number[] = new Array<number>(count).fill(Number.POSITIVE_INFINITY);
  starts[0] = timing.pushFrame;
  const theta = new Array<number>(count).fill(0);
  const omega = new Array<number>(count).fill(0);
  omega[0] = DOMINO.pushSpeed * RAD;
  const active = new Array<boolean>(count).fill(false);
  const free: number[][] = Array.from({ length: count }, () => []);
  const dt = 1 / SUBSTEPS;
  let land = Number.POSITIVE_INFINITY;
  const limit = timing.pushFrame + 60 + count * 30;
  for (let step = 0; step <= limit * SUBSTEPS; step++) {
    const t = step * dt;
    if (step % SUBSTEPS === 0) for (let i = 0; i < count; i++) free[i].push(theta[i] / RAD);
    if (Number.isFinite(land) && t > land + 1) break;
    for (let i = 0; i < count; i++) {
      if (!active[i] && t >= starts[i]) active[i] = true;
      if (!active[i] || theta[i] >= Math.PI / 2) continue;
      omega[i] += DOMINO.gain * (Math.sin(theta[i]) + DOMINO.lean) * dt;
      const before = theta[i];
      theta[i] = Math.min(Math.PI / 2, theta[i] + omega[i] * dt);
      const contact = contactDeg[i] * RAD;
      if (i < count - 1 && before < contact && theta[i] >= contact) {
        // Fractional time of the contact, so the chain does not quantise to the substep.
        const share = (contact - before) / Math.max(theta[i] - before, 1e-9);
        starts[i + 1] = t + share * dt;
        omega[i + 1] = omega[i] * DOMINO.transfer;
      }
      if (i === count - 1 && theta[i] >= Math.PI / 2 && !Number.isFinite(land)) {
        const share = (Math.PI / 2 - before) / Math.max(theta[i] - before, 1e-9);
        land = t + share * dt;
      }
    }
  }
  const rebuild = Math.ceil(land) + timing.restFrames;
  const risers = Math.max(1, timing.riseCount ?? count);
  const riseStarts = Array.from({ length: risers }, (_, i) => rebuild + (risers - 1 - i) * DOMINO.riseStagger);
  const reveal = riseStarts[0] + SETTLE;
  return { starts, free, contactDeg, land, rebuild, riseStarts, reveal };
};

/** Frames of the contact ticks: the push and every contact, at most one per `tickSpacing` frames. */
export const dominoTicks = (schedule: DominoSchedule): number[] => {
  const ticks: number[] = [];
  for (const start of schedule.starts) {
    if (!Number.isFinite(start)) continue;
    const frame = Math.round(start);
    if (ticks.length === 0 || frame - ticks[ticks.length - 1] >= DOMINO.tickSpacing) ticks.push(frame);
  }
  return ticks;
};

// ---------------------------------------------------------------- geometry

export type Vec = { x: number; y: number };

export type DominoGeometry = {
  /** Width of each slab (its letter's advance), em. */
  widths: number[];
  /** Slab height (cap height), em. */
  height: number;
  /** Right edge of each slab on the baseline, em from the first slab's left edge. */
  rights: number[];
};

/** Gap after slab i: the height times the sine of its contact angle, so the corner meets the next face there. */
export const dominoGeometry = (widths: readonly number[], height: number, contactDeg: readonly number[]): DominoGeometry => {
  const rights: number[] = [];
  let x = 0;
  widths.forEach((w, i) => {
    if (i > 0) x += height * Math.sin(contactDeg[i - 1] * RAD);
    x += w;
    rights.push(x);
  });
  return { widths: [...widths], height, rights };
};

/** Corners of slab i at an angle (y up). Positive angles pivot on the bottom-right corner, negative on the bottom-left. */
export const slabCorners = (geometry: DominoGeometry, i: number, angle: number): Vec[] => {
  const w = geometry.widths[i];
  const h = geometry.height;
  const right = geometry.rights[i];
  const pivot = angle >= 0 ? { x: right, y: 0 } : { x: right - w, y: 0 };
  const local = angle >= 0 ? [{ x: 0, y: 0 }, { x: -w, y: 0 }, { x: -w, y: h }, { x: 0, y: h }] : [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }];
  const c = Math.cos(angle * RAD);
  const s = Math.sin(angle * RAD);
  return local.map((p) => ({ x: pivot.x + p.x * c + p.y * s, y: pivot.y - p.x * s + p.y * c }));
};

/** Penetration depth of two convex polygons along their least-overlapping axis; <= 0 when they do not overlap. */
export const overlapDepth = (a: readonly Vec[], b: readonly Vec[]): number => {
  let least = Number.POSITIVE_INFINITY;
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      const q = poly[(i + 1) % poly.length];
      const length = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const axis = { x: -(q.y - p.y) / length, y: (q.x - p.x) / length };
      const project = (pts: readonly Vec[]) => {
        let min = Number.POSITIVE_INFINITY;
        let max = Number.NEGATIVE_INFINITY;
        for (const v of pts) {
          const d = v.x * axis.x + v.y * axis.y;
          min = Math.min(min, d);
          max = Math.max(max, d);
        }
        return { min, max };
      };
      const ra = project(a);
      const rb = project(b);
      least = Math.min(least, Math.min(ra.max, rb.max) - Math.max(ra.min, rb.min));
      if (least <= 0) return least;
    }
  }
  return least;
};

/**
 * Largest angle (0..90) slab i can reach before it touches slab i+1 standing at `next`: a coarse scan, then bisection.
 * 90 when it never touches (it lies flat on the ground).
 */
export const contactAngle = (geometry: DominoGeometry, i: number, next: number): number => {
  if (i >= geometry.widths.length - 1) return 90;
  const other = slabCorners(geometry, i + 1, next);
  const hits = (angle: number) => overlapDepth(slabCorners(geometry, i, angle), other) > 1e-6;
  if (hits(0)) return 0;
  let lo = 0;
  let hi = -1;
  for (let a = 2; a <= 90; a += 2) {
    if (hits(a)) {
      hi = a;
      break;
    }
    lo = a;
  }
  if (hi < 0) return 90;
  for (let k = 0; k < 14; k++) {
    const mid = (lo + hi) / 2;
    if (hits(mid)) hi = mid;
    else lo = mid;
  }
  return lo;
};

/** Resting angles of a fallen chain: the last lies flat, each other leans on the next. */
export const restAngles = (geometry: DominoGeometry): number[] => {
  const n = geometry.widths.length;
  const rest = new Array<number>(n).fill(90);
  for (let i = n - 2; i >= 0; i--) rest[i] = contactAngle(geometry, i, rest[i + 1]);
  return rest;
};

/** Each slab's wanted angle, capped from the last backwards so no slab passes into the next. */
const resolve = (geometry: DominoGeometry, wanted: readonly number[]): number[] => {
  const n = wanted.length;
  const out = [...wanted];
  for (let i = n - 2; i >= 0; i--) {
    if (out[i] <= 0) continue;
    out[i] = Math.min(out[i], contactAngle(geometry, i, out[i + 1]));
  }
  return out;
};

const freeAt = (schedule: DominoSchedule, i: number, frame: number) => {
  const row = schedule.free[i];
  if (frame < 0) return 0;
  return row[Math.min(frame, row.length - 1)] ?? 0;
};

/** The last slab's small bounce after it lands flat. */
const bounce = (sinceLand: number) =>
  sinceLand <= 0
    ? 0
    : DOMINO.bounceDeg * Math.exp(-sinceLand / 3.2) * Math.abs(Math.sin((Math.PI * sinceLand) / DOMINO.bouncePeriod));

/** Angles of the falling chain at a frame, up to the rebuild. */
export const fallAngles = (schedule: DominoSchedule, geometry: DominoGeometry, frame: number): number[] => {
  const n = geometry.widths.length;
  const wanted = Array.from({ length: n }, (_, i) => Math.min(90, freeAt(schedule, i, frame)));
  if (frame > schedule.land) wanted[n - 1] = 90 - bounce(frame - schedule.land);
  return resolve(geometry, wanted);
};

/** Angles while rising: each slab springs from its rest angle to upright, still never passing into its neighbour. */
export const riseAngles = (
  schedule: DominoSchedule,
  geometry: DominoGeometry,
  rest: readonly number[],
  frame: number,
): number[] => {
  const wanted = rest.map((angle, i) => {
    const local = frame - schedule.riseStarts[i];
    return local >= SETTLE ? 0 : angle * (1 - riseSpring(local));
  });
  return resolve(geometry, wanted).map((a) => (Math.abs(a) < 0.02 ? 0 : a));
};
