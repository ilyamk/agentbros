import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { cameraCss, combineCameras } from "../../../fx-camera";
import type { CameraState, Cue } from "../../types";
import { LightPortrait } from "./LightPortrait";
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
