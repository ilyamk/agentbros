import React from "react";
import { AbsoluteFill, random, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { intentCurves, progress } from "../../../timing";
import type { Cue } from "../../types";
import { LightPortrait, PORTRAIT_FACE } from "./LightPortrait";
import { envelope } from "./looks";

/**
 * A spotlight on the speaker: the frame around them dims in a warm key and loses a little colour (a masked `backdrop-filter` over the
 * picture, with a soft hole at the face, so the face itself is never darkened or filtered), a warm pool opens on them
 * in soft light, a faint shaft falls from above, and optional seeded glitter specks burst around the pool on the hit.
 * `anchorX`/`anchorY` are the face centre in output pixels. It must sit on a front layer directly over the picture.
 */
export const spotlightSchema = z.object({
  anchorX: z.number().min(0).max(1920).default(PORTRAIT_FACE.x),
  anchorY: z.number().min(0).max(1920).default(PORTRAIT_FACE.y),
  /** Radius of the pool in px at 1080 wide; about the head's height. */
  radius: z.number().min(150).max(900).default(420),
  /** How far the frame around the pool darkens, 0..0.8 (brightness drops by this share). */
  dim: z.number().min(0).max(0.8).default(0.45),
  /** How much colour the dimmed frame loses, 0..1. */
  desaturate: z.number().min(0).max(1).default(0.12),
  light: z.string().default("#FFD9A8"),
  /** Strength of the warm pool on the face (soft-light, so it never clips to white). */
  warmth: z.number().min(0).max(0.8).default(0.5),
  beam: z.boolean().default(true),
  glitter: z.boolean().default(true),
  /** Few, large glints read as a deliberate hit; many small ones read as dust. */
  glitterCount: z.number().int().min(4).max(60).default(12),
  seed: z.string().default("spotlight"),
  inFrames: z.number().int().min(2).max(24).default(10),
  holdFrames: z.number().int().min(0).max(450).default(56),
  exitFrames: z.number().int().min(0).max(24).default(12),
  /** Paints a preview plate under the block; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("#0b0b0c"),
});
export type SpotlightProps = z.infer<typeof spotlightSchema>;
export const spotlightDefaults = spotlightSchema.parse({});
export const spotlightFrames = (p: SpotlightProps) => p.inFrames + p.holdFrames + p.exitFrames;

const GLITTER_DELAY = 32;
const GLITTER_LIFE = [14, 24] as const;

export type GlitterSpeck = { x: number; y: number; size: number; opacity: number; rotate: number };

/**
 * The light's strength (0..1), the pool's opening (radius factor, settling past 1 once) and the glitter specks (px at
 * 1080 wide, relative to nothing: absolute frame coordinates) at `frame`.
 */
export const spotlightState = (
  frame: number,
  p: SpotlightProps,
): { strength: number; open: number; specks: GlitterSpeck[] } => {
  const strength = envelope(frame, p.inFrames, p.holdFrames, p.exitFrames);
  const open = frame < 0 ? 0.55 : 0.55 + 0.45 * progress(frame, 0, p.inFrames + 4, intentCurves.settle);
  const specks: GlitterSpeck[] = [];
  if (p.glitter)
    for (let i = 0; i < p.glitterCount; i++) {
      const r = (k: string) => random(`${p.seed}-${k}-${i}`);
      const delay = Math.floor(r("delay") * GLITTER_DELAY);
      const life = GLITTER_LIFE[0] + Math.floor(r("life") * (GLITTER_LIFE[1] - GLITTER_LIFE[0]));
      const t = (frame - p.inFrames + 2 - delay) / life;
      if (t < 0 || t > 1) continue;
      const angle = r("angle") * Math.PI * 2;
      const dist = p.radius * (0.85 + 0.6 * r("dist")) + 46 * intentCurves.brake(t);
      const twinkle = Math.sin(Math.PI * t) * (0.7 + 0.3 * Math.sin(frame * 0.9 + r("phase") * 6.28));
      specks.push({
        x: p.anchorX + Math.cos(angle) * dist,
        y: p.anchorY + Math.sin(angle) * dist * 1.15 - 30 * t,
        size: (14 + 18 * r("size")) * Math.max(0, twinkle),
        opacity: Math.max(0, twinkle) * strength,
        rotate: r("rot") * 45 + frame * 2,
      });
    }
  return { strength, open, specks };
};

export const spotlightCues = (p: SpotlightProps): Cue[] => [
  { frame: p.inFrames, kind: "reveal", weight: "hero", sfx: p.glitter ? "chime" : "whoosh", label: "spotlight opens" },
];

const rgba = (hex: string, a: number) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1]!, 16) : 0xffd9a8;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
};

