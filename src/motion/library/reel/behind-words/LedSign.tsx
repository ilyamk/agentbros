import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { cyrillicCondensedFont } from "../../../../lib/fonts-cyrillic";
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
 * A dot-matrix LED sign on the wall behind the speaker: a dark panel of unlit dots, then the word lights up column by
 * column from the left with a soft glow, and pulses once when the last column is on. The letters are a condensed face
 * seen through a round dot mask, so any script (Latin, Cyrillic, digits) lights the same way.
 */
export const ledSignSchema = z.object({
  text: z.string().min(1).max(12).default("LIVE"),
  color: z.string().default("#ffae2b"),
  /** Dot pitch in px at 1080 wide. */
  pitch: z.number().min(6).max(30).default(13),
  /** Share of the frame width the panel takes. */
  widthShare: z.number().min(0.3).max(SAFE_WIDTH_SHARE).default(SAFE_WIDTH_SHARE),
  /** The dark housing with its unlit dots; off for lit letters only. */
  panel: z.boolean().default(true),
  panelColor: z.string().default("#141414"),
  /** Glow strength 0–1. */
  glow: z.number().min(0).max(1).default(0.7),
  /** Frames the columns take to light, left to right. */
  lightFrames: z.number().int().min(2).max(40).default(12),
  ...spreadShape,
  ...anchorShape({ anchorX: 540, anchorY: 720 }),
  ...envelopeShape({ inFrames: 3, holdFrames: 36, exitFrames: 5 }),
  /** Paints behind the sign in previews; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("#2a2f38"),
});
export type LedSignProps = z.infer<typeof ledSignSchema>;
export const ledSignDefaults = ledSignSchema.parse({});

/** The hit: the frame the last column lights. */
export const ledSignHit = (p: LedSignProps): number => p.inFrames + p.lightFrames;
export const ledSignFrames = (p: LedSignProps): number => ledSignHit(p) + p.holdFrames + p.exitFrames;
/** Dot columns across the panel's text width. */
export const ledColumns = (p: LedSignProps): number => Math.max(1, Math.round((p.widthShare * 1080 * 0.9) / p.pitch));

/**
 * The panel's opacity (it fades in over `inFrames`), the share of columns lit (stepped to whole columns), the lit
 * letters' brightness (a pulse after the hit) and the exit.
 */
export const ledSignState = (
  frame: number,
  p: LedSignProps,
): { panel: number; lit: number; bright: number; opacity: number } => {
  const columns = ledColumns(p);
  const sweep = progress(frame, p.inFrames, p.lightFrames, "linear");
  const lit = Math.floor(sweep * columns + 1e-9) / columns;
  const after = frame - ledSignHit(p);
  // One quick flash when the sign completes, then steady: 1.35 on the hit, settling over 6 frames.
  const bright = after >= 0 && after < 6 ? 1 + 0.35 * (1 - intentCurves.brake(after / 6)) : 1;
  const out = exitProgress(frame, ledSignHit(p), p.holdFrames, p.exitFrames);
  return { panel: progress(frame, 0, p.inFrames, intentCurves.brake), lit, bright, opacity: clamp01(1 - out) };
};

export const ledSignCues = (p: LedSignProps): Cue[] => [
  { frame: p.inFrames, kind: "reveal", weight: "support", sfx: "tick", label: "first column lights" },
  { frame: ledSignHit(p), kind: "land", weight: "hero", sfx: "click", label: "sign fully lit" },
];

/** Condensed caps at 800 average about 0.45 em; the panel adds two pitches around the letters. */
const sizeFor = (p: LedSignProps) =>
  Math.min((fitShare(p) * 1080 * 0.9) / (Math.max(1, splitGraphemes(p.text).length) * 0.45), 1920 * 0.18);
const panelHeight = (p: LedSignProps) => sizeFor(p) * 0.82 + p.pitch * 4;

export const ledSignBox = (p: LedSignProps) => {
  const h = panelHeight(p);
  return centredBox(p.anchorX, centreY(p.anchorY, p.align, h), p.widthShare * 1080, h);
};

const dots = (pitch: number) => ({
  WebkitMaskImage: `radial-gradient(circle at 50% 50%, #000 0 ${pitch * 0.36}px, transparent ${pitch * 0.42}px)`,
  WebkitMaskSize: `${pitch}px ${pitch}px`,
  maskImage: `radial-gradient(circle at 50% 50%, #000 0 ${pitch * 0.36}px, transparent ${pitch * 0.42}px)`,
  maskSize: `${pitch}px ${pitch}px`,
});

export const LedSign: React.FC<LedSignProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const shown = p.text.toUpperCase();
  const textW = width * p.widthShare * 0.9;
  const fitted = useFittedFontSize({
    text: shown,
    withinWidth: width * fitShare(p) * 0.9,
    fontFamily: cyrillicCondensedFont,
    fontWeight: 800,
    letterSpacing: "0.06em",
  });
  if (fitted === null) return <AbsoluteFill style={{ backgroundColor: p.ground }} />;
  const size = Math.min(fitted, 1920 * 0.18 * unit);
  const pitch = p.pitch * unit;
  const s = ledSignState(frame, p);
  const panelW = width * p.widthShare;
  const panelH = size * 0.82 + pitch * 4;
  const top = centreY(p.anchorY, p.align, panelH / unit) * unit - panelH / 2;
  const left = p.anchorX * unit - panelW / 2;
  const glow = p.glow * s.bright;
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      <div style={{ position: "absolute", left, top, width: panelW, height: panelH, opacity: s.opacity }}>
        {p.panel ? (
          <div
            style={{
              position: "absolute",
              inset: 0,
              opacity: s.panel,
              backgroundColor: p.panelColor,
              borderRadius: pitch * 1.2,
              boxShadow: `0 ${pitch * 0.6}px ${pitch * 2.4}px rgba(0,0,0,0.35)`,
            }}
          >
            <div
              style={{ position: "absolute", inset: pitch, backgroundColor: p.color, opacity: 0.09, ...dots(pitch) }}
            />
          </div>
        ) : null}
        <div
          style={{
            position: "absolute",
            inset: 0,
            clipPath: s.lit >= 1 ? undefined : `inset(0 ${panelW - (panelW - textW) / 2 - s.lit * textW}px 0 0)`,
            filter:
              glow > 0
                ? `drop-shadow(0 0 ${pitch * 0.5 * glow}px ${p.color}) drop-shadow(0 0 ${pitch * 1.6 * glow}px ${p.color}66)`
                : undefined,
          }}
        >
          {/* The lit dots share the unlit grid's origin (one pitch in from the panel), so each lit dot sits on a socket. */}
          <div style={{ position: "absolute", inset: pitch, ...dots(pitch) }}>
            <div
              style={{
                position: "absolute",
                left: (panelW - textW) / 2 - pitch,
                width: textW,
                top: pitch - size * 0.1,
                display: "flex",
                justifyContent: p.spread ? "space-between" : "center",
                fontFamily: cyrillicCondensedFont,
                fontWeight: 800,
                fontSize: size,
                lineHeight: 1,
                letterSpacing: p.spread ? 0 : "0.06em",
                whiteSpace: "pre",
                color: s.bright > 1.15 ? "#fff3d6" : p.color,
              }}
            >
              {p.spread ? splitGraphemes(shown).map((glyph, i) => <span key={i}>{glyph}</span>) : shown}
            </div>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
