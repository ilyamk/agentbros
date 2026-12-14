import React from "react";
import { AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { cameraCss, combineCameras } from "../../../fx-camera";
import { hitDecay } from "../../../kinetic-math";
import { useFittedFontSize } from "../../../text";
import { intentCurves, progress } from "../../../timing";
import { cyrillicCondensedFont } from "../../../../lib/fonts-cyrillic";
import type { CameraState, Cue } from "../../types";
import { LightPortrait } from "../light/LightPortrait";
import { ReelPreviewPlate } from "../preview-plate";
import { PREVIEW_CHIN, clamp01, placeInSafe } from "./shared";

/**
 * Pause and point: the speaker's picture stops on a frame (CameraState.freeze), loses some colour and pushes in a
 * hair, so the viewer knows the video paused to show something; the paired front block `acc-pause-point-arrow` draws an
 * arrow and a short label at the thing. The camera half has no component of its own on a timeline; its preview shows a
 * moving plate stopping. Sound keeps running under the freeze.
 */

const Unit = z.number().min(0).max(1);

export const pausePointSchema = z.object({
  /** Frames the picture stays frozen; the block's whole length. */
  holdFrames: z.number().int().min(8).max(240).default(48),
  /** How much colour the frozen picture loses, 0..1. */
  desaturate: z.number().min(0).max(0.9).default(0.3),
  /** Push-in over the hold, a hair so the still never feels dead (1 for none). */
  push: z.number().min(1).max(1.12).default(1.04),
  /** Frames the grade takes to settle in and out. */
  easeFrames: z.number().int().min(1).max(8).default(3),
  /** Push origin as shares of the frame; the fx compiler fills it from a face anchor. */
  originX: Unit.default(0.5),
  originY: Unit.default(0.4),
});
export type PausePointProps = z.infer<typeof pausePointSchema>;
export const pausePointDefaults = pausePointSchema.parse({});
export const pausePointFrames = (p: PausePointProps) => p.holdFrames;

/** Strength of the pause grade (0..1) at `frame`: up in `easeFrames`, held, back down over the last `easeFrames`. */
export const pausePointStrength = (frame: number, p: PausePointProps): number => {
  if (frame < 0 || frame >= p.holdFrames) return 0;
  const up = progress(frame + 1, 0, p.easeFrames, intentCurves.brake);
  const down = 1 - progress(frame, p.holdFrames - p.easeFrames, p.easeFrames, intentCurves.snap);
  return Math.min(up, down);
};

/**
 * The camera of the pause at `frame`: frozen on the block's first frame, desaturated, a touch more contrast, a short
 * shutter brightening on the stop (two frames) and a slow push. Pure.
 */
export const pausePointAt = (frame: number, p: PausePointProps): CameraState => {
  if (frame < 0 || frame >= p.holdFrames) return { scale: 1, x: 0, y: 0 };
  const k = pausePointStrength(frame, p);
  const shutter = hitDecay(frame, 0, 3);
  const push = Math.exp(Math.log(p.push) * progress(frame, 0, p.holdFrames, intentCurves.glide));
  return {
    scale: push,
    x: 0,
    y: 0,
    originX: p.originX,
    originY: p.originY,
    freeze: 0,
    filter: `saturate(${(1 - p.desaturate * k).toFixed(4)}) contrast(${(1 + 0.08 * k).toFixed(4)}) brightness(${(1 + 0.1 * shutter).toFixed(4)})`,
  };
};

export const pausePointCues = (): Cue[] => [
  { frame: 0, kind: "stop", weight: "hero", sfx: "click", label: "picture pauses" },
];

export const PAUSE_PREVIEW_LEAD = 12;
const PausePlate: React.FC<{ props: PausePointProps; point: { x: number; y: number }; front: React.ReactNode }> = ({
  props: p,
  point,
  front,
}) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const local = frame - PAUSE_PREVIEW_LEAD;
  const state = combineCameras([pausePointAt(local, p)]);
  const frozen = local >= 0 && local < p.holdFrames;
  const plateFrame = frozen ? PAUSE_PREVIEW_LEAD : local < 0 ? frame : frame - p.holdFrames;
  return (
    <AbsoluteFill style={{ overflow: "hidden", backgroundColor: "#0b0b0c" }}>
      <AbsoluteFill style={cameraCss(state, width, height)}>
        <ReelPreviewPlate subjectFrame={plateFrame} detail={point} />
      </AbsoluteFill>
      <Sequence from={PAUSE_PREVIEW_LEAD} layout="none">
        {front}
      </Sequence>
    </AbsoluteFill>
  );
};

export const PausePointPreview: React.FC<PausePointProps> = (p) => (
  <PausePlate props={p} point={{ x: 0.64, y: 0.71 }} front={null} />
);

/**
 * The front half of the pause: an arrow draws from a short label to the thing it points at, a ring lands on the spot,
 * held while the picture is frozen. `anchorX`/`anchorY` are a point on the speaker; `offsetX`/`offsetY` move the target
 * spot from it; the label sits `reach` px away in direction `fromAngle` (degrees clockwise from pointing right).
 */
