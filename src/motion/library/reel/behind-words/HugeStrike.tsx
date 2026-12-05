import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { cyrillicCondensedFont } from "../../../../lib/fonts-cyrillic";
import { useFittedFontSize } from "../../../text";
import { intentCurves, progress } from "../../../timing";
import type { Cue } from "../../types";
import { splitGraphemes } from "../../../text-split";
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
 * One huge condensed word fills the safe width behind the speaker; on the hit a thick bar strikes through it from left
 * to right and the word dims under it. The reel's "not this": a negation or the losing side of a contrast. On the
 * `behind-subject` layer the head and shoulders cover the middle of the word and the bar.
 */
export const hugeStrikeSchema = z.object({
  text: z.string().min(1).max(14).default("NEVER"),
  color: z.string().default("#f4f1ea"),
  strikeColor: z.string().default("#e5342b"),
  /** Share of the frame width the word fills; at most the safe width. */
  widthShare: z.number().min(0.3).max(SAFE_WIDTH_SHARE).default(SAFE_WIDTH_SHARE),
  /** Degrees of the strike bar, clockwise; a hand-drawn line is never level. */
  strikeAngle: z.number().min(-12).max(12).default(-5),
  /** Frame (from the start) the bar starts crossing, and the frames it takes; it lands on the hero cue. */
  strikeAt: z.number().int().min(0).max(120).default(9),
  strikeFrames: z.number().int().min(2).max(12).default(4),
  /** Thickness of the bar as a share of the font size; thick enough that its ends read beside the head. */
  strikeThickness: z.number().min(0.05).max(0.3).default(0.18),
  /** A soft dark halo around the letters, 0–1, for a light word over a bright wall. */
  shade: z.number().min(0).max(1).default(0.5),
  ...spreadShape,
  ...anchorShape({ anchorX: 540, anchorY: 720 }),
  ...envelopeShape({ inFrames: 4, holdFrames: 30, exitFrames: 6 }),
  /** Paints behind the word in previews; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("#16161a"),
});
export type HugeStrikeProps = z.infer<typeof hugeStrikeSchema>;
export const hugeStrikeDefaults = hugeStrikeSchema.parse({});

/** The hit: the frame the bar has crossed the whole word. */
export const hugeStrikeHit = (p: HugeStrikeProps): number => Math.max(p.inFrames, p.strikeAt) + p.strikeFrames;
export const hugeStrikeFrames = (p: HugeStrikeProps): number => hugeStrikeHit(p) + p.holdFrames + p.exitFrames;

/**
 * Word scale and opacity, bar length 0..1, the word's dimming under the bar, and a short recoil after the hit. The word
 * slams in: invisible on frame 0, then full strength from frame 1 at 1.25 times its size, snapping to rest by
 * `inFrames` (no fade, so it hits as one cut).
 */
export const hugeStrikeState = (
  frame: number,
  p: HugeStrikeProps,
): { scale: number; opacity: number; strike: number; dim: number; recoil: number } => {
  const hit = hugeStrikeHit(p);
  const out = exitProgress(frame, hit, p.holdFrames, p.exitFrames);
  const enter = progress(frame, 1, Math.max(1, p.inFrames - 1), intentCurves.snap);
  const strike = progress(frame, hit - p.strikeFrames, p.strikeFrames, intentCurves.brake);
  const after = frame - hit;
  // One small push down and back after the bar lands: the word takes the hit (pure function of the frame).
  const recoil = after >= 0 && after < 6 ? Math.sin((after / 6) * Math.PI) * (1 - after / 6) : 0;
  return {
    scale: (1.25 - 0.25 * enter) * (1 - 0.06 * out),
    opacity: clamp01((frame >= 1 ? 1 : 0) * (1 - out)),
    strike,
    dim: 1 - 0.28 * strike,
    recoil,
  };
};

export const hugeStrikeCues = (p: HugeStrikeProps): Cue[] => [
  { frame: p.inFrames, kind: "land", weight: "support", sfx: "pop", label: "word fills the wall" },
  { frame: hugeStrikeHit(p), kind: "hit", weight: "hero", sfx: "impact", label: "bar strikes through the word" },
];

/** Cap-height estimate of Sofia Sans Extra Condensed at 900: about 0.42 em per capital, caps 0.72 em tall. */
const sizeFor = (p: HugeStrikeProps): number =>
  Math.min((fitShare(p) * 1080) / (Math.max(1, [...p.text].length) * 0.42), 1920 * 0.3);

/** The box the word and bar occupy at rest on 1080×1920, as shares of it. */
export const hugeStrikeBox = (p: HugeStrikeProps) => {
  const size = sizeFor(p);
  return centredBox(p.anchorX, centreY(p.anchorY, p.align, size * 0.78), p.widthShare * 1080, size * 0.78);
};

export const HugeStrike: React.FC<HugeStrikeProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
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
  const size = Math.min(fitted, height * 0.3);
  const s = hugeStrikeState(frame, p);
  const thick = size * p.strikeThickness;
  const barW = width * p.widthShare * 1.12;
  const shade =
    p.shade > 0
      ? `drop-shadow(0 ${size * 0.015}px ${size * 0.06}px rgba(0,0,0,${0.5 * p.shade}))`
      : undefined;
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      <div
        style={{
          position: "absolute",
          left: p.anchorX * unit,
          top: centreY(p.anchorY, p.align, size * 0.78) * unit,
          width: 0,
          height: 0,
          opacity: s.opacity,
          transform: `translateY(${s.recoil * size * 0.025}px) scale(${s.scale})`,
        }}
      >
        <div
          style={{
            position: "absolute",
            left: p.spread ? (-width * p.widthShare) / 2 : -width,
            width: p.spread ? width * p.widthShare : width * 2,
            display: p.spread ? "flex" : undefined,
            justifyContent: p.spread ? "space-between" : undefined,
            // Caps of this face sit between about 0.16 and 0.88 em of a 1.0 line: centre them on the anchor.
            top: -size * 0.53,
            textAlign: "center",
            fontFamily: cyrillicCondensedFont,
            fontWeight: 900,
            fontSize: size,
            lineHeight: 1,
            letterSpacing: "0.01em",
            whiteSpace: "pre",
            color: p.color,
            opacity: s.dim,
            filter: shade,
          }}
        >
          {p.spread ? splitGraphemes(shown).map((glyph, i) => <span key={i}>{glyph}</span>) : shown}
        </div>
        {s.strike > 0 ? (
          <div
            style={{
              position: "absolute",
              left: -barW / 2,
              top: -thick / 2,
              width: barW,
              height: thick,
              transform: `rotate(${p.strikeAngle}deg)`,
              // Turned about the word's centre, so both ends cross the letters at the same height off the middle.
              transformOrigin: "center",
            }}
          >
            <div
              style={{
                width: `${s.strike * 100}%`,
                height: "100%",
                backgroundColor: p.strikeColor,
                borderRadius: thick * 0.35,
                filter: shade,
              }}
            />
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