export const Spotlight: React.FC<SpotlightProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const unit = width / 1080;
  const s = spotlightState(frame, p);
  const ax = p.anchorX * unit;
  const ay = p.anchorY * unit;
  const rx = p.radius * unit * 0.92 * s.open;
  const ry = p.radius * unit * 1.18 * s.open;
  const cy = ay - p.radius * unit * 0.05;
  const k = s.strength;
  // A touch of sepia before the dim keeps the shadow in the pool's warm key instead of going slate grey.
  const dimFilter = `sepia(${(0.15 * k).toFixed(4)}) brightness(${(1 - p.dim * k).toFixed(4)}) saturate(${(1 - p.desaturate * k).toFixed(4)})`;
  const hole = `radial-gradient(ellipse ${rx}px ${ry}px at ${ax}px ${cy}px, transparent 0%, transparent 50%, rgba(0,0,0,0.55) 78%, #000 100%)`;
  return (
    <AbsoluteFill>
      {p.ground !== "transparent" ? (
        <AbsoluteFill style={{ backgroundColor: p.ground }}>
          <LightPortrait />
        </AbsoluteFill>
      ) : null}
      {k > 0 ? (
        <>
          <AbsoluteFill
            style={{
              backdropFilter: dimFilter,
              WebkitBackdropFilter: dimFilter,
              maskImage: hole,
              WebkitMaskImage: hole,
            }}
          />
          <AbsoluteFill
            style={{
              mixBlendMode: "soft-light",
              background: `radial-gradient(ellipse ${rx * 1.05}px ${ry * 1.05}px at ${ax}px ${cy - ry * 0.12}px, ${rgba(p.light, p.warmth * k)} 0%, ${rgba(p.light, p.warmth * 0.45 * k)} 50%, transparent 100%)`,
            }}
          />
          {p.beam ? (
            // The shaft is drawn sharp, then blurred as a whole so its edges fall off like real light.
            <AbsoluteFill style={{ mixBlendMode: "screen", filter: `blur(${44 * unit}px)` }}>
              <AbsoluteFill
                style={{
                  clipPath: `polygon(${ax - rx * 0.32}px ${-60 * unit}px, ${ax + rx * 0.32}px ${-60 * unit}px, ${ax + rx * 0.95}px ${cy}px, ${ax - rx * 0.95}px ${cy}px)`,
                  background: `linear-gradient(180deg, ${rgba(p.light, 0.2 * k)} 0%, ${rgba(p.light, 0.07 * k)} 75%, transparent 100%)`,
                }}
              />
            </AbsoluteFill>
          ) : null}
          {s.specks.length ? (
            <svg
              width={width}
              height={height}
              style={{ position: "absolute", inset: 0, mixBlendMode: "screen" }}
              aria-hidden
            >
              {s.specks.map((speck, i) => {
                const size = speck.size * unit;
                if (size < 0.5) return null;
                const w = size * 0.22;
                return (
                  <g
                    key={i}
                    transform={`translate(${speck.x * unit} ${speck.y * unit}) rotate(${speck.rotate})`}
                    opacity={speck.opacity}
                  >
                    <circle r={size * 0.9} fill={rgba(p.light, 0.25)} />
                    <path
                      d={`M 0 ${-size} L ${w} ${-w} L ${size} 0 L ${w} ${w} L 0 ${size} L ${-w} ${w} L ${-size} 0 L ${-w} ${-w} Z`}
                      fill="#FFF8EC"
                    />
                  </g>
                );
              })}
            </svg>
          ) : null}
        </>
      ) : null}
    </AbsoluteFill>
  );
};
