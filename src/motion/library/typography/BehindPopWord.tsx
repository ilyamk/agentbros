import { PrintPortrait } from "../scenes/PrintPortrait";
import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { condensedFont } from "../../../lib/fonts";
import { cyrillicCondensedFont } from "../../../lib/fonts-cyrillic";
import { useFittedFontSize } from "../../text";
import { intentCurves, progress } from "../../timing";
import type { Cue } from "../types";

/**
 * One big word that pops in behind the speaker's head. On a timeline it sits on the `behind-subject` layer: the word
 * paints here and the timeline redraws the speaker over it through the subject matte (TimelineComposition's subject
 * plate), so the head occludes the letters. `anchorX`/`anchorY` are the word's centre in output pixels; the fx compiler
 * fills them from a `head-top` or `above-head` anchor.
 */
export const behindPopWordSchema = z.object({
  text: z.string().min(1).max(24).default("LOOP"),
  color: z.string().default("#f4f1ea"),
  /** Share of the frame width the word fills. */
  widthShare: z.number().min(0.3).max(1.2).default(0.92),
  anchorX: z.number().min(0).max(1920).default(540),
  anchorY: z.number().min(0).max(1920).default(620),
  popFrames: z.number().int().min(2).max(20).default(6),
  holdFrames: z.number().int().min(0).max(450).default(30),
  exitFrames: z.number().int().min(0).max(20).default(6),
  tracking: z.number().min(-0.05).max(0.2).default(0.01),
  /**
   * `center` centres the word on `anchorY`; `bottom` stands it on `anchorY` (a `head-top` anchor), so a tight frame
   * with little room above the head still shows the whole word and the head covers only the middle of its lower half.
   */
  align: z.enum(["center", "bottom"]).default("center"),
  /** A soft dark halo behind the letters, 0–1, for a light word over a bright wall. */
  shade: z.number().min(0).max(1).default(0),
  /** Paints behind the word in previews; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("#16161a"),
});
export type BehindPopWordProps = z.infer<typeof behindPopWordSchema>;
export const behindPopWordDefaults = behindPopWordSchema.parse({});
export const behindPopWordFrames = (p: BehindPopWordProps) => p.popFrames + p.holdFrames + p.exitFrames;

/** Scale and opacity at `frame`: pops past full size once, holds, shrinks away. */
export const behindPopWordState = (frame: number, p: BehindPopWordProps): { scale: number; opacity: number } => {
  const exitAt = p.popFrames + p.holdFrames;
  if (frame < exitAt) {
    const t = progress(frame, 0, p.popFrames, intentCurves.punch);
    return { scale: 0.55 + 0.45 * t, opacity: Math.min(1, frame / Math.max(1, p.popFrames * 0.5)) };
  }
  const out = progress(frame, exitAt, p.exitFrames, intentCurves.snap);
  return { scale: 1 - 0.12 * out, opacity: 1 - out };
};

export const behindPopWordCues = (p: BehindPopWordProps): Cue[] => [
  { frame: p.popFrames, kind: "land", weight: "hero", sfx: "pop", label: "word lands behind the head" },
];

export const BehindPopWord: React.FC<BehindPopWordProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const shown = p.text.toUpperCase();
  // Bebas Neue is Latin-only: Cyrillic words take Sofia Sans Extra Condensed at a display weight.
  const cyrillic = /[\u0400-\u04FF]/.test(shown);
  const fontFamily = cyrillic ? cyrillicCondensedFont : condensedFont;
  const fontWeight = cyrillic ? 800 : 400;
  const fitted = useFittedFontSize({
    text: shown,
    withinWidth: width * p.widthShare,
    fontFamily,
    fontWeight,
    letterSpacing: `${p.tracking}em`,
  });
  const size = Math.min(fitted ?? 0, height * 0.45);
  const state = behindPopWordState(frame, p);
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      {fitted === null ? null : (
        <div
          style={{
            position: "absolute",
            left: 0,
            width: "100%",
            top: p.anchorY - size * (p.align === "bottom" ? 0.9 : 0.5),
            textAlign: "center",
            fontFamily,
            fontWeight,
            fontSize: size,
            lineHeight: 1,
            letterSpacing: `${p.tracking}em`,
            color: p.color,
            whiteSpace: "pre",
            textShadow:
              p.shade > 0
                ? `0 0 ${size * 0.08}px rgba(0,0,0,${0.55 * p.shade}), 0 ${size * 0.02}px ${size * 0.18}px rgba(0,0,0,${0.45 * p.shade})`
                : undefined,
            transform: `translateX(${p.anchorX - width / 2}px) scale(${state.scale})`,
            opacity: interpolate(state.opacity, [0, 1], [0, 1], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            }),
          }}
        >
          {shown}
        </div>
      )}
    </AbsoluteFill>
  );
};

export const BehindPopWordPreview: React.FC<BehindPopWordProps> = (p) => {
  const { width, height } = useVideoConfig();
  if (p.ground === "transparent") return <BehindPopWord {...p} />;
  return (
    <PrintPortrait top={0.325}>
      <BehindPopWord {...p} ground="transparent" anchorX={width / 2} anchorY={height * 0.225} />
    </PrintPortrait>
  );
};

/**
 * The box the word occupies at rest on a 1080×1920 frame, as shares of it: its own width and a cap height estimated
 * from a condensed face (about 0.45 em per letter), for the Reel FX face and zone checks.
 */
export const behindPopWordBox = (p: BehindPopWordProps) => {
  const w = Math.min(1, p.widthShare);
  const letters = Math.max(1, [...p.text].length);
  const size = Math.min((w * 1080) / (letters * 0.45), 1920 * 0.45);
  const h = (size * 0.8) / 1920;
  const top = p.anchorY / 1920 - (size / 1920) * (p.align === "bottom" ? 0.9 : 0.5) + (size * 0.1) / 1920;
  return { x: p.anchorX / 1080 - w / 2, y: top, w, h };
};
