import React from "react";
import { Img, random, useCurrentFrame, useVideoConfig } from "remotion";
import { User } from "lucide-static";
import { z } from "zod";
import { primaryFont } from "../../../../lib/fonts";
import { useFittedFontSize } from "../../../text";
import { intentCurves, progress, stagger } from "../../../timing";
import type { Cue } from "../../types";
import { MAX_ITEMS, PALETTE, SAFE, boxOfRects, clamp, headOf, timingSchema } from "./array-plan";
import { BehindStage } from "./Tile";

/**
 * `behind-profile-wall`: a wall of avatar-like circles fills the space behind the speaker (a crowd, an audience, a
 * community). Avatars pop in (`punch`) in rings spreading out from the head, then brighter waves keep travelling out
 * through the wall from behind the head, so the crowd pulses. Up to eight avatars carry initials (`featured`); the rest
 * are plain tinted discs with a generic person glyph and a coloured ring, a texture rather than items to read. No
 * photos of people.
 */
export const behindProfileWallSchema = z.object({
  /** Initials on up to eight avatars, placed where the head leaves them visible. */
  featured: z.array(z.string().min(1).max(3)).max(MAX_ITEMS).default(["AK", "JM", "SR", "LT", "NB", "CW"]),
  /** Avatars per row across the safe zone. */
  columns: z.number().int().min(4).max(8).default(6),
  /** Rows, from the top of the safe zone down (clamped to the safe zone). */
  rows: z.number().int().min(3).max(10).default(7),
  anchorX: z.number().min(0).max(1920).default(540),
  anchorY: z.number().min(0).max(1920).default(700),
  faceWidth: z.number().min(120).max(1080).default(460),
  /** Ring colours, cycled with a seed. */
  colors: z.array(z.string()).min(1).max(8).default(PALETTE),
  /** Disc fill behind the glyph. */
  disc: z.string().default("#23252b"),
  /** Frames between rings of the pop-in. */
  ringFrames: z.number().int().min(1).max(8).default(2),
  popFrames: timingSchema.inFrames.default(9),
  /** Frames between pulse waves, and how long a wave lasts going out through the wall. */
  waveEvery: z.number().int().min(10).max(90).default(28),
  waveFrames: z.number().int().min(8).max(60).default(22),
  holdFrames: timingSchema.holdFrames.default(66),
  exitFrames: timingSchema.exitFrames.default(10),
  seed: z.string().default("wall"),
  ground: z.string().default("#cfd6dc"),
});
export type BehindProfileWallProps = z.infer<typeof behindProfileWallSchema>;
export const behindProfileWallDefaults = behindProfileWallSchema.parse({});

/** The grid: avatar centres, diameter and each one's distance (px) from the head centre. */
export const behindProfileWallGrid = (p: BehindProfileWallProps) => {
  const head = headOf(p);
  // Half a pitch of slack, so every other row can shift by half a cell: a honeycomb that reads as a crowd, not a table.
  const pitch = (SAFE.right - SAFE.left) / (p.columns + 0.5);
  const size = pitch * 0.84;
  const rows = Math.min(p.rows, Math.floor((SAFE.bottom - SAFE.top) / pitch));
  const cells = [];
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < p.columns; column++) {
      const x = SAFE.left + pitch * (column + 0.5 + (row % 2) * 0.5);
      const y = SAFE.top + pitch * (row + 0.5);
      cells.push({ x, y, d: Math.hypot(x - head.cx, y - head.cy) });
    }
  return { cells, size, pitch, head };
};

