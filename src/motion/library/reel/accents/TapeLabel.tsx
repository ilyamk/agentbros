import React from "react";
import { AbsoluteFill, random, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { useFittedFontSize } from "../../../text";
import { intentCurves, progress } from "../../../timing";
import type { Cue } from "../../types";
import { LightPortrait } from "../light/LightPortrait";
import { PREVIEW_CHIN, handFont, placeInSafe, rgba, rotatedExtent, shareBox } from "./shared";

/**
 * A strip of masking tape slapped on beside the speaker at an angle, with a marker-pen note on it: it drops from a
 * little larger and higher, lands in a few frames with one small give, and peels away on the exit. Torn ends are
 * seeded. `anchorX`/`anchorY` are a point on the speaker (the chin, a shoulder) in output pixels; `offsetX`/`offsetY`
 * place the tape from it, and the tape is kept inside the safe zone.
 */
export const tapeLabelSchema = z.object({
  text: z.string().min(1).max(28).default("Step one"),
  /** Tape colour: masking cream by default; any paper tape colour works. */
  tape: z.string().default("#EFE3C2"),
  ink: z.string().default("#1F1C1A"),
  /** Degrees, clockwise; tape is never straight. */
  rotate: z.number().min(-20).max(20).default(-6),
  /** Tape length as a share of the frame width. */
  widthShare: z.number().min(0.2).max(0.7).default(0.4),
  anchorX: z.number().min(0).max(1920).default(PREVIEW_CHIN.x),
  anchorY: z.number().min(0).max(1920).default(PREVIEW_CHIN.y),
  offsetX: z.number().min(-900).max(900).default(170),
  offsetY: z.number().min(-900).max(900).default(170),
  seed: z.string().default("tape"),
  /** Frames from the drop to the landing. */
  inFrames: z.number().int().min(2).max(10).default(5),
  holdFrames: z.number().int().min(0).max(450).default(45),
  exitFrames: z.number().int().min(0).max(12).default(6),
  /** Paints the preview portrait under the tape; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("portrait"),
});
export type TapeLabelProps = z.infer<typeof tapeLabelSchema>;
export const tapeLabelDefaults = tapeLabelSchema.parse({});
export const tapeLabelFrames = (p: TapeLabelProps) => p.inFrames + p.holdFrames + p.exitFrames;

/** Tape height as a share of its length. */
const TAPE_ASPECT = 0.27;

const tapeSize = (p: TapeLabelProps) => {
  const w = 1080 * p.widthShare;
  return { w, h: w * TAPE_ASPECT };
};

/** The tape's resting centre (px at 1080 wide), inside the safe zone. */
export const tapeLabelCentre = (p: TapeLabelProps) => {
  const { w, h } = tapeSize(p);
  const ext = rotatedExtent(w, h, p.rotate);
  return placeInSafe(p, ext.width, ext.height);
};

/** The box the tape occupies at rest, as shares of 1080×1920. */
export const tapeLabelBox = (p: TapeLabelProps) => {
  const { w, h } = tapeSize(p);
  const ext = rotatedExtent(w, h, p.rotate);
  return shareBox(tapeLabelCentre(p), ext.width, ext.height);
};

/**
 * Scale, drop (px), extra rotation (deg), opacity and how much of the tape is peeled (0..1) at `frame`: the tape lands
 * on `inFrames` with the settle curve, and peels off from its right end on the exit.
 */
export const tapeLabelState = (
  frame: number,
  p: TapeLabelProps,
): { scale: number; dy: number; rotate: number; opacity: number; peel: number } => {
  if (frame < 0) return { scale: 1.18, dy: -40, rotate: -4, opacity: 0, peel: 0 };
  const exitAt = p.inFrames + p.holdFrames;
  if (p.exitFrames > 0 && frame >= exitAt) {
    const out = progress(frame, exitAt, p.exitFrames, intentCurves.snap);
    return { scale: 1, dy: -24 * out, rotate: 6 * out, opacity: 1 - out, peel: out };
  }
  const t = progress(frame, 0, p.inFrames, intentCurves.settle);
  return {
    scale: 1.18 - 0.18 * t,
    dy: -40 * (1 - t),
    rotate: -4 * (1 - t),
    opacity: Math.min(1, progress(frame, 0, 2, intentCurves.brake)),
    peel: 0,
  };
};

export const tapeLabelCues = (p: TapeLabelProps): Cue[] => [
  { frame: p.inFrames, kind: "land", weight: "hero", sfx: "click", label: "tape lands" },
];

/** A torn tape edge: a zig-zag down one end, seeded so every strip tears differently. */
const tornEdge = (seed: string, side: "left" | "right", x: number, h: number) => {
  const teeth = 7;
  const points: string[] = [];
  for (let i = 0; i <= teeth; i++) {
    const depth = 4 + 9 * random(`${seed}-${side}-${i}`);
    points.push(`${(x + (side === "left" ? depth : -depth)).toFixed(1)},${((h * i) / teeth).toFixed(1)}`);
  }
  return points;
};

export const TapeLabel: React.FC<TapeLabelProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const { w, h } = tapeSize(p);
  const fitted = useFittedFontSize({ text: p.text, withinWidth: w * 0.84, fontFamily: handFont, fontWeight: 700 });
  const s = tapeLabelState(frame, p);
  const centre = tapeLabelCentre(p);
  const left = tornEdge(p.seed, "left", 0, h);
  const right = tornEdge(p.seed, "right", w, h).reverse();
  const outline = `M ${left.join(" L ")} L ${right.join(" L ")} Z`;
  const fontSize = fitted === null ? 0 : Math.min(fitted, h * 0.82);
  return (
    <AbsoluteFill>
      {p.ground === "portrait" ? (
        <LightPortrait />
      ) : p.ground !== "transparent" ? (
        <AbsoluteFill style={{ backgroundColor: p.ground }} />
      ) : null}
      {fitted === null || s.opacity <= 0 ? null : (
        <div
          style={{
            position: "absolute",
            left: centre.x * unit,
            top: centre.y * unit,
            width: w * unit,
            height: h * unit,
            transform: `translate(-50%, -50%) translateY(${s.dy * unit}px) rotate(${p.rotate + s.rotate}deg) scale(${s.scale})`,
            opacity: s.opacity,
            // The peel lifts the right end: a skew around the left end reads as tape coming off the picture.
            transformOrigin: "50% 50%",
          }}
        >
          <svg
            width={w * unit}
            height={h * unit}
            viewBox={`0 0 ${w} ${h}`}
            style={{
              position: "absolute",
              inset: 0,
              overflow: "visible",
              filter: `drop-shadow(0 ${4 * unit}px ${7 * unit}px rgba(0,0,0,0.28))`,
              transform: s.peel > 0 ? `perspective(${900 * unit}px) rotateY(${-38 * s.peel}deg)` : undefined,
              transformOrigin: "0% 50%",
            }}
            aria-hidden
          >
            <defs>
              <linearGradient id={`tape-sheen-${p.seed}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ffffff" stopOpacity={0.22} />
                <stop offset="45%" stopColor="#ffffff" stopOpacity={0} />
                <stop offset="100%" stopColor="#000000" stopOpacity={0.08} />
              </linearGradient>
            </defs>
            <path d={outline} fill={rgba(p.tape, 0.94)} />
            <path d={outline} fill={`url(#tape-sheen-${p.seed})`} />
            {/* Crepe fibres of masking tape: faint seeded streaks along its length. */}
            {Array.from({ length: 9 }, (_, i) => {
              const y = h * (0.1 + 0.8 * random(`${p.seed}-fibre-${i}`));
              return (
                <line
                  key={i}
                  x1={14}
                  x2={w - 14}
                  y1={y}
                  y2={y + 2 * (random(`${p.seed}-tilt-${i}`) - 0.5)}
                  stroke="rgba(120,100,60,0.08)"
                  strokeWidth={1.5}
                />
              );
            })}
          </svg>
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: handFont,
              fontWeight: 700,
              fontSize: fontSize * unit,
              lineHeight: 1,
              color: p.ink,
              whiteSpace: "pre",
              paddingTop: h * 0.04 * unit,
              transform: s.peel > 0 ? `perspective(${900 * unit}px) rotateY(${-38 * s.peel}deg)` : undefined,
              transformOrigin: "0% 50%",
            }}
          >
            {p.text}
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};
