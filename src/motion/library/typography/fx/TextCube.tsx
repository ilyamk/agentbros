import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { z } from "zod";
import { mixHex } from "../../../text-modes";
import type { Cue } from "../../types";
import { FACE_NAMES, faceRun, faceStyle } from "../faces";
import { useTextWidths } from "../fit";
import { Stage, resolveInk, useSafeArea } from "../Stage";
import {
  type CubeTiming,
  cubeCueFrames,
  cubeDuration,
  cubeEntry,
  cubePosition,
  cubeTilt,
  faceAngle,
  faceWord,
} from "./cube-plan";

export const textCubeSchema = z.object({
  /** Two to six words, one per face; a fifth or sixth reuses a face while it is out of view. */
  words: z.array(z.string().min(1)).min(2).max(6),
  face: z.enum(FACE_NAMES),
  /** Colour of the faces. */
  faceColor: z.string(),
  /** Colour of every second word's face; "none" keeps them all in `faceColor`. */
  altFaceColor: z.string(),
  /** Ink of the words; "auto" picks the ink that reads on each face. */
  ink: z.string(),
  /** `x` rolls up (the next word comes from below); `y` turns sideways (from the right). */
  axis: z.enum(["x", "y"]),
  /** A colour, or "transparent" to lay the cube over footage. */
  ground: z.string(),
  grain: z.number().min(0).max(0.2),
  startFrame: z.number().int().nonnegative(),
  /** Frames the cube takes to swing in and land on the first word. */
  enterFrames: z.number().int().min(6).max(60),
  /** Frames each word holds facing the viewer. */
  holdFrames: z.number().int().min(10).max(120),
  /** Frames of one quarter turn. */
  turnFrames: z.number().int().min(6).max(40),
  /** Frames the last word holds still (at least 20: it is the thumbnail). */
  endHold: z.number().int().min(20).max(300),
  /** Degrees of the tilt on the other axis during a turn; it settles back to square for every hold. */
  tiltDeg: z.number().min(0).max(15),
  /** Edge of the cube as a share of the safe width (it shrinks if a turn would leave the frame). */
  width: z.number().min(0.3).max(1),
  /** How dark a face gets as it turns edge-on, 0 to 1. */
  shade: z.number().min(0).max(1),
  /** Opacity of the soft contact shadow under the cube; 0 for none. */
  shadow: z.number().min(0).max(1),
});

export type TextCubeProps = z.infer<typeof textCubeSchema>;

const timingOf = (p: TextCubeProps): CubeTiming => ({
  count: p.words.length,
  startFrame: p.startFrame,
  enterFrames: p.enterFrames,
  holdFrames: p.holdFrames,
  turnFrames: p.turnFrames,
  endHold: p.endHold,
});

/**
 * A solid cube in CSS 3D with one word on each turning face. It holds a word square to the viewer, then makes a quarter
 * turn (with a slight tilt on the other axis that settles back) to bring the next word round; faces turning away
 * darken by their angle. For a short list of verbs, steps or values that should feel like one object.
 */
