import {
  BadgeCheck,
  Bell,
  Flame,
  Heart,
  Lightbulb,
  Rocket,
  Sparkles,
  Star,
  ThumbsUp,
  TrendingUp,
  Trophy,
  Zap,
} from "lucide-static";
import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { cyrillicCondensedFont } from "../../../../lib/fonts-cyrillic";
import { useFittedFontSize } from "../../../text";
import { intentCurves, progress } from "../../../timing";
import type { Cue } from "../../types";
import { LightPortrait } from "../light/LightPortrait";
import { PREVIEW_CHIN, clamp01, placeInSafe, rotatedExtent, shareBox } from "./shared";

/**
 * A die-cut sticker pops on beside the speaker: a coloured badge with a line icon (lucide-static, ISC) and a word, a
 * thick off-white cut margin and a soft shadow, thrown on from nothing with one overshoot and a small turn. No emoji.
 * `anchorX`/`anchorY` are a point on the speaker; `offsetX`/`offsetY` place the sticker inside the safe zone.
 */
export const STICKER_ICONS = {
  flame: Flame,
  zap: Zap,
  sparkles: Sparkles,
  star: Star,
  heart: Heart,
  "trending-up": TrendingUp,
  rocket: Rocket,
  "badge-check": BadgeCheck,
  "thumbs-up": ThumbsUp,
  lightbulb: Lightbulb,
  bell: Bell,
  trophy: Trophy,
} as const;
export type StickerIcon = keyof typeof STICKER_ICONS;

export const stickerPopSchema = z.object({
  text: z.string().min(1).max(14).default("HOT TAKE"),
  icon: z.enum(Object.keys(STICKER_ICONS) as [StickerIcon, ...StickerIcon[]]).default("flame"),
  fill: z.string().default("#FF5A1F"),
  ink: z.string().default("#FFF8EC"),
  /** The die-cut margin: off-white, never pure white. */
  cut: z.string().default("#FBF8F2"),
  /** Degrees, clockwise, at rest. */
  rotate: z.number().min(-20).max(20).default(7),
  /** Sticker width as a share of the frame width. */
  widthShare: z.number().min(0.2).max(0.6).default(0.42),
  anchorX: z.number().min(0).max(1920).default(PREVIEW_CHIN.x),
  anchorY: z.number().min(0).max(1920).default(PREVIEW_CHIN.y),
  offsetX: z.number().min(-900).max(900).default(190),
  offsetY: z.number().min(-900).max(900).default(170),
  popFrames: z.number().int().min(3).max(10).default(5),
  holdFrames: z.number().int().min(0).max(450).default(45),
  exitFrames: z.number().int().min(0).max(10).default(5),
  ground: z.string().default("portrait"),
});
export type StickerPopProps = z.infer<typeof stickerPopSchema>;
export const stickerPopDefaults = stickerPopSchema.parse({});
export const stickerPopFrames = (p: StickerPopProps) => p.popFrames + p.holdFrames + p.exitFrames;

const stickerSize = (p: StickerPopProps) => {
  const w = p.widthShare * 1080;
  return { w, h: w * 0.36 };
};

/** Outer size including the die-cut margin. */
const CUT = 14;

export const stickerPopCentre = (p: StickerPopProps) => {
  const { w, h } = stickerSize(p);
  const ext = rotatedExtent(w + CUT * 2, h + CUT * 2, p.rotate);
  return placeInSafe(p, ext.width, ext.height);
};

export const stickerPopBox = (p: StickerPopProps) => {
  const { w, h } = stickerSize(p);
  const ext = rotatedExtent(w + CUT * 2, h + CUT * 2, p.rotate);
  return shareBox(stickerPopCentre(p), ext.width, ext.height);
};

/**
 * Scale, rotation (deg) and opacity at `frame`: from nothing to full on the punch curve (one overshoot) in `popFrames`,
 * turning from the other side into `rotate`; on the exit it shrinks away.
 */
export const stickerPopState = (
  frame: number,
  p: StickerPopProps,
): { scale: number; rotate: number; opacity: number } => {
  if (frame < 0) return { scale: 0, rotate: p.rotate - 18, opacity: 0 };
  const exitAt = p.popFrames + p.holdFrames;
  if (p.exitFrames > 0 && frame >= exitAt) {
    const out = progress(frame, exitAt, p.exitFrames, intentCurves.snap);
    return { scale: 1 - 0.6 * out, rotate: p.rotate + 6 * out, opacity: 1 - out };
  }
  const t = progress(frame + 1, 0, p.popFrames, intentCurves.punch);
  return {
    scale: Math.max(0, t),
    rotate: p.rotate - 18 * (1 - t),
    opacity: clamp01(progress(frame + 1, 0, 2, intentCurves.brake)),
  };
};

export const stickerPopCues = (p: StickerPopProps): Cue[] => [
  { frame: p.popFrames, kind: "land", weight: "hero", sfx: "pop", label: "sticker lands" },
];

/** The inner markup of a lucide-static icon (its paths without the outer svg). */
const iconBody = (icon: StickerIcon) =>
  STICKER_ICONS[icon].replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");

export const StickerPop: React.FC<StickerPopProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const { w, h } = stickerSize(p);
  const iconSize = h * 0.62;
  const shown = p.text.toUpperCase();
  const fitted = useFittedFontSize({
    text: shown,
    withinWidth: w - iconSize - h * 0.62,
    fontFamily: cyrillicCondensedFont,
    fontWeight: 900,
    letterSpacing: "0.02em",
  });
  const s = stickerPopState(frame, p);
  const centre = stickerPopCentre(p);
  const fontSize = fitted === null ? 0 : Math.min(fitted, h * 0.7);
  return (
    <AbsoluteFill>
      {p.ground === "portrait" ? (
        <LightPortrait />
      ) : p.ground !== "transparent" ? (
        <AbsoluteFill style={{ backgroundColor: p.ground }} />
      ) : null}
      {fitted === null || s.opacity <= 0 || s.scale <= 0 ? null : (
        <div
          style={{
            position: "absolute",
            left: centre.x * unit,
            top: centre.y * unit,
            width: w * unit,
            height: h * unit,
            transform: `translate(-50%, -50%) rotate(${s.rotate}deg) scale(${s.scale})`,
            opacity: s.opacity,
            borderRadius: h * 0.3 * unit,
            backgroundColor: p.fill,
            // The die-cut margin is a thick outline in paper white; the shadow sits under the whole sticker.
            boxShadow: `0 0 0 ${CUT * unit}px ${p.cut}, 0 ${10 * unit}px ${22 * unit}px ${CUT * 0.4 * unit}px rgba(0,0,0,0.3)`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: h * 0.12 * unit,
            padding: `0 ${h * 0.24 * unit}px`,
            boxSizing: "border-box",
          }}
        >
          <svg
            width={iconSize * unit}
            height={iconSize * unit}
            viewBox="0 0 24 24"
            fill="none"
            stroke={p.ink}
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ flex: "none" }}
            aria-hidden
            dangerouslySetInnerHTML={{ __html: iconBody(p.icon) }}
          />
          <div
            style={{
              fontFamily: cyrillicCondensedFont,
              fontWeight: 900,
              letterSpacing: "0.02em",
              fontSize: fontSize * unit,
              lineHeight: 1,
              color: p.ink,
              whiteSpace: "pre",
              paddingTop: fontSize * 0.06 * unit,
            }}
          >
            {shown}
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};
