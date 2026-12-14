import React from "react";
import { z } from "zod";
import { zoomBlur } from "../../../fx-camera";
import { intentCurves, progress } from "../../../timing";
import type { CameraState, Cue } from "../../types";
import { CameraPreview } from "./CameraPreview";
import { ReelPreviewPlate } from "../preview-plate";

/**
 * `cam-shoulder-zoom`: a push toward the speaker's shoulder corner on the card's side. The zoom origin is that shoulder
 * (the `shoulder-left`/`shoulder-right` anchor), so the shoulder holds still while the face slides away from it, and a
 * small extra slide (never more than the zoom's margin, so no edge shows) opens the card's side further. A card
 * anchored on the same shoulder (`type-lower-third`, `stamp`) lands in the room it leaves.
 */

const Unit = z.number().min(0).max(1);

export const camShoulderZoomSchema = z.object({
  /** Zoom at the hold. */
  scale: z.number().min(1.08).max(1.5).default(1.18),
  /** The side the card goes on: the camera pushes toward this shoulder and the face slides to the other side. */
  side: z.enum(["left", "right"]).default("right"),
  /** The shoulder on the card's side, as shares of the frame; the fx compiler fills it from the shoulder anchor. */
  originX: Unit.default(0.8),
  originY: Unit.default(0.62),
  /** Extra slide of the face away from the card, as a share of the frame width (capped by the zoom's margin). */
  slide: z.number().min(0).max(0.15).default(0.03),
  inFrames: z.number().int().min(4).max(30).default(10),
  holdFrames: z.number().int().min(0).max(450).default(50),
  releaseFrames: z.number().int().min(0).max(30).default(10),
  blur: z.boolean().default(true),
});
export type CamShoulderZoomProps = z.infer<typeof camShoulderZoomSchema>;
export const camShoulderZoomDefaults = camShoulderZoomSchema.parse({});
export const camShoulderZoomFrames = (p: CamShoulderZoomProps) => p.inFrames + p.holdFrames + p.releaseFrames;

/** 0 → 1 → 0: in on `brake` (thrown toward the shoulder), hold, back on `glide`. */
const amountAt = (frame: number, p: CamShoulderZoomProps): number => {
  if (frame < 0) return 0;
  if (frame < p.inFrames) return progress(frame, 0, p.inFrames, intentCurves.brake);
  const releaseAt = p.inFrames + p.holdFrames;
  if (frame < releaseAt) return 1;
  if (p.releaseFrames === 0 || frame >= releaseAt + p.releaseFrames) return 0;
  return 1 - progress(frame, releaseAt, p.releaseFrames, intentCurves.glide);
};

const origin = (p: CamShoulderZoomProps) => ({
  x: Math.min(0.95, Math.max(0.05, p.originX)),
  // At least 0.55: an origin above that lifts the crown past the top edge as the picture grows.
  y: Math.min(0.9, Math.max(0.55, p.originY)),
});

export const camShoulderZoomAt = (frame: number, p: CamShoulderZoomProps): CameraState => {
  const logAt = (f: number) => Math.log(p.scale) * amountAt(f, p);
  const scale = Math.exp(logAt(frame));
  const o = origin(p);
  const toCard = p.side === "right" ? 1 : -1;
  // A slide away from the card stays inside the zoom's margin on the card's edge: −(1−o)(s−1) ≤ x ≤ o(s−1).
  const margin = toCard > 0 ? (1 - o.x) * (scale - 1) : o.x * (scale - 1);
  return {
    scale,
    x: -toCard * Math.min(p.slide * amountAt(frame, p), margin),
    y: 0,
    originX: o.x,
    originY: o.y,
    blur: p.blur ? zoomBlur(logAt, frame, 1080, 8) : 0,
  };
};

export const camShoulderZoomCues = (p: CamShoulderZoomProps): Cue[] => [
  { frame: p.inFrames, kind: "land", weight: "hero", sfx: "none", label: "push reaches the shoulder" },
];

export const CamShoulderZoomPreview: React.FC<CamShoulderZoomProps> = (p) => (
  <CameraPreview
    state={(f) => camShoulderZoomAt(f - 8, p)}
    plate={<ReelPreviewPlate face={{ x: 0.48, y: 0.38, w: 0.33 }} detail={{ x: p.originX, y: p.originY }} />}
  />
);
