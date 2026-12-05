import React, { useId } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { cyrillicRoundedFont } from "../../../../lib/fonts-cyrillic";
import { useFittedFontSize } from "../../../text";
import { splitGraphemes } from "../../../text-split";
import { intentCurves, progress } from "../../../timing";
import { brushOutline } from "../../kinetic/line-draw-math";
import type { Cue } from "../../types";
import { anchorShape, centredBox, centreY, clamp01, envelopeShape, exitProgress, fitShare, SAFE_WIDTH_SHARE, spreadShape } from "./shared";

/**
 * A word written letter by letter in crayon behind the speaker: each letter is coloured in by a few horizontal passes,
 * top to bottom, the way a hand fills a letter with a wax crayon, then a brush underline sweeps under the word. The
 * crayon edge and wax gaps come from a seeded SVG turbulence filter, so every frame is the same on every render.
 */
export const crayonWriteSchema = z.object({
  text: z.string().min(1).max(16).default("Simple"),
  color: z.string().default("#ffcf3a"),
  /** Share of the frame width the word takes. */
  widthShare: z.number().min(0.3).max(SAFE_WIDTH_SHARE).default(0.64),
  /** Frames one letter takes to fill, and frames between two letters starting. */
  letterFrames: z.number().int().min(2).max(20).default(12),
  letterStep: z.number().int().min(1).max(12).default(8),
  /** Crayon passes per letter, top to bottom. */
  passes: z.number().int().min(1).max(5).default(3),
  /** Brush underline after the last letter, and the frames it takes. */
  underline: z.boolean().default(true),
  underlineFrames: z.number().int().min(2).max(20).default(6),
  /** How rough the crayon edge is, 0 (clean) to 2. */
  roughness: z.number().min(0).max(2).default(1),
  /** Wax gaps in the fill, 0 (solid) to 1. */
  grain: z.number().min(0).max(1).default(0.75),
  /** Seed of the crayon texture (feTurbulence seed). */
  seed: z.number().int().min(0).max(9999).default(7),
  /** A soft dark halo, 0–1, so a light crayon reads on a bright wall. */
  shade: z.number().min(0).max(1).default(0.45),
  ...spreadShape,
  ...anchorShape({ anchorX: 540, anchorY: 720 }),
  ...envelopeShape({ inFrames: 2, holdFrames: 36, exitFrames: 6 }),
  /** Paints behind the word in previews; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("#1d2230"),
});
export type CrayonWriteProps = z.infer<typeof crayonWriteSchema>;
export const crayonWriteDefaults = crayonWriteSchema.parse({});

const letterCount = (text: string): number => splitGraphemes(text).filter((g) => !/\s/.test(g)).length;

/** Frame the last letter is filled. */
export const crayonWrittenAt = (p: CrayonWriteProps): number =>
  p.inFrames + Math.max(0, letterCount(p.text) - 1) * p.letterStep + p.letterFrames;
/** The hit: the underline's end, or the last letter without one. */
export const crayonWriteHit = (p: CrayonWriteProps): number =>
  crayonWrittenAt(p) + (p.underline ? p.underlineFrames : 0);
export const crayonWriteFrames = (p: CrayonWriteProps): number => crayonWriteHit(p) + p.holdFrames + p.exitFrames;

/**
 * Per letter (spaces skipped), the fill of each pass 0..1; the underline's length 0..1; the block's opacity. A hand
 * keeps an even speed, so each pass runs on the glide curve.
 */
export const crayonWriteState = (
  frame: number,
  p: CrayonWriteProps,
): { letters: number[][]; underline: number; opacity: number } => {
  const n = letterCount(p.text);
  const letters = Array.from({ length: n }, (_, i) => {
    const t = progress(frame, p.inFrames + i * p.letterStep, p.letterFrames, "linear");
    return Array.from({ length: p.passes }, (_, j) => intentCurves.glide(clamp01(t * p.passes - j)));
  });
  const underline = p.underline ? progress(frame, crayonWrittenAt(p), p.underlineFrames, intentCurves.brake) : 0;
  const out = exitProgress(frame, crayonWriteHit(p), p.holdFrames, p.exitFrames);
  return { letters, underline, opacity: 1 - out };
};

export const crayonWriteCues = (p: CrayonWriteProps): Cue[] => [
  { frame: p.inFrames, kind: "reveal", weight: "support", sfx: "tick", label: "crayon touches the wall" },
  {
    frame: crayonWriteHit(p),
    kind: "land",
    weight: "hero",
    sfx: p.underline ? "whoosh" : "pop",
    label: p.underline ? "underline sweeps under the word" : "last letter filled",
  },
];

/** Rubik at 800 averages about 0.62 em per letter; the word is about 0.75 em tall, the underline 0.3 em more. */
const sizeFor = (p: CrayonWriteProps): number =>
  Math.min((fitShare(p) * 1080) / (Math.max(1, splitGraphemes(p.text).length) * 0.62), 1920 * 0.2);
const heightFor = (p: CrayonWriteProps, size: number) => size * (p.underline ? 1.1 : 0.8);

export const crayonWriteBox = (p: CrayonWriteProps) => {
  const size = sizeFor(p);
  const h = heightFor(p, size);
  return centredBox(p.anchorX, centreY(p.anchorY, p.align, h), p.widthShare * 1080, h);
};

/** The polygon that shows the passes filled so far: a staircase, one band per pass, each band filled from the left. */
export const passClip = (passes: readonly number[]): string => {
  const n = passes.length;
  const points: string[] = [];
  passes.forEach((fill, j) => {
    const x = (-6 + 112 * fill).toFixed(2);
    points.push(`${x}% ${((j / n) * 100).toFixed(2)}%`, `${x}% ${(((j + 1) / n) * 100).toFixed(2)}%`);
  });
  return `polygon(-6% 0%, ${points.join(", ")}, -6% 100%)`;
};

export const CrayonWrite: React.FC<CrayonWriteProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const filterId = `crayon-${useId().replace(/[^a-zA-Z0-9-]/g, "")}`;
  const glyphs = splitGraphemes(p.text);
  const fitted = useFittedFontSize({
    text: p.text,
    withinWidth: width * fitShare(p),
    fontFamily: cyrillicRoundedFont,
    fontWeight: 800,
    letterSpacing: "0.02em",
  });
  if (fitted === null) return <AbsoluteFill style={{ backgroundColor: p.ground }} />;
  const size = Math.min(fitted, 1920 * 0.2 * unit);
  const s = crayonWriteState(frame, p);
  const h = heightFor(p, size / unit) * unit;
  const top = centreY(p.anchorY, p.align, h / unit) * unit - h / 2;
  const lineW = width * p.widthShare;
  const lineD = `M ${lineW * 0.02} ${size * 0.12} C ${lineW * 0.3} ${size * 0.02}, ${lineW * 0.62} ${size * 0.2}, ${lineW * 0.98} ${size * 0.06}`;
  let letter = 0;
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      <svg width={0} height={0} style={{ position: "absolute" }} aria-hidden>
        <filter id={filterId} x="-10%" y="-20%" width="120%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency={0.04} numOctaves={2} seed={p.seed} result="warp" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="warp"
            scale={size * 0.035 * p.roughness}
            xChannelSelector="R"
            yChannelSelector="G"
            result="rough"
          />
          <feTurbulence type="fractalNoise" baseFrequency="0.55 0.08" numOctaves={2} seed={p.seed + 1} result="wax" />
          <feColorMatrix
            in="wax"
            type="matrix"
            values={`0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${-3.2 * p.grain} 0 0 0 ${1 + 1.25 * p.grain}`}
            result="gaps"
          />
          <feComposite in="rough" in2="gaps" operator="in" />
        </filter>
      </svg>
      <div
        style={{
          position: "absolute",
          left: p.anchorX * unit - lineW / 2,
          top,
          width: lineW,
          height: h,
          opacity: s.opacity,
          filter:
            p.shade > 0
              ? `drop-shadow(0 ${size * 0.02}px ${size * 0.05}px rgba(0,0,0,${0.55 * p.shade}))`
              : undefined,
        }}
      >
        <div style={{ filter: `url(#${filterId})`, width: "100%", height: "100%" }}>
          <div
            style={{
              display: "flex",
              justifyContent: p.spread ? "space-between" : "center",
              fontFamily: cyrillicRoundedFont,
              fontWeight: 800,
              fontSize: size,
              lineHeight: 0.9,
              letterSpacing: "0.02em",
              color: p.color,
              whiteSpace: "pre",
            }}
          >
            {glyphs.map((glyph, i) => {
              if (/\s/.test(glyph)) return <span key={i}>{glyph}</span>;
              const passes = s.letters[letter++] ?? [];
              return (
                <span key={i} style={{ display: "inline-block", clipPath: passClip(passes) }}>
                  {glyph}
                </span>
              );
            })}
          </div>
          {p.underline && s.underline > 0 ? (
            <svg
              width={lineW}
              height={size * 0.3}
              style={{ position: "absolute", left: 0, top: size * 0.82, overflow: "visible" }}
              aria-hidden
            >
              <clipPath id={`${filterId}-u`}>
                <rect x={-size} y={-size} width={size + lineW * s.underline} height={size * 2} />
              </clipPath>
              <path d={brushOutline(lineD, size * 0.1, 0.55)} fill={p.color} clipPath={`url(#${filterId}-u)`} />
            </svg>
          ) : null}
        </div>
      </div>
    </AbsoluteFill>
  );
};
