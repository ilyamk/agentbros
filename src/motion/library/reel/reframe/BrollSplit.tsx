import { Video } from "@remotion/media";
import React from "react";
import { AbsoluteFill, Img, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { primaryFont } from "../../../../lib/fonts";
import { intentCurves, progress } from "../../../timing";
import type { CameraState, Cue } from "../../types";
import { CameraPreview } from "../camera/CameraPreview";
import { FULL_FRAME, REFRAME_PALETTE, SAFE, framePicture, mixInset, type Box, type Inset } from "./reframe-math";

/**
 * `re-broll-split`: the picture slides into one half of the frame (cropped about the face, never squashed) and
 * `re-broll-split-panel`, the drawing half, pushes a B-roll panel into the other half on the same curve, so the seam
 * between them moves as one edge. The panel shows a `media` file from public/ (an image, or a muted clip), or by default
 * a tinted placeholder pattern with a small label. Built on `before-after-split` (two halves of one frame).
 */

const Unit = z.number().min(0).max(1);
const Side = z.enum(["top", "bottom"]);

/** The props both halves share; set them the same on both so the seam lines up. */
const splitShape = {
  /** Where the picture goes; the panel takes the other half. */
  side: Side.default("top"),
  /** The picture's share of the frame height. */
  split: z.number().min(0.35).max(0.65).default(0.5),
  /** A thin line of ground between the halves, as a share of the frame height. */
  gutter: z.number().min(0).max(0.02).default(0.004),
  inFrames: z.number().int().min(4).max(30).default(9),
  holdFrames: z.number().int().min(0).max(450).default(66),
  exitFrames: z.number().int().min(0).max(30).default(9),
};

export const reBrollSplitSchema = z.object({
  ...splitShape,
  groundColor: z.string().default(REFRAME_PALETTE.cream),
  /** Zoom about the face inside its half. */
  pictureZoom: z.number().min(1).max(1.5).default(1.1),
  originX: Unit.default(0.5),
  originY: Unit.default(0.36),
});
export type ReBrollSplitProps = z.infer<typeof reBrollSplitSchema>;
export const reBrollSplitDefaults = reBrollSplitSchema.parse({});
type SplitShape = Pick<ReBrollSplitProps, "side" | "split" | "gutter" | "inFrames" | "holdFrames" | "exitFrames">;
export const brollSplitFrames = (p: SplitShape) => p.inFrames + p.holdFrames + p.exitFrames;

/** 0 → 1 → 0: both halves move in on `snap`, hold, and leave on `glide`. */
export const brollSplitAmount = (frame: number, p: SplitShape): number => {
  if (frame <= 0) return 0;
  if (frame < p.inFrames) return progress(frame, 0, p.inFrames, intentCurves.snap);
  const exitAt = p.inFrames + p.holdFrames;
  if (frame < exitAt) return 1;
  if (p.exitFrames === 0 || frame >= exitAt + p.exitFrames) return 0;
  return 1 - progress(frame, exitAt, p.exitFrames, intentCurves.glide);
};

/** The picture's half at rest. */
export const brollPictureHalf = (p: SplitShape): Inset => ({
  x: 0,
  y: p.side === "top" ? 0 : 1 - p.split + p.gutter / 2,
  w: 1,
  h: p.split - p.gutter / 2,
  radius: 0,
  shadow: 0,
});

/** The panel's half on a frame, as shares of the frame (its edge on the seam moves with the picture's). */
export const brollPanelRect = (frame: number, p: SplitShape): Box => {
  const a = brollSplitAmount(frame, p);
  const h = (1 - p.split - p.gutter / 2) * a;
  return { x: 0, y: p.side === "top" ? 1 - h : 0, w: 1, h };
};

export const reBrollSplitAt = (frame: number, p: ReBrollSplitProps): CameraState => {
  const a = brollSplitAmount(frame, p);
  if (a <= 0) return { scale: 1, x: 0, y: 0, originX: p.originX, originY: p.originY };
  const inset = { ...mixInset(FULL_FRAME, brollPictureHalf(p), a), ground: p.groundColor };
  const zoom = Math.exp(Math.log(p.pictureZoom) * a);
  return { ...framePicture({ inset, faceX: p.originX, faceY: p.originY, zoom, targetY: 0.55 }), inset };
};

export const reBrollSplitCues = (p: ReBrollSplitProps): Cue[] => [
  { frame: p.inFrames, kind: "land", weight: "hero", sfx: "whoosh", label: "the frame splits" },
];

/* ------------------------------------------------------------------ panel ------------------------------------- */

export const reBrollSplitPanelSchema = z.object({
  ...splitShape,
  /** An image or clip inside public/ (e.g. "projects/<id>/broll/desk.mp4"); empty draws the placeholder pattern. */
  media: z.string().default(""),
  /** The placeholder's tint and its stripes. */
  tint: z.string().default(REFRAME_PALETTE.sand),
  stripe: z.string().default(REFRAME_PALETTE.camel),
  /** A small label in the panel's corner (inside the safe zone); empty for none. */
  label: z.string().max(24).default("B-ROLL"),
  labelInk: z.string().default(REFRAME_PALETTE.cream),
  labelChip: z.string().default(REFRAME_PALETTE.navy),
  /** A slow push on the panel's content over the block, as a share of its size. */
  push: z.number().min(0).max(0.15).default(0.06),
  /** Paints the rest of the frame in previews; an overlay sets "transparent". */
  ground: z.string().default(REFRAME_PALETTE.cream),
});
export type ReBrollSplitPanelProps = z.infer<typeof reBrollSplitPanelSchema>;
export const reBrollSplitPanelDefaults = reBrollSplitPanelSchema.parse({});

const VIDEO = /\.(mp4|mov|webm|m4v)$/i;

/** The label's box at rest, as shares of a 1080×1920 frame (inside the safe zone). */
export const brollLabelBox = (p: ReBrollSplitPanelProps): Box => {
  const panel = brollPanelRect(p.inFrames, p);
  const y = Math.max(SAFE.top, panel.y + 0.025);
  return { x: SAFE.left, y: Math.min(y, SAFE.bottom - 0.04), w: 0.3, h: 0.04 };
};

/** The box the panel occupies at rest (the whole half it fills). */
export const reBrollSplitPanelBox = (p: ReBrollSplitPanelProps): Box => brollPanelRect(p.inFrames, p);

export const reBrollSplitPanelCues = (p: ReBrollSplitPanelProps): Cue[] => [
  {
    frame: p.inFrames,
    kind: "land",
    weight: "hero",
    sfx: "none",
    label: "b-roll panel in place (the camera half carries the sound)",
  },
];

/** The placeholder pattern: soft diagonal stripes on the tint that drift slowly, with a darker fold at the seam. */
const Placeholder: React.FC<{ tint: string; stripe: string; frame: number; unit: number }> = ({
  tint,
  stripe,
  frame,
  unit,
}) => {
  const step = 46 * unit;
  return (
    <AbsoluteFill style={{ backgroundColor: tint }}>
      <AbsoluteFill
        style={{
          opacity: 0.22,
          backgroundImage: `repeating-linear-gradient(135deg, ${stripe} 0 ${step * 0.32}px, transparent ${step * 0.32}px ${step}px)`,
          backgroundPosition: `${frame * 0.6 * unit}px 0px`,
        }}
      />
      <AbsoluteFill
        style={{ background: `radial-gradient(ellipse at 50% 50%, transparent 40%, rgba(60,40,20,0.18) 100%)` }}
      />
    </AbsoluteFill>
  );
};

export const ReBrollSplitPanel: React.FC<ReBrollSplitPanelProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height, durationInFrames } = useVideoConfig();
  const unit = width / 1080;
  const rect = brollPanelRect(frame, p);
  if (rect.h <= 0) return <AbsoluteFill style={{ backgroundColor: p.ground }} />;
  const full = brollPanelRect(p.inFrames, p);
  const scale = 1 + p.push * progress(frame, 0, Math.max(1, durationInFrames), intentCurves.glide);
  const fullH = full.h * height;
  const label = brollLabelBox(p);
  const labelSize = Math.round(width * 0.026);
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      <div
        style={{
          position: "absolute",
          left: 0,
          width,
          top: rect.y * height,
          height: rect.h * height,
          overflow: "hidden",
        }}
      >
        {/* The content keeps its full size and slides with the edge, so the panel is pushed in, not stretched. */}
        <div
          style={{
            position: "absolute",
            left: 0,
            width,
            height: fullH,
            top: p.side === "top" ? 0 : rect.h * height - fullH,
            transform: `scale(${scale})`,
          }}
        >
          {p.media ? (
            VIDEO.test(p.media) ? (
              <Video src={staticFile(p.media)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            ) : (
              <Img src={staticFile(p.media)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            )
          ) : (
            <Placeholder tint={p.tint} stripe={p.stripe} frame={frame} unit={unit} />
          )}
        </div>
      </div>
      {p.label ? (
        <div
          style={{
            position: "absolute",
            left: label.x * width,
            top: (label.y + (rect.y - full.y)) * height,
            padding: `${labelSize * 0.35}px ${labelSize * 0.7}px`,
            borderRadius: labelSize * 0.4,
            backgroundColor: p.labelChip,
            color: p.labelInk,
            fontFamily: primaryFont,
            fontWeight: 700,
            fontSize: labelSize,
            letterSpacing: "0.14em",
            opacity: progress(frame, p.inFrames - 3, 6, intentCurves.snap),
          }}
        >
          {p.label.toUpperCase()}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

export const ReBrollSplitPreview: React.FC<ReBrollSplitProps> = (p) => (
  <CameraPreview
    state={(f) => reBrollSplitAt(f - 6, p)}
    face={{ x: p.originX, y: p.originY, w: 0.42 }}
    front={
      <Sequence from={6} layout="none">
        <ReBrollSplitPanel
          {...reBrollSplitPanelDefaults}
          side={p.side}
          split={p.split}
          gutter={p.gutter}
          ground="transparent"
        />
      </Sequence>
    }
  />
);

/** On a timeline the panel draws itself; its sheet shows it on its `ground`. */
export const ReBrollSplitPanelPreview: React.FC<ReBrollSplitPanelProps> = (p) => <ReBrollSplitPanel {...p} />;
