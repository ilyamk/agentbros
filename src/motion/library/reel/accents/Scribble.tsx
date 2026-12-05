import React from "react";
import { AbsoluteFill, random, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { intentCurves, progress } from "../../../timing";
import type { Cue } from "../../types";
import { LightPortrait } from "../light/LightPortrait";
import { PREVIEW_CHIN, placeInSafe, shareBox } from "./shared";

/**
 * A marker scribble drawn on around a point beside the speaker: a loose circle that overshoots its start, a swiped
 * underline, or an arrow that points at the spot. The line is a seeded hand wobble with a rough marker edge (a static
 * seeded displacement), drawn on in a few frames on the brake curve, held, and lifted off. `anchorX`/`anchorY` are a
 * point on the speaker; `offsetX`/`offsetY` move the marked spot from it; the mark stays inside the safe zone.
 */
export const SCRIBBLE_SHAPES = ["circle", "underline", "arrow"] as const;
export type ScribbleShape = (typeof SCRIBBLE_SHAPES)[number];

export const scribbleSchema = z.object({
  shape: z.enum(SCRIBBLE_SHAPES).default("circle"),
  color: z.string().default("#F2382B"),
  /** Width of the mark in px at 1080 wide (the circle's width, the underline's length, the arrow's reach). */
  size: z.number().min(80).max(800).default(300),
  /** Marker width in px at 1080 wide. */
  strokeWidth: z.number().min(4).max(40).default(15),
  /** Arrow only: the direction the arrow comes from, degrees clockwise from pointing right (0 = from the right). */
  fromAngle: z.number().min(-180).max(180).default(-35),
  anchorX: z.number().min(0).max(1920).default(PREVIEW_CHIN.x),
  anchorY: z.number().min(0).max(1920).default(PREVIEW_CHIN.y),
  offsetX: z.number().min(-900).max(900).default(0),
  offsetY: z.number().min(-900).max(900).default(300),
  seed: z.string().default("scribble"),
  drawFrames: z.number().int().min(3).max(12).default(6),
  holdFrames: z.number().int().min(0).max(450).default(40),
  exitFrames: z.number().int().min(0).max(12).default(6),
  ground: z.string().default("portrait"),
});
export type ScribbleProps = z.infer<typeof scribbleSchema>;
export const scribbleDefaults = scribbleSchema.parse({});
export const scribbleFrames = (p: ScribbleProps) => p.drawFrames + p.holdFrames + p.exitFrames;

type Pt = { x: number; y: number };

/** Width and height (px) of the mark's box, stroke included. */
const markExtent = (p: ScribbleProps) => {
  const pad = p.strokeWidth * 2 + 12;
  if (p.shape === "circle") return { width: p.size * 1.08 + pad, height: p.size * 0.86 + pad };
  if (p.shape === "underline") return { width: p.size + pad, height: p.size * 0.16 + pad };
  const a = (p.fromAngle * Math.PI) / 180;
  return { width: Math.abs(Math.cos(a)) * p.size + pad * 2.4, height: Math.abs(Math.sin(a)) * p.size + pad * 2.4 };
};

/** Arrow geometry relative to the box centre: the arrow spans its box from tail to tip. */
const arrowEnds = (p: ScribbleProps) => {
  const a = (p.fromAngle * Math.PI) / 180;
  const dx = Math.cos(a) * p.size;
  const dy = Math.sin(a) * p.size;
  return { tail: { x: dx / 2, y: dy / 2 }, tip: { x: -dx / 2, y: -dy / 2 } };
};

/** The mark's resting centre (px at 1080 wide). For an arrow the anchor spot is its tip, so the box sits beside it. */
export const scribbleCentre = (p: ScribbleProps): Pt => {
  const ext = markExtent(p);
  if (p.shape !== "arrow") return placeInSafe(p, ext.width, ext.height);
  const { tip } = arrowEnds(p);
  return placeInSafe({ ...p, offsetX: p.offsetX - tip.x, offsetY: p.offsetY - tip.y }, ext.width, ext.height);
};

export const scribbleBox = (p: ScribbleProps) => {
  const ext = markExtent(p);
  return shareBox(scribbleCentre(p), ext.width, ext.height);
};

/** Low-frequency hand wobble (px) along a stroke: two seeded sines, the same for every frame. */
const wobble = (seed: string, s: number, amp: number) =>
  amp *
  (0.65 * Math.sin(s * Math.PI * 2 * 1.3 + random(`${seed}-a`) * 6.28) +
    0.35 * Math.sin(s * Math.PI * 2 * 3.1 + random(`${seed}-b`) * 6.28));

/** The strokes of the mark, as point lists relative to its centre, in drawing order. Pure. */
export const scribbleStrokes = (p: ScribbleProps): Pt[][] => {
  const n = 64;
  if (p.shape === "circle") {
    // A loose loop: about 1.15 turns from upper left, the radius breathing, ending past where it began.
    const rx = p.size / 2;
    const ry = p.size * 0.4;
    const start = -2.6 + random(`${p.seed}-start`) * 0.4;
    const turns = 1.12 + random(`${p.seed}-turns`) * 0.08;
    const pts: Pt[] = [];
    for (let i = 0; i <= n * 1.5; i++) {
      const s = i / (n * 1.5);
      const th = start + s * turns * Math.PI * 2;
      const grow = 1 + 0.07 * s + wobble(p.seed, s, 0.035);
      pts.push({ x: Math.cos(th) * rx * grow, y: Math.sin(th) * ry * grow - 6 * s });
    }
    return [pts];
  }
  if (p.shape === "underline") {
    // One confident swipe that rises slightly, then a shorter return stroke under it.
    const half = p.size / 2;
    const swipe: Pt[] = [];
    for (let i = 0; i <= n; i++) {
      const s = i / n;
      swipe.push({ x: -half + s * p.size, y: -p.size * 0.03 * s + wobble(p.seed, s, 4) });
    }
    const back: Pt[] = [];
    for (let i = 0; i <= n; i++) {
      const s = i / n;
      back.push({ x: half * 0.8 - s * p.size * 0.62, y: p.size * 0.06 + wobble(`${p.seed}-r`, s, 3) });
    }
    return [swipe, back];
  }
  const { tail, tip } = arrowEnds(p);
  const len = Math.hypot(tip.x - tail.x, tip.y - tail.y);
  const ux = (tip.x - tail.x) / len;
  const uy = (tip.y - tail.y) / len;
  // The shaft bows to one side and stops a little short of the spot it points at.
  const bow = len * 0.14 * (random(`${p.seed}-bow`) > 0.5 ? 1 : -1);
  const end = { x: tip.x - ux * 18, y: tip.y - uy * 18 };
  const shaft: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    const bend = Math.sin(Math.PI * s) * bow + wobble(p.seed, s, 3);
    shaft.push({ x: tail.x + (end.x - tail.x) * s - uy * bend, y: tail.y + (end.y - tail.y) * s + ux * bend });
  }
  const head = Math.min(70, len * 0.28);
  const wing = (side: number): Pt[] => {
    const a = Math.atan2(uy, ux) + Math.PI + side * 0.5;
    return [
      { x: end.x + Math.cos(a) * head, y: end.y + Math.sin(a) * head },
      { x: end.x, y: end.y },
    ];
  };
  return [shaft, [...wing(1), ...wing(-1).reverse()]];
};

