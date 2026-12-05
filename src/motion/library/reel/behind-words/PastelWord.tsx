import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { cyrillicRoundedFont } from "../../../../lib/fonts-cyrillic";
import { useFittedFontSize } from "../../../text";
import { splitGraphemes } from "../../../text-split";
import { intentCurves, progress } from "../../../timing";
import type { Cue } from "../../types";
import {
  anchorShape,
  centredBox,
  centreY,
  clamp01,
  envelopeShape,
  exitProgress,
  SAFE_WIDTH_SHARE,
  fitShare,
  spreadShape,
} from "./shared";

/**
 * A soft, rounded word in pastel behind the speaker: its letters rise and grow into place one after another, each
 * passing its size once by a little (the punch curve) and resting, in a cycle of pastel fills with a pale rim and a
 * soft shadow. The calm member of the family (levels 1–3): a gentle stress or a reveal.
 */
export const pastelWordSchema = z.object({
  text: z.string().min(1).max(16).default("gently"),
  /**
   * Pastel fills, cycled over the letters: warm pink, peach and lilac, which stay apart from the cool pale walls (blue
   * blinds, white offices) a talking head usually stands against. Pastels cannot out-contrast a pale wall by luminance,
   * so the edge below and the shade carry the separation.
   */
  colors: z.array(z.string()).min(1).max(6).default(["#f59fbd", "#ffb88c", "#b99af0"]),
  /** Warm rim around each letter. */
  rim: z.string().default("#f3e6da"),
  /** A thin deeper line outside the rim, so the letter's outline reads on a pale wall. */
  edge: z.string().default("#6a4a63"),
  /** A soft dark shadow under the word, 0–1. */
  shade: z.number().min(0).max(1).default(0.35),
  widthShare: z.number().min(0.3).max(SAFE_WIDTH_SHARE).default(0.66),
  /** Frames each letter takes to grow in, and frames between letters. */
  letterFrames: z.number().int().min(3).max(24).default(10),
  letterStep: z.number().int().min(0).max(8).default(2),
  ...spreadShape,
  ...anchorShape({ anchorX: 540, anchorY: 720 }),
  ...envelopeShape({ inFrames: 2, holdFrames: 40, exitFrames: 8 }),
  /** Paints behind the word in previews; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("#3b3f4a"),
});
export type PastelWordProps = z.infer<typeof pastelWordSchema>;
export const pastelWordDefaults = pastelWordSchema.parse({});

const letterCount = (text: string) => splitGraphemes(text).filter((g) => !/\s/.test(g)).length;

/** The hit: the last letter at rest. */
export const pastelWordHit = (p: PastelWordProps): number =>
  p.inFrames + Math.max(0, letterCount(p.text) - 1) * p.letterStep + p.letterFrames;
export const pastelWordFrames = (p: PastelWordProps): number => pastelWordHit(p) + p.holdFrames + p.exitFrames;

/** Per letter: scale (overshoots once to about 1.1), rise in em and opacity; then the whole word's exit. */
export const pastelWordState = (
  frame: number,
  p: PastelWordProps,
): { letters: { scale: number; rise: number; opacity: number }[]; opacity: number; drift: number } => {
  const letters = Array.from({ length: letterCount(p.text) }, (_, i) => {
    const start = p.inFrames + i * p.letterStep;
    const t = progress(frame, start, p.letterFrames, intentCurves.punch);
    return {
      scale: 0.4 + 0.6 * t,
      rise: 0.35 * (1 - t),
      opacity: clamp01((frame - start) / Math.max(1, p.letterFrames * 0.35)),
    };
  });
  const hit = pastelWordHit(p);
  const out = exitProgress(frame, hit, p.holdFrames, p.exitFrames);
  // A slow float while it holds keeps the word alive without drawing the eye: 0.02 em up and down over 2 s.
  const drift = frame > hit ? Math.sin(((frame - hit) / 60) * Math.PI * 2) * 0.02 : 0;
  return { letters, opacity: 1 - out, drift };
};

export const pastelWordCues = (p: PastelWordProps): Cue[] => [
  { frame: pastelWordHit(p), kind: "land", weight: "hero", sfx: "pop", label: "last letter rests" },
];

/** Rubik at 700 averages about 0.6 em per letter; a letter with its rim is about 0.9 em tall. */
const sizeFor = (p: PastelWordProps) =>
  Math.min((fitShare(p) * 1080) / (Math.max(1, splitGraphemes(p.text).length) * 0.6), 1920 * 0.2);

export const pastelWordBox = (p: PastelWordProps) => {
  const h = sizeFor(p) * 0.9;
  return centredBox(p.anchorX, centreY(p.anchorY, p.align, h), p.widthShare * 1080, h);
};

export const PastelWord: React.FC<PastelWordProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const glyphs = splitGraphemes(p.text);
  const fitted = useFittedFontSize({
    text: p.text,
    withinWidth: width * fitShare(p) * 0.94,
    fontFamily: cyrillicRoundedFont,
    fontWeight: 700,
    letterSpacing: "0.02em",
  });
  if (fitted === null) return <AbsoluteFill style={{ backgroundColor: p.ground }} />;
  const size = Math.min(fitted, 1920 * 0.2 * unit);
  const s = pastelWordState(frame, p);
  const boxW = width * p.widthShare;
  const h = size * 0.9;
  const top = centreY(p.anchorY, p.align, h / unit) * unit - h / 2;
  const rim = Math.max(2, size * 0.05);
  let letter = 0;
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      <div
        style={{
          position: "absolute",
          left: p.anchorX * unit - boxW / 2,
          top: top + s.drift * size,
          width: boxW,
          height: h,
          display: "flex",
          alignItems: "center",
          justifyContent: p.spread ? "space-between" : "center",
          opacity: s.opacity,
          fontFamily: cyrillicRoundedFont,
          fontWeight: 700,
          fontSize: size,
          lineHeight: 1,
          letterSpacing: p.spread ? 0 : "0.02em",
          whiteSpace: "pre",
          // A tight deep outline first (the letter's edge on a pale wall), then the soft shadow.
          filter: [
            `drop-shadow(0 0 ${Math.max(1.5, size * 0.012)}px ${p.edge})`,
            p.shade > 0
              ? `drop-shadow(0 ${size * 0.03}px ${size * 0.07}px rgba(30,20,40,${(0.9 * p.shade).toFixed(3)}))`
              : "",
          ]
            .filter(Boolean)
            .join(" "),
        }}
      >
        {glyphs.map((glyph, i) => {
          if (/\s/.test(glyph)) return <span key={i}>{glyph}</span>;
          const index = letter++;
          const l = s.letters[index]!;
          return (
            <span
              key={i}
              style={{
                display: "inline-block",
                color: p.colors[index % p.colors.length],
                WebkitTextStroke: `${rim}px ${p.rim}`,
                paintOrder: "stroke fill",
                opacity: l.opacity,
                transform: `translateY(${l.rise * size}px) scale(${l.scale})`,
                transformOrigin: "50% 80%",
              }}
            >
              {glyph}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