export const pausePointArrowSchema = z.object({
  text: z.string().min(1).max(24).default("Look here"),
  color: z.string().default("#FFF6E8"),
  /** Ring and label underline colour. */
  accent: z.string().default("#FFC531"),
  anchorX: z.number().min(0).max(1920).default(PREVIEW_CHIN.x),
  anchorY: z.number().min(0).max(1920).default(PREVIEW_CHIN.y),
  offsetX: z.number().min(-900).max(900).default(40),
  offsetY: z.number().min(-900).max(900).default(300),
  fromAngle: z.number().min(-180).max(180).default(-40),
  reach: z.number().min(140).max(700).default(360),
  /** Label box width as a share of the frame width. */
  labelShare: z.number().min(0.15).max(0.5).default(0.36),
  drawFrames: z.number().int().min(3).max(10).default(5),
  holdFrames: z.number().int().min(0).max(240).default(38),
  exitFrames: z.number().int().min(0).max(10).default(5),
  ground: z.string().default("portrait"),
});
export type PausePointArrowProps = z.infer<typeof pausePointArrowSchema>;
export const pausePointArrowDefaults = pausePointArrowSchema.parse({});
export const pausePointArrowFrames = (p: PausePointArrowProps) => p.drawFrames + p.holdFrames + p.exitFrames;

const RING = 38;
const STROKE = 10;
const labelSize = (p: PausePointArrowProps) => {
  const w = p.labelShare * 1080;
  return { w, h: w * 0.34 };
};

/** Target spot, label centre and the arrow's two ends (px at 1080 wide), all inside the safe zone. Pure. */
export const pausePointArrowGeometry = (p: PausePointArrowProps) => {
  const target = placeInSafe(p, RING * 2 + 20, RING * 2 + 20);
  const a = (p.fromAngle * Math.PI) / 180;
  const { w, h } = labelSize(p);
  const label = placeInSafe(
    { anchorX: target.x, anchorY: target.y, offsetX: Math.cos(a) * p.reach, offsetY: Math.sin(a) * p.reach },
    w,
    h,
  );
  // The arrow leaves the label's edge nearest the target and stops at the ring.
  const dx = target.x - label.x;
  const dy = target.y - label.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const edge = Math.min(w / 2 / Math.max(1e-3, Math.abs(ux)), h / 2 / Math.max(1e-3, Math.abs(uy))) + 14;
  const from = { x: label.x + ux * edge, y: label.y + uy * edge };
  const to = { x: target.x - ux * (RING + 12), y: target.y - uy * (RING + 12) };
  return { target, label, from, to, w, h };
};

export const pausePointArrowBox = (p: PausePointArrowProps) => {
  const g = pausePointArrowGeometry(p);
  const left = Math.min(g.target.x - RING - 8, g.label.x - g.w / 2);
  const right = Math.max(g.target.x + RING + 8, g.label.x + g.w / 2);
  const top = Math.min(g.target.y - RING - 8, g.label.y - g.h / 2);
  const bottom = Math.max(g.target.y + RING + 8, g.label.y + g.h / 2);
  return { x: left / 1080, y: top / 1920, w: (right - left) / 1080, h: (bottom - top) / 1920 };
};

/** Arrow drawn (0..1), label shown (0..1), ring landing scale and the whole layer's opacity at `frame`. Pure. */
export const pausePointArrowState = (
  frame: number,
  p: PausePointArrowProps,
): { drawn: number; label: number; ring: number; opacity: number } => {
  if (frame < 0) return { drawn: 0, label: 0, ring: 0, opacity: 0 };
  const exitAt = p.drawFrames + p.holdFrames;
  if (p.exitFrames > 0 && frame >= exitAt) {
    const out = progress(frame, exitAt, p.exitFrames, intentCurves.snap);
    return { drawn: 1, label: 1, ring: 1, opacity: 1 - out };
  }
  return {
    drawn: progress(frame + 1, 0, p.drawFrames, intentCurves.brake),
    label: progress(frame + 1, 0, Math.max(2, p.drawFrames - 1), intentCurves.settle),
    ring: progress(frame, p.drawFrames - 2, 4, intentCurves.punch),
    opacity: 1,
  };
};

export const pausePointArrowCues = (p: PausePointArrowProps): Cue[] => [
  { frame: p.drawFrames, kind: "land", weight: "hero", sfx: "tick", label: "arrow reaches the spot" },
];

