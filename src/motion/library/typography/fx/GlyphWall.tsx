import { loadFont as loadJetBrainsMono } from "@remotion/google-fonts/JetBrainsMono";
import React, { useMemo } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { splitGraphemes } from "../../../text-split";
import type { Cue } from "../../types";
import { useTextWidths } from "../fit";
import { Stage, resolveInk, useSafeArea } from "../Stage";
import {
  WALL_CLEAR,
  WALL_DIM,
  WALL_FILL,
  phraseStarts,
  placePhrases,
  wallClock,
  wallCues,
  wallGlyph,
  wallGrid,
  wallSetFrame,
} from "./glyph-wall-plan";

const { fontFamily: monoFace } = loadJetBrainsMono("normal", {
  weights: ["500", "700"],
  subsets: ["latin", "cyrillic"],
});

export const glyphWallSchema = z.object({
  /** One to four short phrases, set line by line; each fits one row of the grid. */
  lines: z.array(z.string().min(1).max(28)).min(1).max(4),
  /** Grid rows of the phrases; empty, or any outside the safe rows, places them near the middle (seeded). */
  rows: z.array(z.number().int().nonnegative()),
  /** Row pitch in em of the grid's type; the column pitch is the face's own advance. */
  cellEm: z.number().min(1).max(2.4),
  /** Ink of the phrases; "auto" picks paper-white or near-black for the ground. */
  color: z.string(),
  /** Colour of the wall's glyphs. */
  wallColor: z.string(),
  /** Colour of the cursor block that passes over each cell as it settles. */
  accent: z.string(),
  /** Opacity of the wall before the phrases, and what it dims to once they start. */
  wallStrength: z.number().min(0.05).max(1),
  wallOpacity: z.number().min(0).max(1),
  /** Fade every glyph but the phrases to nothing once the last is set. */
  clearWall: z.boolean(),
  /** Frame the wall fills in, top to bottom. */
  startFrame: z.number().int().nonnegative(),
  /** Frames from the start to the first phrase. */
  firstPhrase: z.number().int().min(4).max(120),
  /** Frames between the end of one phrase and the start of the next. */
  phraseGap: z.number().int().min(0).max(60),
  /** Frames the set phrases hold at the end (at least 20). */
  holdFrames: z.number().int().min(20).max(240),
  seed: z.string(),
  /** A CSS colour or "transparent" for use over footage. */
  ground: z.string(),
  grain: z.number().min(0).max(0.2),
});

export type GlyphWallProps = z.infer<typeof glyphWallSchema>;

const lengthsOf = (p: GlyphWallProps) => p.lines.map((line) => splitGraphemes(line).length);

/**
 * The frame fills with a wall of monospaced glyphs re-rolling at their own pace; then, line by line, the cells that spell
 * each phrase settle into it, scanning left to right, while the rest of the wall dims and slows. For a message found in
 * noise: data, search, security, a signal among many.
 */
