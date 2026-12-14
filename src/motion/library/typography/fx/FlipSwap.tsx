import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { z } from "zod";
import { mixHex } from "../../../text-modes";
import { splitGraphemes } from "../../../text-split";
import type { Cue } from "../../types";
import { FACE_NAMES, faceRun, faceStyle } from "../faces";
import { useTextWidths } from "../fit";
import { Stage, resolveInk, useSafeArea } from "../Stage";
import {
  FLIP_STAGGER,
  type FlipTiming,
  changeCells,
  changeStarts,
  flipCells,
  flipDuration,
  flipSettleFrame,
  flipTickFrames,
} from "./flip-plan";

export const flipSwapSchema = z.object({
  /** Two to six words of any lengths; each flips into the next, letter by letter. */
  words: z.array(z.string().min(1)).min(2).max(6),
  face: z.enum(FACE_NAMES),
  /** Ink; "auto" picks paper-white or near-black for the ground (or the tile). */
  color: z.string(),
  /** Colour of the last word once it lands; "none" keeps it in `color`. */
  accent: z.string(),
  /** A card behind each letter (a split-flap look), or "none" for letters alone. */
  tile: z.string(),
  /** `x` flips over the horizontal axis (top over), `y` turns sideways. */
  axis: z.enum(["x", "y"]),
  /** A CSS colour or "transparent" for use over footage. */
  ground: z.string(),
  grain: z.number().min(0).max(0.2),
  startFrame: z.number().int().nonnegative(),
  /** Frames each word rests before the next change. */
  holdFrames: z.number().int().min(6).max(120),
  /** Frames the last word holds still (at least 20: it is the thumbnail). */
  endHold: z.number().int().min(20).max(300),
  /** Widest word as a share of the safe width. */
  width: z.number().min(0.3).max(1),
  /** How much a letter darkens edge-on, 0 to 1. */
  shade: z.number().min(0).max(1),
});

export type FlipSwapProps = z.infer<typeof flipSwapSchema>;

const nbsp = (text: string) => text.replace(/ /g, " ");

const timingOf = (p: FlipSwapProps, glyphs: readonly (readonly string[])[]): FlipTiming => ({
  startFrame: p.startFrame,
  holdFrames: p.holdFrames,
  endHold: p.endHold,
  lengths: glyphs.map((word) => word.length),
});

const glyphsOf = (p: FlipSwapProps): string[][] => {
  const upper = faceStyle(p.face).textTransform === "uppercase";
  return p.words.map((word) => splitGraphemes(upper ? word.toUpperCase() : word));
};

/**
 * A line of letter cards: each card carries the old letter on its front and the new one on its back, and the cards flip
 * one after another, left to right, with a small bounce past the half-turn. Cards fold in or out from zero width when
 * the words differ in length, so the line re-centres as it changes. For a word that swaps into the next, a list of
 * names, a status that updates.
 */
