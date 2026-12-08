import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { cameraCss, combineCameras } from "../../../fx-camera";
import type { CameraState, Cue } from "../../types";
import { LightPortrait, PORTRAIT_FACE } from "./LightPortrait";
import { LOOKS, envelope, lookFilter } from "./looks";

/**
 * A mood grade on the footage itself: the timeline's camera layer chains the look's CSS filter onto the picture (and
 * the behind-subject plate with it), easing in over a few frames, holding and easing out. Captions stay ungraded.
 */
export const moodGradeSchema = z.object({
  look: z.enum(LOOKS).default("moody"),
  /** Strength of the look at the hold, 0..1; 1 is the full look. */
  amount: z.number().min(0.2).max(1).default(1),
  inFrames: z.number().int().min(1).max(20).default(6),
  holdFrames: z.number().int().min(0).max(450).default(60),
  exitFrames: z.number().int().min(0).max(30).default(10),
});
export type MoodGradeProps = z.infer<typeof moodGradeSchema>;
export const moodGradeDefaults = moodGradeSchema.parse({});
export const moodGradeFrames = (p: MoodGradeProps) => p.inFrames + p.holdFrames + p.exitFrames;

/** The grade's strength at `frame` (0..1 of `amount`). */
export const moodGradeState = (frame: number, p: MoodGradeProps): { strength: number } => ({
  strength: p.amount * envelope(frame, p.inFrames, p.holdFrames, p.exitFrames),
});

export const moodGradeAt = (frame: number, p: MoodGradeProps): CameraState => {
  const filter = lookFilter(p.look, moodGradeState(frame, p).strength);
  return { scale: 1, x: 0, y: 0, ...(filter ? { filter } : {}) };
};

export const moodGradeCues = (p: MoodGradeProps): Cue[] => [
  { frame: p.inFrames, kind: "hit", weight: "hero", sfx: "whoosh", label: "grade lands" },
];

/** Preview: the portrait plate under the grade, as the camera layer applies it. */
export const MoodGradePreview: React.FC<MoodGradeProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const state = combineCameras([moodGradeAt(frame, p)]);
  return (
    <AbsoluteFill style={{ overflow: "hidden", backgroundColor: "#0b0b0c" }}>
      <AbsoluteFill style={cameraCss(state, width, height)}>
        <LightPortrait />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------ vignette ---------------------------------- */

/**
 * `fx-mood-grade-vignette`, the front half of a moody (or bw) grade: the frame's edges close in to black around the
 * speaker on the grade's own envelope, so the mood change reads at a glance even on a high-key shot. A camera state
 * carries only a CSS filter, which cannot darken by position, so the vignette is a full-frame layer drawn directly
 * over the picture. `anchorX`/`anchorY` are the face centre in output pixels; the face itself stays untouched.
 */
export const moodGradeVignetteSchema = z.object({
  anchorX: z.number().min(0).max(1920).default(PORTRAIT_FACE.x),
  anchorY: z.number().min(0).max(1920).default(PORTRAIT_FACE.y),
  /** Darkness at the frame's corners at the hold, 0..0.8. */
  strength: z.number().min(0).max(0.8).default(0.5),
  /** Radius of the clear centre around the face, as a share of the frame's width. */
  clear: z.number().min(0.2).max(0.8).default(0.42),
  inFrames: z.number().int().min(1).max(20).default(6),
  holdFrames: z.number().int().min(0).max(450).default(60),
  exitFrames: z.number().int().min(0).max(30).default(10),
  /** Paints a preview plate under the block; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("#0b0b0c"),
});
export type MoodGradeVignetteProps = z.infer<typeof moodGradeVignetteSchema>;
export const moodGradeVignetteDefaults = moodGradeVignetteSchema.parse({});
export const moodGradeVignetteFrames = (p: MoodGradeVignetteProps) => p.inFrames + p.holdFrames + p.exitFrames;

/** The vignette's darkness at the corners at `frame`. */
export const moodGradeVignetteState = (frame: number, p: MoodGradeVignetteProps): { darkness: number } => ({
  darkness: p.strength * envelope(frame, p.inFrames, p.holdFrames, p.exitFrames),
});

export const moodGradeVignetteCues = (p: MoodGradeVignetteProps): Cue[] => [
  // The grade carries the sound; the vignette lands with it, silently.
  { frame: p.inFrames, kind: "hit", weight: "hero", sfx: "none", label: "edges close in" },
];

export const MoodGradeVignette: React.FC<MoodGradeVignetteProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const unit = width / 1080;
  const { darkness } = moodGradeVignetteState(frame, p);
  const ax = p.anchorX * unit;
  const ay = p.anchorY * unit;
  const rx = width * p.clear;
  // Far enough to reach the farthest corner, so the ramp ends at the frame's edge.
  const reach = Math.max(
    Math.hypot(ax, ay),
    Math.hypot(width - ax, ay),
    Math.hypot(ax, height - ay),
    Math.hypot(width - ax, height - ay),
  );
  const clearShare = Math.min(0.9, rx / reach);
  return (
    <AbsoluteFill>
      {p.ground !== "transparent" ? (
        <AbsoluteFill style={{ backgroundColor: p.ground }}>
          <MoodGradePreview {...moodGradeDefaults} />
        </AbsoluteFill>
      ) : null}
      {darkness > 0 ? (
        <AbsoluteFill
          style={{
            background: `radial-gradient(circle ${reach}px at ${ax}px ${ay}px, rgba(0,0,0,0) ${(clearShare * 100).toFixed(1)}%, rgba(0,0,0,${(darkness * 0.55).toFixed(3)}) ${((clearShare + (1 - clearShare) * 0.55) * 100).toFixed(1)}%, rgba(0,0,0,${darkness.toFixed(3)}) 100%)`,
          }}
        />
      ) : null}
    </AbsoluteFill>
  );
};