export const GlyphWall: React.FC<GlyphWallProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const safe = useSafeArea();
  const measured = useTextWidths([{ text: "0000000000", fontFamily: monoFace, fontWeight: 500 }], 100);
  const phrases = useMemo(() => p.lines.map((line) => splitGraphemes(line)), [p.lines]);
  const ink = resolveInk(p.color, p.ground);
  if (measured === null)
    return (
      <Stage background={p.ground} grain={p.grain}>
        {null}
      </Stage>
    );

  const advanceEm = (measured[0] ?? 600) / 1000;
  const longest = Math.max(...phrases.map((ph) => ph.length), 1);
  const size = Math.min(Math.min(width, height) * 0.085, (safe.width * 0.96) / (longest * advanceEm));
  const grid = wallGrid(width, height, size * advanceEm, size * p.cellEm);
  const safeCols: [number, number] = [
    Math.ceil((safe.side - grid.x0) / grid.pitchX),
    Math.floor((width - safe.side - grid.x0) / grid.pitchX) - 1,
  ];
  const safeRows: [number, number] = [
    Math.ceil((safe.top - grid.y0) / grid.pitchY),
    Math.floor((height - safe.bottom - grid.y0) / grid.pitchY) - 1,
  ];
  const lengths = phrases.map((ph) => ph.length);
  const placed = placePhrases(lengths, { seed: p.seed, rows: p.rows, safeRows, safeCols });
  const firstAt = p.startFrame + p.firstPhrase;
  const starts = phraseStarts(lengths, firstAt, p.phraseGap);
  const setAt = wallSetFrame(lengths, firstAt, p.phraseGap);
  const clock = wallClock(frame, firstAt);
  const dim = interpolate(frame, [firstAt, firstAt + WALL_DIM], [p.wallStrength, p.wallOpacity], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const cleared = p.clearWall
    ? interpolate(frame, [setAt + 4, setAt + 4 + WALL_CLEAR], [1, 0], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      })
    : 1;
  const taken = new Map<number, Set<number>>();
  placed.forEach(({ row, col }, i) => {
    const cols = taken.get(row) ?? new Set<number>();
    for (let c = 0; c < lengths[i]!; c++) cols.add(col + c);
    taken.set(row, cols);
  });
  const font: React.CSSProperties = {
    fontFamily: monoFace,
    fontSize: size,
    lineHeight: `${grid.pitchY}px`,
    whiteSpace: "pre",
    fontVariantLigatures: "none",
    fontFeatureSettings: '"calt" 0, "liga" 0',
  };

  return (
    <Stage background={p.ground} grain={p.grain}>
      <AbsoluteFill style={{ overflow: "hidden" }}>
        {Array.from({ length: grid.rows }, (_, row) => {
          const fill = interpolate(
            frame,
            [p.startFrame + (row / grid.rows) * WALL_FILL, p.startFrame + (row / grid.rows) * WALL_FILL + 4],
            [0, 1],
            { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
          );
          const opacity = fill * dim * cleared;
          if (opacity <= 0.001) return null;
          const skip = taken.get(row);
          let line = "";
          for (let col = 0; col < grid.cols; col++) {
            const cell = row * grid.cols + col;
            line += skip?.has(col) ? " " : wallGlyph(p.seed, cell, clock);
          }
          return (
            <div
              key={row}
              style={{
                ...font,
                position: "absolute",
                left: grid.x0,
                top: grid.y0 + row * grid.pitchY,
                fontWeight: 500,
                color: p.wallColor,
                opacity,
              }}
            >
              {line}
            </div>
          );
        })}
        {placed.map(({ row, col }, i) =>
          phrases[i]!.map((glyph, j) => {
            const cell = row * grid.cols + col + j;
            const settle = starts[i]! + j;
            const set = frame >= settle;
            const flash = interpolate(frame, [settle, settle + 5], [1, 0], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            });
            const fill = interpolate(
              frame,
              [p.startFrame + (row / grid.rows) * WALL_FILL, p.startFrame + (row / grid.rows) * WALL_FILL + 4],
              [0, 1],
              { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
            );
            // Before it settles the cell is part of the wall; the scan brightens the cell just ahead of it.
            const ahead = !set && frame >= settle - 2 && frame >= starts[i]! - 1;
            const shown = set ? glyph : wallGlyph(p.seed, cell, clock);
            const opacity = set ? 1 : ahead ? Math.max(dim, 0.6) : fill * dim * cleared;
            if (opacity <= 0.001 && flash <= 0.001) return null;
            return (
              <div
                key={`${i}-${j}`}
                style={{
                  ...font,
                  position: "absolute",
                  left: grid.x0 + (col + j) * grid.pitchX,
                  top: grid.y0 + row * grid.pitchY,
                  width: grid.pitchX,
                  height: grid.pitchY,
                  fontWeight: set ? 700 : 500,
                  color: set ? ink : p.wallColor,
                  opacity: shown.trim() === "" && !set ? 0 : opacity,
                  textAlign: "center",
                }}
              >
                {set && flash > 0.001 && glyph.trim() !== "" ? (
                  <div
                    style={{
                      position: "absolute",
                      inset: `${grid.pitchY * 0.08}px 0`,
                      background: p.accent,
                      opacity: flash * 0.9,
                    }}
                  />
                ) : null}
                <span style={{ position: "relative" }}>{shown}</span>
              </div>
            );
          }),
        )}
      </AbsoluteFill>
    </Stage>
  );
};

export const glyphWallDefaults: GlyphWallProps = {
  lines: ["THE SIGNAL", "WAS ALWAYS", "IN THE NOISE."],
  rows: [],
  cellEm: 1.32,
  color: "#F2F4F7",
  wallColor: "#7C8699",
  accent: "#3DDC97",
  wallStrength: 0.42,
  wallOpacity: 0.12,
  clearWall: false,
  startFrame: 6,
  firstPhrase: 22,
  phraseGap: 6,
  holdFrames: 36,
  seed: "wall",
  ground: "#07090C",
  grain: 0.03,
};

export const glyphWallDuration = (p: GlyphWallProps): number =>
  wallSetFrame(lengthsOf(p), p.startFrame + p.firstPhrase, p.phraseGap) +
  (p.clearWall ? 4 + WALL_CLEAR : 0) +
  p.holdFrames;

export const glyphWallCues = (p: GlyphWallProps): Cue[] =>
  wallCues(lengthsOf(p), p.startFrame + p.firstPhrase, p.phraseGap);