/** Featured avatars: the cells furthest outside the head's oval (most visible), in a seeded order. */
const featuredCells = (p: BehindProfileWallProps) => {
  const { cells, head } = behindProfileWallGrid(p);
  const score = (cell: { x: number; y: number }) =>
    Math.hypot((cell.x - head.cx) / (head.w * 0.75), (cell.y - head.cy) / (head.h * 0.9)) +
    random(`${p.seed}-feature-${cell.x}-${cell.y}`) * 0.4 -
    (cell.y > head.chin ? 2 : 0);
  return cells
    .map((cell, index) => ({ index, score: score(cell) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, p.featured.length)
    .map((entry) => entry.index);
};

const popStarts = (p: BehindProfileWallProps) => {
  const { cells, pitch, head } = behindProfileWallGrid(p);
  return stagger(cells.length, {
    kind: "radial",
    step: p.ringFrames,
    points: cells,
    origin: { x: head.cx, y: head.cy },
    ring: pitch,
  }).map((start, index) => start + Math.floor(random(`${p.seed}-pop-${index}`) * 2));
};
/** Frame the last avatar has popped in: the wall is full. */
export const behindProfileWallFullAt = (p: BehindProfileWallProps) => Math.max(...popStarts(p)) + p.popFrames;
const exitAt = (p: BehindProfileWallProps) => behindProfileWallFullAt(p) + p.holdFrames;
export const behindProfileWallFrames = (p: BehindProfileWallProps) => exitAt(p) + p.exitFrames + 1;

export type WallAvatar = { index: number; x: number; scale: number; y: number; opacity: number; pulse: number };

export const behindProfileWallState = (frame: number, p: BehindProfileWallProps): WallAvatar[] => {
  const { cells, pitch } = behindProfileWallGrid(p);
  const starts = popStarts(p);
  const reach = Math.max(...cells.map((cell) => cell.d)) + pitch;
  const exit = progress(frame, exitAt(p), p.exitFrames, intentCurves.snap);
  return cells.map((cell, index) => {
    const pop = progress(frame, starts[index]!, p.popFrames, intentCurves.punch);
    // Waves start behind the head every `waveEvery` frames and run out through the wall in `waveFrames`.
    let pulse = 0;
    for (let k = 0; k * p.waveEvery <= frame; k++) {
      const t = (frame - k * p.waveEvery) / p.waveFrames;
      if (t < 0 || t > 1.4) continue;
      const front = t * reach;
      pulse = Math.max(pulse, Math.exp(-(((cell.d - front) / (pitch * 0.9)) ** 2)) * (1 - 0.4 * t));
    }
    const fade = 1 - exit;
    return {
      index,
      x: cell.x,
      y: cell.y,
      scale: pop * (1 + 0.08 * pulse) * (1 - 0.25 * exit),
      opacity: clamp(pop, 0, 1) * fade,
      pulse: pulse * fade,
    };
  });
};

export const behindProfileWallCues = (p: BehindProfileWallProps): Cue[] => [
  { frame: 0, kind: "reveal", weight: "support", sfx: "riser", label: "the crowd spreads out from behind the head" },
  { frame: behindProfileWallFullAt(p), kind: "land", weight: "hero", sfx: "pop", label: "the wall is full" },
  { frame: exitAt(p), kind: "exit", weight: "support", sfx: "none", label: "the wall fades" },
];

export const behindProfileWallBox = (p: BehindProfileWallProps) => {
  const { cells, size } = behindProfileWallGrid(p);
  return boxOfRects(cells.map((cell) => ({ x: cell.x, y: cell.y, w: size, h: size })));
};

const glyph = (ink: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(User.replace(/currentColor/g, ink).trim())}`;

export const BehindProfileWall: React.FC<BehindProfileWallProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const { size } = behindProfileWallGrid(p);
  const d = size * unit;
  const fitted = useFittedFontSize({ text: "WW", withinWidth: d * 0.56, fontFamily: primaryFont, fontWeight: 800 });
  const featured = featuredCells(p);
  const avatars = behindProfileWallState(frame, p);
  const person = glyph("rgba(244,241,234,0.55)");
  return (
    <BehindStage ground={p.ground} anchorX={p.anchorX} anchorY={p.anchorY} faceWidth={p.faceWidth}>
      {fitted === null
        ? null
        : avatars.map((avatar) => {
            if (avatar.opacity <= 0.001) return null;
            const colour = p.colors[Math.floor(random(`${p.seed}-c-${avatar.index}`) * p.colors.length)]!;
            const label = featured.indexOf(avatar.index);
            const ring = d * (0.06 + 0.03 * avatar.pulse);
            return (
              <div
                key={avatar.index}
                style={{
                  position: "absolute",
                  left: avatar.x * unit - d / 2,
                  top: avatar.y * unit - d / 2,
                  width: d,
                  height: d,
                  borderRadius: "50%",
                  opacity: avatar.opacity,
                  transform: `scale(${avatar.scale})`,
                  background: label >= 0 ? `linear-gradient(160deg, ${colour}, ${colour}99)` : p.disc,
                  boxShadow: `inset 0 0 0 ${ring}px ${colour}, 0 0 ${d * 0.3 * avatar.pulse}px ${colour}, 0 ${d * 0.04}px ${d * 0.14}px rgba(0,0,0,0.25)`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontFamily: primaryFont,
                  fontWeight: 800,
                  fontSize: Math.min(fitted, d * 0.34),
                  color: "#fbf8f2",
                  letterSpacing: "0.01em",
                }}
              >
                {label >= 0 ? (
                  p.featured[label]!.toUpperCase()
                ) : (
                  <Img src={person} style={{ width: d * 0.46, height: d * 0.46, opacity: 0.6 + 0.4 * avatar.pulse }} />
                )}
              </div>
            );
          })}
    </BehindStage>
  );
};