export const TextCube: React.FC<TextCubeProps> = (p) => {
  const frame = useCurrentFrame();
  const safe = useSafeArea();
  const set = faceStyle(p.face);
  const upper = set.textTransform === "uppercase";
  const texts = p.words.map((word) => (upper ? word.toUpperCase() : word));
  const measured = useTextWidths(
    p.words.map((word) => faceRun(p.face, word)),
    100,
  );
  if (measured === null || frame < p.startFrame)
    return (
      <Stage background={p.ground} grain={p.grain}>
        {null}
      </Stage>
    );

  const timing = timingOf(p);
  const frameWidth = safe.width + safe.side * 2;
  // Mid-turn the cube's leading edge comes forward: its span along the turn grows to about 1.5 edges.
  const turnRoom = p.axis === "x" ? safe.height + (safe.top + safe.bottom) * 0.4 : frameWidth * 0.98;
  const edge = Math.min(safe.width * p.width, safe.vertical ? safe.height * 0.6 : safe.height * 0.8, turnRoom / 1.52);
  const size = Math.min(edge * 0.5, (edge * 0.8 * 100) / Math.max(...measured, 1));
  const position = cubePosition(frame, timing);
  const entry = cubeEntry(frame, timing);
  const tilt = cubeTilt(frame, timing) * p.tiltDeg;
  const tiltRad = (tilt * Math.PI) / 180;
  const half = edge / 2;
  const cx = frameWidth / 2;
  const cy = safe.top + safe.height / 2;
  const main =
    p.axis === "x" ? `rotateX(${(90 * position).toFixed(3)}deg)` : `rotateY(${(-90 * position).toFixed(3)}deg)`;
  const tiltRot = p.axis === "x" ? `rotateY(${(-tilt).toFixed(3)}deg)` : `rotateX(${(-tilt).toFixed(3)}deg)`;
  const colourOf = (k: number) => (k % 2 === 1 && p.altFaceColor !== "none" ? p.altFaceColor : p.faceColor);

  const panel = (key: string, transform: string, colour: string, darken: number, word: number) => (
    <div
      key={key}
      style={{
        position: "absolute",
        left: -half,
        top: -half,
        width: edge,
        height: edge,
        transform,
        backfaceVisibility: "hidden",
        WebkitBackfaceVisibility: "hidden",
        backgroundColor: mixHex(colour, "#000000", darken),
        opacity: Math.min(1, entry * 1.6),
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        boxShadow: `inset 0 0 0 ${Math.max(1, edge * 0.003)}px rgba(255,255,255,0.10)`,
      }}
    >
      {word >= 0 ? (
        <span
          style={{
            fontFamily: set.fontFamily,
            fontWeight: set.fontWeight,
            fontVariationSettings: set.fontVariationSettings,
            letterSpacing: set.letterSpacing,
            fontSize: size,
            lineHeight: 1,
            whiteSpace: "pre",
            color: mixHex(resolveInk(p.ink, colour), "#000000", darken),
            position: "relative",
            top: size * 0.02,
          }}
        >
          {texts[word]}
        </span>
      ) : null}
    </div>
  );

  const faces: React.ReactNode[] = [];
  for (let j = 0; j < 4; j++) {
    const angle = faceAngle(j, position);
    if (Math.abs(angle) >= 90) continue;
    const word = faceWord(j, position, p.words.length);
    const facing = Math.cos((angle * Math.PI) / 180) * Math.cos(tiltRad);
    const place = p.axis === "x" ? `rotateX(${-90 * j}deg)` : `rotateY(${90 * j}deg)`;
    faces.push(
      panel(
        `ring-${j}`,
        `${place} translateZ(${half}px)`,
        word >= 0 ? colourOf(word) : p.faceColor,
        p.shade * (1 - Math.max(0, facing)),
        word,
      ),
    );
  }
  // The two end caps show only while the tilt turns one of them toward the viewer.
  if (Math.abs(tilt) > 0.05) {
    const capFacing = Math.abs(Math.sin(tiltRad));
    const cap =
      p.axis === "x"
        ? tilt > 0
          ? "rotateY(90deg)"
          : "rotateY(-90deg)"
        : tilt > 0
          ? "rotateX(90deg)"
          : "rotateX(-90deg)";
    faces.push(panel("cap", `${cap} translateZ(${half}px)`, p.faceColor, p.shade * (1 - capFacing) * 0.9 + 0.1, -1));
  }

  const scale = 0.84 + 0.16 * entry;
  return (
    <Stage background={p.ground} grain={p.grain}>
      {p.shadow > 0 ? (
        <div
          style={{
            position: "absolute",
            left: cx - edge * 0.62,
            top: cy + half * scale + edge * 0.06,
            width: edge * 1.24,
            height: edge * 0.16,
            borderRadius: "50%",
            background: `radial-gradient(closest-side, rgba(0,0,0,${p.shadow * entry}), rgba(0,0,0,0))`,
          }}
        />
      ) : null}
      <AbsoluteFill style={{ perspective: edge * 3, perspectiveOrigin: `${cx}px ${cy}px` }}>
        <div
          style={{
            position: "absolute",
            left: cx,
            top: cy,
            width: 0,
            height: 0,
            transformStyle: "preserve-3d",
            transform: `scale(${scale.toFixed(4)}) translateZ(${-half}px) ${tiltRot} ${main}`,
          }}
        >
          {faces}
        </div>
      </AbsoluteFill>
    </Stage>
  );
};

export const textCubeDefaults: TextCubeProps = {
  words: ["Plan", "Shoot", "Cut", "Ship"],
  face: "condensed",
  faceColor: "#F4F1EA",
  altFaceColor: "#FF6A3D",
  ink: "auto",
  axis: "x",
  ground: "#101012",
  grain: 0.04,
  startFrame: 6,
  enterFrames: 16,
  holdFrames: 20,
  turnFrames: 12,
  endHold: 34,
  tiltDeg: 4,
  width: 0.8,
  shade: 0.6,
  shadow: 0.45,
};

export const textCubeFrames = (p: TextCubeProps): number => cubeDuration(timingOf(p));

export const textCubeCues = (p: TextCubeProps): Cue[] => {
  const { whooshes, reveal } = cubeCueFrames(timingOf(p));
  return [
    ...whooshes.map((frame, i): Cue => ({
      frame,
      kind: "hit",
      sfx: "whoosh",
      weight: i === whooshes.length - 1 ? "hero" : "support",
      label: `turn to ${p.words[i + 1]}`,
    })),
    { frame: reveal, kind: "reveal", sfx: "none", weight: "support", label: "last face holds" },
  ];
};
