import React, { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { z } from "zod";
import { mixHex } from "../../../text-modes";
import { splitGraphemes } from "../../../text-split";
import type { Cue } from "../../types";
import { FACE_NAMES, faceRun, faceStyle } from "../faces";
import { useTextWidths } from "../fit";
import { ARRIVE, EXIT, STATE, Stage, resolveInk, useSafeArea } from "../Stage";
import {
  morphChangeFrames,
  morphGlyphs,
  morphSettleFrame,
  type MorphLayout,
  type MorphTiming,
} from "./letter-morph-plan";

export const letterMorphSchema = z.object({
  /** Two to six words, each becoming the next. */
  words: z.array(z.string().min(1)).min(2).max(6),
  face: z.enum(FACE_NAMES),
  /** Ink; "auto" picks paper-white or near-black for the ground. */
  color: z.string(),
  accent: z.string(),
  /** Tint letters that arrive in `accent` for 10 frames, then ease them to `color`. */
  accentNew: z.boolean(),
  /** Pair letters only when their case matches too; false pairs "B" with "b". */
  matchCase: z.boolean(),
  /** Frame the first word starts coming in. */
  startFrame: z.number().int().nonnegative(),
  /** Frames each word holds at rest before it changes; the last holds as long, at least 20. */
  holdFrames: z.number().int().min(6).max(120),
  /** Widest word's width as a share of the safe width. */
  width: z.number().min(0.3).max(1),
  /** A CSS colour or "transparent" for use over footage. */
  ground: z.string(),
  grain: z.number().min(0).max(0.2),
});

export type LetterMorphProps = z.infer<typeof letterMorphSchema>;

const nbsp = (text: string) => text.replace(/ /g, " ");

const timingOf = (p: LetterMorphProps): MorphTiming => ({
  startFrame: p.startFrame,
  holdFrames: p.holdFrames,
  words: p.words.length,
});

/**
 * One word becomes the next: letters the two words share glide from their measured place in the old word to their
 * measured place in the new one, letters only in the old word shrink and sink away, new ones grow in a beat later, and
 * the line re-centres as its width changes. For a name that sharpens into a claim, a verb that turns into its result.
 */
export const LetterMorph: React.FC<LetterMorphProps> = (p) => {
  const frame = useCurrentFrame();
  const safe = useSafeArea();
  const set = faceStyle(p.face);
  const upper = set.textTransform === "uppercase";
  const glyphs = useMemo(
    () => p.words.map((word) => splitGraphemes(upper ? word.toUpperCase() : word)),
    [p.words, upper],
  );
  // Each word's prefixes: the width of the first i glyphs is where glyph i starts, kerning included.
  const runs = glyphs.flatMap((word) =>
    word.map((_, i) => ({ ...faceRun(p.face, ""), text: nbsp(word.slice(0, i + 1).join("")) })),
  );
  const measured = useTextWidths(runs, 100);
  const ink = resolveInk(p.color, p.ground);
  if (measured === null)
    return (
      <Stage background={p.ground} grain={p.grain}>
        {null}
      </Stage>
    );

  const spacingEm = Number.parseFloat(set.letterSpacing) || 0;
  let cursor = 0;
  const prefixes = glyphs.map((word) => {
    const widths = measured.slice(cursor, cursor + word.length);
    cursor += word.length;
    return widths;
  });
  const widest = Math.max(...prefixes.map((w) => (w.at(-1) ?? 0) - spacingEm * 100), 1);
  const size = Math.min(safe.vertical ? safe.height * 0.22 : safe.height * 0.36, (safe.width * p.width * 100) / widest);
  const k = size / 100;
  const layout: MorphLayout = {
    glyphs,
    xs: prefixes.map((w) => [0, ...w.slice(0, -1)].map((x) => x * k)),
    widths: prefixes.map((w) => ((w.at(-1) ?? 0) - spacingEm * 100) * k),
  };
  const shown = morphGlyphs(frame, timingOf(p), layout, {
    matchCase: p.matchCase,
    accentNew: p.accentNew,
    glide: STATE,
    arrive: ARRIVE,
    exit: EXIT,
  });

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
          {shown.map((g) =>
            g.opacity <= 0.001 ? null : (
              <span
                key={g.key}
                style={{
                  position: "absolute",
                  left: g.x,
                  top: -size * 0.52,
                  display: "inline-block",
                  color: g.accent > 0.001 ? mixHex(ink, p.accent, g.accent) : ink,
                  opacity: g.opacity,
                  transform: g.scale === 1 && g.dy === 0 ? undefined : `translateY(${g.dy * size}px) scale(${g.scale})`,
                  transformOrigin: "50% 62%",
                }}
              >
                {g.glyph === " " ? " " : g.glyph}
              </span>
            ),
          )}
        </div>
      </AbsoluteFill>
    </Stage>
  );
};

export const letterMorphDefaults: LetterMorphProps = {
  words: ["Ideas", "Ideals", "Details"],
  face: "grotesk",
  color: "#F4F1EA",
  accent: "#FF6A3D",
  accentNew: true,
  matchCase: false,
  startFrame: 6,
  holdFrames: 24,
  width: 0.82,
  ground: "#0D0D10",
  grain: 0.04,
};

export const letterMorphDuration = (p: LetterMorphProps): number =>
  morphSettleFrame(timingOf(p)) + Math.max(20, p.holdFrames) + 6;

export const letterMorphCues = (p: LetterMorphProps): Cue[] => [
  { frame: p.startFrame, kind: "land", sfx: "none", weight: "support", label: "first word" },
  ...morphChangeFrames(timingOf(p)).map((frame, index): Cue => ({
    frame,
    kind: "hit",
    sfx: "whoosh",
    weight: index === p.words.length - 2 ? "hero" : "support",
    label: `morph to ${p.words[index + 1]}`,
  })),
  { frame: morphSettleFrame(timingOf(p)), kind: "reveal", sfx: "none", weight: "support", label: "last word settles" },
];
