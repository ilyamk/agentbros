import React from "react";
import { z } from "zod";
import { intentCurves, progress } from "../../../timing";
import type { CameraState, Cue } from "../../types";
import { CameraPreview } from "./CameraPreview";
import { ReelPreviewPlate } from "../preview-plate";
import { coverScale, rollPivot } from "./camera-cover";

/**
 * `cam-dutch-tilt`: the frame snaps to a 4–8° roll on the beat (one overshoot, `punch`), holds the unease, and eases
 * level again (`glide`). The roll turns about the face, and the zoom on every frame is the least that keeps the
 * rotated picture over the frame's corners in vertical, square and landscape, so no edge ever shows.
 */

const Unit = z.number().min(0).max(1);

export const camDutchTiltSchema = z.object({
  /** Roll at the hold, in degrees. */
  angleDeg: z.number().min(4).max(8).default(6),
  /** Clockwise (right) or counter-clockwise (left). */
  direction: z.enum(["right", "left"]).default("right"),
  snapFrames: z.number().int().min(2).max(10).default(4),
  holdFrames: z.number().int().min(0).max(450).default(16),
  releaseFrames: z.number().int().min(0).max(30).default(12),
  /** The face, as shares of the frame; the fx compiler fills it from the `face` anchor. */
  originX: Unit.default(0.5),
  originY: Unit.default(0.42),
});
export type CamDutchTiltProps = z.infer<typeof camDutchTiltSchema>;
export const camDutchTiltDefaults = camDutchTiltSchema.parse({});
export const camDutchTiltFrames = (p: CamDutchTiltProps) => p.snapFrames + p.holdFrames + p.releaseFrames;

/** Roll in degrees at `frame`: snaps in on `punch` (passes the angle once), holds, glides level. */
export const dutchTiltAngle = (frame: number, p: CamDutchTiltProps): number => {
  const sign = p.direction === "right" ? 1 : -1;
  if (frame < 0) return 0;
  let amount: number;
  if (frame < p.snapFrames) amount = progress(frame, 0, p.snapFrames, intentCurves.punch);
  else if (frame < p.snapFrames + p.holdFrames) amount = 1;
  else if (p.releaseFrames === 0 || frame >= p.snapFrames + p.holdFrames + p.releaseFrames) amount = 0;
  else amount = 1 - progress(frame, p.snapFrames + p.holdFrames, p.releaseFrames, intentCurves.glide);
  return sign * p.angleDeg * amount;
};

/** A hair over the exact cover, so rounding at the corners never shows a pixel of the edge. */
const COVER_MARGIN = 1.006;

export const camDutchTiltAt = (frame: number, p: CamDutchTiltProps): CameraState => {
  const rotate = dutchTiltAngle(frame, p);
  const pivot = rollPivot(p.originX, p.originY);
  return {
    scale: rotate === 0 ? 1 : coverScale(rotate, pivot.x, pivot.y) * COVER_MARGIN,
    x: 0,
    y: 0,
    rotate,
    originX: pivot.x,
    originY: pivot.y,
  };
};

export const camDutchTiltCues = (p: CamDutchTiltProps): Cue[] => [
  { frame: p.snapFrames, kind: "hit", weight: "hero", sfx: "whoosh", label: "frame tilts" },
];

export const CamDutchTiltPreview: React.FC<CamDutchTiltProps> = (p) => (
  <CameraPreview
    state={(f) => camDutchTiltAt(f - 8, p)}
    plate={<ReelPreviewPlate mode="apparatus" face={{ x: p.originX, y: p.originY, w: 0.41 }} />}
  />
);
