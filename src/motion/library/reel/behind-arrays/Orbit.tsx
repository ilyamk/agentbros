import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { intentCurves } from "../../../timing";
import type { Cue } from "../../types";
import { orbitPoints } from "../../effects/flash-plan";
import {
  SAMPLE_ITEMS,
  arrayItemsSchema,
  boundsOf,
  boundsSchema,
  boxOfRects,
  clamp,
  pastSafe,
  exitStarts,
  floatOffset,
  headOf,
  lifeAt,
  staggerStarts,
  timingSchema,
  toneSchema,
} from "./array-plan";
import { BehindStage, Tile, useTileLabelSize } from "./Tile";

/**
 * `behind-orbit`: 5–8 tiles orbit the speaker's head on a tilted ellipse, behind the head. Depth reads by scale,
 * opacity and a little blur (the far arc smaller and dimmer); the head covers each tile as it crosses. Tiles emerge
 * from behind the head one by one (`settle`), the ring keeps turning, each tile bobs on its own phase, and they fall
 * back behind the head in reverse order (`snap`). Ring points come from the library's `orbit-ring` (flash-plan
 * `orbitPoints`), one row with one cell per tile.
 */
export const behindOrbitSchema = z.object({
  items: arrayItemsSchema(5, SAMPLE_ITEMS),
  /** Face centre in output px; the fx compiler fills it from the `face` anchor. */
  anchorX: z.number().min(0).max(1920).default(540),
  anchorY: z.number().min(0).max(1920).default(700),
  /** The speaker's face width in px at 1080 wide: sizes the ring. */
  faceWidth: z.number().min(120).max(1080).default(460),
  /** Rise from the face centre to the skull top, px (filled by the fx compiler); unset: the head model's 0.8 face heights. */
  headRise: z.number().min(0).max(1500).optional(),
  /** Ring half-width in face widths (shrunk to keep the tiles inside the safe zone). */
  radius: z.number().min(0.4).max(1.6).default(0.78),
  /** How far the ring is tipped back, degrees (0 faces the viewer). */
  tilt: z.number().min(30).max(85).default(68),
  /** Roll of the ring, degrees (negative lifts its right side). */
  roll: z.number().min(-30).max(30).default(-9),
  /** Ring centre above the face centre, in face widths. */
  lift: z.number().min(-0.5).max(1.2).default(0.42),
  /** Turn speed in degrees a second (negative turns the other way). */
  spin: z.number().min(-180).max(180).default(38),
  /** Tile width in px at 1080 wide. */
  tileWidth: z.number().min(90).max(260).default(150),
  tone: toneSchema,
  /** Keep the ring in the safe zone, or let it use the frame's width on a close-up (array-plan `boundsSchema`). */
  bounds: boundsSchema,
  inFrames: timingSchema.inFrames.default(14),
  gapFrames: timingSchema.gapFrames.default(3),
  holdFrames: timingSchema.holdFrames.default(66),
  exitFrames: timingSchema.exitFrames.default(10),
  seed: z.string().default("orbit"),
  /** Paints behind the array in previews (with a stand-in speaker); an overlay sets "transparent". */
  ground: z.string().default("#cfd6dc"),
});
export type BehindOrbitProps = z.infer<typeof behindOrbitSchema>;
export const behindOrbitDefaults = behindOrbitSchema.parse({});

const starts = (p: BehindOrbitProps) => staggerStarts(p.items.length, p.gapFrames, p.seed);
/** Frame every tile has landed: the ring is formed. */
export const behindOrbitFormedAt = (p: BehindOrbitProps) => Math.max(...starts(p)) + p.inFrames;
const exitAt = (p: BehindOrbitProps) => behindOrbitFormedAt(p) + p.holdFrames;
export const behindOrbitFrames = (p: BehindOrbitProps) =>
  Math.max(...exitStarts(p.items.length, exitAt(p), p.gapFrames)) + p.exitFrames + 1;

/** Ring geometry at rest: centre, half-axes, px, clamped so tiles stay inside the bounds. */
export const behindOrbitRing = (p: BehindOrbitProps) => {
  const room = boundsOf(p.bounds);
  const head = headOf(p);
  const tileH = p.tileWidth * 1.12;
  const half = p.tileWidth * 0.5;
  const rx = Math.max(p.tileWidth * 0.6, Math.min(p.radius * p.faceWidth, (room.right - room.left) / 2 - half));
  // An off-centre face shifts the ring inward rather than pushing tiles into the platform's interface.
  const cx = clamp(head.cx, room.left + rx + half, room.right - rx - half);
  const ry = rx * Math.cos((p.tilt * Math.PI) / 180) + Math.abs(rx * Math.sin((p.roll * Math.PI) / 180));
  const cy = clamp(head.cy - p.lift * p.faceWidth, room.top + ry + tileH * 0.5, room.bottom - ry - tileH * 0.6);
  return { cx, cy, rx, ry };
};

