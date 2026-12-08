import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { cyrillicCondensedFont } from "../../../../lib/fonts-cyrillic";
import { useFittedFontSize } from "../../../text";
import { intentCurves, progress } from "../../../timing";
import type { Cue } from "../../types";
import { LightPortrait } from "./LightPortrait";
import { LOOKS, lookFilter } from "./looks";

/**
 * Before/after on the footage itself: a seam sweeps across the frame and the side it has passed is graded. The graded
 * side is a front-layer rectangle whose `backdrop-filter` grades the picture under it, so no second copy of the
 * footage is needed; a thin bright seam with a slider knob and two small labels name the sides. It must sit on a front
 * layer directly over the picture: an ancestor with opacity, filter, mask or blend would stop the backdrop filter.
 */
export const gradeSwipeSchema = z.object({
  look: z.enum(LOOKS).default("bw"),
  /** Strength of the graded side's look, 0..1. */
  amount: z.number().min(0.2).max(1).default(1),
  /** The edge the seam starts from; the graded side grows from it. */
  from: z.enum(["left", "right"]).default("left"),
  /** Where the seam rests, as a share of the frame width from `from` (1 grades the whole frame). */
  restShare: z.number().min(0.2).max(1).default(0.5),
  /** Height of the seam's knob, in output px at 1080 wide. */
  knobY: z.number().min(0).max(1920).default(1180),
  seam: z.string().default("#FFF4E0"),
  beforeLabel: z.string().max(14).default("BEFORE"),
  afterLabel: z.string().max(14).default("AFTER"),
  sweepFrames: z.number().int().min(4).max(40).default(16),
  holdFrames: z.number().int().min(0).max(450).default(54),
  exitFrames: z.number().int().min(0).max(20).default(10),
  /** Paints a preview plate under the block; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("#0b0b0c"),
});
export type GradeSwipeProps = z.infer<typeof gradeSwipeSchema>;
export const gradeSwipeDefaults = gradeSwipeSchema.parse({});
export const gradeSwipeFrames = (p: GradeSwipeProps) => p.sweepFrames + p.holdFrames + p.exitFrames;

/**
 * Seam position (share of the width from `from`), graded strength and the seam's and labels' opacity at `frame`. The
 * seam travels on the snap curve; on the exit the grade and the seam fade together, the picture returning untouched.
 */
export const gradeSwipeState = (
  frame: number,
  p: GradeSwipeProps,
): { seam: number; strength: number; seamOpacity: number; labels: number } => {
  if (frame < 0) return { seam: 0, strength: 0, seamOpacity: 0, labels: 0 };
  const seam = p.restShare * progress(frame, 0, p.sweepFrames, intentCurves.snap);
  const exitAt = p.sweepFrames + p.holdFrames;
  const out = p.exitFrames > 0 ? progress(frame, exitAt, p.exitFrames, intentCurves.glide) : frame >= exitAt ? 1 : 0;
  const keep = 1 - out;
  const labels = progress(frame, p.sweepFrames - 4, 6, intentCurves.brake) * keep;
  return {
    seam,
    strength: p.amount * Math.min(1, frame / 2) * keep,
    seamOpacity: Math.min(1, (frame + 1) / 3) * keep,
    labels,
  };
};

export const gradeSwipeCues = (p: GradeSwipeProps): Cue[] => [
  { frame: 0, kind: "reveal", weight: "support", sfx: "whoosh", label: "seam starts" },
  { frame: p.sweepFrames, kind: "stop", weight: "hero", sfx: "click", label: "seam rests" },
];

const Label: React.FC<{ text: string; x: number; y: number; align: "left" | "right"; unit: number; o: number }> = ({
  text,
  x,
  y,
  align,
  unit,
  o,
}) => {
  const fitted = useFittedFontSize({
    text,
    withinWidth: 180 * unit,
    fontFamily: cyrillicCondensedFont,
    fontWeight: 800,
    letterSpacing: "0.12em",
  });
  if (fitted === null || o <= 0) return null;
  const size = Math.min(fitted, 48 * unit);
  return (
    <div
      style={{
        position: "absolute",
        top: y,
        ...(align === "left" ? { left: x } : { right: x }),
        padding: `${size * 0.28}px ${size * 0.6}px ${size * 0.18}px`,
        borderRadius: size,
        backgroundColor: "rgba(14,13,16,0.62)",
        color: "#FFF4E0",
        fontFamily: cyrillicCondensedFont,
        fontWeight: 800,
        fontSize: size,
        lineHeight: 1,
        letterSpacing: "0.12em",
        whiteSpace: "pre",
        opacity: o,
        transform: `translateY(${(1 - o) * 12 * unit}px)`,
      }}
    >
      {text}
    </div>
  );
};

export const GradeSwipe: React.FC<GradeSwipeProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const unit = width / 1080;
  const s = gradeSwipeState(frame, p);
  const gradedW = s.seam * width;
  const seamX = p.from === "left" ? gradedW : width - gradedW;
  const filter = lookFilter(p.look, s.strength);
  const line = Math.max(2, 4 * unit);
  const knob = 64 * unit;
  const labelTop = 300 * (height / 1920);
  const labelInset = 150 * unit;
  const gradedOnLeft = p.from === "left";
  return (
    <AbsoluteFill>
      {p.ground !== "transparent" ? (
        <AbsoluteFill style={{ backgroundColor: p.ground }}>
          <LightPortrait />
        </AbsoluteFill>
      ) : null}
      {filter && gradedW > 0.5 ? (
        <div
          style={{
            position: "absolute",
            top: 0,
            height,
            left: gradedOnLeft ? 0 : width - gradedW,
            width: gradedW,
            backdropFilter: filter,
            WebkitBackdropFilter: filter,
          }}
        />
      ) : null}
      {s.seamOpacity > 0 && s.seam > 0 && s.seam < 1 ? (
        <>
          <div
            style={{
              position: "absolute",
              top: 0,
              height,
              left: seamX - line / 2,
              width: line,
              backgroundColor: p.seam,
              opacity: s.seamOpacity,
              boxShadow: `0 0 ${12 * unit}px rgba(255,240,215,0.7), 0 0 ${3 * unit}px rgba(0,0,0,0.35)`,
            }}
          />
          <svg
            width={knob}
            height={knob}
            viewBox="0 0 64 64"
            style={{
              position: "absolute",
              left: seamX - knob / 2,
              top: p.knobY * unit - knob / 2,
              opacity: s.seamOpacity,
              filter: `drop-shadow(0 ${4 * unit}px ${10 * unit}px rgba(0,0,0,0.35))`,
            }}
            aria-hidden
          >
            <circle cx={32} cy={32} r={29} fill={p.seam} />
            <path
              d="M 26 22 L 17 32 L 26 42 M 38 22 L 47 32 L 38 42"
              stroke="#1a1816"
              strokeWidth={4.5}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </>
      ) : null}
      {p.restShare < 1 ? (
        <>
          <Label
            text={gradedOnLeft ? p.afterLabel : p.beforeLabel}
            x={labelInset}
            y={labelTop}
            align="left"
            unit={unit}
            o={s.labels}
          />
          <Label
            text={gradedOnLeft ? p.beforeLabel : p.afterLabel}
            x={labelInset}
            y={labelTop}
            align="right"
            unit={unit}
            o={s.labels}
          />
        </>
      ) : null}
    </AbsoluteFill>
  );
};
