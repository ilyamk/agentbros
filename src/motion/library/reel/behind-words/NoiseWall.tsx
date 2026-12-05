import React from "react";
import { AbsoluteFill, random, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { primaryFont } from "../../../../lib/fonts";
import { cyrillicCondensedFont } from "../../../../lib/fonts-cyrillic";
import { useFittedFontSize } from "../../../text";
import { splitGraphemes } from "../../../text-split";
import { intentCurves, progress } from "../../../timing";
import { intendedOverflow } from "../../overflow";
import type { Cue } from "../../types";
import {
  anchorShape,
  centredBox,
  centreY,
  envelopeShape,
  exitProgress,
  fitShare,
  SAFE_WIDTH_SHARE,
  spreadShape,
} from "./shared";

/**
 * A wall of repeated words behind the speaker, at mixed sizes and strengths, flickering on and off on seeded frames
 * (on twos) as the noise swells, then clearing until one word is left, held large. The overload before the point:
 * a hook, or a negation that cuts through the noise.
 */
export const noiseWallSchema = z.object({
  /** Words the noise repeats. */
  words: z.array(z.string().min(1).max(14)).min(1).max(10).default(["NO", "WAIT", "STOP", "NOPE", "WHY", "AGAIN"]),
  /** The word left at the end. */
  text: z.string().min(1).max(12).default("STOP"),
  color: z.string().default("#f4f1ea"),
  accent: z.string().default("#ff4b33"),
  /** Words in the noise, and the height of the band they fill (px at 1080 wide), centred on the final word. */
  count: z.number().int().min(8).max(80).default(44),
  fieldHeight: z.number().min(300).max(1300).default(760),
  /** Frames the noise swells, then frames it takes to clear down to the one word. */
  noiseFrames: z.number().int().min(4).max(60).default(22),
  clearFrames: z.number().int().min(2).max(30).default(10),
  /** Width share of the final word. */
  widthShare: z.number().min(0.3).max(SAFE_WIDTH_SHARE).default(SAFE_WIDTH_SHARE),
  /** A soft dark halo around the final word, 0–1. */
  shade: z.number().min(0).max(1).default(0.5),
  seed: z.string().default("noise"),
  ...spreadShape,
  ...anchorShape({ anchorX: 540, anchorY: 720 }),
  ...envelopeShape({ inFrames: 2, holdFrames: 36, exitFrames: 6 }),
  /** Paints behind the wall in previews; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("#16161a"),
});
export type NoiseWallProps = z.infer<typeof noiseWallSchema>;
export const noiseWallDefaults = noiseWallSchema.parse({});

/** The hit: the noise has cleared and the one word stands alone. */
export const noiseWallHit = (p: NoiseWallProps): number => p.inFrames + p.noiseFrames + p.clearFrames;
export const noiseWallFrames = (p: NoiseWallProps): number => noiseWallHit(p) + p.holdFrames + p.exitFrames;

/** Cap estimate of the condensed face at 900 (about 0.42 em per capital, caps 0.72 em tall). */
const sizeFor = (p: NoiseWallProps) =>
  Math.min((fitShare(p) * 1080) / (Math.max(1, splitGraphemes(p.text).length) * 0.42), 1920 * 0.26);

/** Where each noise word sits (px at 1080 wide), its size in px, strength 0..1, and whether it takes the accent. */
export const noiseWallField = (p: NoiseWallProps) => {
  // Centred a little above the final word, where the wall shows beside and above the head, not behind the body.
  const cy = centreY(p.anchorY, p.align, sizeFor(p) * 0.78) - p.fieldHeight * 0.2;
  return Array.from({ length: p.count }, (_, i) => {
    const r = (k: string) => random(`${p.seed}-${i}-${k}`);
    return {
      word: p.words[i % p.words.length]!,
      x: -60 + r("x") * 1200,
      y: cy - p.fieldHeight / 2 + r("y") * p.fieldHeight,
      size: 44 + r("size") ** 1.6 * 150,
      strength: 0.25 + r("alpha") * 0.65,
      accent: r("accent") < 0.18,
      condensed: r("face") < 0.6,
    };
  });
};

/** Share of noise words lit at a frame: swells to 0.85 over `noiseFrames`, then clears to 0 by the hit. */
export const noiseDensity = (frame: number, p: NoiseWallProps): number => {
  const swell = progress(frame, p.inFrames, p.noiseFrames, intentCurves.brake);
  const clear = progress(frame, p.inFrames + p.noiseFrames, p.clearFrames, "quadIn");
  return 0.85 * swell * (1 - clear);
};

/** Which noise words are lit (seeded, changing on twos), the final word's scale and opacity, the exit. */
export const noiseWallState = (
  frame: number,
  p: NoiseWallProps,
): { lit: boolean[]; word: { scale: number; opacity: number }; opacity: number } => {
  const density = noiseDensity(frame, p);
  const twos = Math.floor(frame / 2);
  const lit = Array.from({ length: p.count }, (_, i) => random(`${p.seed}-lit-${i}-${twos}`) < density);
  const appear = p.inFrames + p.noiseFrames;
  const t = progress(frame, appear, p.clearFrames, intentCurves.brake);
  const out = exitProgress(frame, noiseWallHit(p), p.holdFrames, p.exitFrames);
  return { lit, word: { scale: 1.25 - 0.25 * t, opacity: t }, opacity: 1 - out };
};

export const noiseWallCues = (p: NoiseWallProps): Cue[] => [
  { frame: p.inFrames + 2, kind: "reveal", weight: "support", sfx: "riser", label: "noise swells" },
  { frame: noiseWallHit(p), kind: "hit", weight: "hero", sfx: "impact", label: "one word left" },
];

/** The noise bleeds off the frame by design (`intendedOverflow`); the box is the final word at rest. */
export const noiseWallBox = (p: NoiseWallProps) => {
  const h = sizeFor(p) * 0.78;
  return centredBox(p.anchorX, centreY(p.anchorY, p.align, h), p.widthShare * 1080, h);
};

export const NoiseWall: React.FC<NoiseWallProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const shown = p.text.toUpperCase();
  const fitted = useFittedFontSize({
    text: shown,
    withinWidth: width * fitShare(p),
    fontFamily: cyrillicCondensedFont,
    fontWeight: 900,
    letterSpacing: "0.01em",
  });
  if (fitted === null) return <AbsoluteFill style={{ backgroundColor: p.ground }} />;
  const size = Math.min(fitted, 1920 * 0.26 * unit);
  const field = noiseWallField(p);
  const s = noiseWallState(frame, p);
  const h = size * 0.78;
  const cy = centreY(p.anchorY, p.align, h / unit) * unit;
  const wordW = width * p.widthShare;
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      <AbsoluteFill style={{ opacity: s.opacity }}>
        {field.map((item, i) =>
          s.lit[i] ? (
            <div
              key={i}
              {...intendedOverflow(true, "the noise wall bleeds off the frame by design")}
              style={{
                position: "absolute",
                left: item.x * unit,
                top: item.y * unit,
                transform: "translate(-50%, -50%)",
                whiteSpace: "pre",
                fontFamily: item.condensed ? cyrillicCondensedFont : primaryFont,
                fontWeight: 900,
                fontSize: item.size * unit,
                lineHeight: 1,
                color: item.accent ? p.accent : p.color,
                opacity: item.strength,
              }}
            >
              {item.word.toUpperCase()}
            </div>
          ) : null,
        )}
        {s.word.opacity > 0 ? (
          <div
            style={{
              position: "absolute",
              left: p.anchorX * unit - wordW / 2,
              width: wordW,
              top: cy - size * 0.53,
              display: "flex",
              justifyContent: p.spread ? "space-between" : "center",
              fontFamily: cyrillicCondensedFont,
              fontWeight: 900,
              fontSize: size,
              lineHeight: 1,
              letterSpacing: p.spread ? 0 : "0.01em",
              whiteSpace: "pre",
              color: p.color,
              opacity: s.word.opacity,
              transform: `scale(${s.word.scale})`,
              filter:
                p.shade > 0
                  ? `drop-shadow(0 ${size * 0.015}px ${size * 0.06}px rgba(0,0,0,${0.5 * p.shade}))`
                  : undefined,
            }}
          >
            {p.spread ? splitGraphemes(shown).map((glyph, i) => <span key={i}>{glyph}</span>) : shown}
          </div>
        ) : null}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
