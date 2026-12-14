import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { splitGraphemes } from "../../../text-split";
import type { Cue } from "../../types";
import { FACE_NAMES, faceRun, faceStyle } from "../faces";
import { useTextWidths } from "../fit";
import { Stage, resolveInk, useSafeArea } from "../Stage";
import {
  type OrbitTiming,
  type RingPose,
  depthOpacity,
  glyphAngles,
  orbitDuration,
  orbitRevealFrame,
  ringCopies,
  ringEntry,
  ringPoint,
  ringStart,
  spinPhase,
  tangentAngle,
  tangentStretch,
} from "./orbit-plan";
import { arriveEase } from "./cylinder-plan";

const ringSchema = z.object({
  /** Radius as a share of the largest ring the frame allows (the globe is about half of it). */
  radius: z.number().min(0.5).max(1),
  /** Degrees: 0 edge-on, 90 face-on; a small tilt looks down on the ring. */
  tilt: z.number().min(-80).max(80),
  yaw: z.number().min(-180).max(180),
  /** Slant of the ellipse in the screen plane, degrees. */
  roll: z.number().min(-60).max(60),
  /** Turns a second; negative turns the other way. */
  speed: z.number().min(-1).max(1),
});

export const orbitRingsSchema = z.object({
  /** One phrase per ring (one to three), each repeated round its ring with `separator`. */
  phrases: z.array(z.string().min(1)).min(1).max(3),
  separator: z.string(),
  /** Pose of each ring, in order; ring i takes `rings[i]`. */
  rings: z.array(ringSchema).min(1).max(3),
  face: z.enum(FACE_NAMES),
  /** "auto" picks the ink that reads on the ground. */
  ink: z.string(),
  /** A colour, or "transparent" to lay the globe over footage. */
  ground: z.string(),
  grain: z.number().min(0).max(0.2),
  /** "sphere": a shaded disc with a soft terminator the far glyphs pass behind; "none": rings only. */
  globe: z.enum(["sphere", "none"]),
  globeColour: z.string(),
  /** Faint orbit lines under the glyphs. */
  orbitLines: z.boolean(),
  /** Glyph size as a share of the ring radius. */
  glyphSize: z.number().min(0.06).max(0.3),
  /** Opacity of the farthest glyphs. */
  depthFloor: z.number().min(0).max(1),
  startFrame: z.number().int().nonnegative(),
  /** Frames the globe leads the first ring; each ring's entry (scale 0.4 to 1 and fade) and the stagger between rings. */
  globeLead: z.number().int().min(0).max(60),
  ringFrames: z.number().int().min(6).max(60),
  stagger: z.number().int().min(0).max(30),
  /** Frames after the last ring is in. */
  holdFrames: z.number().int().min(20).max(600),
  /** Frames the rings take to brake to a stop before the last 20 still frames; 0 keeps them turning to the end. */
  brakeFrames: z.number().int().min(0).max(120),
});

export type OrbitRingsProps = z.infer<typeof orbitRingsSchema>;

export const orbitTiming = (p: OrbitRingsProps): OrbitTiming => ({
  startFrame: p.startFrame,
  rings: p.phrases.length,
  globeLead: p.globeLead,
  ringFrames: p.ringFrames,
  stagger: p.stagger,
  holdFrames: p.holdFrames,
});

type Placed = {
  key: string;
  x: number;
  y: number;
  z: number;
  scale: number;
  rotate: number;
  squeeze: number;
  opacity: number;
  glyph: string;
  size: number;
};

/**
 * A globe with one to three rings of text orbiting it at different tilts and speeds. Each glyph is a point on a 3D
 * circle projected with perspective: the far side passes behind the globe, smaller and dimmer, the near side in front;
 * glyphs face the viewer with a small turn along the ring. Rings scale in from 0.4 one after another, then brake still.
 */
