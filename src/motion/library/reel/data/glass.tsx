import React from "react";
import { z } from "zod";
import { intentCurves, progress } from "../../../timing";

/**
 * Shared look and timing of family G's front cards: a dark frosted card that reads over a bright window, its
 * entrance (rise, settle) and its exit (a quick fade). Pure helpers; tests import them through the block files.
 */

/** Timing props every data card takes, in frames. */
export const cardTimingSchema = {
  inFrames: z.number().int().min(2).max(20).default(9),
  holdFrames: z.number().int().min(20).max(450).default(30),
  exitFrames: z.number().int().min(0).max(20).default(7),
};

/** Card colours: the tint keeps light text legible over a bright window; the accent carries the point. */
export const cardColourSchema = {
  accent: z.string().default("#7CF0B4"),
  text: z.string().default("#F5F6F2"),
  muted: z.string().default("#A9AFB8"),
  /** Glass tint, `rgba`; darker reads better over bright footage. */
  tint: z.string().default("rgba(14,16,20,0.6)"),
  /** Paints behind the card in previews; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("#5b6a78"),
};

/** A card's presence at `frame`: rises and settles in over `inFrames`, fades out over the last `exitFrames`. */
export const cardPresence = (
  frame: number,
  inFrames: number,
  exitAt: number,
  exitFrames: number,
): { opacity: number; lift: number; scale: number } => {
  if (exitFrames > 0 && frame >= exitAt) {
    const out = progress(frame, exitAt, exitFrames, intentCurves.snap);
    return { opacity: 1 - out, lift: -14 * out, scale: 1 - 0.03 * out };
  }
  const t = progress(frame, 0, inFrames, intentCurves.settle);
  const o = progress(frame, 0, Math.max(2, Math.round(inFrames * 0.6)), intentCurves.brake);
  return { opacity: o, lift: 46 * (1 - t), scale: 0.94 + 0.06 * t };
};

/** Box of a card centred on its anchor, as shares of 1080×1920, from its size in output pixels. */
export const centredBox = (anchorX: number, anchorY: number, widthPx: number, heightPx: number) => ({
  x: (anchorX - widthPx / 2) / 1080,
  y: (anchorY - heightPx / 2) / 1920,
  w: widthPx / 1080,
  h: heightPx / 1920,
});

/** The dark frosted card, positioned by its centre in output pixels (scaled by `unit`). */
export const GlassCard: React.FC<{
  centreX: number;
  centreY: number;
  width: number;
  height: number;
  unit: number;
  tint: string;
  presence: { opacity: number; lift: number; scale: number };
  radius?: number;
  padding?: number;
  children: React.ReactNode;
}> = ({ centreX, centreY, width, height, unit, tint, presence, radius = 34, padding = 34, children }) => (
  <div
    style={{
      position: "absolute",
      left: (centreX - width / 2) * unit,
      top: (centreY - height / 2) * unit,
      width: width * unit,
      height: height * unit,
      boxSizing: "border-box",
      padding: padding * unit,
      borderRadius: radius * unit,
      background: `linear-gradient(160deg, rgba(255,255,255,0.10), rgba(255,255,255,0) 42%), ${tint}`,
      backdropFilter: `blur(${22 * unit}px) saturate(1.35)`,
      WebkitBackdropFilter: `blur(${22 * unit}px) saturate(1.35)`,
      border: `${1.5 * unit}px solid rgba(255,255,255,0.16)`,
      boxShadow: `0 ${26 * unit}px ${70 * unit}px rgba(0,0,0,0.32), inset 0 ${1.5 * unit}px 0 rgba(255,255,255,0.14)`,
      opacity: presence.opacity,
      transform: `translateY(${presence.lift * unit}px) scale(${presence.scale})`,
      overflow: "hidden",
    }}
  >
    {children}
  </div>
);