export const PausePointArrow: React.FC<PausePointArrowProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const unit = width / 1080;
  const s = pausePointArrowState(frame, p);
  const g = pausePointArrowGeometry(p);
  const shown = p.text.toUpperCase();
  const fitted = useFittedFontSize({
    text: shown,
    withinWidth: g.w * 0.84,
    fontFamily: cyrillicCondensedFont,
    fontWeight: 800,
    letterSpacing: "0.03em",
  });
  const len = Math.hypot(g.to.x - g.from.x, g.to.y - g.from.y);
  const ux = (g.to.x - g.from.x) / Math.max(1, len);
  const uy = (g.to.y - g.from.y) / Math.max(1, len);
  // A gentle bow, the same side every frame.
  const bow = len * 0.18;
  const mid = { x: (g.from.x + g.to.x) / 2 - uy * bow, y: (g.from.y + g.to.y) / 2 + ux * bow };
  const shaft = `M ${g.from.x} ${g.from.y} Q ${mid.x} ${mid.y} ${g.to.x} ${g.to.y}`;
  // Approximate quadratic length (chord and control polygon average).
  const shaftLen =
    (len + Math.hypot(mid.x - g.from.x, mid.y - g.from.y) + Math.hypot(g.to.x - mid.x, g.to.y - mid.y)) / 2;
  const tangent = Math.atan2(g.to.y - mid.y, g.to.x - mid.x);
  const head = 34;
  const wing = (side: number) =>
    `${g.to.x + Math.cos(tangent + Math.PI + side * 0.48) * head} ${g.to.y + Math.sin(tangent + Math.PI + side * 0.48) * head}`;
  const headDrawn = clamp01((s.drawn - 0.72) / 0.28);
  const fontSize = fitted === null ? 0 : Math.min(fitted, g.h * 0.6);
  const shadow = "drop-shadow(0 3px 6px rgba(0,0,0,0.45))";
  return (
    <AbsoluteFill>
      {p.ground === "portrait" ? (
        <LightPortrait />
      ) : p.ground !== "transparent" ? (
        <AbsoluteFill style={{ backgroundColor: p.ground }} />
      ) : null}
      {s.opacity > 0 && fitted !== null ? (
        <AbsoluteFill style={{ opacity: s.opacity }}>
          <svg
            width={width}
            height={height}
            viewBox={`0 0 ${width / unit} ${height / unit}`}
            style={{ position: "absolute", inset: 0, overflow: "visible", filter: shadow }}
            aria-hidden
          >
            {/* Each line is drawn twice: a dark keyline under the light stroke, so it reads on a white shirt too. */}
            {[
              { stroke: "rgba(16,16,18,0.55)", width: STROKE + 7 },
              { stroke: p.color, width: STROKE },
            ].map((line, i) => (
              <g key={i}>
                <path
                  d={shaft}
                  fill="none"
                  stroke={line.stroke}
                  strokeWidth={line.width}
                  strokeLinecap="round"
                  strokeDasharray={`${shaftLen} ${shaftLen + 4}`}
                  strokeDashoffset={shaftLen * (1 - clamp01(s.drawn / 0.8))}
                />
                {headDrawn > 0 ? (
                  <path
                    d={`M ${wing(1)} L ${g.to.x} ${g.to.y} L ${wing(-1)}`}
                    fill="none"
                    stroke={line.stroke}
                    strokeWidth={line.width}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={headDrawn}
                  />
                ) : null}
                {s.ring > 0 ? (
                  <circle
                    cx={g.target.x}
                    cy={g.target.y}
                    r={RING * (0.55 + 0.45 * s.ring)}
                    fill="none"
                    stroke={i === 0 ? line.stroke : p.accent}
                    strokeWidth={i === 0 ? 7 + 6 : 7}
                    opacity={clamp01(s.ring * 1.5)}
                  />
                ) : null}
              </g>
            ))}
          </svg>
          <div
            style={{
              position: "absolute",
              left: g.label.x * unit,
              top: g.label.y * unit,
              width: g.w * unit,
              height: g.h * unit,
              transform: `translate(-50%, -50%) translateY(${(1 - s.label) * 18 * unit}px) scale(${0.9 + 0.1 * s.label})`,
              opacity: clamp01(s.label * 1.4),
              boxSizing: "border-box",
              borderRadius: g.h * 0.22 * unit,
              backgroundColor: "rgba(18,18,20,0.8)",
              boxShadow: `0 ${6 * unit}px ${18 * unit}px rgba(0,0,0,0.3)`,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: cyrillicCondensedFont,
              fontWeight: 800,
              letterSpacing: "0.03em",
              fontSize: fontSize * unit,
              lineHeight: 1,
              color: p.color,
              whiteSpace: "pre",
            }}
          >
            <div style={{ paddingTop: fontSize * 0.08 * unit }}>{shown}</div>
            <div
              style={{
                height: 6 * unit,
                marginTop: 5 * unit,
                width: `${Math.round(46 * s.label)}%`,
                borderRadius: 3 * unit,
                backgroundColor: p.accent,
              }}
            />
          </div>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};

export const PausePointArrowOnPlate: React.FC<PausePointArrowProps> = (p) => {
  const { target } = pausePointArrowGeometry(p);
  return (
    <PausePlate
      props={{ ...pausePointDefaults, holdFrames: pausePointArrowFrames(p) }}
      point={{ x: target.x / 1080, y: target.y / 1920 }}
      front={<PausePointArrow {...p} ground="transparent" />}
    />
  );
};
