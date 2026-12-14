import React from "react";
import { AbsoluteFill, interpolateColors, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { splitGraphemes } from "../../../text-split";
import { intendedOverflow } from "../../overflow";
import type { Cue } from "../../types";
import { FACE_NAMES, faceRun, faceStyle } from "../faces";
import { useTextWidths } from "../fit";
import { Stage, resolveInk, useSafeArea } from "../Stage";
import {
  type Swell,
  type WaveTiming,
  brakingClock,
  brakingClockEnd,
  focusRow,
  focusWidth,
  glyphLift,
  glyphSlope,
  heroRowOffset,
  rowEntry,
  rowFocus,
  rowSpeed,
  settleEnd,
  settleProgress,
  swellEnvelope,
  waveDuration,
} from "./wave-plan";

export const waveLinesSchema = z.object({
  /** Phrases the rows repeat; the hero row takes the first, the rows around it the next ones in turn. */
  lines: z.array(z.string()).min(1).max(8),
  /** Set between repeats along a row. */
  separator: z.string(),
  face: z.enum(FACE_NAMES),
  /** "auto" picks the ink that reads on the ground. */
  ink: z.string(),
  /** Colour the hero phrase settles into; "none" keeps `ink`. */
  accent: z.string(),
  /** A colour, or "transparent" to lay the sea over footage. */
  ground: z.string(),
  grain: z.number().min(0).max(0.2),
  /** The fewest rows on screen; more appear when the hero phrase is long and the type shrinks to fit it. */
  minRows: z.number().int().min(4).max(16),
  /** Hero phrase width as a share of the safe width, at most. */
  heroWidth: z.number().min(0.3).max(1),
  /** Hero row as an offset from the middle row (0 is the middle). */
  heroRow: z.number().int().min(-6).max(6),
  /** Swell height in em, wavelength in em, phase speed in waves a second, and phase step between rows in radians. */
  amplitude: z.number().min(0).max(1.2),
  wavelength: z.number().min(1).max(20),
  speed: z.number().min(0).max(3),
  rowPhase: z
    .number()
    .min(0)
    .max(Math.PI * 2),
  /** Sideways drift of the rows in em a frame (alternate rows go the other way). */
  drift: z.number().min(0).max(0.2),
  /** Blur in px of rows far from the focus band, and their opacity. */
  maxBlur: z.number().min(0).max(16),
  dimFloor: z.number().min(0).max(1),
  startFrame: z.number().int().nonnegative(),
  /** Frames at full swell. */
  swellFrames: z.number().int().min(10).max(600),
  /** true: the swell calms to zero over `settleFrames` and the hero row comes into focus and holds. */
  settle: z.boolean(),
  settleFrames: z.number().int().min(10).max(90),
  /** Frames the settled hero row holds (at least 20: it is the thumbnail). */
  holdFrames: z.number().int().min(20).max(300),
});

export type WaveLinesProps = z.infer<typeof waveLinesSchema>;

export const waveTiming = (p: WaveLinesProps): WaveTiming => ({
  startFrame: p.startFrame,
  swellFrames: p.swellFrames,
  settleFrames: p.settleFrames,
  holdFrames: p.holdFrames,
  settle: p.settle,
});

const unique = (values: string[]): string[] => [...new Set(values)];

/**
 * A sea of text rows filling the frame, every letter riding a travelling sine swell. A focus band drifts over the rows:
 * rows inside it are sharp, rows away blur and fade. With `settle`, the swell calms to zero, the drift brakes, and one
 * hero row comes sharp and centred while the rest stay soft behind it.
 */
export const WaveLines: React.FC<WaveLinesProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const safe = useSafeArea();
  const set = faceStyle(p.face);
  const upper = set.textTransform === "uppercase";
  const phrases = p.lines.map((line) => splitGraphemes(upper ? line.toUpperCase() : line));
  const sep = splitGraphemes(upper ? p.separator.toUpperCase() : p.separator);
  const glyphSet = unique([...phrases.flat(), ...sep]);
  const measured = useTextWidths(
    glyphSet.map((glyph) => ({ ...faceRun(p.face, glyph), text: glyph })),
    100,
  );
  if (measured === null || frame < p.startFrame)
    return (
      <Stage background={p.ground} grain={p.grain}>
        {null}
      </Stage>
    );

  const em = new Map(glyphSet.map((glyph, i) => [glyph, (measured[i] ?? 50) / 100]));
  const widthEm = (glyphs: string[]) => glyphs.reduce((sum, g) => sum + (em.get(g) ?? 0.5), 0);
  const heroEm = widthEm(phrases[0]!);
  const size = Math.min((safe.width * p.heroWidth) / Math.max(heroEm, 0.5), height / (p.minRows * 1.12));
  const pitch = size * 1.12;
  const half = Math.ceil((height / 2 + pitch) / pitch);
  const rowsTotal = half * 2 + 1;
  // Clamped so the hero row sits wholly inside the safe area, whatever the row size.
  const hero =
    half + heroRowOffset(p.heroRow, { height, pitch, safeTop: safe.top, safeBottom: safe.top + safe.height, half });
  const timing = waveTiming(p);
  const clock = brakingClock(frame, timing);
  const envelope = swellEnvelope(frame, timing);
  const settled = settleProgress(frame, timing);
  const swell: Swell = { amplitude: p.amplitude, wavelength: p.wavelength, speed: p.speed, rowPhase: p.rowPhase };
  const focus = focusRow(frame, timing, rowsTotal, hero);
  const band = focusWidth(frame, timing);
  const ink = resolveInk(p.ink, p.ground);
  const accent = p.accent === "none" ? ink : p.accent;
  const top0 = height / 2 - half * pitch - pitch / 2;
  const clockEnd = brakingClockEnd(timing);

  return (
    <Stage background={p.ground} grain={p.grain}>
      <AbsoluteFill {...intendedOverflow(true, "wave rows bleed off every edge by design")}>
        {Array.from({ length: rowsTotal }, (_, row) => {
          const phraseIndex = (((row - hero) % phrases.length) + phrases.length) % phrases.length;
          const glyphs = [...phrases[phraseIndex]!, ...sep];
          const advances = glyphs.map((g) => (em.get(g) ?? 0.5) * size);
          const period = advances.reduce((a, b) => a + b, 0);
          const phraseWidth = widthEm(phrases[phraseIndex]!) * size;
          const speed = rowSpeed(row, p.drift) * size;
          const isHero = row === hero && p.settle;
          // The hero row is placed so that its copy 0 stops centred; the others start at scattered offsets.
          const base = isHero ? (width - phraseWidth) / 2 - speed * clockEnd : -period * ((row * 0.383 + 0.21) % 1);
          let offset = base + speed * clock;
          const shift = Math.floor((offset + period) / period);
          offset -= shift * period;
          const copies = Math.ceil((width - offset) / period) + 1;
          const look = rowFocus(row, focus, band, p.maxBlur, p.dimFloor);
          const heroLook = isHero ? settled : 0;
          const opacity = Math.max(look.opacity, heroLook) * rowEntry(frame, timing, Math.abs(row - hero));
          const blur = look.blur * (1 - heroLook);
          const y = top0 + row * pitch;
          return (
            <div
              key={row}
              style={{
                position: "absolute",
                left: 0,
                top: y,
                width,
                height: pitch,
                opacity,
                filter: blur > 0.2 ? `blur(${blur.toFixed(2)}px)` : undefined,
              }}
            >
              {Array.from({ length: copies }, (_, c) => {
                const copyIndex = c - shift;
                const copyX = offset + c * period;
                const inHero = isHero && copyIndex === 0;
                const copyOpacity = isHero && !inHero ? 1 - settled * (1 - p.dimFloor * 1.6) : 1;
                const colour = inHero && settled > 0 ? interpolateColors(settled, [0, 1], [ink, accent]) : ink;
                const phraseLength = phrases[phraseIndex]!.length;
                let x = copyX;
                return glyphs.map((glyph, g) => {
                  const lit = inHero && g < phraseLength;
                  const gx = x;
                  x += advances[g]!;
                  if (gx > width + size || gx + advances[g]! < -size) return null;
                  const xEm = (gx + advances[g]! / 2) / size;
                  const lift = glyphLift(xEm, row, clock, envelope, swell) * size;
                  const slope = glyphSlope(xEm, row, clock, envelope, swell);
                  const tilt = (Math.atan(slope) * 180) / Math.PI;
                  return (
                    <span
                      key={`${c}-${g}`}
                      style={{
                        ...set,
                        textTransform: undefined,
                        position: "absolute",
                        left: gx,
                        top: 0,
                        width: advances[g],
                        height: pitch,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: size,
                        lineHeight: 1,
                        whiteSpace: "pre",
                        color: lit ? colour : ink,
                        opacity: inHero && !lit ? 1 - settled * (1 - p.dimFloor * 1.6) : copyOpacity,
                        transform:
                          lift !== 0 ? `translateY(${lift.toFixed(2)}px) rotate(${tilt.toFixed(2)}deg)` : undefined,
                      }}
                    >
                      {glyph}
                    </span>
                  );
                });
              })}
            </div>
          );
        })}
      </AbsoluteFill>
    </Stage>
  );
};

export const waveLinesDefaults: WaveLinesProps = {
  lines: ["Ride the swell", "Stay in motion", "Every frame moves"],
  separator: "  ·  ",
  face: "grotesk",
  ink: "auto",
  accent: "#8FD4FF",
  ground: "#0A0C10",
  grain: 0.04,
  minRows: 9,
  heroWidth: 0.9,
  heroRow: 0,
  amplitude: 0.35,
  wavelength: 6,
  speed: 0.45,
  rowPhase: 0.7,
  drift: 0.035,
  maxBlur: 6,
  dimFloor: 0.16,
  startFrame: 6,
  swellFrames: 66,
  settle: true,
  settleFrames: 30,
  holdFrames: 30,
};

export const waveLinesFrames = (p: WaveLinesProps): number => waveDuration(waveTiming(p));

export const waveLinesCues = (p: WaveLinesProps): Cue[] =>
  p.settle
    ? [{ frame: settleEnd(waveTiming(p)), kind: "reveal", sfx: "none", weight: "hero", label: "hero row settles" }]
    : [{ frame: p.startFrame + 14, kind: "reveal", sfx: "none", weight: "hero", label: "rows in" }];
