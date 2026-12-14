/**
 * Pure numbers of `type-ribbon-band`: the braking clock that brings the band to a still rest, how far the band has
 * drawn in from the left, and the band's geometry slice by slice (centre line, twist about its own length, arc length
 * for the printed strip). No React; tested in tests/type-fx-solid.test.ts.
 */
import { arriveEase } from "./cylinder-plan";

export type RibbonTiming = {
  startFrame: number;
  /** Frames the band runs at full speed. */
  runFrames: number;
  /** Frames it brakes to a stop. */
  brakeFrames: number;
  /** Frames it holds still at the end (at least 20). */
  endHold: number;
};

/** Frames the band takes to draw in from the left. */
export const RIBBON_DRAW = 18;

export const ribbonDuration = (t: RibbonTiming): number =>
  t.startFrame + t.runFrames + t.brakeFrames + Math.max(20, t.endHold);

/** Frame the band is still. */
export const ribbonStillFrame = (t: RibbonTiming): number => t.startFrame + t.runFrames + t.brakeFrames;

/**
 * Clock in frames relative to the rest pose: negative while the band moves, rising at one per frame through the run,
 * slowing linearly to a stop over the brake, and exactly 0 from then on. Every motion is a rate times this clock, so
 * the band comes to rest in its designed pose.
 */
export const ribbonClock = (frame: number, t: RibbonTiming): number => {
  const d = Math.max(1, t.brakeFrames);
  const end = t.runFrames + d / 2;
  const e = Math.max(0, frame - t.startFrame);
  if (e <= t.runFrames) return e - end;
  const into = Math.min(e - t.runFrames, d);
  return t.runFrames + into - (into * into) / (2 * d) - end;
};

/** How far the band has drawn in, as a share of its length, slightly past 1 so the soft edge clears. */
export const ribbonDrawn = (frame: number, t: RibbonTiming): number =>
  arriveEase(Math.min(1, Math.max(0, (frame - t.startFrame) / RIBBON_DRAW))) * 1.1;

export type RibbonShape = "s" | "helix";

export type RibbonParams = {
  shape: RibbonShape;
  /** Band length in px. */
  length: number;
  /** Slices across the length. */
  slices: number;
  /** Swing of the centre line, px. */
  amplitude: number;
  /** Half-turns of twist across the length. */
  halfTurns: number;
  /** Twist drift: the band rocks about its length by up to `twistSwing` radians, `twistRate` radians of phase a frame. */
  twistRate: number;
  twistSwing: number;
  /** Radians of wave travel per clock frame (S shape). */
  waveRate: number;
  /** Phase offset of the whole band, radians (a second band differs by it). */
  phase: number;
};

export type RibbonGeometry = {
  /** Centre-line y at each slice edge (slices + 1 values), px. */
  edgeY: number[];
  /** Twist at each slice centre, radians: cos > 0 shows the front. */
  twist: number[];
  /** Twist at each slice edge (slices + 1 values), radians, for the band's outline. */
  edgeTwist: number[];
  /** Arc length at each slice's left edge, px. */
  arc: number[];
  /** Arc length of each slice, px. */
  span: number[];
  /** Slice width along x, px. */
  width: number;
};

export const ribbonGeometry = (p: RibbonParams, clock: number): RibbonGeometry => {
  const n = p.slices;
  const width = p.length / n;
  const drift = p.twistSwing * Math.sin(p.twistRate * clock);
  const twistAt = (s: number) => Math.PI * p.halfTurns * (s - 0.5) + drift + p.phase;
  const yAt = (s: number) =>
    p.shape === "helix"
      ? p.amplitude * Math.sin(twistAt(s))
      : -p.amplitude * Math.cos(2 * Math.PI * (s - 0.5) + p.waveRate * clock + p.phase);
  const edgeY = Array.from({ length: n + 1 }, (_, i) => yAt(i / n));
  const twist = Array.from({ length: n }, (_, i) => twistAt((i + 0.5) / n));
  const edgeTwist = Array.from({ length: n + 1 }, (_, i) => twistAt(i / n));
  const arc: number[] = [];
  const span: number[] = [];
  let run = 0;
  for (let i = 0; i < n; i++) {
    arc.push(run);
    const ds = Math.hypot(width, edgeY[i + 1]! - edgeY[i]!);
    span.push(ds);
    run += ds;
  }
  return { edgeY, twist, edgeTwist, arc, span, width };
};

/** Positive modulo. */
export const wrap = (value: number, unit: number): number => ((value % unit) + unit) % unit;