export type OrbitTile = {
  index: number;
  x: number;
  y: number;
  z: number;
  scale: number;
  opacity: number;
  blur: number;
};

/**
 * Each tile at `frame`: centre (px), depth `z` (-1 far, 1 near), scale, opacity and blur. A tile emerges from the ring's
 * centre (behind the head) to its place, so the ring opens outward; far tiles are 0.7 of the near ones and dimmer.
 */
export const behindOrbitState = (frame: number, p: BehindOrbitProps, fps = 30): OrbitTile[] => {
  const ring = behindOrbitRing(p);
  const count = p.items.length;
  const s = starts(p);
  const out = exitStarts(count, exitAt(p), p.gapFrames);
  // Spin-in: the ring turns a quarter faster while it forms, braking to its steady speed.
  const settle = Math.min(1, frame / Math.max(1, behindOrbitFormedAt(p)));
  const angle = 90 + (p.spin * frame) / fps + 70 * (1 - intentCurves.brake(settle)) * Math.sign(p.spin || 1);
  const points = orbitPoints(frame, {
    count,
    rows: 1,
    radius: ring.rx,
    rowGap: 0,
    tilt: p.tilt,
    roll: p.roll,
    angle,
    seed: p.seed,
    perspective: 4,
  });
  return points.map((point, index) => {
    const life = lifeAt(frame, s[index]!, p.inFrames, out[index]!, p.exitFrames);
    const reach = 0.3 + 0.7 * life.enter * (1 - 0.6 * life.exit);
    const z = clamp(point.z / ring.rx / Math.sin((p.tilt * Math.PI) / 180), -1, 1);
    const near = (z + 1) / 2;
    const bob = floatOffset(frame, p.seed, index, p.tileWidth * 0.05);
    return {
      index,
      x: ring.cx + point.x * reach,
      y: ring.cy + point.y * reach + bob,
      z,
      scale: (0.7 + 0.3 * near) * (0.55 + 0.45 * life.enter) * (1 - 0.3 * life.exit),
      opacity: life.opacity * (0.55 + 0.45 * near),
      blur: (1 - near) * 1.6,
    };
  });
};

export const behindOrbitCues = (p: BehindOrbitProps): Cue[] => [
  {
    frame: Math.min(...starts(p)),
    kind: "reveal",
    weight: "support",
    sfx: "whoosh",
    label: "tiles emerge from behind the head",
  },
  { frame: behindOrbitFormedAt(p), kind: "land", weight: "hero", sfx: "pop", label: "the ring is formed" },
  { frame: exitAt(p), kind: "exit", weight: "support", sfx: "none", label: "tiles fall back behind the head" },
];

/** The ring at rest (every tile's possible place), as shares of the 1080×1920 frame. */
export const behindOrbitBox = (p: BehindOrbitProps) => {
  const ring = behindOrbitRing(p);
  const tileH = p.tileWidth * 1.12;
  return boxOfRects([
    { x: ring.cx - ring.rx, y: ring.cy, w: p.tileWidth, h: tileH },
    { x: ring.cx + ring.rx, y: ring.cy, w: p.tileWidth, h: tileH },
    { x: ring.cx, y: ring.cy - ring.ry, w: p.tileWidth * 0.8, h: tileH * 0.8 },
    { x: ring.cx, y: ring.cy + ring.ry, w: p.tileWidth, h: tileH },
  ]);
};

export const BehindOrbit: React.FC<BehindOrbitProps> = (p) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const unit = width / 1080;
  const size = useTileLabelSize(
    p.items.map((item) => item.label),
    p.tileWidth * unit,
    p.tileWidth * unit * 0.22,
  );
  const tiles = behindOrbitState(frame, p, fps).sort((a, b) => a.z - b.z);
  return (
    <BehindStage ground={p.ground} anchorX={p.anchorX} anchorY={p.anchorY} faceWidth={p.faceWidth}>
      {size === null
        ? null
        : tiles.map((tile) =>
            tile.opacity <= 0.001 ? null : (
              <Tile
                key={tile.index}
                item={p.items[tile.index]!}
                x={tile.x * unit}
                y={tile.y * unit}
                w={p.tileWidth * unit}
                scale={tile.scale}
                opacity={tile.opacity}
                blur={tile.blur * unit}
                tone={p.tone}
                labelSize={size}
                overflow={pastSafe(tile.x, tile.y, p.tileWidth * tile.scale, p.tileWidth * 1.12 * tile.scale)}
              />
            ),
          )}
    </BehindStage>
  );
};
