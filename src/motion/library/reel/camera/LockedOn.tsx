import React from "react";
import { AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { zoomBlur } from "../../../fx-camera";
import { intentCurves, progress } from "../../../timing";
import type { CameraState, Cue } from "../../types";
import { CameraPreview } from "./CameraPreview";
import { previewFaceWidth, ReelPreviewPlate } from "../preview-plate";
import { landEase } from "./camera-cover";

/**
 * `cam-locked-on`: the camera eases onto the speaker's face (zoom origin on the face, so the face stays where it is and
 * grows) over 16 frames on a soft-start brake, so the face passes through several sizes rather than jumping, while `cam-locked-on-brackets`, a front block, closes four thin corner
 * brackets around the face and locks them with a short pinch. The brackets only draw corners, outside the face's
 * oval: eyes and mouth stay clear. The two share their in-frames and zoom, so the brackets grow with the face.
 */

const Unit = z.number().min(0).max(1);

export const camLockedOnSchema = z.object({
  /** Zoom at the hold; 1.15–1.3 reads as a lock, not a punch. */
  scale: z.number().min(1.05).max(1.4).default(1.22),
  /** Frames of the ease onto the face; the lock lands at the end. */
  inFrames: z.number().int().min(4).max(30).default(16),
  holdFrames: z.number().int().min(0).max(450).default(40),
  /** Frames back to 1; 0 cuts back at the end. */
  releaseFrames: z.number().int().min(0).max(30).default(10),
  /** The face, as shares of the frame; the fx compiler fills it from the `face` anchor. */
  originX: Unit.default(0.5),
  originY: Unit.default(0.4),
  blur: z.boolean().default(true),
});
export type CamLockedOnProps = z.infer<typeof camLockedOnSchema>;
export const camLockedOnDefaults = camLockedOnSchema.parse({});
export const camLockedOnFrames = (p: CamLockedOnProps) => p.inFrames + p.holdFrames + p.releaseFrames;

/** Log zoom: eases in on `landEase` (soft start, long brake, no frame over ~15% of the move), holds, glides back. */
export const lockedOnLogAt = (
  frame: number,
  p: Pick<CamLockedOnProps, "scale" | "inFrames" | "holdFrames" | "releaseFrames">,
): number => {
  const target = Math.log(p.scale);
  if (frame < 0) return 0;
  if (frame < p.inFrames) return target * progress(frame, 0, p.inFrames, landEase);
  const releaseAt = p.inFrames + p.holdFrames;
  if (frame < releaseAt) return target;
  if (p.releaseFrames === 0 || frame >= releaseAt + p.releaseFrames) return 0;
  return target * (1 - progress(frame, releaseAt, p.releaseFrames, intentCurves.glide));
};

export const camLockedOnAt = (frame: number, p: CamLockedOnProps): CameraState => ({
  scale: Math.exp(lockedOnLogAt(frame, p)),
  x: 0,
  y: 0,
  originX: p.originX,
  originY: p.originY,
  blur: p.blur ? zoomBlur((f) => lockedOnLogAt(f, p), frame, 1080, 6) : 0,
});

export const camLockedOnCues = (p: CamLockedOnProps): Cue[] => [
  // The brackets carry the click; the camera's own cue is silent so the pair sounds once.
  { frame: p.inFrames, kind: "land", weight: "hero", sfx: "none", label: "camera locks on the face" },
];

/* ------------------------------------------------------------------ brackets ---------------------------------- */

export const lockedOnBracketsSchema = z.object({
  /** The face's centre in output pixels; the fx compiler fills it from the `face` anchor. */
  anchorX: z.number().min(0).max(1920).default(540),
  anchorY: z.number().min(0).max(1920).default(760),
  /**
   * The face's width in output pixels at 1080 wide (brows to chin is 1.2 times as tall); the fx compiler fills it from
   * the subject track. 440 suits a vertical talking head; the box then just fits the caption-safe zone.
   */
  faceWidth: z.number().min(120).max(1080).default(440),
  /** Room between the face and the brackets, as a share of the face width on each side. */
  padding: z.number().min(0.1).max(0.6).default(0.24),
  /** The paired camera's zoom: the brackets grow with the face over the same in-frames. 1 without a camera. */
  zoom: z.number().min(1).max(1.4).default(1.22),
  color: z.string().default("#ffd23f"),
  /** Stroke width in px at 1080 wide; thin reads as a viewfinder. */
  strokePx: z.number().min(3).max(16).default(7),
  /** Arm length of each corner, as a share of the box's shorter side. */
  armShare: z.number().min(0.1).max(0.3).default(0.2),
  inFrames: z.number().int().min(4).max(30).default(16),
  holdFrames: z.number().int().min(0).max(450).default(40),
  exitFrames: z.number().int().min(0).max(20).default(8),
  /** Paints behind the brackets in previews; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("#1c1e22"),
});
export type LockedOnBracketsProps = z.infer<typeof lockedOnBracketsSchema>;
export const lockedOnBracketsDefaults = lockedOnBracketsSchema.parse({});
export const lockedOnBracketsFrames = (p: LockedOnBracketsProps) => p.inFrames + p.holdFrames + p.exitFrames;

const PINCH_FRAMES = 6;

/** The bracket box's half size at rest (zoom reached), in px at 1080 wide. */
const restHalf = (p: LockedOnBracketsProps) => {
  const pad = p.padding * p.faceWidth;
  return { w: ((p.faceWidth + 2 * pad) * p.zoom) / 2, h: ((p.faceWidth * 1.2 + 2 * pad) * p.zoom) / 2 };
};

/**
 * The brackets at `frame`: `spread` multiplies the box's size (they close in from 1.6 on `snap`, pinch 4% at the lock,
 * open again on the exit), `zoom` follows the camera's zoom, `opacity` fades them in and out.
 */
export const lockedOnBracketsState = (
  frame: number,
  p: LockedOnBracketsProps,
): { spread: number; zoom: number; opacity: number } => {
  const exitAt = p.inFrames + p.holdFrames;
  const zoomLog = lockedOnLogAt(frame, {
    scale: p.zoom,
    inFrames: p.inFrames,
    holdFrames: p.holdFrames,
    releaseFrames: p.exitFrames,
  });
  // Relative to the rest box, which already includes the zoom.
  const zoom = Math.exp(zoomLog) / p.zoom;
  if (p.exitFrames > 0 && frame >= exitAt) {
    const out = progress(frame, exitAt, p.exitFrames, intentCurves.snap);
    return { spread: 1 + 0.25 * out, zoom, opacity: 1 - out };
  }
  // `snap`: the brackets travel and stop exactly on the lock, where the click and the camera's landing meet.
  const t = progress(frame, 0, p.inFrames, intentCurves.snap);
  const after = frame - p.inFrames;
  const pinch = after >= 0 && after < PINCH_FRAMES ? 0.04 * (1 - after / PINCH_FRAMES) ** 2 : 0;
  return { spread: 1 + 0.6 * (1 - t) - pinch, zoom, opacity: Math.min(1, t * 2.5) };
};

export const lockedOnBracketsCues = (p: LockedOnBracketsProps): Cue[] => [
  { frame: p.inFrames, kind: "land", weight: "hero", sfx: "click", label: "brackets lock" },
];

/** The box the brackets occupy at rest, as shares of a 1080×1920 frame (the face sits in its hole). */
export const lockedOnBracketsBox = (p: LockedOnBracketsProps) => {
  const half = restHalf(p);
  return {
    x: (p.anchorX - half.w) / 1080,
    y: (p.anchorY - half.h) / 1920,
    w: (2 * half.w) / 1080,
    h: (2 * half.h) / 1920,
  };
};

/** The four corner strokes at rest, as polylines in px at 1080 wide (for drawing and for the face-clearance test). */
export const lockedOnBracketsCorners = (p: LockedOnBracketsProps, scale = 1): [number, number][][] => {
  const half = restHalf(p);
  const w = half.w * scale;
  const h = half.h * scale;
  const arm = p.armShare * 2 * Math.min(half.w, half.h) * scale;
  return [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ].map(([sx, sy]) => [
    [p.anchorX + sx! * w, p.anchorY + sy! * h - sy! * arm],
    [p.anchorX + sx! * w, p.anchorY + sy! * h],
    [p.anchorX + sx! * w - sx! * arm, p.anchorY + sy! * h],
  ]);
};

export const LockedOnBrackets: React.FC<LockedOnBracketsProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const unit = width / 1080;
  const state = lockedOnBracketsState(frame, p);
  const corners = lockedOnBracketsCorners(p, state.spread * state.zoom);
  const stroke = p.strokePx * unit;
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        style={{
          position: "absolute",
          inset: 0,
          opacity: state.opacity,
          // A soft dark edge keeps a thin light stroke legible on bright footage.
          filter: `drop-shadow(0 ${2 * unit}px ${6 * unit}px rgba(0,0,0,0.45))`,
        }}
      >
        {corners.map((line, index) => (
          <polyline
            key={index}
            points={line.map(([x, y]) => `${x * unit},${y * unit}`).join(" ")}
            fill="none"
            stroke={p.color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </svg>
    </AbsoluteFill>
  );
};

/** Preview: the camera move and its brackets together, as a plan pairs them. */
export const CamLockedOnPreview: React.FC<CamLockedOnProps> = (p) => {
  const { width, height } = useVideoConfig();
  const face = { x: p.originX, y: p.originY, w: lockedOnBracketsDefaults.faceWidth / 1080 };
  return (
    <CameraPreview
      state={(f) => camLockedOnAt(f - PREVIEW_LEAD, p)}
      plate={<ReelPreviewPlate face={face} />}
      front={
        <Sequence from={PREVIEW_LEAD} layout="none">
          <LockedOnBrackets
            {...lockedOnBracketsDefaults}
            ground="transparent"
            anchorX={p.originX * 1080}
            anchorY={(p.originY * 1080 * height) / width}
            faceWidth={(previewFaceWidth(face, width, height) * 1080) / width}
            zoom={p.scale}
            inFrames={p.inFrames}
            holdFrames={p.holdFrames}
            exitFrames={p.releaseFrames}
          />
        </Sequence>
      }
    />
  );
};
const PREVIEW_LEAD = 8;

/** Preview and overlay component: on a dark preview ground a neutral oval stands where the face would be. */
export const LockedOnBracketsPreview: React.FC<LockedOnBracketsProps> = (p) => (
  <AbsoluteFill style={{ backgroundColor: p.ground }}>
    {p.ground === "transparent" ? null : (
      <FacePlaceholder anchorX={p.anchorX} anchorY={p.anchorY} faceWidth={p.faceWidth} />
    )}
    <LockedOnBrackets {...p} ground="transparent" />
  </AbsoluteFill>
);

export const LockedOnBracketsOnPlate: React.FC<LockedOnBracketsProps> = (p) => {
  const { width, height } = useVideoConfig();
  const face = { x: p.anchorX / 1080, y: p.anchorY / 1920, w: p.faceWidth / 1080 };
  return (
    <>
      <ReelPreviewPlate face={face} />
      <LockedOnBrackets
        {...p}
        ground="transparent"
        anchorY={(face.y * 1080 * height) / width}
        faceWidth={(previewFaceWidth(face, width, height) * 1080) / width}
      />
    </>
  );
};

/** A neutral oval where the face would be, so the preview shows the brackets' clearance. */
const FacePlaceholder: React.FC<{ anchorX: number; anchorY: number; faceWidth: number }> = (p) => {
  const { width } = useVideoConfig();
  const unit = width / 1080;
  return (
    <div
      style={{
        position: "absolute",
        left: (p.anchorX - p.faceWidth / 2) * unit,
        top: (p.anchorY - p.faceWidth * 0.6) * unit,
        width: p.faceWidth * unit,
        height: p.faceWidth * 1.2 * unit,
        borderRadius: "50%",
        background: "radial-gradient(circle at 50% 40%, #6b6f78, #3a3d44)",
      }}
    />
  );
};
