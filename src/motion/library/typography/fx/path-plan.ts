/**
 * Pure numbers of `type-path-flow`: the preset curves built in pixels inside a box (so glyphs are never stretched), a
 * custom path in a 1000-unit box scaled uniformly into it, and where the text sits along the path at a frame. No React.
 */
import { getBoundingBox, getLength, parsePath, scalePath, translatePath } from "@remotion/paths";
import { bezier } from "./cylinder-plan";

/** A glide that starts briskly and settles long, softer than ARRIVE so the text is seen travelling. */
export const glideEase = bezier(0.3, 0.8, 0.25, 1);

export const PATH_PRESETS = ["arc", "wave", "spiral", "s-curve"] as const;
export type PathPreset = (typeof PATH_PRESETS)[number];

export type Box = { x: number; y: number; w: number; h: number };

export type PathGeometry = {
  d: string;
  length: number;
  /** Largest font size the curve's shape allows (the gap between spiral turns, a wave's bends). */
  maxSize: number;
};

const f = (n: number) => Number(n.toFixed(2));

/** A smooth curve through points (Catmull-Rom as cubic Béziers). */
export const smoothThrough = (points: readonly [number, number][]): string => {
  if (points.length < 2) return "";
  let d = `M ${f(points[0]![0])} ${f(points[0]![1])}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[Math.min(points.length - 1, i + 2)]!;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C ${f(c1[0]!)} ${f(c1[1]!)} ${f(c2[0]!)} ${f(c2[1]!)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d;
};

/** A preset curve inside a box, in pixels. Reads left to right along its length. */
export const presetPath = (name: PathPreset, box: Box): Omit<PathGeometry, "length"> => {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  if (name === "arc") {
    // An arch over the middle: chord the box width, rise about a third of it.
    const chord = box.w;
    const rise = Math.min(chord * 0.2, box.h * 0.5);
    const r = (chord * chord) / 4 / (2 * rise) + rise / 2;
    const maxSize = Math.min(box.w, box.h) * 0.2;
    // The text sits above the curve, so the pair is centred by lowering the curve half a line.
    const base = cy + rise / 2 + maxSize * 0.35;
    return {
      d: `M ${f(box.x)} ${f(base)} A ${f(r)} ${f(r)} 0 0 1 ${f(box.x + box.w)} ${f(base)}`,
      maxSize,
    };
  }
  if (name === "wave") {
    const amp = Math.min(box.w * 0.09, box.h * 0.2);
    const periods = 1.25;
    const points: [number, number][] = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      points.push([box.x + t * box.w, cy - amp * Math.sin(t * periods * 2 * Math.PI)]);
    }
    return { d: smoothThrough(points), maxSize: Math.min(box.w, box.h) * 0.16 };
  }
  if (name === "spiral") {
    // Archimedean, from the outer left inward, clockwise on screen, 1.6 turns.
    const outer = Math.min(box.w, box.h) / 2;
    const inner = outer * 0.3;
    const turns = 1.6;
    const points: [number, number][] = [];
    const steps = 96;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const r = outer + (inner - outer) * t;
      const a = Math.PI + t * turns * 2 * Math.PI;
      points.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    return { d: smoothThrough(points), maxSize: ((outer - inner) / turns) * 0.62 };
  }
  // s-curve: an ogee from low left to high right with flat ends.
  const a = Math.min(box.h * 0.3, box.w * 0.22);
  return {
    d: `M ${f(box.x)} ${f(cy + a)} C ${f(box.x + box.w * 0.55)} ${f(cy + a)} ${f(box.x + box.w * 0.45)} ${f(cy - a)} ${f(box.x + box.w)} ${f(cy - a)}`,
    maxSize: Math.min(box.w, box.h) * 0.18,
  };
};

/** A custom path drawn in a 1000-unit box, scaled uniformly to fit `box` and centred in it. */
export const customPath = (d: string, box: Box): Omit<PathGeometry, "length"> => {
  const bb = getBoundingBox(d);
  const w = Math.max(1e-6, bb.x2 - bb.x1);
  const h = Math.max(1e-6, bb.y2 - bb.y1);
  const k = Math.min(box.w / w, box.h / h);
  const moved = translatePath(scalePath(translatePath(d, -bb.x1, -bb.y1), k, k), 0, 0);
  const out = translatePath(moved, box.x + (box.w - w * k) / 2, box.y + (box.h - h * k) / 2);
  return { d: out, maxSize: Math.min(box.w, box.h) * 0.16 };
};

const isPreset = (path: string): path is PathPreset => (PATH_PRESETS as readonly string[]).includes(path);

/** True for a preset name or an SVG path `d` that parses and has some length; a word like "arch" is not a path. */
export const isFlowPath = (path: string): boolean => {
  if (isPreset(path)) return true;
  try {
    return parsePath(path).length > 0 && getLength(path) > 0;
  } catch {
    return false;
  }
};

/** The curve for a `path` prop: a preset name or a custom `d`; an invalid path falls back to "arc". */
export const pathGeometry = (path: string, box: Box): PathGeometry => {
  const base = isPreset(path)
    ? presetPath(path, box)
    : isFlowPath(path)
      ? customPath(path, box)
      : presetPath("arc", box);
  return { ...base, length: getLength(base.d) };
};

export type FlowTiming = {
  startFrame: number;
  /** Rest mode: frames the text takes to flow in and stop. */
  flowFrames: number;
  holdFrames: number;
  mode: "rest" | "marquee";
  /** Marquee: path lengths a frame. */
  speed: number;
  /** Marquee: frames it runs. */
  marqueeFrames: number;
};

export const flowDuration = (t: FlowTiming): number =>
  t.startFrame + (t.mode === "rest" ? t.flowFrames + t.holdFrames : t.marqueeFrames);

/** Frame the text is readable: at rest, or (marquee) when it first covers the whole path. */
export const flowRevealFrame = (t: FlowTiming): number =>
  t.mode === "rest" ? t.startFrame + t.flowFrames : t.startFrame + Math.ceil(1 / Math.max(1e-4, t.speed));

/**
 * Rest mode: the text's start offset along the path in px. Begins wholly before the path's start (nothing shows) and
 * glides to `rest` on a long ease-out, landing exactly.
 */
export const restOffset = (frame: number, t: FlowTiming, textLength: number, rest: number): number => {
  const from = -textLength;
  if (frame <= t.startFrame) return from;
  const p = Math.min(1, (frame - t.startFrame) / Math.max(1, t.flowFrames));
  return from + (rest - from) * glideEase(p);
};

/**
 * Marquee: start offset of a phrase repeated `copies` times (each `period` px). It streams in from the path's start
 * and, once the repeats cover the path, wraps back by one period, which looks identical.
 */
export const marqueeOffset = (frame: number, t: FlowTiming, length: number, period: number, copies: number): number => {
  const travelled = Math.max(0, frame - t.startFrame) * t.speed * length;
  const offset = -copies * period + travelled;
  if (offset < 0) return offset;
  return (offset % period) - period;
};

/** Opacity of a glyph by its centre's place along the path: it fades in over `fade` px after the start. */
export const edgeOpacity = (s: number, length: number, fade: number, fadeEnd: boolean): number => {
  const smooth = (x: number) => {
    const c = Math.min(1, Math.max(0, x));
    return c * c * (3 - 2 * c);
  };
  const head = smooth(s / Math.max(1, fade));
  return fadeEnd ? head * smooth((length - s) / Math.max(1, fade)) : head;
};

/** Length of the drawn guide line: draws over the first 70% of the flow, ahead of the text. */
export const guideLength = (frame: number, t: FlowTiming, length: number): number => {
  const frames = t.mode === "rest" ? t.flowFrames * 0.7 : 1 / Math.max(1e-4, t.speed) / 2;
  return length * glideEase(Math.min(1, Math.max(0, (frame - t.startFrame) / Math.max(1, frames))));
};
