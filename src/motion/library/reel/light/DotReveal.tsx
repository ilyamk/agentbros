import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { halftoneDotRadius } from "../../effects/flash-plan";
import { intentCurves, progress } from "../../../timing";
import type { Cue } from "../../types";
import { LightPortrait, PORTRAIT_FACE } from "./LightPortrait";

/**
 * A halftone dot field blooms out of the speaker and resolves into the picture: a ring of print dots grows from the
 * face to the frame's edges (small near the face, solid towards the corners, the halftone ramp), holds a beat, then
 * the dots shrink away from the face outward and leave the footage clean. Inside `faceRadius` there are no dots at all,
 * so the face is always clean. `originX`/`originY` are the face centre in output pixels.
 */
export const dotRevealSchema = z.object({
  originX: z.number().min(0).max(1920).default(PORTRAIT_FACE.x),
  originY: z.number().min(0).max(1920).default(PORTRAIT_FACE.y),
  /** Cell of the dot screen in px at 1080 wide. */
  cell: z.number().min(16).max(80).default(34),
  /** Screen angle in degrees (45 is the classic print angle). */
  angle: z.number().min(0).max(90).default(45),
  ink: z.string().default("#16131A"),
  /** Ink opacity, so the footage still breathes under the densest dots. */
  inkOpacity: z.number().min(0.3).max(1).default(0.92),
  /** Radius around the face (px at 1080 wide) kept clean: no dots inside it, a soft ramp just outside. */
  faceRadius: z.number().min(80).max(700).default(440),
  /** Darkness of the screen at the frame's far corner, 0..1 (1: dots meet). */
  edgeDarkness: z.number().min(0.3).max(1).default(0.72),
  growFrames: z.number().int().min(4).max(40).default(14),
  holdFrames: z.number().int().min(0).max(120).default(6),
  resolveFrames: z.number().int().min(6).max(60).default(20),
  /** Paints a preview plate under the block; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("#0b0b0c"),
});
export type DotRevealProps = z.infer<typeof dotRevealSchema>;
export const dotRevealDefaults = dotRevealSchema.parse({});
export const dotRevealFrames = (p: DotRevealProps) => p.growFrames + p.holdFrames + p.resolveFrames;

/** Fronts in px (at 1080 wide) from the origin: dots exist inside `grow` and are gone inside `resolve`. */
export const dotRevealState = (
  frame: number,
  p: DotRevealProps,
  reach: number,
): { grow: number; resolve: number; feather: number } => {
  const feather = p.cell * 5;
  if (frame < 0) return { grow: 0, resolve: -feather, feather };
  const grow = (reach + feather) * progress(frame, 0, p.growFrames, intentCurves.brake);
  const resolveAt = p.growFrames + p.holdFrames;
  const r = progress(frame, resolveAt, p.resolveFrames, intentCurves.glide);
  const resolve = frame >= dotRevealFrames(p) - 1 ? reach + feather * 2 : -feather + (reach + feather * 2) * r;
  return { grow, resolve, feather };
};

/** The darkness (0..1) a dot at `dist` px from the origin prints at this state: grown, ramped from the face, resolved. */
export const dotDarkness = (
  dist: number,
  p: DotRevealProps,
  state: { grow: number; resolve: number; feather: number },
  reach: number,
): number => {
  const smooth = (x: number) => {
    const t = Math.max(0, Math.min(1, x));
    return t * t * (3 - 2 * t);
  };
  const grown = smooth((state.grow - dist) / state.feather);
  const resolved = 1 - smooth((state.resolve - dist) / state.feather);
  const fromFace = smooth((dist - p.faceRadius) / (p.faceRadius * 0.6));
  const ramp = 0.12 + 0.88 * smooth(dist / (reach * 0.85));
  return p.edgeDarkness * grown * resolved * fromFace * ramp;
};

/** The farthest frame corner from the origin, in px at 1080 wide. */
export const dotReach = (p: DotRevealProps, width = 1080, height = 1920) =>
  Math.max(
    Math.hypot(p.originX, p.originY),
    Math.hypot(width - p.originX, p.originY),
    Math.hypot(p.originX, height - p.originY),
    Math.hypot(width - p.originX, height - p.originY),
  );

export const dotRevealCues = (p: DotRevealProps): Cue[] => [
  { frame: 0, kind: "reveal", weight: "support", sfx: "riser", label: "dots bloom" },
  { frame: p.growFrames, kind: "peak", weight: "hero", sfx: "glass", label: "screen fills the frame" },
];

export const DotReveal: React.FC<DotRevealProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const unit = width / 1080;
  const reach = dotReach(p, 1080, height / unit);
  const state = dotRevealState(frame, p, reach);
  const cell = p.cell;
  const rad = (p.angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  // Lattice in the screen's rotated frame, around the origin, covering every corner.
  const n = Math.ceil(reach / cell) + 1;
  const dots: React.ReactNode[] = [];
  const done = frame >= dotRevealFrames(p) - 1 || frame < 0;
  if (!done)
    for (let i = -n; i <= n; i++)
      for (let j = -n; j <= n; j++) {
        const lx = i * cell;
        const ly = j * cell;
        const x = p.originX + lx * cos - ly * sin;
        const y = p.originY + lx * sin + ly * cos;
        if (x < -cell || y < -cell || x > 1080 + cell || y > height / unit + cell) continue;
        const dist = Math.hypot(lx, ly);
        const darkness = dotDarkness(dist, p, state, reach);
        const r = halftoneDotRadius(darkness, cell);
        if (r < 0.6) continue;
        dots.push(<circle key={`${i}:${j}`} cx={x} cy={y} r={r} />);
      }
  return (
    <AbsoluteFill>
      {p.ground !== "transparent" ? (
        <AbsoluteFill style={{ backgroundColor: p.ground }}>
          <LightPortrait />
        </AbsoluteFill>
      ) : null}
      {dots.length ? (
        <svg
          width={width}
          height={height}
          viewBox={`0 0 1080 ${height / unit}`}
          style={{ position: "absolute", inset: 0 }}
          aria-hidden
        >
          <g fill={p.ink} fillOpacity={p.inkOpacity}>
            {dots}
          </g>
        </svg>
      ) : null}
    </AbsoluteFill>
  );
};