const lengthOf = (pts: Pt[]) =>
  pts.slice(1).reduce((sum, pt, i) => sum + Math.hypot(pt.x - pts[i]!.x, pt.y - pts[i]!.y), 0);

/**
 * How much of the mark is drawn (0..1 of its total length) and its opacity at `frame`: drawn on the brake curve in
 * `drawFrames`, so it reads from the first frames, held, then lifted off (fade and a small drift up).
 */
export const scribbleState = (frame: number, p: ScribbleProps): { drawn: number; opacity: number; lift: number } => {
  if (frame < 0) return { drawn: 0, opacity: 0, lift: 0 };
  const exitAt = p.drawFrames + p.holdFrames;
  if (p.exitFrames > 0 && frame >= exitAt) {
    const out = progress(frame, exitAt, p.exitFrames, intentCurves.snap);
    return { drawn: 1, opacity: 1 - out, lift: out };
  }
  return { drawn: progress(frame + 0.5, 0, p.drawFrames, intentCurves.brake), opacity: 1, lift: 0 };
};

export const scribbleCues = (p: ScribbleProps): Cue[] => [
  { frame: p.drawFrames, kind: "land", weight: "hero", sfx: "whoosh", label: "mark drawn" },
];

export const Scribble: React.FC<ScribbleProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const unit = width / 1080;
  const s = scribbleState(frame, p);
  const centre = scribbleCentre(p);
  const strokes = scribbleStrokes(p);
  const lengths = strokes.map(lengthOf);
  const total = lengths.reduce((a, b) => a + b, 0);
  let before = 0;
  const filterId = `scribble-rough-${p.seed.replace(/[^a-z0-9-]/gi, "")}`;
  const turbulenceSeed = Math.floor(random(`${p.seed}-rough`) * 1000);
  return (
    <AbsoluteFill>
      {p.ground === "portrait" ? (
        <LightPortrait />
      ) : p.ground !== "transparent" ? (
        <AbsoluteFill style={{ backgroundColor: p.ground }} />
      ) : null}
      {s.opacity > 0 && s.drawn > 0 ? (
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width / unit} ${height / unit}`}
          style={{ position: "absolute", inset: 0, opacity: s.opacity }}
          aria-hidden
        >
          <defs>
            {/* A static, seeded displacement: the marker's rough edge, identical on every frame. */}
            <filter id={filterId} x="-20%" y="-20%" width="140%" height="140%">
              <feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves={2} seed={turbulenceSeed} />
              <feDisplacementMap in="SourceGraphic" scale={p.strokeWidth * 0.35} />
            </filter>
          </defs>
          <g style={{ filter: `drop-shadow(0 2px 3px rgba(0,0,0,0.22))` }}>
            <g transform={`translate(${centre.x} ${centre.y - 14 * s.lift})`} filter={`url(#${filterId})`}>
              {strokes.map((pts, i) => {
                const len = lengths[i]!;
                const share = Math.min(1, Math.max(0, (s.drawn * total - before) / Math.max(1, len)));
                before += len;
                if (share <= 0) return null;
                return (
                  <path
                    key={i}
                    d={`M ${pts.map((pt) => `${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(" L ")}`}
                    fill="none"
                    stroke={p.color}
                    strokeWidth={p.strokeWidth}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray={`${len} ${len + 2}`}
                    strokeDashoffset={len * (1 - share)}
                  />
                );
              })}
            </g>
          </g>
        </svg>
      ) : null}
    </AbsoluteFill>
  );
};
