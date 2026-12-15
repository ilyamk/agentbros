import { loadFont as loadJetBrainsMono } from "@remotion/google-fonts/JetBrainsMono";
import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { splitGraphemes } from "../../../text-split";
import type { Cue } from "../../types";
import { useTextWidths } from "../fit";
import { Stage, resolveInk, useSafeArea } from "../Stage";
import { useFacesReady } from "../fit";
import { RIPPLE, arrivalFrame, calmFrame, cellStrength, dropPoints, rampGlyph, rippleEffect } from "./ripple-plan";

const { fontFamily: monoFace } = loadJetBrainsMono("normal", {
  weights: ["500", "700"],
  subsets: ["latin", "cyrillic"],
});

export const glyphRippleSchema = z.object({
  /** One to four lines, set in a monospaced grid. */
  lines: z.array(z.string().min(1).max(24)).min(1).max(4),
  /** Used instead of `lines` in vertical format when non-empty. */
  verticalLines: z.array(z.string().min(1).max(24)).max(6),
  /** Ink of the text. "auto" picks paper-white or near-black for the ground. */
  ink: z.string(),
  /** Colour a cell brightens to as a ring crest passes. */
  accent: z.string(),
  /** Colour of the background field of dots. */
  fieldColor: z.string(),
  /** A faint field of dots in the empty cells, which the rings light up too. */
  field: z.boolean(),
  /** Frames of the drops; each sends out `rings` rings from a seeded point. The first drop writes the text in. */
  drops: z.array(z.number().int().nonnegative()).min(1).max(6),
  /** Rings per drop, 2–4. */
  rings: z.number().int().min(2).max(4),
  /** Row pitch in em of the grid's type; the column pitch is the face's own advance. */
  cellEm: z.number().min(1).max(2),
  /** Frames the calm text holds at the end (the thumbnail). */
  holdFrames: z.number().int().min(20),
  seed: z.string(),
  /** Share of the safe width the longest line may take. */
  width: z.number().min(0.3).max(1),
  /** A CSS colour or "transparent" for use over footage. */
  ground: z.string(),
  grain: z.number().min(0).max(0.2),
});

export type GlyphRippleProps = z.infer<typeof glyphRippleSchema>;

const sortedDrops = (p: GlyphRippleProps) => [...p.drops].sort((a, b) => a - b);

/** Frame the field is calm: every ring has passed or faded below the threshold. Independent of the format. */
export const glyphRippleCalm = (p: GlyphRippleProps): number =>
  calmFrame(
    sortedDrops(p).map((frame) => ({ frame, x: 0, y: 0 })),
    p.rings,
    Number.POSITIVE_INFINITY,
    RIPPLE.reach,
  );

export const glyphRippleFrames = (p: GlyphRippleProps): number => glyphRippleCalm(p) + p.holdFrames;

/**
 * Text set in a monospaced grid ripples like water: from seeded points at given frames rings spread across the grid,
 * and as a crest passes a cell its glyph steps through a density ramp and back to its own letter, brightening and
 * lifting, so the words stay readable between rings. The first drop writes the text in. For a signal spreading, an
 * idea that travels, data in motion.
 */
export const GlyphRipple: React.FC<GlyphRippleProps> = (p) =>
  useFacesReady("mono") ? (
    <GlyphRippleBody {...p} />
  ) : (
    <Stage background={p.ground} grain={p.ground === "transparent" ? 0 : p.grain}>
      {null}
    </Stage>
  );

