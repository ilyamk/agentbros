import React from "react";
import { AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { primaryFont } from "../../../../lib/fonts";
import { cyrillicCondensedFont } from "../../../../lib/fonts-cyrillic";
import { useFittedLinesFontSize } from "../../../text";
import { intentCurves, progress } from "../../../timing";
import type { CameraState, Cue } from "../../types";
import { CameraPreview } from "../camera/CameraPreview";
import { FULL_FRAME, REFRAME_PALETTE, SAFE, framePicture, mixInset, type Inset } from "./reframe-math";

/**
 * `re-split-headline`: the picture slides down into the lower half of the frame as a rounded card, cropped (never
 * squashed) with the face kept in its window, and the upper half becomes a flat bold panel. `re-split-headline-title`,
 * the drawing half, sets a kicker and a two-line headline in that panel. Built on family A's `cam-headline-box` pair:
 * the same inset camera, a half-frame card instead of a frame-shaped one.
 */

const Unit = z.number().min(0).max(1);

export const reSplitHeadlineSchema = z.object({
  /** The card's top edge as a share of the frame height; the panel above it holds the headline. */
  top: z.number().min(0.35).max(0.6).default(0.47),
  /** The card's side margin as a share of the frame width (0 for a full-width half). */
  margin: z.number().min(0).max(0.1).default(0.035),
  radius: z.number().min(0).max(80).default(40),
  shadow: z.number().min(0).max(0.8).default(0.3),
  /** The panel colour, painted around the card. */
  groundColor: z.string().default(REFRAME_PALETTE.navy),
  /** Zoom about the face inside the card, so the speaker fills the smaller window. */
  pictureZoom: z.number().min(1).max(1.5).default(1.15),
  /** The face, as shares of the frame; the fx compiler fills it from the `face` anchor. */
  originX: Unit.default(0.5),
  originY: Unit.default(0.36),
  inFrames: z.number().int().min(4).max(30).default(10),
  holdFrames: z.number().int().min(0).max(450).default(68),
  exitFrames: z.number().int().min(0).max(30).default(10),
});
export type ReSplitHeadlineProps = z.infer<typeof reSplitHeadlineSchema>;
export const reSplitHeadlineDefaults = reSplitHeadlineSchema.parse({});
export const reSplitHeadlineFrames = (p: ReSplitHeadlineProps) => p.inFrames + p.holdFrames + p.exitFrames;

/** 0 → 1 → 0: the card slides in on `snap` (no visible travel at either end), holds, and returns on `glide`. */
export const splitHeadlineAmount = (frame: number, p: ReSplitHeadlineProps): number => {
  if (frame < 0) return 0;
  if (frame < p.inFrames) return progress(frame, 0, p.inFrames, intentCurves.snap);
  const exitAt = p.inFrames + p.holdFrames;
  if (frame < exitAt) return 1;
  if (p.exitFrames === 0 || frame >= exitAt + p.exitFrames) return 0;
  return 1 - progress(frame, exitAt, p.exitFrames, intentCurves.glide);
};

/** The card at rest, as shares of the frame. */
export const splitHeadlineCard = (p: ReSplitHeadlineProps): Inset => ({
  x: p.margin,
  y: p.top,
  w: 1 - 2 * p.margin,
  h: 1 - p.top - p.margin * (1080 / 1920),
  radius: p.radius,
  shadow: p.shadow,
  ground: p.groundColor,
});

export const reSplitHeadlineAt = (frame: number, p: ReSplitHeadlineProps): CameraState => {
  const a = splitHeadlineAmount(frame, p);
  if (a <= 0) return { scale: 1, x: 0, y: 0, originX: p.originX, originY: p.originY };
  const inset = mixInset(FULL_FRAME, splitHeadlineCard(p), a);
  const zoom = Math.exp(Math.log(p.pictureZoom) * Math.min(1, a));
  return { ...framePicture({ inset, faceX: p.originX, faceY: p.originY, zoom, targetY: 0.55 }), inset };
};

export const reSplitHeadlineCues = (p: ReSplitHeadlineProps): Cue[] => [
  { frame: p.inFrames, kind: "land", weight: "hero", sfx: "whoosh", label: "picture settles into the lower half" },
];

/* ------------------------------------------------------------------ title ------------------------------------- */

export const reSplitHeadlineTitleSchema = z.object({
  /** A short label above the headline; empty for none. */
  kicker: z.string().max(32).default("THE HONEST ANSWER"),
  /** One to three short lines ("\n" breaks them); the `accentLine` is set in the accent colour. */
  text: z.string().min(1).max(48).default("NOBODY WATCHES\nPAST SECOND 3"),
  accentLine: z.number().int().min(-1).max(2).default(1),
  ink: z.string().default(REFRAME_PALETTE.cream),
  accent: z.string().default(REFRAME_PALETTE.accent),
  /** The band the headline fills, as shares of the frame height: inside the safe zone, above the card. */
  top: z.number().min(0.1).max(0.4).default(0.15),
  bottom: z.number().min(0.2).max(0.6).default(0.44),
  align: z.enum(["left", "center"]).default("left"),
  /** Soft dark shadow behind the letters, for light ink straight on footage; 0 on the panel. */
  shadow: z.number().min(0).max(1).default(0),
  /** Frames after the block starts before the first line rises, so the card moves first. */
  delayFrames: z.number().int().min(0).max(20).default(5),
  inFrames: z.number().int().min(3).max(20).default(9),
  holdFrames: z.number().int().min(0).max(450).default(60),
  exitFrames: z.number().int().min(0).max(20).default(8),
  /** Paints behind the headline in previews; an overlay sets "transparent". */
  ground: z.string().default(REFRAME_PALETTE.navy),
});
export type ReSplitHeadlineTitleProps = z.infer<typeof reSplitHeadlineTitleSchema>;
export const reSplitHeadlineTitleDefaults = reSplitHeadlineTitleSchema.parse({});
export const reSplitHeadlineTitleFrames = (p: ReSplitHeadlineTitleProps) =>
  p.delayFrames + p.inFrames + p.holdFrames + p.exitFrames;

const LINE_STAGGER = 3;

/** The band at rest, as shares of a 1080×1920 frame: the safe zone's width between `top` and `bottom`. */
export const reSplitHeadlineTitleBox = (p: ReSplitHeadlineTitleProps) => ({
  x: SAFE.left,
  y: Math.max(SAFE.top, p.top),
  w: SAFE.right - SAFE.left,
  h: Math.max(0.01, Math.min(SAFE.bottom, p.bottom) - Math.max(SAFE.top, p.top)),
});

/** The frame the last line lands on (the hero). */
export const splitTitleLandFrame = (p: ReSplitHeadlineTitleProps) =>
  p.delayFrames + p.inFrames + (p.text.split("\n").length - 1) * LINE_STAGGER;

/** Kicker and per-line wipe (0 hidden under its mask, 1 in place), and the block's opacity. */
export const reSplitHeadlineTitleState = (frame: number, p: ReSplitHeadlineTitleProps) => {
  const count = p.text.split("\n").length;
  const lines = Array.from({ length: count }, (_, index) =>
    progress(frame, p.delayFrames + index * LINE_STAGGER, p.inFrames, intentCurves.brake),
  );
  const kicker = progress(frame, Math.max(0, p.delayFrames - 2), 7, intentCurves.snap);
  const exitAt = p.delayFrames + p.inFrames + p.holdFrames;
  const opacity = p.exitFrames > 0 ? 1 - progress(frame, exitAt, p.exitFrames, intentCurves.snap) : 1;
  return { lines, kicker, opacity };
};

export const reSplitHeadlineTitleCues = (p: ReSplitHeadlineTitleProps): Cue[] => [
  { frame: splitTitleLandFrame(p), kind: "land", weight: "hero", sfx: "pop", label: "headline lands" },
];

export const ReSplitHeadlineTitle: React.FC<ReSplitHeadlineTitleProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const lines = p.text.toUpperCase().split("\n");
  const box = reSplitHeadlineTitleBox(p);
  const bandW = box.w * width;
  const bandH = box.h * height;
  const fitted = useFittedLinesFontSize({
    lines,
    withinWidth: bandW,
    fontFamily: cyrillicCondensedFont,
    fontWeight: 900,
    letterSpacing: "0.005em",
  });
  const state = reSplitHeadlineTitleState(frame, p);
  if (fitted === null) return <AbsoluteFill style={{ backgroundColor: p.ground }} />;
  const kickerSize = Math.round(width * 0.03);
  const kickerH = p.kicker ? kickerSize * 1.9 : 0;
  // Lines at 0.92 line height fill the band under the kicker.
  const size = Math.min(fitted, (bandH - kickerH) / (lines.length * 0.92));
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      <div
        style={{
          position: "absolute",
          left: box.x * width,
          top: box.y * height,
          width: bandW,
          height: bandH,
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-end",
          alignItems: p.align === "left" ? "flex-start" : "center",
          opacity: state.opacity,
        }}
      >
        {p.kicker ? (
          <div
            style={{
              fontFamily: primaryFont,
              fontWeight: 700,
              fontSize: kickerSize,
              letterSpacing: "0.16em",
              color: p.accent,
              marginBottom: kickerSize * 0.7,
              clipPath: `inset(0 ${100 - 100 * state.kicker}% 0 0)`,
            }}
          >
            {p.kicker.toUpperCase()}
          </div>
        ) : null}
        {lines.map((line, index) => (
          <div key={index} style={{ overflow: "hidden", lineHeight: 0.92, paddingTop: size * 0.05 }}>
            <div
              style={{
                fontFamily: cyrillicCondensedFont,
                fontWeight: 900,
                fontSize: size,
                letterSpacing: "0.005em",
                color: index === p.accentLine ? p.accent : p.ink,
                whiteSpace: "pre",
                transform: `translateY(${(1 - (state.lines[index] ?? 1)) * 100}%)`,
                textShadow:
                  p.shadow > 0 ? `0 ${width * 0.003}px ${width * 0.018}px rgba(0,0,0,${0.6 * p.shadow})` : undefined,
              }}
            >
              {line}
            </div>
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

/** Preview: the card move with its headline, as a plan pairs them. */
export const ReSplitHeadlinePreview: React.FC<ReSplitHeadlineProps> = (p) => (
  <CameraPreview
    state={(f) => reSplitHeadlineAt(f - 6, p)}
    face={{ x: p.originX, y: p.originY, w: 0.42 }}
    front={
      <Sequence from={6} layout="none">
        <ReSplitHeadlineTitle {...reSplitHeadlineTitleDefaults} ground="transparent" />
      </Sequence>
    }
  />
);

/** On a timeline the title draws itself; its sheet shows it on its panel colour (`ground`). */
export const ReSplitHeadlineTitlePreview: React.FC<ReSplitHeadlineTitleProps> = (p) => <ReSplitHeadlineTitle {...p} />;
