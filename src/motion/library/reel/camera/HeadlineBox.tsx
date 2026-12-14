import React from "react";
import { AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { cyrillicCondensedFont } from "../../../../lib/fonts-cyrillic";
import { useFittedLinesFontSize } from "../../../text";
import { intentCurves, progress } from "../../../timing";
import type { CameraState, Cue } from "../../types";
import { CameraPreview } from "./CameraPreview";
import { ReelPreviewPlate } from "../preview-plate";
import { landEase } from "./camera-cover";

/**
 * `cam-headline-box`: the whole picture shrinks into a rounded card in the lower part of the frame, on a flat ground,
 * leaving a band above it for a headline; `cam-headline-box-title`, a front block, sets the headline in that band. The
 * card keeps the frame's shape (its width and height are the same share of the frame), so the picture is scaled, never
 * squashed, and a gentle zoom on the face inside the card keeps the speaker readable at the smaller size.
 */

const Unit = z.number().min(0).max(1);

export const camHeadlineBoxSchema = z.object({
  /** The card's size as a share of the frame, the same on both axes so the frame's shape is kept. */
  shrink: z.number().min(0.45).max(0.8).default(0.64),
  /** The card's top edge as a share of the frame height; the headline sits above it. */
  top: z.number().min(0.12).max(0.4).default(0.24),
  /** Corner radius in px at 1080 wide at full size. */
  radius: z.number().min(0).max(120).default(44),
  /** The card's shadow opacity on the ground. */
  shadow: z.number().min(0).max(0.8).default(0.22),
  /**
   * The flat colour around the card: a warm off-white (a beige jacket at about 15% over paper), so it sits with skin and
   * warm footage rather than reading as a template page. Set it from the footage's dominant warm or cool tone.
   */
  groundColor: z.string().default("#efe5d8"),
  /** Zoom on the face inside the card, so the speaker stays readable at the smaller size. */
  pictureZoom: z.number().min(1).max(1.4).default(1.12),
  /** The face, as shares of the frame; the fx compiler fills it from the `face` anchor. */
  originX: Unit.default(0.5),
  originY: Unit.default(0.4),
  inFrames: z.number().int().min(4).max(30).default(16),
  holdFrames: z.number().int().min(0).max(450).default(58),
  exitFrames: z.number().int().min(0).max(30).default(10),
});
export type CamHeadlineBoxProps = z.infer<typeof camHeadlineBoxSchema>;
export const camHeadlineBoxDefaults = camHeadlineBoxSchema.parse({});
export const camHeadlineBoxFrames = (p: CamHeadlineBoxProps) => p.inFrames + p.holdFrames + p.exitFrames;

/** 0 → 1 → 0: in on `landEase` (the picture shrinks through several sizes and brakes into the card), hold, back on `glide`. */
export const headlineBoxAmount = (frame: number, p: CamHeadlineBoxProps): number => {
  if (frame < 0) return 0;
  if (frame < p.inFrames) return progress(frame, 0, p.inFrames, landEase);
  const exitAt = p.inFrames + p.holdFrames;
  if (frame < exitAt) return 1;
  if (p.exitFrames === 0 || frame >= exitAt + p.exitFrames) return 0;
  return 1 - progress(frame, exitAt, p.exitFrames, intentCurves.glide);
};

export const camHeadlineBoxAt = (frame: number, p: CamHeadlineBoxProps): CameraState => {
  const a = headlineBoxAmount(frame, p);
  const zoom = Math.exp(Math.log(p.pictureZoom) * Math.min(1, a));
  const base: CameraState = { scale: zoom, x: 0, y: 0, originX: p.originX, originY: p.originY };
  if (a <= 0) return base;
  const size = 1 - (1 - p.shrink) * a;
  const top = Math.min(1 - size, p.top * Math.min(1, a));
  return {
    ...base,
    inset: {
      x: (1 - size) / 2,
      y: Math.max(0, top),
      w: size,
      h: size,
      radius: p.radius * Math.min(1, a),
      shadow: p.shadow * Math.min(1, a),
      ground: p.groundColor,
    },
  };
};

export const camHeadlineBoxCues = (p: CamHeadlineBoxProps): Cue[] => [
  { frame: p.inFrames, kind: "land", weight: "hero", sfx: "none", label: "picture settles into its card" },
];

/* ------------------------------------------------------------------ headline ---------------------------------- */

export const headlineBoxTitleSchema = z.object({
  /** One or two short lines (a "\n" breaks them). */
  text: z.string().min(1).max(40).default("THE ONE RULE"),
  ink: z.string().default("#141414"),
  /** The underline bar's colour. */
  accent: z.string().default("#e5342b"),
  /** The band the headline fills, as shares of the frame height: from the safe zone's top to above the card. */
  top: z.number().min(0.1).max(0.4).default(0.125),
  bottom: z.number().min(0.15).max(0.5).default(0.225),
  /** Share of the frame width the headline may span. */
  widthShare: z.number().min(0.4).max(0.74).default(0.72),
  /** Soft dark shadow behind light ink on footage; 0 on a flat ground. */
  shadow: z.number().min(0).max(1).default(0),
  /** Frames after the block starts before the headline rises: the card has cleared about three quarters of its band. */
  delayFrames: z.number().int().min(0).max(20).default(8),
  inFrames: z.number().int().min(3).max(20).default(8),
  holdFrames: z.number().int().min(0).max(450).default(58),
  exitFrames: z.number().int().min(0).max(20).default(10),
  /** Paints behind the headline in previews; an overlay sets "transparent". */
  ground: z.string().default("#efe5d8"),
});
export type HeadlineBoxTitleProps = z.infer<typeof headlineBoxTitleSchema>;
export const headlineBoxTitleDefaults = headlineBoxTitleSchema.parse({});
export const headlineBoxTitleFrames = (p: HeadlineBoxTitleProps) =>
  p.delayFrames + p.inFrames + p.holdFrames + p.exitFrames;

const lineStagger = 3;

/** Per line: rise (share of the font size, 0 at rest) and opacity; the bar's draw (0–1); the whole block's opacity. */
export const headlineBoxTitleState = (
  frame: number,
  p: HeadlineBoxTitleProps,
): { lines: { rise: number; opacity: number }[]; bar: number; opacity: number } => {
  const count = p.text.split("\n").length;
  const landAt = p.delayFrames + p.inFrames;
  const exitAt = landAt + p.holdFrames;
  const lines = Array.from({ length: count }, (_, index) => {
    const t = progress(frame, p.delayFrames + index * lineStagger, p.inFrames, intentCurves.brake);
    return { rise: 0.55 * (1 - t), opacity: Math.min(1, t * 1.8) };
  });
  const bar = progress(frame, landAt + (count - 1) * lineStagger, 7, intentCurves.snap);
  const opacity = p.exitFrames > 0 ? 1 - progress(frame, exitAt, p.exitFrames, intentCurves.snap) : 1;
  return { lines, bar, opacity };
};

export const headlineBoxTitleCues = (p: HeadlineBoxTitleProps): Cue[] => [
  { frame: p.delayFrames + p.inFrames, kind: "land", weight: "hero", sfx: "pop", label: "headline lands" },
];

/** The band the headline occupies, as shares of a 1080×1920 frame. */
export const headlineBoxTitleBox = (p: HeadlineBoxTitleProps) => ({
  x: (1 - p.widthShare) / 2,
  y: p.top,
  w: p.widthShare,
  h: Math.max(0.01, p.bottom - p.top),
});

export const HeadlineBoxTitle: React.FC<HeadlineBoxTitleProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const unit = width / 1080;
  const lines = p.text.toUpperCase().split("\n");
  const box = headlineBoxTitleBox(p);
  const bandH = box.h * height;
  const fitted = useFittedLinesFontSize({
    lines,
    withinWidth: box.w * width,
    fontFamily: cyrillicCondensedFont,
    fontWeight: 900,
    letterSpacing: "0.01em",
  });
  const state = headlineBoxTitleState(frame, p);
  if (fitted === null) return <AbsoluteFill style={{ backgroundColor: p.ground }} />;
  // The band holds the lines and the bar under them: lines at 0.95 line height plus a bar of a tenth of the size.
  const size = Math.min(fitted, bandH / (lines.length * 0.95 + 0.32));
  const bar = Math.max(6 * unit, size * 0.09);
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      <div
        style={{
          position: "absolute",
          left: box.x * width,
          top: box.y * height,
          width: box.w * width,
          height: bandH,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "flex-end",
          opacity: state.opacity,
        }}
      >
        {lines.map((line, index) => (
          // Each line rises from under its own mask, so it is cut by its baseline, not faded on the spot.
          <div key={index} style={{ overflow: "hidden", lineHeight: 0.95, paddingTop: size * 0.06 }}>
            <div
              style={{
                fontFamily: cyrillicCondensedFont,
                fontWeight: 900,
                fontSize: size,
                letterSpacing: "0.01em",
                color: p.ink,
                whiteSpace: "pre",
                transform: `translateY(${(state.lines[index]?.rise ?? 0) * size}px)`,
                opacity: state.lines[index]?.opacity ?? 1,
                textShadow: p.shadow > 0 ? `0 ${3 * unit}px ${18 * unit}px rgba(0,0,0,${0.55 * p.shadow})` : undefined,
              }}
            >
              {line}
            </div>
          </div>
        ))}
        <div
          style={{
            marginTop: size * 0.12,
            height: bar,
            width: `${36 * state.bar}%`,
            borderRadius: bar / 2,
            backgroundColor: p.accent,
            boxShadow: p.shadow > 0 ? `0 ${2 * unit}px ${10 * unit}px rgba(0,0,0,${0.4 * p.shadow})` : undefined,
          }}
        />
      </div>
    </AbsoluteFill>
  );
};

/** Preview: the card move and its headline together, as a plan pairs them. */
export const CamHeadlineBoxPreview: React.FC<CamHeadlineBoxProps> = (p) => (
  <CameraPreview
    state={(f) => camHeadlineBoxAt(f - 6, p)}
    plate={<ReelPreviewPlate face={{ x: p.originX, y: p.originY, w: 0.36 }} />}
    front={
      <Sequence from={6} layout="none">
        <HeadlineBoxTitle {...headlineBoxTitleDefaults} ground="transparent" />
      </Sequence>
    }
  />
);

export const HeadlineBoxTitlePreview: React.FC<HeadlineBoxTitleProps> = (p) => <HeadlineBoxTitle {...p} />;

export const HeadlineBoxTitleOnPlate: React.FC<HeadlineBoxTitleProps> = (p) => (
  <CameraPreview
    state={(f) =>
      camHeadlineBoxAt(f, {
        ...camHeadlineBoxDefaults,
        inFrames: p.inFrames,
        holdFrames: p.holdFrames,
        exitFrames: p.exitFrames,
      })
    }
    plate={<ReelPreviewPlate />}
    front={<HeadlineBoxTitle {...p} ground="transparent" />}
  />
);