export const OrbitRings: React.FC<OrbitRingsProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const safe = useSafeArea();
  const set = faceStyle(p.face);
  const upper = set.textTransform === "uppercase";
  const phrases = p.phrases.map((phrase) => splitGraphemes(upper ? phrase.toUpperCase() : phrase));
  const sep = splitGraphemes(upper ? p.separator.toUpperCase() : p.separator);
  const glyphSet = [...new Set([...phrases.flat(), ...sep])];
  const measured = useTextWidths(
    glyphSet.map((g) => ({ ...faceRun(p.face, g), text: g })),
    100,
  );
  if (measured === null || frame < p.startFrame)
    return (
      <Stage background={p.ground} grain={p.grain}>
        {null}
      </Stage>
    );

  const em = new Map(glyphSet.map((g, i) => [g, (measured[i] ?? 50) / 100]));
  const timing = orbitTiming(p);
  const cx = width / 2;
  const cy = safe.top + safe.height / 2;
  // The largest ring's near side, enlarged by perspective, still fits the safe width; the globe fits the height.
  const maxRadius = Math.min((safe.width / 2) * 0.88, safe.height * 0.62);
  const camera = maxRadius * 3.4;
  const globeRadius = maxRadius * 0.5;
  const ink = resolveInk(p.ink, p.ground);
  const back: Placed[] = [];
  const front: Placed[] = [];
  const lines: { d: string; ring: number; side: "back" | "front"; opacity: number }[] = [];

  phrases.forEach((phrase, ring) => {
    const pose0 = p.rings[ring % p.rings.length]!;
    const entry = ringEntry(frame, timing, ring);
    if (entry.opacity <= 0) return;
    const radius = Math.max(globeRadius * 1.12, maxRadius * pose0.radius);
    const pose: RingPose = { radius, tilt: pose0.tilt, yaw: pose0.yaw, roll: pose0.roll };
    const size = radius * p.glyphSize;
    const unit = [...phrase, ...sep];
    const unitWidth = unit.reduce((sum, g) => sum + (em.get(g) ?? 0.5) * size, 0);
    const circumference = 2 * Math.PI * radius;
    const copies = ringCopies(unitWidth, circumference);
    const glyphs = Array.from({ length: copies }, () => unit).flat();
    const { angles, spread } = glyphAngles(
      glyphs.map((g) => (em.get(g) ?? 0.5) * size),
      circumference,
    );
    // Phase so the first phrase is centred at the front on the frame the rings come to rest (or are all in).
    const phraseCentre = (phrase.reduce((sum, g) => sum + (em.get(g) ?? 0.5) * size, 0) * spread) / 2 / radius;
    const restFrame = p.brakeFrames > 0 ? orbitDuration(timing) - 1 : orbitRevealFrame(timing);
    const spin = (f: number) => spinPhase(f, timing, pose0.speed, p.brakeFrames);
    const phase = Math.PI / 2 + phraseCentre + spin(frame) - spin(restFrame);
    glyphs.forEach((glyph, i) => {
      if (glyph.trim() === "") return;
      const phi = angles[i]! + phase;
      const point = ringPoint(phi, pose, camera);
      const placed: Placed = {
        key: `${ring}-${i}`,
        x: cx + point.x * entry.scale,
        y: cy + point.y * entry.scale,
        z: point.z,
        scale: point.scale * entry.scale,
        rotate: tangentAngle(phi, pose, camera),
        squeeze: Math.max(0.3, tangentStretch(phi, pose, camera)),
        opacity: depthOpacity(point.z, radius, p.depthFloor) * entry.opacity,
        glyph,
        size,
      };
      (point.z < 0 ? back : front).push(placed);
    });
    if (p.orbitLines) {
      const steps = 120;
      let side: "back" | "front" | null = null;
      let d = "";
      for (let s = 0; s <= steps; s++) {
        const q = ringPoint((s / steps) * 2 * Math.PI, pose, camera);
        const here = q.z < 0 ? "back" : "front";
        const x = (cx + q.x * entry.scale).toFixed(1);
        const y = (cy + q.y * entry.scale).toFixed(1);
        if (here !== side) {
          if (side && d) lines.push({ d: `${d} L ${x} ${y}`, ring, side, opacity: entry.opacity });
          side = here;
          d = `M ${x} ${y}`;
        } else d += ` L ${x} ${y}`;
      }
      if (side && d) lines.push({ d, ring, side, opacity: entry.opacity });
    }
  });

  back.sort((a, b) => a.z - b.z);
  front.sort((a, b) => a.z - b.z);
  const globeIn = arriveEase(Math.min(1, Math.max(0, (frame - p.startFrame) / 16)));

  const glyphLayer = (list: Placed[]) =>
    list.map((g) => (
      <span
        key={g.key}
        style={{
          ...set,
          textTransform: undefined,
          position: "absolute",
          left: g.x,
          top: g.y,
          fontSize: g.size,
          lineHeight: 1,
          whiteSpace: "pre",
          color: ink,
          opacity: g.opacity,
          transform: `translate(-50%, -50%) rotate(${g.rotate.toFixed(2)}deg) scale(${g.scale.toFixed(4)}) scaleX(${g.squeeze.toFixed(4)})`,
        }}
      >
        {g.glyph}
      </span>
    ));
  const lineLayer = (side: "back" | "front") => (
    <svg width={width} height={height} style={{ position: "absolute", inset: 0 }}>
      {lines
        .filter((l) => l.side === side)
        .map((l, i) => (
          <path
            key={i}
            d={l.d}
            fill="none"
            stroke={ink}
            strokeOpacity={(side === "back" ? 0.1 : 0.22) * l.opacity}
            strokeWidth={Math.max(1.2, maxRadius * 0.004)}
          />
        ))}
    </svg>
  );

  return (
    <Stage background={p.ground} grain={p.grain}>
      <AbsoluteFill>
        {p.orbitLines ? lineLayer("back") : null}
        {glyphLayer(back)}
        {p.globe === "sphere" ? (
          <div
            style={{
              position: "absolute",
              left: cx - globeRadius,
              top: cy - globeRadius,
              width: globeRadius * 2,
              height: globeRadius * 2,
              borderRadius: "50%",
              opacity: globeIn,
              transform: `scale(${(0.86 + 0.14 * globeIn).toFixed(4)})`,
              background: `radial-gradient(circle at 34% 30%, color-mix(in srgb, ${p.globeColour} 55%, white) 0%, ${p.globeColour} 34%, color-mix(in srgb, ${p.globeColour} 45%, black) 70%, color-mix(in srgb, ${p.globeColour} 18%, black) 100%)`,
              boxShadow: `inset ${(-globeRadius * 0.06).toFixed(1)}px ${(-globeRadius * 0.08).toFixed(1)}px ${(globeRadius * 0.22).toFixed(1)}px rgba(0,0,0,0.35), 0 0 ${(globeRadius * 0.5).toFixed(1)}px color-mix(in srgb, ${p.globeColour} 22%, transparent)`,
            }}
          />
        ) : null}
        {p.orbitLines ? lineLayer("front") : null}
        {glyphLayer(front)}
      </AbsoluteFill>
    </Stage>
  );
};

export const orbitRingsDefaults: OrbitRingsProps = {
  phrases: ["Around the world", "Always on"],
  separator: "  ✦  ",
  rings: [
    { radius: 1, tilt: 13, yaw: 0, roll: -10, speed: 0.06 },
    { radius: 0.74, tilt: -20, yaw: 0, roll: 12, speed: -0.08 },
    { radius: 0.6, tilt: 30, yaw: 0, roll: -24, speed: 0.1 },
  ],
  face: "wide",
  ink: "auto",
  ground: "#07080D",
  grain: 0.04,
  globe: "sphere",
  globeColour: "#3554F0",
  orbitLines: true,
  glyphSize: 0.11,
  depthFloor: 0.22,
  startFrame: 6,
  globeLead: 8,
  ringFrames: 20,
  stagger: 6,
  holdFrames: 80,
  brakeFrames: 30,
};

export const orbitRingsFrames = (p: OrbitRingsProps): number => orbitDuration(orbitTiming(p));

export const orbitRingsCues = (p: OrbitRingsProps): Cue[] => [
  { frame: orbitRevealFrame(orbitTiming(p)), kind: "reveal", sfx: "none", weight: "hero", label: "last ring in" },
];
