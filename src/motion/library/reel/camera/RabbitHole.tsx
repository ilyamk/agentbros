import React from "react";
import { AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { zoomBlur } from "../../../fx-camera";
import { curves, progress } from "../../../timing";
import type { CameraState, Cue } from "../../types";
import { CameraPreview } from "./CameraPreview";
import { ReelPreviewPlate } from "../preview-plate";
import { coverScale, rollPivot } from "./camera-cover";

/**
 * `cam-rabbit-hole`: falling into the speaker. The camera accelerates toward the face (log zoom on `quadIn`, the fall),
 * rolls a few degrees (the scale never drops below what hides the frame's edges at that roll) and darkens toward black
 * (losing colour, not gaining it) and blurs as it reaches the cut. `cam-rabbit-hole-tunnel`, a behind-subject block, draws the tunnel: frame-shaped outlines that
 * recede toward the face behind the speaker, faster and faster, under a closing vignette. One inset per frame is all a
 * camera state carries, so the tunnel is drawn, not nested.
 */

const Unit = z.number().min(0).max(1);

export const camRabbitHoleSchema = z.object({
  /** Zoom at the bottom of the fall. */
  depth: z.number().min(1.2).max(1.8).default(1.7),
  /** Roll at the bottom, in degrees, clockwise; the sign turns it the other way. */
  rotateDeg: z.number().min(-8).max(8).default(5),
  /** Frames of the fall; the cut lands on its last frame. */
  fallFrames: z.number().int().min(6).max(40).default(18),
  /** How far the picture darkens at the bottom (0 none, 0.8 nearly black). */
  darken: z.number().min(0).max(0.85).default(0.78),
  /** Motion blur at the bottom, px at 1080 wide. */
  blurPx: z.number().min(0).max(20).default(8),
  /** The face, as shares of the frame; the fx compiler fills it from the `face` anchor. */
  originX: Unit.default(0.5),
  originY: Unit.default(0.4),
});
export type CamRabbitHoleProps = z.infer<typeof camRabbitHoleSchema>;
export const camRabbitHoleDefaults = camRabbitHoleSchema.parse({});
/** The fall plus its bottom frame, where the cut lands. */
export const camRabbitHoleFrames = (p: CamRabbitHoleProps) => p.fallFrames + 1;

/** The fall's eased progress: `quadIn`, a creep that leaves faster every frame. */
const fallAt = (frame: number, p: Pick<CamRabbitHoleProps, "fallFrames">) =>
  progress(frame, 0, p.fallFrames, curves.quadIn);

export const camRabbitHoleAt = (frame: number, p: CamRabbitHoleProps): CameraState => {
  const t = fallAt(frame, p);
  const rotate = p.rotateDeg * t;
  const push = Math.exp(Math.log(p.depth) * t);
  const pivot = rollPivot(p.originX, p.originY);
  const scale = Math.max(push, coverScale(rotate, pivot.x, pivot.y) * 1.005);
  const late = progress(frame, 0, p.fallFrames, curves.quadIn);
  const filter =
    late > 0.001
      ? `brightness(${(1 - p.darken * late).toFixed(3)}) contrast(${(1 + 0.18 * late).toFixed(3)}) saturate(${(1 - 0.3 * late).toFixed(3)})`
      : "";
  const speedBlur = zoomBlur((f) => Math.log(p.depth) * fallAt(f, p), frame, 1080, p.blurPx);
  return {
    scale,
    x: 0,
    y: 0,
    rotate,
    originX: pivot.x,
    originY: pivot.y,
    blur: Math.min(p.blurPx, speedBlur),
    ...(filter ? { filter } : {}),
  };
};

export const camRabbitHoleCues = (p: CamRabbitHoleProps): Cue[] => [
  { frame: 0, kind: "peak", weight: "support", sfx: "riser", label: "the fall starts" },
  { frame: p.fallFrames, kind: "cut", weight: "hero", sfx: "whoosh", label: "bottom of the fall" },
];

/* ------------------------------------------------------------------ tunnel ------------------------------------ */

export const rabbitHoleTunnelSchema = z.object({
  /** The tunnel's vanishing point (the face) in output pixels; the fx compiler fills it from the `face` anchor. */
  anchorX: z.number().min(0).max(1920).default(540),
  anchorY: z.number().min(0).max(1920).default(760),
  /** Outlines on screen at once. */
  rings: z.number().int().min(3).max(12).default(7),
  /** Size ratio between neighbouring outlines. */
  ratio: z.number().min(0.55).max(0.9).default(0.74),
  /** Outlines that pass by over the fall: the tunnel's speed. */
  travel: z.number().min(0.5).max(6).default(2.6),
  color: z.string().default("#ffffff"),
  strokePx: z.number().min(2).max(14).default(9),
  /** Outlines' opacity at their brightest. */
  lineOpacity: z.number().min(0.1).max(1).default(0.8),
  /** Darkness of the vignette at the bottom of the fall. */
  vignette: z.number().min(0).max(1).default(0.75),
  /** Corner radius of the outlines in px at 1080 wide, as a phone frame's. */
  radius: z.number().min(0).max(80).default(36),
  fallFrames: z.number().int().min(6).max(40).default(18),
  /** Paints behind the tunnel in previews; an overlay sets "transparent". */
  ground: z.string().default("#2a2d33"),
});
export type RabbitHoleTunnelProps = z.infer<typeof rabbitHoleTunnelSchema>;
export const rabbitHoleTunnelDefaults = rabbitHoleTunnelSchema.parse({});
export const rabbitHoleTunnelFrames = (p: RabbitHoleTunnelProps) => p.fallFrames + 1;

/** Smallest outline drawn, as a share of the frame: inside that the outlines fade into the head. */
const INNER = 0.12;

/**
 * The outlines at `frame`: each one's size (share of the frame, 1 = the frame's own edge) and opacity, and the
 * vignette's darkness. Outlines are born at the frame's edge (faded in) and fade out as they shrink toward the face.
 */
export const rabbitHoleTunnelState = (
  frame: number,
  p: RabbitHoleTunnelProps,
): { rings: { size: number; opacity: number }[]; vignette: number; opacity: number } => {
  const t = fallAt(frame, p);
  const phase = p.travel * t;
  const rings = Array.from({ length: p.rings }, (_, index) => {
    const size = p.ratio ** (index + (phase % 1));
    const born = Math.min(1, (1 - size) / (1 - p.ratio));
    const dying = Math.min(1, Math.max(0, (size - INNER) / INNER));
    return { size, opacity: p.lineOpacity * born * dying };
  }).filter((ring) => ring.size > INNER * 0.5);
  return {
    rings,
    vignette: p.vignette * progress(frame, 0, p.fallFrames, curves.drift),
    opacity: progress(frame, 0, Math.min(3, p.fallFrames), curves.linear),
  };
};

export const rabbitHoleTunnelCues = (p: RabbitHoleTunnelProps): Cue[] => [
  { frame: p.fallFrames, kind: "cut", weight: "hero", sfx: "whoosh", label: "bottom of the fall" },
];

/** The tunnel spans the whole frame (it sits behind the speaker). */
export const rabbitHoleTunnelBox = () => ({ x: 0, y: 0, w: 1, h: 1 });

export const RabbitHoleTunnel: React.FC<RabbitHoleTunnelProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const unit = width / 1080;
  const state = rabbitHoleTunnelState(frame, p);
  const ax = p.anchorX * unit;
  const ay = p.anchorY * unit;
  const cx = width / 2;
  const cy = height / 2;
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground, opacity: state.opacity }}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse ${width * 0.75}px ${height * 0.5}px at ${ax}px ${ay}px, rgba(0,0,0,0) 30%, rgba(0,0,0,${state.vignette}) 100%)`,
        }}
      />
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        // A soft dark edge keeps the light outlines legible on bright footage (white blinds, a window).
        style={{ position: "absolute", inset: 0, filter: `drop-shadow(0 ${2 * unit}px ${6 * unit}px rgba(0,0,0,0.5))` }}
      >
        {state.rings.map((ring, index) => {
          // Each outline is the frame scaled toward the vanishing point: the outer edge is the frame, the inner ones
          // converge on the face.
          const w = width * ring.size;
          const h = height * ring.size;
          const x = ax + (cx - ax) * ring.size - w / 2;
          const y = ay + (cy - ay) * ring.size - h / 2;
          return (
            <rect
              key={index}
              x={x}
              y={y}
              width={w}
              height={h}
              rx={p.radius * unit * ring.size}
              fill="none"
              stroke={p.color}
              strokeOpacity={ring.opacity}
              strokeWidth={p.strokePx * unit * Math.max(0.7, ring.size)}
            />
          );
        })}
      </svg>
    </AbsoluteFill>
  );
};

/** Preview: the fall and its tunnel together (in the preview the tunnel is drawn over the demo, no matte). */
export const CamRabbitHolePreview: React.FC<CamRabbitHoleProps> = (p) => {
  const { width, height } = useVideoConfig();
  return (
    <CameraPreview
      state={(f) => camRabbitHoleAt(f - 10, p)}
      plate={<ReelPreviewPlate face={{ x: p.originX, y: p.originY, w: 0.34 }} />}
      front={
        <Sequence from={10} layout="none">
          <RabbitHoleTunnel
            {...rabbitHoleTunnelDefaults}
            ground="transparent"
            anchorX={p.originX * 1080}
            anchorY={(p.originY * 1080 * height) / width}
            fallFrames={p.fallFrames}
          />
        </Sequence>
      }
    />
  );
};

export const RabbitHoleTunnelPreview: React.FC<RabbitHoleTunnelProps> = (p) => <RabbitHoleTunnel {...p} />;

export const RabbitHoleTunnelOnPlate: React.FC<RabbitHoleTunnelProps> = (p) => {
  const { width, height } = useVideoConfig();
  const originX = p.anchorX / 1080;
  const originY = p.anchorY / 1920;
  return (
    <CameraPreview
      state={(f) => camRabbitHoleAt(f, { ...camRabbitHoleDefaults, fallFrames: p.fallFrames, originX, originY })}
      plate={<ReelPreviewPlate mode="apparatus" face={{ x: originX, y: originY, w: 0.41 }} />}
      front={<RabbitHoleTunnel {...p} ground="transparent" anchorY={(originY * 1080 * height) / width} />}
    />
  );
};