export const FlipSwap: React.FC<FlipSwapProps> = (p) => {
  const frame = useCurrentFrame();
  const safe = useSafeArea();
  const set = faceStyle(p.face);
  const glyphs = glyphsOf(p);
  const runs = glyphs.flatMap((word) =>
    word.map((_, i) => ({ ...faceRun(p.face, ""), text: nbsp(word.slice(0, i + 1).join("")) })),
  );
  const measured = useTextWidths(runs, 100);
  if (measured === null)
    return (
      <Stage background={p.ground} grain={p.grain}>
        {null}
      </Stage>
    );

  let cursor = 0;
  const prefixes = glyphs.map((word) => {
    const widths = measured.slice(cursor, cursor + word.length);
    cursor += word.length;
    return widths;
  });
  const widest = Math.max(...prefixes.map((w) => w.at(-1) ?? 0), 1);
  const tiled = p.tile !== "none";
  const pad = tiled ? 0.16 : 0;
  const cap = safe.vertical ? safe.height * 0.2 : safe.height * 0.46;
  const longest = Math.max(...glyphs.map((w) => w.length), 1);
  // Tiles add a fixed padding per card, so the fit counts it as part of the width.
  const size = Math.min(cap, (safe.width * p.width) / (widest / 100 + pad * longest));
  const k = size / 100;
  const advances = prefixes.map((w) => w.map((x, i) => (x - (i === 0 ? 0 : w[i - 1]!)) * k + pad * size));
  const timing = timingOf(p, glyphs);
  const cells = flipCells(frame, timing, glyphs, advances);
  const ink = resolveInk(p.color, tiled ? p.tile : p.ground);
  const lastStart = changeStarts(timing).at(-1)!;
  const onLast = frame >= lastStart;
  // Letters the last change keeps (no flip) take the accent over the change's span.
  const lastProgress = Math.min(1, Math.max(0, (frame - lastStart) / Math.max(1, flipSettleFrame(timing) - lastStart)));
  const height = size * 1.24;
  const rotate = p.axis === "x" ? "rotateX" : "rotateY";
  const dark = (angle: number) => p.shade * Math.abs(Math.sin((angle * Math.PI) / 180));
  // The accent arrives with the last word's flips and stays on it.
  const accent = p.accent === "none" ? null : p.accent;

  const face = (glyph: string, back: boolean, angle: number, accentAmount: number) => {
    const colour = accent ? mixHex(ink, accent, accentAmount) : ink;
    const shaded = mixHex(colour, "#000000", dark(angle));
    return (
      <div
        style={{
          position: "absolute",
          inset: tiled ? `0 ${size * 0.03}px` : 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backfaceVisibility: "hidden",
          WebkitBackfaceVisibility: "hidden",
          transform: back ? `${rotate}(180deg)` : undefined,
          backgroundColor: tiled && glyph !== "" ? mixHex(p.tile, "#000000", dark(angle) * 0.8) : undefined,
          borderRadius: tiled ? size * 0.09 : undefined,
          color: shaded,
        }}
      >
        <span style={{ position: "relative", top: size * 0.02 }}>{glyph === " " ? " " : glyph}</span>
      </div>
    );
  };

  return (
    <Stage background={p.ground} grain={p.grain}>
      <AbsoluteFill>
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: safe.top + safe.height / 2,
            fontFamily: set.fontFamily,
            fontWeight: set.fontWeight,
            fontVariationSettings: set.fontVariationSettings,
            letterSpacing: set.letterSpacing,
            fontSize: size,
            lineHeight: 1,
            whiteSpace: "pre",
          }}
        >
          {cells.map((cell, i) =>
            cell.width < 0.5 && cell.angle >= 180 && cell.to === "" ? null : (
              <div
                key={i}
                style={{
                  position: "absolute",
                  left: cell.x,
                  top: -height / 2,
                  width: Math.max(0, cell.width),
                  height,
                  perspective: size * 6,
                }}
              >
                <div
                  style={{
                    position: "absolute",
                    left: "50%",
                    top: 0,
                    width: Math.max(cell.width, size * 0.2),
                    height,
                    marginLeft: -Math.max(cell.width, size * 0.2) / 2,
                    transformStyle: "preserve-3d",
                    transform: `${rotate}(${(p.axis === "x" ? -cell.angle : cell.angle).toFixed(3)}deg)`,
                  }}
                >
                  {face(cell.from, false, cell.angle, 0)}
                  {face(cell.to, true, cell.angle, onLast ? (cell.flips ? 1 : lastProgress) : 0)}
                </div>
              </div>
            ),
          )}
        </div>
      </AbsoluteFill>
    </Stage>
  );
};

export const flipSwapDefaults: FlipSwapProps = {
  words: ["Draft", "Refine", "Release"],
  face: "grotesk",
  color: "auto",
  accent: "#FF6A3D",
  tile: "none",
  axis: "x",
  ground: "#0E0E10",
  grain: 0.04,
  startFrame: 6,
  holdFrames: 22,
  endHold: 34,
  width: 0.86,
  shade: 0.55,
};

export const flipSwapFrames = (p: FlipSwapProps): number => flipDuration(timingOf(p, glyphsOf(p)));

export const flipSwapCues = (p: FlipSwapProps): Cue[] => {
  const glyphs = glyphsOf(p);
  const timing = timingOf(p, glyphs);
  const ticks = flipTickFrames(timing, glyphs);
  const lastStart = changeStarts(timing).at(-1)!;
  // The hero is the middle of the last word's run of flips: the line is mid-change there, which is the poster.
  const lastCells = changeCells(timing, glyphs.length - 1);
  const heroFrame = lastStart + FLIP_STAGGER * Math.floor((lastCells - 1) / 2);
  const hero = ticks.reduce((best, f) => (Math.abs(f - heroFrame) < Math.abs(best - heroFrame) ? f : best), ticks[0]!);
  return [
    ...ticks.map((frame): Cue => ({
      frame,
      kind: "click",
      sfx: "tick",
      weight: frame === hero ? "hero" : "support",
      label: frame === hero ? "last word flipping" : "card flip",
    })),
    { frame: flipSettleFrame(timing), kind: "reveal", sfx: "none", weight: "support", label: "last word lands" },
  ];
};
