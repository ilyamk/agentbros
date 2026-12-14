import React from "react";
import { AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { intentCurves, progress } from "../../../timing";
import type { CameraState, Cue } from "../../types";
import { ReelPreviewPlate } from "../preview-plate";
import { CameraPreview } from "../camera/CameraPreview";
import { REFRAME_PALETTE } from "./reframe-math";

/**
 * `re-halftone-paper`: the picture turns into a print. The camera half grades the picture itself with plain CSS filters
 * (grey, hard contrast, a warm ink tone), and `re-halftone-paper-print`, the front half, lays the print over it: a dot
 * screen in overlay (darkening the mid-tones into dots), a warm paper tint and fibre grain in multiply. A texture, not a
 * card: it covers the whole frame evenly, face included, the way paper does. Built on `halftone-image`'s look; the true
 * screen of that block needs the picture as a child, which a timeline layer cannot hand over.
 */

/** The timing both halves share; set it the same on both. */
const printTiming = {
  /** Frames the print takes to come in (a quick swap, as a before/after). */
  inFrames: z.number().int().min(2).max(20).default(6),
  holdFrames: z.number().int().min(0).max(450).default(72),
  exitFrames: z.number().int().min(0).max(20).default(6),
};

export const reHalftonePaperSchema = z.object({
  ...printTiming,
  /** Tone contrast of the print (1 = the picture's own). */
  contrast: z.number().min(1).max(2.5).default(1.6),
  /** Lift of the paper white. */
  brightness: z.number().min(0.8).max(1.3).default(1.08),
  /** The warm ink tone (sepia share). */
  tone: z.number().min(0).max(0.6).default(0.22),
});
export type ReHalftonePaperProps = z.infer<typeof reHalftonePaperSchema>;
export const reHalftonePaperDefaults = reHalftonePaperSchema.parse({});
type PrintTiming = Pick<ReHalftonePaperProps, "inFrames" | "holdFrames" | "exitFrames">;
export const halftonePaperFrames = (p: PrintTiming) => p.inFrames + p.holdFrames + p.exitFrames;

/** 0 → 1 → 0: the print swaps in on `snap`, holds, and swaps back on `snap`. */
export const halftonePaperAmount = (frame: number, p: PrintTiming): number => {
  if (frame <= 0) return 0;
  if (frame < p.inFrames) return progress(frame, 0, p.inFrames, intentCurves.snap);
  const exitAt = p.inFrames + p.holdFrames;
  if (frame < exitAt) return 1;
  if (p.exitFrames === 0 || frame >= exitAt + p.exitFrames) return 0;
  return 1 - progress(frame, exitAt, p.exitFrames, intentCurves.snap);
};

const fixed = (value: number) => Number(value.toFixed(4));

/** The camera: no move, only the print's grade on the picture, as a plain CSS filter chain. */
export const reHalftonePaperAt = (frame: number, p: ReHalftonePaperProps): CameraState => {
  const a = halftonePaperAmount(frame, p);
  if (a <= 0) return { scale: 1, x: 0, y: 0 };
  const filter = [
    `grayscale(${fixed(a)})`,
    `contrast(${fixed(1 + (p.contrast - 1) * a)})`,
    `brightness(${fixed(1 + (p.brightness - 1) * a)})`,
    `sepia(${fixed(p.tone * a)})`,
  ].join(" ");
  return { scale: 1, x: 0, y: 0, filter };
};

export const reHalftonePaperCues = (p: ReHalftonePaperProps): Cue[] => [
  { frame: p.inFrames, kind: "hit", weight: "hero", sfx: "impact", label: "the picture becomes a print" },
];

/* ------------------------------------------------------------------ print ------------------------------------- */

export const reHalftonePaperPrintSchema = z.object({
  ...printTiming,
  /** Cell of the dot screen in px at 1080 wide, and its angle. */
  dotSize: z.number().min(6).max(40).default(10),
  angle: z.number().min(-90).max(90).default(45),
  /** How hard the screen bites (overlay opacity). */
  screen: z.number().min(0).max(1).default(0.35),
  /**
   * Keep the face in continuous tone: the dot screen is cut out of a soft oval around the face, so the dots print the
   * background and the clothes and skin never reads as a screen-door mesh. Needs the face anchor (faceX, faceY,
   * faceWidth); with faceWidth 0 the screen covers the whole frame.
   */
  clearFace: z.boolean().default(true),
  /** The face's centre as shares of the frame and its width in px; the fx compiler fills them from the `face` anchor. */
  faceX: z.number().min(0).max(1).default(0.5),
  faceY: z.number().min(0).max(1).default(0.3),
  faceWidth: z.number().min(0).max(1080).default(0),
  /** The paper's colour (multiplied over the print) and the fibre grain's strength. */
  paper: z.string().default(REFRAME_PALETTE.cream),
  grain: z.number().min(0).max(0.6).default(0.28),
  /** Paints the frame in previews; an overlay sets "transparent". */
  ground: z.string().default(REFRAME_PALETTE.slate),
});
export type ReHalftonePaperPrintProps = z.infer<typeof reHalftonePaperPrintSchema>;
export const reHalftonePaperPrintDefaults = reHalftonePaperPrintSchema.parse({});

export const reHalftonePaperPrintCues = (p: ReHalftonePaperPrintProps): Cue[] => [
  {
    frame: p.inFrames,
    kind: "land",
    weight: "hero",
    sfx: "none",
    label: "paper in place (the camera half carries the sound)",
  },
];

/** The layer's opacity (with the camera's grade) and the dot screen's settle: it lands with a small scale give. */
export const reHalftonePaperPrintState = (frame: number, p: ReHalftonePaperPrintProps) => {
  const opacity = halftonePaperAmount(frame, p);
  const scale = 1 + 0.025 * (1 - progress(frame, 0, p.inFrames + 6, intentCurves.settle));
  return { opacity, scale };
};

/** One static sheet of paper fibre: fractal noise, greyed, from a fixed seed. */
const PaperGrain: React.FC<{ id: string; strength: number }> = ({ id, strength }) => (
  <svg
    width="100%"
    height="100%"
    style={{ position: "absolute", inset: 0, mixBlendMode: "multiply", opacity: strength }}
  >
    <filter id={id} x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.85 0.6" numOctaves={3} seed={7} stitchTiles="stitch" />
      <feColorMatrix type="matrix" values="0 0 0 0 0.45  0 0 0 0 0.38  0 0 0 0 0.3  0 0 0 -1.4 1.1" />
    </filter>
    <rect width="100%" height="100%" filter={`url(#${id})`} />
  </svg>
);

/**
 * The face's oval cut out of the dot screen, as a CSS mask in the screen element's own (rotated, side × side) space:
 * clear inside the oval, a soft edge, full screen outside. Undefined when the face is unknown or the cut is off.
 */
export const halftoneFaceHole = (
  p: Pick<ReHalftonePaperPrintProps, "clearFace" | "faceX" | "faceY" | "faceWidth" | "angle">,
  width: number,
  height: number,
  side: number,
): string | undefined => {
  if (!p.clearFace || p.faceWidth <= 0) return undefined;
  // The face in frame px, relative to the frame's centre, turned back by the screen's angle into its own space.
  const fw = p.faceWidth * (width / 1080);
  const dx = p.faceX * width - width / 2;
  const dy = p.faceY * height - height / 2;
  const r = (-p.angle * Math.PI) / 180;
  const cx = side / 2 + dx * Math.cos(r) - dy * Math.sin(r);
  const cy = side / 2 + dx * Math.sin(r) + dy * Math.cos(r);
  // A circle a little wider than the face (hair and ears included); the mask's rotation does not change a circle.
  const radius = fw * 0.75;
  return `radial-gradient(circle ${fixed(radius)}px at ${fixed(cx)}px ${fixed(cy)}px, transparent 0%, transparent 72%, black 100%)`;
};

export const ReHalftonePaperPrint: React.FC<ReHalftonePaperPrintProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const state = reHalftonePaperPrintState(frame, p);
  const cell = p.dotSize * (width / 1080);
  const side = Math.hypot(width, height) + cell * 4;
  const hole = halftoneFaceHole(p, width, height, side);
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      {/* Each layer blends straight onto the picture: no wrapper with opacity or a transform, which would isolate the
          blends into their own group and turn them into flat veils. */}
      {state.opacity > 0 ? (
        <>
          {/* The dot screen: dark dots on a light ground per cell, in overlay, turn mid-tones into a printed screen. */}
          <div
            style={{
              position: "absolute",
              left: (width - side) / 2,
              top: (height - side) / 2,
              width: side,
              height: side,
              backgroundImage: `radial-gradient(circle at center, #1b1712 0%, #1b1712 30%, #f2eadb 72%)`,
              backgroundSize: `${cell}px ${cell}px`,
              transform: `rotate(${p.angle}deg) scale(${state.scale})`,
              mixBlendMode: "overlay",
              opacity: p.screen * state.opacity,
              ...(hole ? { maskImage: hole, WebkitMaskImage: hole } : {}),
            }}
          />
          <AbsoluteFill style={{ backgroundColor: p.paper, mixBlendMode: "multiply", opacity: state.opacity }} />
          <PaperGrain id="re-halftone-paper-grain" strength={p.grain * state.opacity} />
          {/* A soft edge burn, as a sheet's edges print a touch heavier. */}
          <AbsoluteFill
            style={{
              background: "radial-gradient(ellipse at 50% 45%, transparent 55%, rgba(60,40,20,0.22) 100%)",
              mixBlendMode: "multiply",
              opacity: state.opacity,
            }}
          />
        </>
      ) : null}
    </AbsoluteFill>
  );
};

export const ReHalftonePaperPreview: React.FC<ReHalftonePaperProps> = (p) => (
  <CameraPreview
    state={(f) => reHalftonePaperAt(f - 6, p)}
    face={{ x: 0.5, y: 0.4, w: 0.42 }}
    front={
      <Sequence from={6} layout="none">
        <ReHalftonePaperPrint
          {...reHalftonePaperPrintDefaults}
          faceX={0.5}
          faceY={0.4}
          faceWidth={0.42 * 1080}
          inFrames={p.inFrames}
          holdFrames={p.holdFrames}
          exitFrames={p.exitFrames}
          ground="transparent"
        />
      </Sequence>
    }
  />
);

/** On a timeline the print draws itself; its sheet shows it on its `ground`. */
export const ReHalftonePaperPrintPreview: React.FC<ReHalftonePaperPrintProps> = (p) => {
  const f = useCurrentFrame();
  return p.ground === "transparent" ? (
    <ReHalftonePaperPrint {...p} />
  ) : (
    <AbsoluteFill>
      <ReelPreviewPlate subjectFrame={f} />
      <ReHalftonePaperPrint {...p} ground="transparent" />
    </AbsoluteFill>
  );
};
