import type { TransitionPresentation, TransitionPresentationComponentProps } from "@remotion/transitions";
import React from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";
import { clamp01 } from "./shared";

/**
 * match-cut: the two shots either side of a cut meet on the speaker's face. The outgoing picture pushes in on its face
 * and slides it toward the meeting point, the cut lands at the deepest frame, and the incoming picture starts at the
 * same scale and place and settles back out to rest, a short zoom blur hiding the seam. 6–12 frames
 * (CUT_PRESENTATIONS); the zoom stays at or under 1.3 so it stays under 2× with a recut's 1.1 punch-in. Drawn by
 * TimelineCutPresentation; there is no library item.
 */

export const MATCH_CUT_PEAK = 0.5;
/** Deepest push the presentation allows. */
export const MATCH_CUT_MAX_SCALE = 1.3;

export type MatchCutOptions = {
  /** The outgoing shot's face, shares of the frame (also the push's origin). */
  originX: number;
  originY: number;
  /** The incoming shot's face, shares of the frame; equal to the origin when both shots frame the face alike. */
  toX: number;
  toY: number;
  /** Push at the cut, at most MATCH_CUT_MAX_SCALE. */
  scale: number;
  /** Zoom blur at the cut, px at 1080 wide. */
  maxBlur: number;
};

/**
 * The picture's scale, offset (shares of the frame) and blur at seam progress `p` for one side: the outgoing side
 * accelerates into the cut, the incoming one brakes out of it, and both stand at the same scale with the face on the
 * same point at the cut. Pure.
 */
export const matchCutState = (
  p: number,
  direction: "entering" | "exiting",
  o: MatchCutOptions,
): { scale: number; x: number; y: number; blur: number } => {
  const scale = Math.min(MATCH_CUT_MAX_SCALE, Math.max(1, o.scale));
  const midX = (o.originX + o.toX) / 2;
  const midY = (o.originY + o.toY) / 2;
  if (direction === "exiting") {
    // A cubic in, not an expo: the push must be seen building over the frames before the cut.
    const t = clamp01(p / MATCH_CUT_PEAK) ** 2.4;
    return {
      scale: Math.exp(Math.log(scale) * t),
      x: (midX - o.originX) * t,
      y: (midY - o.originY) * t,
      blur: o.maxBlur * t,
    };
  }
  const u = 1 - (1 - clamp01((p - MATCH_CUT_PEAK) / (1 - MATCH_CUT_PEAK))) ** 2.6;
  return {
    scale: Math.exp(Math.log(scale) * (1 - u)),
    x: (midX - o.toX) * (1 - u),
    y: (midY - o.toY) * (1 - u),
    blur: o.maxBlur * (1 - u),
  };
};

const MatchCutPresentation: React.FC<TransitionPresentationComponentProps<MatchCutOptions>> = ({
  children,
  presentationProgress: p,
  presentationDirection,
  passedProps,
}) => {
  const { width, height } = useVideoConfig();
  if (presentationDirection === "exiting") {
    if (p >= MATCH_CUT_PEAK) return null;
    if (p <= 0) return <AbsoluteFill>{children}</AbsoluteFill>;
  } else {
    if (p < MATCH_CUT_PEAK) return null;
    if (p >= 1) return <AbsoluteFill>{children}</AbsoluteFill>;
  }
  const s = matchCutState(p, presentationDirection, passedProps);
  const ox = presentationDirection === "exiting" ? passedProps.originX : passedProps.toX;
  const oy = presentationDirection === "exiting" ? passedProps.originY : passedProps.toY;
  const blur = s.blur * (width / 1080);
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          transform: `translate(${s.x * width}px, ${s.y * height}px) scale(${s.scale})`,
          transformOrigin: `${ox * 100}% ${oy * 100}%`,
          ...(blur > 0.4 ? { filter: `blur(${blur.toFixed(2)}px)` } : {}),
        }}
      >
        {children}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const matchCut = ({
  originX = 0.5,
  originY = 0.34,
  toX,
  toY,
  scale = 1.2,
  maxBlur = 9,
}: Partial<MatchCutOptions> = {}): TransitionPresentation<MatchCutOptions> => ({
  component: MatchCutPresentation,
  props: {
    originX,
    originY,
    toX: toX ?? originX,
    toY: toY ?? originY,
    scale: Math.min(MATCH_CUT_MAX_SCALE, Math.max(1, scale)),
    maxBlur,
  },
});
