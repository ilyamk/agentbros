import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { cyrillicCondensedFont } from "../../../lib/fonts-cyrillic";
import { useFittedFontSize } from "../../text";
import { intentCurves, progress } from "../../timing";
import type { Cue } from "../types";

/**
 * A rubber stamp slammed onto the picture: one or two words in a tilted double frame, thrown in from large, landing
 * with a short shudder. The reel's "no", "myth", "wrong", "done". `anchorX`/`anchorY` are its centre in output pixels;
 * keep it beside or below the face (fx:check refuses it on the face).
 */
export const stampSchema = z.object({
  text: z.string().min(1).max(16).default("MYTH"),
  color: z.string().default("#e5342b"),
  /** Degrees, clockwise; a stamp is never straight. */
  rotate: z.number().min(-25).max(25).default(-8),
  /** Share of the frame width the stamp's frame spans. */
  widthShare: z.number().min(0.2).max(0.9).default(0.5),
  anchorX: z.number().min(0).max(1920).default(540),
  anchorY: z.number().min(0).max(1920).default(1120),
  /** Frames the throw takes, from twice the size to the landing. */
  slamFrames: z.number().int().min(2).max(12).default(5),
  holdFrames: z.number().int().min(0).max(450).default(30),
  exitFrames: z.number().int().min(0).max(20).default(6),
  /** Paints behind the stamp in previews; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("#ece8df"),
});
export type StampProps = z.infer<typeof stampSchema>;
export const stampDefaults = stampSchema.parse({});
export const stampFrames = (p: StampProps) => p.slamFrames + p.holdFrames + p.exitFrames;

const SHUDDER_FRAMES = 6;

/** Scale, opacity and shudder offset (px at 1080 wide) at `frame`. */
export const stampState = (
  frame: number,
  p: StampProps,
): { scale: number; opacity: number; dx: number; dy: number } => {
  const exitAt = p.slamFrames + p.holdFrames;
  if (p.exitFrames > 0 && frame >= exitAt) {
    const out = progress(frame, exitAt, p.exitFrames, intentCurves.snap);
    return { scale: 1 + 0.06 * out, opacity: 1 - out, dx: 0, dy: 0 };
  }
  const t = progress(frame, 0, p.slamFrames, intentCurves.brake);
  const after = frame - p.slamFrames;
  // A decaying, alternating shudder after the landing: a pure function of the frame, no randomness needed.
  const decay = after >= 0 && after < SHUDDER_FRAMES ? (1 - after / SHUDDER_FRAMES) ** 2 : 0;
  const swing = after % 2 === 0 ? 1 : -1;
  return {
    scale: 2.2 - 1.2 * t,
    opacity: Math.min(1, 0.35 + t),
    dx: 9 * decay * swing,
    dy: 5 * decay * -swing,
  };
};

export const stampCues = (p: StampProps): Cue[] => [
  { frame: p.slamFrames, kind: "hit", weight: "hero", sfx: "impact", label: "stamp lands" },
];

/** The box the stamp occupies at rest, as shares of a 1080×1920 frame (its tilt adds a little height). */
export const stampBox = (p: StampProps) => {
  const w = p.widthShare;
  const h = ((w * 1080) / 1920) * 0.42 + (Math.abs(p.rotate) / 90) * ((w * 1080) / 1920);
  return { x: p.anchorX / 1080 - w / 2, y: p.anchorY / 1920 - h / 2, w, h };
};

export const Stamp: React.FC<StampProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const shown = p.text.toUpperCase();
  const frameW = width * p.widthShare;
  const border = Math.max(6, frameW * 0.028);
  const fitted = useFittedFontSize({
    text: shown,
    withinWidth: frameW - border * 6 - frameW * 0.1,
    fontFamily: cyrillicCondensedFont,
    fontWeight: 900,
    letterSpacing: "0.04em",
  });
  const state = stampState(frame, p);
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      {fitted === null ? null : (
        <div
          style={{
            position: "absolute",
            left: p.anchorX * unit,
            top: p.anchorY * unit,
            transform: `translate(-50%, -50%) translate(${state.dx * unit}px, ${state.dy * unit}px) rotate(${p.rotate}deg) scale(${state.scale})`,
            opacity: state.opacity,
            // A light halo keeps the red ink legible on any picture, as ink pressed on paper reads.
            filter: `drop-shadow(0 0 ${border * 0.9}px rgba(255,255,255,0.55)) drop-shadow(0 ${border * 0.3}px ${border * 0.8}px rgba(0,0,0,0.25))`,
            width: frameW,
            boxSizing: "border-box",
            border: `${border}px solid ${p.color}`,
            borderRadius: border * 1.6,
            padding: border * 0.9,
          }}
        >
          <div
            style={{
              border: `${border * 0.45}px solid ${p.color}`,
              borderRadius: border,
              textAlign: "center",
              fontFamily: cyrillicCondensedFont,
              fontWeight: 900,
              fontSize: fitted,
              lineHeight: 1.04,
              letterSpacing: "0.04em",
              color: p.color,
              padding: `${fitted * 0.04}px ${frameW * 0.05}px 0`,
              whiteSpace: "pre",
            }}
          >
            {shown}
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};
