import React from "react";
import { AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { intentCurves, progress } from "../../../timing";
import type { CameraState, Cue } from "../../types";
import { CameraPreview } from "../camera/CameraPreview";
import { FULL_FRAME, REFRAME_PALETTE, framePicture, mixInset, type Box, type Inset } from "./reframe-math";

/**
 * `re-place-in-grid`: the picture shrinks into one cell of a 2×2 or 3×3 grid of frame-shaped cells, and
 * `re-place-in-grid-tiles`, the drawing half, fills the other cells with tinted placeholder tiles that ripple in outward
 * from the picture's cell. Every cell has the frame's shape, so the picture is never squashed; a gentle zoom on the face
 * keeps the speaker readable in a small cell. Built on `quad-split` (a gutterless grid of films), with gutters here.
 */

/** The grid both halves share; set them the same on both. */
const gridShape = {
  /** Cells per side. */
  grid: z.union([z.literal(2), z.literal(3)]).default(2),
  /** The picture's cell, row by row from the top left (0 to grid² − 1). */
  cell: z.number().int().min(0).max(8).default(0),
  /** The gap between cells and around the grid, as a share of the frame width. */
  gap: z.number().min(0.005).max(0.05).default(0.024),
  inFrames: z.number().int().min(4).max(30).default(12),
  holdFrames: z.number().int().min(10).max(450).default(66),
  exitFrames: z.number().int().min(0).max(30).default(10),
};

export const rePlaceInGridSchema = z.object({
  ...gridShape,
  radius: z.number().min(0).max(60).default(22),
  shadow: z.number().min(0).max(0.6).default(0.2),
  groundColor: z.string().default(REFRAME_PALETTE.cream),
  /** Zoom about the face inside the cell. */
  pictureZoom: z.number().min(1).max(1.5).default(1.15),
  originX: z.number().min(0).max(1).default(0.5),
  originY: z.number().min(0).max(1).default(0.4),
});
export type RePlaceInGridProps = z.infer<typeof rePlaceInGridSchema>;
export const rePlaceInGridDefaults = rePlaceInGridSchema.parse({});
type GridShape = Pick<RePlaceInGridProps, "grid" | "cell" | "gap" | "inFrames" | "holdFrames" | "exitFrames">;
export const rePlaceInGridFrames = (p: GridShape) => p.inFrames + p.holdFrames + p.exitFrames;

/** Every cell of the grid as shares of a 1080×1920 frame: frame-shaped (equal shares), the grid centred. */
export const gridCells = (p: Pick<GridShape, "grid" | "gap">): Box[] => {
  const n = p.grid;
  const size = (1 - (n + 1) * p.gap) / n;
  const gapY = (p.gap * 1080) / 1920;
  const total = n * size + (n - 1) * gapY;
  const top = (1 - total) / 2;
  return Array.from({ length: n * n }, (_, index) => {
    const row = Math.floor(index / n);
    const column = index % n;
    return { x: p.gap + column * (size + p.gap), y: top + row * (size + gapY), w: size, h: size };
  });
};

const pictureCell = (p: Pick<GridShape, "grid" | "gap" | "cell">) => {
  const cells = gridCells(p);
  return cells[Math.min(p.cell, cells.length - 1)]!;
};

/** 0 → 1 → 0: into the cell on `brake`, hold, back to full on `glide`. */
export const placeInGridAmount = (frame: number, p: GridShape): number => {
  if (frame <= 0) return 0;
  if (frame < p.inFrames) return progress(frame, 0, p.inFrames, intentCurves.brake);
  const exitAt = p.inFrames + p.holdFrames;
  if (frame < exitAt) return 1;
  if (p.exitFrames === 0 || frame >= exitAt + p.exitFrames) return 0;
  return 1 - progress(frame, exitAt, p.exitFrames, intentCurves.glide);
};

export const rePlaceInGridAt = (frame: number, p: RePlaceInGridProps): CameraState => {
  const a = placeInGridAmount(frame, p);
  if (a <= 0) return { scale: 1, x: 0, y: 0, originX: p.originX, originY: p.originY };
  const cell: Inset = { ...pictureCell(p), radius: p.radius, shadow: p.shadow, ground: p.groundColor };
  const inset = mixInset(FULL_FRAME, cell, a);
  const zoom = Math.exp(Math.log(p.pictureZoom) * a);
  return { ...framePicture({ inset, faceX: p.originX, faceY: p.originY, zoom, targetY: 0.45 }), inset };
};

export const rePlaceInGridCues = (p: RePlaceInGridProps): Cue[] => [
  { frame: p.inFrames, kind: "land", weight: "hero", sfx: "whoosh", label: "picture lands in its cell" },
];

/* ------------------------------------------------------------------ tiles ------------------------------------- */

export const rePlaceInGridTilesSchema = z.object({
  ...gridShape,
  /** Tile tints, used in turn; they sit with the footage's beige and blue. */
  tints: z
    .array(z.string())
    .min(1)
    .max(8)
    .default([REFRAME_PALETTE.sand, REFRAME_PALETTE.mist, REFRAME_PALETTE.slate, REFRAME_PALETTE.camel]),
  radius: z.number().min(0).max(60).default(22),
  /** Frames between rings of tiles as they ripple outward from the picture's cell. */
  staggerFrames: z.number().int().min(1).max(12).default(3),
  /** Frames after the block starts before the first ring of tiles, so the picture moves first. */
  delayFrames: z.number().int().min(0).max(30).default(6),
  tileFrames: z.number().int().min(3).max(20).default(9),
  /** Paints behind the tiles in previews; an overlay sets "transparent". */
  ground: z.string().default(REFRAME_PALETTE.cream),
});
export type RePlaceInGridTilesProps = z.infer<typeof rePlaceInGridTilesSchema>;
export const rePlaceInGridTilesDefaults = rePlaceInGridTilesSchema.parse({});
/** The tiles leave before the picture grows back, so they never cover it: they end where the camera's exit starts. */
export const rePlaceInGridTilesFrames = (p: GridShape) => p.inFrames + p.holdFrames;

/** Each tile's ring: its distance in cells (the larger of row and column steps) from the picture's cell. */
export const tileRings = (p: Pick<GridShape, "grid" | "cell">) => {
  const n = p.grid;
  const home = Math.min(p.cell, n * n - 1);
  return Array.from({ length: n * n }, (_, index) =>
    Math.max(Math.abs(Math.floor(index / n) - Math.floor(home / n)), Math.abs((index % n) - (home % n))),
  );
};

/** Per tile: the frame it lands; the picture's own cell gets -1 (no tile). */
export const tileLandFrames = (p: RePlaceInGridTilesProps) =>
  tileRings(p).map((ring) => (ring === 0 ? -1 : p.delayFrames + (ring - 1) * p.staggerFrames + p.tileFrames));

/** Per tile: scale (settling into place) and opacity; the whole layer's exit fade. */
export const rePlaceInGridTilesState = (frame: number, p: RePlaceInGridTilesProps) => {
  const tiles = tileLandFrames(p).map((land) => {
    if (land < 0) return { scale: 0, opacity: 0 };
    const t = progress(frame, land - p.tileFrames, p.tileFrames, intentCurves.settle);
    return { scale: 0.82 + 0.18 * t, opacity: Math.min(1, progress(frame, land - p.tileFrames, 4, intentCurves.snap)) };
  });
  const end = rePlaceInGridTilesFrames(p);
  const fadeFrames = Math.min(8, p.holdFrames);
  const opacity = 1 - progress(frame, end - fadeFrames, fadeFrames, intentCurves.snap);
  return { tiles, opacity };
};

export const rePlaceInGridTilesCues = (p: RePlaceInGridTilesProps): Cue[] => {
  const last = Math.max(...tileLandFrames(p));
  return [{ frame: last, kind: "land", weight: "hero", sfx: "pop", label: "the grid is full" }];
};

/** The tiles' area at rest (the whole grid), for the checks. */
export const rePlaceInGridTilesBox = (p: RePlaceInGridTilesProps): Box => {
  const cells = gridCells(p);
  const first = cells[0]!;
  const last = cells[cells.length - 1]!;
  return { x: first.x, y: first.y, w: last.x + last.w - first.x, h: last.y + last.h - first.y };
};

/** A placeholder tile: its tint as a soft vertical gradient, faint stripes and two caption bars near the bottom. */
const Tile: React.FC<{ box: Box; tint: string; radius: number; width: number; height: number; index: number }> = ({
  box,
  tint,
  radius,
  width,
  height,
  index,
}) => {
  const w = box.w * width;
  const h = box.h * height;
  const step = 0.09 * w;
  return (
    <div
      style={{
        position: "absolute",
        left: box.x * width,
        top: box.y * height,
        width: w,
        height: h,
        borderRadius: radius,
        overflow: "hidden",
        backgroundColor: tint,
        backgroundImage: `linear-gradient(180deg, rgba(255,255,255,0.18), rgba(0,0,0,0.12)), repeating-linear-gradient(${index % 2 ? 45 : 135}deg, rgba(255,255,255,0.10) 0 ${step * 0.3}px, transparent ${step * 0.3}px ${step}px)`,
        boxShadow: `0 ${0.012 * w}px ${0.06 * w}px rgba(0,0,0,0.12)`,
      }}
    >
      {[0.62, 0.4].map((share, bar) => (
        <div
          key={bar}
          style={{
            position: "absolute",
            left: w * 0.1,
            bottom: h * (0.07 + bar * 0.045),
            width: w * share,
            height: h * 0.022,
            borderRadius: h,
            backgroundColor: "rgba(242,234,219,0.55)",
          }}
        />
      ))}
    </div>
  );
};

export const RePlaceInGridTiles: React.FC<RePlaceInGridTilesProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const cells = gridCells(p);
  const state = rePlaceInGridTilesState(frame, p);
  const radius = p.radius * (width / 1080);
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      <AbsoluteFill style={{ opacity: state.opacity }}>
        {cells.map((box, index) => {
          const tile = state.tiles[index]!;
          if (tile.opacity <= 0) return null;
          return (
            <div
              key={index}
              style={{
                position: "absolute",
                inset: 0,
                opacity: tile.opacity,
                transform: `scale(${tile.scale})`,
                transformOrigin: `${(box.x + box.w / 2) * 100}% ${(box.y + box.h / 2) * 100}%`,
              }}
            >
              <Tile
                box={box}
                tint={p.tints[index % p.tints.length]!}
                radius={radius}
                width={width}
                height={height}
                index={index}
              />
            </div>
          );
        })}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const RePlaceInGridPreview: React.FC<RePlaceInGridProps> = (p) => (
  <CameraPreview
    state={(f) => rePlaceInGridAt(f - 6, p)}
    face={{ x: p.originX, y: p.originY, w: 0.42 }}
    front={
      <Sequence from={6} layout="none">
        <RePlaceInGridTiles
          {...rePlaceInGridTilesDefaults}
          grid={p.grid}
          cell={p.cell}
          gap={p.gap}
          inFrames={p.inFrames}
          holdFrames={p.holdFrames}
          exitFrames={p.exitFrames}
          ground="transparent"
        />
      </Sequence>
    }
  />
);

/** On a timeline the tiles draw themselves; their sheet shows them on their `ground`. */
export const RePlaceInGridTilesPreview: React.FC<RePlaceInGridTilesProps> = (p) => <RePlaceInGridTiles {...p} />;
