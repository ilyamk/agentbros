import React from "react";
import { AbsoluteFill, interpolateColors, useCurrentFrame } from "remotion";
import { z } from "zod";
import type { Cue } from "../../types";
import { FACE_NAMES, faceRun, faceStyle } from "../faces";
import { useTextWidths } from "../fit";
import { Stage, resolveInk, useSafeArea } from "../Stage";
import {
  type DrumTiming,
  drumCueFrames,
  drumDuration,
  drumEntryOpacity,
  drumPosition,
  drumRadius,
  slotAngle,
  slotLine,
  slotLook,
  visibleSlots,
} from "./cylinder-plan";

export const cylinderLinesSchema = z.object({
  /** The lines on the drum, in the order they come to the front. */
  lines: z.array(z.string()).min(3).max(10),
  face: z.enum(FACE_NAMES),
  /** "auto" picks the ink that reads on the ground. */
  ink: z.string(),
  /** Colour of the line at the front; "none" keeps it in `ink`. */
  accent: z.string(),
  /** A colour, or "transparent" to lay the drum over footage. */
  ground: z.string(),
  grain: z.number().min(0).max(0.2),
  startFrame: z.number().int().nonnegative(),
  /** Frames the drum takes to turn in and land on the first line. */
  enterFrames: z.number().int().min(4).max(60),
  /** Frames of one turn between lines (STATE ease). */
  turnFrames: z.number().int().min(4).max(60),
  /** Frames each line holds at the front. */
  holdFrames: z.number().int().min(4).max(120),
  /** "land": ends on the last line and holds; "loop": keeps turning, the first line follows the last. */
  mode: z.enum(["land", "loop"]),
  /** Loop mode: turns before the block ends. */
  loopTurns: z.number().int().min(1).max(40),
  /** Frames the final line holds still (at least 20: it is the thumbnail). */
  endHold: z.number().int().min(20).max(300),
  /** Degrees between neighbouring lines on the drum: small packs them tight, large spreads them round the back. */
  stepDeg: z.number().min(16).max(60),
  /** Widest line as a share of the safe width. */
  width: z.number().min(0.3).max(1),
  /** Opacity of a line at the edge of the drum, 0 to 1. */
  dimFloor: z.number().min(0).max(1),
  /** Blur in px of a line at the edge of the drum. */
  maxBlur: z.number().min(0).max(12),
});

export type CylinderLinesProps = z.infer<typeof cylinderLinesSchema>;

export const cylinderTiming = (p: CylinderLinesProps): DrumTiming => ({
  count: p.lines.length,
  startFrame: p.startFrame,
  enterFrames: p.enterFrames,
  turnFrames: p.turnFrames,
  holdFrames: p.holdFrames,
  mode: p.mode,
  loopTurns: p.loopTurns,
  endHold: p.endHold,
});

/**
 * Lines on the face of a horizontal drum in CSS 3D. The drum turns line by line, each one rising from below to the
 * front and holding there; lines away from the front dim and soften by their angle. Lands on the last line, or loops.
 */
export const CylinderLines: React.FC<CylinderLinesProps> = (p) => {
  const frame = useCurrentFrame();
  const safe = useSafeArea();
  const set = faceStyle(p.face);
  const upper = set.textTransform === "uppercase";
  const texts = p.lines.map((line) => (upper ? line.toUpperCase() : line));
  const measured = useTextWidths(
    p.lines.map((line) => faceRun(p.face, line)),
    100,
  );
  if (measured === null || frame < p.startFrame)
    return (
      <Stage background={p.ground} grain={p.grain}>
        {null}
      </Stage>
    );

  const timing = cylinderTiming(p);
  const cap = safe.vertical ? safe.width * 0.2 : safe.height * 0.17;
  const size = Math.min(cap, (safe.width * p.width * 100) / Math.max(...measured, 1));
  const pitch = size * 1.28;
  const radius = drumRadius(pitch, p.stepDeg);
  const position = drumPosition(frame, timing);
  const entry = drumEntryOpacity(frame, timing);
  const ink = resolveInk(p.ink, p.ground);
  const accent = p.accent === "none" ? ink : p.accent;
  const boxWidth = safe.width + safe.side;

  return (
    <Stage background={p.ground} grain={p.grain}>
      <AbsoluteFill
        style={{
          perspective: Math.max(radius * 2.4, ((size * Math.max(...measured)) / 100) * 4),
          perspectiveOrigin: "50% 50%",
        }}
      >
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            width: 0,
            height: 0,
            transformStyle: "preserve-3d",
            transform: `translateZ(${-radius}px)`,
          }}
        >
          {visibleSlots(position, p.stepDeg, p.lines.length, p.mode).map((k) => {
            const angle = slotAngle(k, position, p.stepDeg);
            const look = slotLook(angle, p.dimFloor, p.maxBlur);
            const active = Math.max(0, 1 - Math.abs(angle) / p.stepDeg);
            const line = slotLine(k, p.lines.length);
            return (
              <div
                key={k}
                style={{
                  position: "absolute",
                  left: -boxWidth / 2,
                  top: -pitch / 2,
                  width: boxWidth,
                  height: pitch,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  backfaceVisibility: "hidden",
                  transform: `rotateX(${angle.toFixed(3)}deg) translateZ(${radius.toFixed(2)}px)`,
                  opacity: look.opacity * entry,
                  filter: look.blur > 0 ? `blur(${look.blur.toFixed(2)}px)` : undefined,
                }}
              >
                <span
                  style={{
                    ...set,
                    textTransform: undefined,
                    fontSize: size,
                    lineHeight: 1,
                    whiteSpace: "pre",
                    color: active > 0 ? interpolateColors(active, [0, 1], [ink, accent]) : ink,
                  }}
                >
                  {texts[line]}
                </span>
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    </Stage>
  );
};

export const cylinderLinesDefaults: CylinderLinesProps = {
  lines: ["Plan the shot", "Write the scene", "Cut to the beat", "Grade the light", "Ship the film"],
  face: "grotesk",
  ink: "auto",
  accent: "#FF6A3D",
  ground: "#0E0E10",
  grain: 0.04,
  startFrame: 6,
  enterFrames: 16,
  turnFrames: 12,
  holdFrames: 18,
  mode: "land",
  loopTurns: 5,
  endHold: 30,
  stepDeg: 26,
  width: 0.84,
  dimFloor: 0.1,
  maxBlur: 3,
};

export const cylinderLinesFrames = (p: CylinderLinesProps): number => drumDuration(cylinderTiming(p));

export const cylinderLinesCues = (p: CylinderLinesProps): Cue[] => {
  const { ticks, reveal } = drumCueFrames(cylinderTiming(p));
  return [
    ...ticks.map((frame, i) => ({
      frame,
      kind: "click" as const,
      sfx: "tick" as const,
      weight: "support" as const,
      label: `drum turn ${i + 1}`,
    })),
    {
      frame: reveal,
      kind: "reveal",
      sfx: "none",
      weight: "hero",
      label: p.mode === "land" ? "lands on the last line" : "first line at the front",
    },
  ];
};
