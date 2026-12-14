import { Easing } from "remotion";
import type { Cue } from "../../types";

/**
 * Pure numbers of `type-light-sweep` (docs/type-effects-plan.md, group A): `*word*` marks, token layout, where the
 * light is at a frame, the trail it leaves and the frames of the block. Positions are pixels inside the text box. No React.
 */

export const SWEEP_PATHS = ["left-right", "diagonal", "follow-words"] as const;
export type SweepPath = (typeof SWEEP_PATHS)[number];
export type SweepTrail = "keep" | "fade";

export type SweepToken = { text: string; marked: boolean; space: boolean };

/** Splits a line into words and spaces; `*...*` marks a word or a run of words and is removed from the text. */
export const parseMarked = (line: string): SweepToken[] => {
  const tokens: SweepToken[] = [];
  let marked = false;
  for (const ch of line) {
    if (ch === "*") {
      marked = !marked;
      continue;
    }
    const space = ch.trim() === "";
    const last = tokens.at(-1);
    if (last && last.space === space && last.marked === marked) last.text += ch;
    else tokens.push({ text: ch, marked, space });
  }
  return tokens;
};

export type TokenBox = { line: number; x: number; y: number; w: number; h: number; token: SweepToken };

/**
 * Places tokens of every line, each line centred in `boxWidth`, lines `lineHeight` apart. `widthOf` gives a token's
 * advance in px at the set size.
 */
export const layoutTokens = (
  lines: readonly (readonly SweepToken[])[],
  widthOf: (token: SweepToken) => number,
  lineHeight: number,
  boxWidth: number,
): { boxes: TokenBox[]; height: number } => {
  const boxes: TokenBox[] = [];
  lines.forEach((tokens, line) => {
    const widths = tokens.map(widthOf);
    const total = widths.reduce((a, b) => a + b, 0);
    let x = (boxWidth - total) / 2;
    tokens.forEach((token, k) => {
      boxes.push({ line, x, y: line * lineHeight, w: widths[k]!, h: lineHeight, token });
      x += widths[k]!;
    });
  });
  return { boxes, height: lines.length * lineHeight };
};

export type SweepGeometry = {
  width: number;
  height: number;
  /** Radius of the light, px (about 1.4 em). */
  radius: number;
  lineHeight: number;
  lineCount: number;
  /** Centres of the marked words, in order; used by `follow-words`. */
  marks: { x: number; y: number }[];
};

export type SweepTiming = {
  startFrame: number;
  sweepFrames: number;
  /** Frames the light rests on each marked word (`follow-words`). */
  dwellFrames: number;
  /** Frames over which text the light missed comes up after the sweep (`keep`). */
  settleFrames: number;
  holdFrames: number;
  trail: SweepTrail;
};

const GLIDE = Easing.bezier(0.45, 0, 0.55, 1);
const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1);

export const sweepFrames = (t: SweepTiming) => {
  const end = t.startFrame + t.sweepFrames;
  const reveal = end + (t.trail === "keep" ? t.settleFrames : 0);
  return { end, reveal, duration: reveal + t.holdFrames };
};

/** Unit direction of travel and the start and end points of a straight path. */
export const straightPath = (path: "left-right" | "diagonal", g: SweepGeometry) => {
  if (path === "left-right")
    return { from: { x: -g.radius * 1.1, y: g.height / 2 }, to: { x: g.width + g.radius * 1.1, y: g.height / 2 } };
  const lead = g.radius * 1.1;
  return {
    from: { x: -lead, y: -g.height * 0.3 - lead * 0.4 },
    to: { x: g.width + lead, y: g.height * 1.3 + lead * 0.4 },
  };
};

type Waypoint = { x: number; y: number; dwell: number };

const waypoints = (g: SweepGeometry, t: SweepTiming): Waypoint[] => {
  const firstY = g.lineHeight / 2;
  const lastY = g.height - g.lineHeight / 2;
  return [
    { x: -g.radius * 1.1, y: firstY, dwell: 0 },
    ...g.marks.map((m) => ({ x: m.x, y: m.y, dwell: t.dwellFrames })),
    { x: g.width + g.radius * 1.1, y: lastY, dwell: 0 },
  ];
};

/** Light centre at a frame (px in the text box) and its strength (fades in as it enters and out as it leaves). */
export const lightAt = (frame: number, path: SweepPath, g: SweepGeometry, t: SweepTiming) => {
  const local = frame - t.startFrame;
  const strength = clamp01(local / 8) * clamp01((t.sweepFrames - local) / 10);
  if (path !== "follow-words" || g.marks.length === 0) {
    const { from, to } = straightPath(path === "follow-words" ? "left-right" : path, g);
    const p = GLIDE(clamp01(local / t.sweepFrames));
    return { x: from.x + (to.x - from.x) * p, y: from.y + (to.y - from.y) * p, strength };
  }
  const points = waypoints(g, t);
  const dwellTotal = points.reduce((s, w) => s + w.dwell, 0);
  const moving = Math.max(t.sweepFrames - dwellTotal, points.length - 1);
  const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i]!.x, p.y - points[i]!.y));
  const total = lengths.reduce((a, b) => a + b, 0) || 1;
  let clock = 0;
  for (let i = 0; i < lengths.length; i++) {
    const span = (moving * lengths[i]!) / total;
    const a = points[i]!;
    const b = points[i + 1]!;
    if (local < clock + span) {
      const p = GLIDE(clamp01((local - clock) / span));
      return { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p, strength };
    }
    clock += span;
    if (local < clock + b.dwell) return { x: b.x, y: b.y, strength };
    clock += b.dwell;
  }
  const last = points.at(-1)!;
  return { x: last.x, y: last.y, strength };
};

/**
 * Past light positions that still light the text, oldest first, with their weight: every one under `keep`, the
 * last 14 frames fading under `fade`. Empty before the sweep.
 */
export const trailSamples = (frame: number, path: SweepPath, g: SweepGeometry, t: SweepTiming, trail: SweepTrail) => {
  const first = t.startFrame;
  const last = Math.min(frame, t.startFrame + t.sweepFrames);
  const samples: { x: number; y: number; weight: number }[] = [];
  for (let f = first; f <= last; f++) {
    const age = frame - f;
    const weight = trail === "keep" ? 1 : 1 - clamp01(age / 14);
    if (weight <= 0) continue;
    const at = lightAt(f, path, g, t);
    samples.push({ x: at.x, y: at.y, weight: weight * weight });
  }
  return samples;
};

/** Share (0..1) to which text the light missed is brought up after the sweep under `keep`. */
export const settleAt = (frame: number, t: SweepTiming): number => {
  if (t.trail !== "keep") return 0;
  const end = t.startFrame + t.sweepFrames;
  return GLIDE(clamp01((frame - end) / Math.max(t.settleFrames, 1)));
};

export const sweepCues = (t: SweepTiming): Cue[] => {
  const f = sweepFrames(t);
  return [
    { frame: t.startFrame, kind: "peak", sfx: "whoosh", weight: "support", label: "light enters" },
    { frame: f.reveal, kind: "reveal", sfx: "none", weight: "hero", label: "sweep ends" },
  ];
};
