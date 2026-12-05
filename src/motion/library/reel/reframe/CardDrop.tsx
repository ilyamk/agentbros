import React from "react";
import { z } from "zod";
import { intentCurves, progress } from "../../../timing";
import type { CameraState, Cue } from "../../types";
import { CameraPreview } from "../camera/CameraPreview";
import { REFRAME_PALETTE, type Inset } from "./reframe-math";

/**
 * `re-card-drop`: the picture shrinks into a frame-shaped card that flies up out of the frame and drops back in onto a
 * coloured ground, landing with one rebound. The card keeps the frame's shape (equal shares on both axes), so the whole
 * picture shows, unsquashed and uncropped. For a transition between two thoughts or the start of an example.
 *
 * The tilt: `cardDropTilt` gives the card's roll per frame (swinging in the air, resting a few degrees off level); the
 * timeline rolls the inset card about its centre (`inset.rotate`).
 */

export const reCardDropSchema = z.object({
  /** The card's size as a share of the frame, the same on both axes so the frame's shape is kept. */
  shrink: z.number().min(0.5).max(0.85).default(0.7),
  /** The card's resting top edge as a share of the frame height. */
  top: z.number().min(0.04).max(0.25).default(0.12),
  /** How high the card rebounds after it lands, as a share of the frame height. */
  bounce: z.number().min(0).max(0.08).default(0.035),
  /** The card's resting roll in degrees, and its roll in the air (the inset's `rotate`). */
  tiltDeg: z.number().min(-6).max(6).default(-2.5),
  swingDeg: z.number().min(-12).max(12).default(7),
  radius: z.number().min(0).max(80).default(36),
  shadow: z.number().min(0).max(0.8).default(0.4),
  groundColor: z.string().default(REFRAME_PALETTE.mist),
  /** Frames to shrink and lift out of the top, to fall back in, and for the rebound (up and down again). */
  liftFrames: z.number().int().min(3).max(20).default(6),
  dropFrames: z.number().int().min(4).max(20).default(9),
  reboundFrames: z.number().int().min(2).max(16).default(8),
  holdFrames: z.number().int().min(0).max(450).default(48),
  exitFrames: z.number().int().min(0).max(30).default(10),
  originX: z.number().min(0).max(1).default(0.5),
  originY: z.number().min(0).max(1).default(0.4),
});
export type ReCardDropProps = z.infer<typeof reCardDropSchema>;
export const reCardDropDefaults = reCardDropSchema.parse({});
export const reCardDropFrames = (p: ReCardDropProps) =>
  p.liftFrames + p.dropFrames + p.reboundFrames + p.holdFrames + p.exitFrames;

/** The frame the card first touches its resting place (the hero). */
export const cardDropLandFrame = (p: ReCardDropProps) => p.liftFrames + p.dropFrames;

/** The card's size (share of the frame) and top edge on a frame, or null at full frame. */
export const cardDropGeometry = (frame: number, p: ReCardDropProps): { size: number; top: number } | null => {
  const land = cardDropLandFrame(p);
  const exitAt = land + p.reboundFrames + p.holdFrames;
  const end = exitAt + p.exitFrames;
  if (frame <= 0 || frame >= end) return null;
  // Out of the top, but a quarter of the card stays in: the frame never empties (an empty ground reads as a drop-out).
  const above = -p.shrink * 0.75;
  if (frame < p.liftFrames) {
    // Shrinks toward the card and is pulled up out of the frame.
    // Thrown up and slowing to the top (a plain ease-out: `snap` got there in two frames and then hung).
    const u = progress(frame, 0, p.liftFrames, "linear");
    const t = u * (2 - u);
    const size = 1 - (1 - p.shrink) * t;
    return { size, top: above * t };
  }
  if (frame < land) {
    // Falls back in under gravity, fastest at the hit (no intent curve accelerates into its end). It is thrown down
    // rather than released from rest (a third of the speed at once), so the card never hangs at the top edge.
    const u = progress(frame, p.liftFrames, p.dropFrames, "linear");
    const t = u * (0.35 + 0.65 * u);
    return { size: p.shrink, top: above + (p.top - above) * t };
  }
  if (frame < land + p.reboundFrames) {
    // One rebound: rises on `brake` and falls back on `snap`.
    const half = p.reboundFrames / 2;
    const up =
      frame < land + half
        ? progress(frame, land, half, intentCurves.brake)
        : 1 - progress(frame, land + half, half, intentCurves.snap);
    return { size: p.shrink, top: p.top - p.bounce * up };
  }
  if (frame < exitAt) return { size: p.shrink, top: p.top };
  const t = progress(frame, exitAt, p.exitFrames, intentCurves.glide);
  return { size: p.shrink + (1 - p.shrink) * t, top: p.top * (1 - t) };
};

/** The card's roll in degrees: swings in the air, lands at the resting tilt with one give, levels on the exit. */
export const cardDropTilt = (frame: number, p: ReCardDropProps): number => {
  const land = cardDropLandFrame(p);
  const exitAt = land + p.reboundFrames + p.holdFrames;
  if (frame <= 0 || frame >= exitAt + p.exitFrames) return 0;
  if (frame < land) return p.swingDeg * progress(frame, 0, p.liftFrames, intentCurves.snap);
  if (frame < exitAt) return p.swingDeg + (p.tiltDeg - p.swingDeg) * progress(frame, land, 10, intentCurves.settle);
  return p.tiltDeg * (1 - progress(frame, exitAt, p.exitFrames, intentCurves.glide));
};

/** Motion blur (px at 1080 wide) on the picture from the card's vertical speed: on the fast frames of the fall only. */
export const cardDropBlur = (frame: number, p: ReCardDropProps): number => {
  const now = cardDropGeometry(frame, p);
  const before = cardDropGeometry(frame - 1, p);
  if (!now || !before) return 0;
  const speed = Math.abs(now.top - before.top) * 1920;
  const blur = Math.min(6, speed * 0.03);
  return blur > 1 ? Number(blur.toFixed(2)) : 0;
};

export const reCardDropAt = (frame: number, p: ReCardDropProps): CameraState => {
  const base: CameraState = { scale: 1, x: 0, y: 0, originX: p.originX, originY: p.originY };
  const g = cardDropGeometry(frame, p);
  if (!g) return base;
  const blur = cardDropBlur(frame, p);
  const amount = Math.min(1, (1 - g.size) / (1 - p.shrink));
  const inset: Inset = {
    x: (1 - g.size) / 2,
    y: g.top,
    w: g.size,
    h: g.size,
    radius: p.radius * amount,
    shadow: p.shadow * amount,
    ground: p.groundColor,
    rotate: cardDropTilt(frame, p),
  };
  return { ...base, ...(blur > 0 ? { blur } : {}), inset };
};

export const reCardDropCues = (p: ReCardDropProps): Cue[] => [
  { frame: 1, kind: "exit", weight: "support", sfx: "whoosh", label: "card flies up" },
  { frame: cardDropLandFrame(p), kind: "land", weight: "hero", sfx: "impact", label: "card lands" },
];

export const ReCardDropPreview: React.FC<ReCardDropProps> = (p) => (
  <CameraPreview state={(f) => reCardDropAt(f - 6, p)} face={{ x: p.originX, y: p.originY, w: 0.42 }} />
);
