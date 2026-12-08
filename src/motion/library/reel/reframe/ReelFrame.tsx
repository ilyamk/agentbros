import { Bookmark, Heart, MessageCircle, Send } from "lucide-static";
import React from "react";
import { AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { primaryFont } from "../../../../lib/fonts";
import { useFittedFontSize } from "../../../text";
import { intentCurves, progress } from "../../../timing";
import type { CameraState, Cue } from "../../types";
import { CameraPreview } from "../camera/CameraPreview";
import { FULL_FRAME, REFRAME_PALETTE, SAFE, framePicture, mixInset, type Box, type Inset } from "./reframe-math";

/**
 * `re-reel-frame`: the picture shrinks into a frame-shaped card on a dark ground, and `re-reel-frame-chrome`, the
 * drawing half, dresses it as a generic vertical video: a progress bar along its bottom, a rail of like, comment, share
 * and save outlines (lucide-static icons) on its right, a placeholder handle and a one-line caption. Generic only: no
 * platform's logo, name, colours or exact layout. Every element sits inside the safe zone.
 */

/** The card both halves share; set them the same on both. */
const cardShape = {
  /** The card's size as a share of the frame, the same on both axes so the picture is neither cropped nor squashed. */
  size: z.number().min(0.6).max(0.78).default(0.7),
  /** The card's top edge as a share of the frame height. */
  top: z.number().min(0.03).max(0.15).default(0.085),
};

export const reReelFrameSchema = z.object({
  ...cardShape,
  radius: z.number().min(0).max(80).default(34),
  shadow: z.number().min(0).max(0.8).default(0.45),
  groundColor: z.string().default(REFRAME_PALETTE.navy),
  originX: z.number().min(0).max(1).default(0.5),
  originY: z.number().min(0).max(1).default(0.4),
  inFrames: z.number().int().min(4).max(30).default(10),
  holdFrames: z.number().int().min(0).max(450).default(80),
  exitFrames: z.number().int().min(0).max(30).default(10),
});
export type ReReelFrameProps = z.infer<typeof reReelFrameSchema>;
export const reReelFrameDefaults = reReelFrameSchema.parse({});
export const reReelFrameFrames = (p: ReReelFrameProps) => p.inFrames + p.holdFrames + p.exitFrames;

/** The card at rest, centred, as shares of the frame. */
export const reelFrameCard = (p: Pick<ReReelFrameProps, "size" | "top">): Box => ({
  x: (1 - p.size) / 2,
  y: p.top,
  w: p.size,
  h: p.size,
});

/** 0 → 1 → 0: in on `brake` (thrown into place), hold, back to full on `glide`. */
export const reelFrameAmount = (frame: number, p: ReReelFrameProps): number => {
  if (frame <= 0) return 0;
  if (frame < p.inFrames) return progress(frame, 0, p.inFrames, intentCurves.brake);
  const exitAt = p.inFrames + p.holdFrames;
  if (frame < exitAt) return 1;
  if (p.exitFrames === 0 || frame >= exitAt + p.exitFrames) return 0;
  return 1 - progress(frame, exitAt, p.exitFrames, intentCurves.glide);
};

export const reReelFrameAt = (frame: number, p: ReReelFrameProps): CameraState => {
  const a = reelFrameAmount(frame, p);
  if (a <= 0) return { scale: 1, x: 0, y: 0, originX: p.originX, originY: p.originY };
  const card: Inset = { ...reelFrameCard(p), radius: p.radius, shadow: p.shadow, ground: p.groundColor };
  const inset = mixInset(FULL_FRAME, card, a);
  return { ...framePicture({ inset, faceX: p.originX, faceY: p.originY, zoom: 1 }), inset };
};

export const reReelFrameCues = (p: ReReelFrameProps): Cue[] => [
  { frame: p.inFrames, kind: "land", weight: "hero", sfx: "whoosh", label: "picture becomes a video card" },
];

/* ------------------------------------------------------------------ chrome ------------------------------------ */

export const reReelFrameChromeSchema = z.object({
  ...cardShape,
  handle: z.string().min(1).max(24).default("@yourname"),
  caption: z.string().max(40).default("Watch this before you post"),
  /** Labels under the rail's icons: like, comment, share, save. */
  labels: z.array(z.string().max(10)).length(4).default(["Like", "Comment", "Share", "Save"]),
  ink: z.string().default(REFRAME_PALETTE.cream),
  /** The colour the heart fills with when it is tapped. */
  likeColor: z.string().default(REFRAME_PALETTE.accent),
  /** Frames after the block starts before the chrome appears (the card lands first). */
  delayFrames: z.number().int().min(0).max(30).default(8),
  inFrames: z.number().int().min(3).max(20).default(8),
  /** Frames after the chrome is in that the heart is tapped. */
  likeAfter: z.number().int().min(0).max(60).default(14),
  holdFrames: z.number().int().min(0).max(450).default(70),
  exitFrames: z.number().int().min(0).max(20).default(4),
  /** Paints the frame in previews; an overlay sets "transparent". */
  ground: z.string().default(REFRAME_PALETTE.navy),
});
export type ReReelFrameChromeProps = z.infer<typeof reReelFrameChromeSchema>;
export const reReelFrameChromeDefaults = reReelFrameChromeSchema.parse({});
export const reReelFrameChromeFrames = (p: ReReelFrameChromeProps) =>
  p.delayFrames + p.inFrames + p.holdFrames + p.exitFrames;

/** The frame the heart is tapped (the hero). */
export const reelLikeFrame = (p: ReReelFrameChromeProps) => p.delayFrames + p.inFrames + p.likeAfter;

/** Where the chrome's parts sit, as shares of a 1080×1920 frame. */
export const reelChromeLayout = (p: Pick<ReReelFrameChromeProps, "size" | "top">) => {
  const card = reelFrameCard(p);
  const pad = 0.035;
  const bottom = Math.min(card.y + card.h, SAFE.bottom);
  const bar: Box = { x: card.x + pad, y: bottom - 0.022, w: card.w - 2 * pad, h: 0.004 };
  // The rail is wide enough for icons of about 0.085 of the width and a 0.03-width label under each.
  const railW = 0.13;
  const rail: Box = { x: Math.min(card.x + card.w - pad, SAFE.right) - railW, y: bottom - 0.4, w: railW, h: 0.34 };
  const text: Box = { x: Math.max(card.x + pad, SAFE.left), y: bottom - 0.11, w: card.w * 0.7, h: 0.075 };
  return { card, bar, rail, text };
};

/** The box the chrome occupies at rest (rail, handle and bar), for the face and safe-zone checks. */
export const reReelFrameChromeBox = (p: ReReelFrameChromeProps): Box => {
  const { bar, rail, text } = reelChromeLayout(p);
  const x = Math.min(bar.x, text.x);
  const y = Math.min(rail.y, text.y);
  return { x, y, w: Math.max(bar.x + bar.w, rail.x + rail.w) - x, h: bar.y + bar.h - y };
};

/** Per icon: scale (0 hidden, popping past 1 once), the heart's fill (0–1), the bar's fill, and the chrome's opacity. */
export const reReelFrameChromeState = (frame: number, p: ReReelFrameChromeProps) => {
  const icons = [0, 1, 2, 3].map((index) => progress(frame, p.delayFrames + index * 2, p.inFrames, intentCurves.punch));
  const like = reelLikeFrame(p);
  const fill = progress(frame, like - 3, 3, intentCurves.snap);
  // The tap: the heart swells once on the hit and settles back.
  const tap = frame < like ? 0 : 0.28 * (1 - progress(frame, like, 8, intentCurves.settle));
  const text = progress(frame, p.delayFrames + 2, p.inFrames, intentCurves.brake);
  const exitAt = p.delayFrames + p.inFrames + p.holdFrames;
  const opacity =
    Math.min(1, progress(frame, p.delayFrames, 4, intentCurves.snap)) *
    (p.exitFrames > 0 ? 1 - progress(frame, exitAt, p.exitFrames, intentCurves.snap) : 1);
  // A video's progress runs at an even pace: linear time, not an eased move.
  const bar = progress(frame, 0, reReelFrameChromeFrames(p), "linear");
  return { icons, fill, tap, text, opacity, bar };
};

export const reReelFrameChromeCues = (p: ReReelFrameChromeProps): Cue[] => [
  { frame: p.delayFrames + p.inFrames, kind: "land", weight: "support", sfx: "tick", label: "chrome in" },
  { frame: reelLikeFrame(p), kind: "click", weight: "hero", sfx: "pop", label: "the heart is tapped" },
];

/** The inner markup of a lucide-static icon (its paths), drawn in our own svg so stroke and fill follow our props. */
const iconPaths = (svg: string) => svg.slice(svg.indexOf(">", svg.indexOf("<svg")) + 1, svg.lastIndexOf("</svg>"));
const ICONS = [Heart, MessageCircle, Send, Bookmark].map(iconPaths);

const Icon: React.FC<{ paths: string; size: number; color: string; fill: string; shadow: string }> = ({
  paths,
  size,
  color,
  fill,
  shadow,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill={fill}
    stroke={color}
    strokeWidth={1.9}
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ filter: shadow, overflow: "visible" }}
    dangerouslySetInnerHTML={{ __html: paths }}
  />
);