const GlyphRippleBody: React.FC<GlyphRippleProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const safe = useSafeArea();
  const measured = useTextWidths([{ text: "0000000000", fontFamily: monoFace, fontWeight: 700 }], 100);
  const ink = resolveInk(p.ink, p.ground);
  const stageGrain = p.ground === "transparent" ? 0 : p.grain;
  if (measured === null)
    return (
      <Stage background={p.ground} grain={stageGrain}>
        {null}
      </Stage>
    );

  const source = safe.vertical && p.verticalLines.length > 0 ? p.verticalLines : p.lines;
  const lines = source.map((line) => splitGraphemes(line));
  const advanceEm = (measured[0] ?? 600) / 1000;
  const longest = Math.max(...lines.map((l) => l.length), 1);
  const cap = (safe.height * (safe.vertical ? 0.75 : 0.7)) / (lines.length * p.cellEm);
  const size = Math.min(cap, (safe.width * p.width) / (longest * advanceEm));
  const pitchX = size * advanceEm;
  const pitchY = size * p.cellEm;
  const rowScale = pitchY / pitchX;
  // Text block's top-left cell sits at (x0, y0); the grid extends from it to cover the frame.
  const x0 = (width - longest * pitchX) / 2;
  const y0 = (height - lines.length * pitchY) / 2;
  const colFrom = -Math.ceil(x0 / pitchX);
  const colTo = longest + Math.ceil(x0 / pitchX);
  const rowFrom = -Math.ceil(y0 / pitchY);
  const rowTo = lines.length + Math.ceil(y0 / pitchY);
  const drops = dropPoints(sortedDrops(p), p.seed, { c0: 0, c1: longest - 1, r0: 0, r1: lines.length - 1 });
  const fieldIn = interpolate(frame, [0, 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  const cells: React.ReactNode[] = [];
  for (let row = rowFrom; row < rowTo; row++) {
    const line = lines[row];
    const offset = line ? Math.floor((longest - line.length) / 2) : 0;
    for (let col = colFrom; col < colTo; col++) {
      const own = line ? line[col - offset] : undefined;
      const isText = own !== undefined && own.trim() !== "";
      if (!isText && !p.field) continue;
      const strength = cellStrength(drops, col, row, frame, p.rings, rowScale, RIPPLE.reach);
      // Lift, tint and field brightness follow the gated strength, so after the calm frame nothing moves.
      const effect = rippleEffect(strength);
      let glyph: string;
      let colour: string;
      let opacity: number;
      if (isText) {
        const arrived = frame >= arrivalFrame(drops, col, row, rowScale);
        if (!arrived && !p.field) continue;
        glyph = arrived ? rampGlyph(strength, own, RIPPLE.textThreshold) : "·";
        colour = arrived ? ink : p.fieldColor;
        opacity = arrived ? 1 : 0.35 * fieldIn;
      } else {
        glyph = rampGlyph(strength, "·");
        colour = p.fieldColor;
        opacity = (0.35 + 0.65 * Math.min(1, effect / 0.6)) * fieldIn;
      }
      if (opacity <= 0.002) continue;
      const tint = Math.min(1, effect * 1.3);
      cells.push(
        <div
          key={`${row}:${col}`}
          style={{
            position: "absolute",
            left: x0 + col * pitchX,
            top: y0 + row * pitchY,
            width: pitchX,
            height: pitchY,
            lineHeight: `${pitchY}px`,
            textAlign: "center",
            fontWeight: isText ? 700 : 500,
            color: tint > 0.01 ? `color-mix(in srgb, ${p.accent} ${(tint * 100).toFixed(1)}%, ${colour})` : colour,
            opacity,
            transform: effect > 0 ? `translateY(${(-RIPPLE.liftEm * effect).toFixed(4)}em)` : undefined,
          }}
        >
          {glyph}
        </div>,
      );
    }
  }

  return (
    <Stage background={p.ground} grain={stageGrain}>
      <AbsoluteFill
        style={{
          overflow: "hidden",
          fontFamily: monoFace,
          fontSize: size,
          whiteSpace: "pre",
          fontVariantLigatures: "none",
          fontFeatureSettings: '"calt" 0, "liga" 0',
        }}
      >
        {cells}
      </AbsoluteFill>
    </Stage>
  );
};

export const glyphRippleDefaults: GlyphRippleProps = {
  lines: ["SMALL SIGNALS", "TRAVEL FAR"],
  verticalLines: ["SMALL", "SIGNALS", "TRAVEL", "FAR"],
  ink: "#F2F5F8",
  accent: "#5CE1E6",
  fieldColor: "#3A4656",
  field: true,
  drops: [6, 34],
  rings: 3,
  cellEm: 1.2,
  holdFrames: 26,
  seed: "ripple",
  width: 0.92,
  ground: "#070A0F",
  grain: 0.03,
};

export const glyphRippleCues = (p: GlyphRippleProps): Cue[] => {
  const frames = sortedDrops(p);
  return [
    ...frames.map((frame, i): Cue => ({
      frame,
      kind: "hit",
      sfx: "pop",
      weight: i === 1 || frames.length === 1 ? "hero" : "support",
      label: i === 0 ? "first drop writes the text" : `drop ${i + 1}`,
    })),
    { frame: glyphRippleCalm(p), kind: "reveal", sfx: "none", weight: "support", label: "field calm" },
  ];
};
