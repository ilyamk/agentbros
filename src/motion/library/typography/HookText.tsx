import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { primaryFont } from "../../../lib/fonts";
import { useFittedLinesFontSize } from "../../text";
import { intentCurves, progress } from "../../timing";
import type { Cue } from "../types";

/**
 * The reel's opening line: one to three short lines, each on its own tight box (or bare with a heavy shadow), the
 * accent line in the accent colour. The first line is fully there on frame 0, so the first frame is already the
 * thumbnail; later lines pop in one after another. `anchorX`/`anchorY` are the block's centre in output pixels.
 */
export const hookTextSchema = z.object({
  lines: z.array(z.string().min(1).max(32)).min(1).max(3).default(["THE 3 EDITS", "THAT KEEP PEOPLE", "WATCHING"]),
  /** Index of the line drawn in the accent (-1: none). */
  accentLine: z.number().int().min(-1).max(2).default(2),
  /** `box`: dark text on a light box per line (the platform-native hook); `bare`: light text with a heavy shadow. */
  look: z.enum(["box", "bare"]).default("box"),
  ink: z.string().default("#111114"),
  paper: z.string().default("#ffffff"),
  accent: z.string().default("#ffd43b"),
  /** Widest line's share of the frame width. */
  widthShare: z.number().min(0.4).max(0.95).default(0.84),
  /** Cap on the type size in output pixels, so a short line does not balloon. */
  maxSize: z.number().min(40).max(220).default(104),
  anchorX: z.number().min(0).max(1920).default(540),
  anchorY: z.number().min(0).max(1920).default(560),
  /** Frames between successive lines popping in; 0 puts every line on frame 0, the whole hook as the thumbnail. */
  staggerFrames: z.number().int().min(0).max(20).default(4),
  popFrames: z.number().int().min(2).max(16).default(6),
  holdFrames: z.number().int().min(0).max(450).default(60),
  /** 0 keeps the lines to the block's last frame. */
  exitFrames: z.number().int().min(0).max(20).default(6),
  /** Paints behind the text in previews; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("#2a2c33"),
});
export type HookTextProps = z.infer<typeof hookTextSchema>;
export const hookTextDefaults = hookTextSchema.parse({});

const LINE_HEIGHT = 1.08;
const BOX_PAD_Y = 0.16;
const BOX_PAD_X = 0.3;

export const hookTextFrames = (p: HookTextProps) =>
  (p.lines.length - 1) * p.staggerFrames + p.popFrames + p.holdFrames + p.exitFrames;

/** Scale and opacity of line `index` at `frame`: line 0 is already there at frame 0 and only settles. */
export const hookLineState = (frame: number, index: number, p: HookTextProps): { scale: number; opacity: number } => {
  const exitAt = (p.lines.length - 1) * p.staggerFrames + p.popFrames + p.holdFrames;
  if (p.exitFrames > 0 && frame >= exitAt) {
    const out = progress(frame, exitAt + index * 2, p.exitFrames, intentCurves.snap);
    return { scale: 1 - 0.08 * out, opacity: 1 - out };
  }
  if (index === 0 || p.staggerFrames === 0)
    return { scale: 1.06 - 0.06 * progress(frame, 0, p.popFrames, intentCurves.settle), opacity: 1 };
  const at = index * p.staggerFrames;
  const t = progress(frame, at, p.popFrames, intentCurves.punch);
  return { scale: 0.6 + 0.4 * t, opacity: frame < at ? 0 : Math.min(1, (frame - at + 1) / 2) };
};

export const hookTextCues = (p: HookTextProps): Cue[] =>
  (p.staggerFrames === 0 ? p.lines.slice(0, 1) : p.lines).map((_, index) => ({
    frame: index === 0 || p.staggerFrames === 0 ? 0 : index * p.staggerFrames + Math.round(p.popFrames * 0.6),
    kind: index === 0 ? ("land" as const) : ("hit" as const),
    weight: index === 0 ? ("hero" as const) : ("support" as const),
    sfx: index === 0 ? ("pop" as const) : ("tick" as const),
    label: index === 0 ? "hook on screen" : `hook line ${index + 1}`,
  }));

/** The box the hook occupies at rest, as shares of a 1080×1920 frame (type at its cap: the largest it can be). */
export const hookTextBox = (p: HookTextProps) => {
  const size = p.maxSize;
  const h = (p.lines.length * size * LINE_HEIGHT * (1 + 2 * BOX_PAD_Y)) / 1920;
  return { x: p.anchorX / 1080 - p.widthShare / 2, y: p.anchorY / 1920 - h / 2, w: p.widthShare, h };
};

export const HookText: React.FC<HookTextProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const shown = p.lines.map((line) => line.toUpperCase());
  const fitted = useFittedLinesFontSize({
    lines: shown,
    withinWidth: width * p.widthShare * (p.look === "box" ? 1 - 0.06 : 1),
    fontFamily: primaryFont,
    fontWeight: 900,
    letterSpacing: "-0.02em",
  });
  const size = Math.min(fitted ?? 0, p.maxSize * (width / 1080));
  const rowH = size * LINE_HEIGHT * (1 + 2 * BOX_PAD_Y);
  const top = p.anchorY * (width / 1080) - (rowH * shown.length) / 2;
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      {fitted === null
        ? null
        : shown.map((line, index) => {
            const state = hookLineState(frame, index, p);
            if (state.opacity <= 0) return null;
            const accent = index === p.accentLine;
            const box = p.look === "box";
            return (
              <div
                key={index}
                style={{
                  position: "absolute",
                  left: 0,
                  width: "100%",
                  top: top + index * rowH,
                  height: rowH,
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                  transform: `translateX(${p.anchorX * (width / 1080) - width / 2}px) scale(${state.scale})`,
                  opacity: state.opacity,
                }}
              >
                <span
                  style={{
                    fontFamily: primaryFont,
                    fontWeight: 900,
                    fontSize: size,
                    lineHeight: LINE_HEIGHT,
                    letterSpacing: "-0.02em",
                    whiteSpace: "pre",
                    padding: `${size * BOX_PAD_Y * 0.6}px ${size * BOX_PAD_X}px`,
                    borderRadius: size * 0.18,
                    color: box ? p.ink : accent ? p.accent : p.paper,
                    backgroundColor: box ? (accent ? p.accent : p.paper) : "transparent",
                    textShadow: box ? undefined : `0 ${size * 0.05}px ${size * 0.18}px rgba(0,0,0,0.75)`,
                    boxShadow: box ? `0 ${size * 0.06}px ${size * 0.2}px rgba(0,0,0,0.28)` : undefined,
                  }}
                >
                  {line}
                </span>
              </div>
            );
          })}
    </AbsoluteFill>
  );
};