export const ReReelFrameChrome: React.FC<ReReelFrameChromeProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const layout = reelChromeLayout(p);
  const state = reReelFrameChromeState(frame, p);
  const handleFit = useFittedFontSize({
    text: p.handle,
    withinWidth: layout.text.w * width * 0.62,
    fontFamily: primaryFont,
    fontWeight: 700,
  });
  const labelFit = useFittedFontSize({
    text: [...p.labels].sort((a, b) => b.length - a.length)[0] ?? "Comment",
    withinWidth: layout.rail.w * width,
    fontFamily: primaryFont,
    fontWeight: 600,
  });
  if (handleFit === null || labelFit === null) return <AbsoluteFill style={{ backgroundColor: p.ground }} />;
  // Sized like a real app's rail and handle, so they read at playback size (not fine print beside the picture).
  const handleSize = Math.min(handleFit, width * 0.042);
  const labelSize = Math.min(labelFit, width * 0.03);
  const iconSize = Math.min(layout.rail.w * width * 0.66, width * 0.085);
  const shadow = `drop-shadow(0 ${width * 0.002}px ${width * 0.008}px rgba(0,0,0,0.55))`;
  const textShadow = `0 ${width * 0.002}px ${width * 0.01}px rgba(0,0,0,0.75)`;
  const rise = (1 - state.text) * height * 0.012;
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      <AbsoluteFill style={{ opacity: state.opacity }}>
        {/* Rail: four outline icons with small labels, bottom-aligned in the rail box. */}
        <div
          style={{
            position: "absolute",
            left: layout.rail.x * width,
            top: layout.rail.y * height,
            width: layout.rail.w * width,
            height: layout.rail.h * height,
            display: "flex",
            flexDirection: "column",
            justifyContent: "flex-end",
            alignItems: "center",
            gap: height * 0.01,
          }}
        >
          {ICONS.map((paths, index) => {
            const heart = index === 0;
            const scale = (state.icons[index] ?? 0) * (heart ? 1 + state.tap : 1);
            return (
              <div
                key={index}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: height * 0.006,
                  transform: `scale(${scale})`,
                }}
              >
                <Icon
                  paths={paths}
                  size={iconSize}
                  color={heart && state.fill > 0.5 ? p.likeColor : p.ink}
                  fill={heart && state.fill > 0 ? p.likeColor : "none"}
                  shadow={shadow}
                />
                <div
                  style={{
                    fontFamily: primaryFont,
                    fontWeight: 600,
                    fontSize: labelSize,
                    color: p.ink,
                    textShadow,
                    opacity: heart ? 1 : 0.92,
                  }}
                >
                  {p.labels[index]}
                </div>
              </div>
            );
          })}
        </div>
        {/* Handle with a placeholder avatar, and a one-line caption. */}
        <div
          style={{
            position: "absolute",
            left: layout.text.x * width,
            top: layout.text.y * height + rise,
            width: layout.text.w * width,
            display: "flex",
            flexDirection: "column",
            gap: height * 0.008,
            opacity: state.text,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: width * 0.018 }}>
            <div
              style={{
                width: handleSize * 1.6,
                height: handleSize * 1.6,
                borderRadius: "50%",
                background: `radial-gradient(circle at 40% 35%, ${REFRAME_PALETTE.sand}, ${REFRAME_PALETTE.camel})`,
                border: `${width * 0.003}px solid ${p.ink}`,
                boxShadow: `0 ${width * 0.002}px ${width * 0.008}px rgba(0,0,0,0.35)`,
              }}
            />
            <div style={{ fontFamily: primaryFont, fontWeight: 700, fontSize: handleSize, color: p.ink, textShadow }}>
              {p.handle}
            </div>
          </div>
          {p.caption ? (
            <div
              style={{
                fontFamily: primaryFont,
                fontWeight: 500,
                fontSize: handleSize * 0.82,
                color: p.ink,
                textShadow,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {p.caption}
            </div>
          ) : null}
        </div>
        {/* Progress bar along the card's bottom. */}
        <div
          style={{
            position: "absolute",
            left: layout.bar.x * width,
            top: layout.bar.y * height,
            width: layout.bar.w * width,
            height: Math.max(3, layout.bar.h * height),
            borderRadius: height,
            backgroundColor: "rgba(242,234,219,0.32)",
            overflow: "hidden",
          }}
        >
          <div style={{ width: `${state.bar * 100}%`, height: "100%", backgroundColor: p.ink }} />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const ReReelFramePreview: React.FC<ReReelFrameProps> = (p) => (
  <CameraPreview
    state={(f) => reReelFrameAt(f - 6, p)}
    face={{ x: p.originX, y: p.originY, w: 0.42 }}
    front={
      <Sequence from={6} layout="none">
        <ReReelFrameChrome {...reReelFrameChromeDefaults} size={p.size} top={p.top} ground="transparent" />
      </Sequence>
    }
  />
);

/** On a timeline the chrome draws itself; its sheet shows it on its `ground`. */
export const ReReelFrameChromePreview: React.FC<ReReelFrameChromeProps> = (p) => <ReReelFrameChrome {...p} />;
