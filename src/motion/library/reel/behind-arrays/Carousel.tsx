import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { intentCurves, progress } from "../../../timing";
import type { Cue } from "../../types";
import {
  FRAME,
  SAFE,
  arrayItemsSchema,
  boxOfRects,
  clamp,
  headOf,
  timingSchema,
  toneSchema,
  type ArrayItem,
} from "./array-plan";
import { BehindStage, Tile, useTileLabelSize } from "./Tile";

/**
 * `behind-carousel`: a horizontal row of tiles slides in behind the speaker, passing behind the head and neck, and
 * stops (`settle`, one small give) with the chosen tile centred above one shoulder; the chosen tile then lifts with an
 * accent ring (`punch`) while the others dim. Each tile trails the one ahead by a frame or two, so the row breathes
 * like a strip with weight instead of moving rigidly. The strip runs off both edges of the frame (tiles fade out over
 * their last width past it, `intendedOverflow`), so it reads as a strip longer than the screen; the chosen tile stops
 * inside the safe zone, and the dimmed neighbours stay readable.
 */
const CAROUSEL_ITEMS: ArrayItem[] = [
  { label: "Email", icon: "mail", color: "#ff5c8a" },
  { label: "Blog", icon: "pencil", color: "#22b8cf" },
  { label: "Ads", icon: "target", color: "#ffb020" },
  { label: "Video", icon: "video", color: "#ff7a59" },
  { label: "Podcast", icon: "mic", color: "#a46bff" },
  { label: "Events", icon: "calendar", color: "#2fbf71" },
];

export const behindCarouselSchema = z.object({
  items: arrayItemsSchema(3, CAROUSEL_ITEMS),
  /** The tile that stops above the shoulder and lifts (0-based, clamped to the list). */
  chosen: z.number().int().min(0).max(7).default(3),
  /** Shoulder the chosen tile stops over (the side the strip travels to). */
  side: z.enum(["left", "right"]).default("right"),
  /** Height of the stop below the face centre, in face heights (0 at the eyes, 0.5 at the chin). */
  level: z.number().min(-0.6).max(0.8).default(0.12),
  anchorX: z.number().min(0).max(1920).default(540),
  anchorY: z.number().min(0).max(1920).default(700),
  faceWidth: z.number().min(120).max(1080).default(460),
  /** Rise from the face centre to the skull top, px (filled by the fx compiler); unset: the head model's 0.8 face heights. */
  headRise: z.number().min(0).max(1500).optional(),
  tileWidth: z.number().min(100).max(260).default(176),
  /** Space between tiles as a share of the tile width. */
  spacing: z.number().min(0.05).max(0.8).default(0.1),
  /** Frames the strip slides before it stops. */
  slideFrames: z.number().int().min(8).max(40).default(20),
  /** Frames each tile trails the one ahead of it. */
  trailFrames: z.number().min(0).max(4).default(1.5),
  liftFrames: z.number().int().min(3).max(16).default(8),
  holdFrames: timingSchema.holdFrames.default(54),
  exitFrames: timingSchema.exitFrames.default(10),
  accent: z.string().default("#ffd45a"),
  tone: toneSchema,
  ground: z.string().default("#cfd6dc"),
});
export type BehindCarouselProps = z.infer<typeof behindCarouselSchema>;
export const behindCarouselDefaults = behindCarouselSchema.parse({});

const chosenOf = (p: BehindCarouselProps) => Math.min(p.chosen, p.items.length - 1);
const dir = (p: BehindCarouselProps) => (p.side === "right" ? 1 : -1);
/** Each tile's trail behind the leading tile (the one furthest along the travel), in frames. */
const trailOf = (p: BehindCarouselProps, index: number) => {
  const lead = dir(p) > 0 ? p.items.length - 1 : 0;
  return Math.round(Math.abs(lead - index) * p.trailFrames);
};
/** Frame the chosen tile stops: the hero. */
export const behindCarouselStopAt = (p: BehindCarouselProps) => trailOf(p, chosenOf(p)) + p.slideFrames;
const settledAt = (p: BehindCarouselProps) => Math.max(...p.items.map((_, index) => trailOf(p, index))) + p.slideFrames;
const exitAt = (p: BehindCarouselProps) =>
  Math.max(settledAt(p), behindCarouselStopAt(p) + p.liftFrames) + p.holdFrames;
const leaveAt = (p: BehindCarouselProps, index: number) => exitAt(p) + Math.round(trailOf(p, index) * 0.5);
export const behindCarouselFrames = (p: BehindCarouselProps) =>
  Math.max(...p.items.map((_, index) => leaveAt(p, index))) + p.exitFrames + 1;

/** Where the chosen tile rests (px) and the strip's pitch. */
export const behindCarouselRest = (p: BehindCarouselProps) => {
  const head = headOf(p);
  // Half the lifted tile (it grows 14%), so even the chosen one stays inside the safe zone.
  const half = p.tileWidth * 0.57;
  const x = clamp(head.cx + dir(p) * (head.half + p.tileWidth * 0.62), SAFE.left + half, SAFE.right - half);
  const tileH = p.tileWidth * 1.12;
  const y = clamp(head.cy + p.level * head.h, SAFE.top + tileH * 0.7, SAFE.bottom - tileH * 0.7);
  return { x, y, pitch: p.tileWidth * (1 + p.spacing) };
};

/** Opacity of a tile centred at `x`: full while it is inside the frame, fading to 0 over its width past the edge. */
const windowAt = (x: number, w: number) => {
  const inside = Math.min(x - w / 2, FRAME.width - w / 2 - x);
  return clamp(1 + inside / w, 0, 1);
};
/** Whether a tile centred at `x` lies wholly inside the safe width: the readable core of the strip. */
const inSafe = (x: number, w: number) => x - w / 2 >= SAFE.left - 1e-6 && x + w / 2 <= SAFE.right + 1e-6;
/** How dark the unchosen tiles go: a wash that keeps their labels readable (they stay at 0.6 of their brightness). */
const DIM = 0.4;

export type CarouselTile = {
  index: number;
  x: number;
  y: number;
  scale: number;
  opacity: number;
  lift: number;
  dim: number;
};

export const behindCarouselState = (frame: number, p: BehindCarouselProps): CarouselTile[] => {
  const rest = behindCarouselRest(p);
  const chosen = chosenOf(p);
  // The strip travels in from the far side: the chosen tile crosses behind the head to its stop.
  const travel = rest.pitch * (p.items.length + 1);
  const lift = progress(frame, behindCarouselStopAt(p), p.liftFrames, intentCurves.punch);
  const exit = progress(frame, exitAt(p), p.exitFrames, intentCurves.snap);
  return p.items.map((_, index) => {
    const slide = progress(frame, trailOf(p, index), p.slideFrames, intentCurves.settle);
    const leave = progress(frame, leaveAt(p, index), p.exitFrames, intentCurves.snap);
    const x = rest.x + (index - chosen) * rest.pitch - dir(p) * travel * (1 - slide) + dir(p) * leave * rest.pitch * 2;
    const isChosen = index === chosen;
    const appear = clamp((frame - trailOf(p, index)) / 3, 0, 1);
    return {
      index,
      x,
      y: rest.y - (isChosen ? lift * p.tileWidth * 0.16 : 0),
      scale: isChosen ? 1 + 0.14 * lift : 1 - 0.06 * lift,
      opacity: appear * windowAt(x, p.tileWidth) * (1 - leave) * (1 - exit * 0.2),
      lift: isChosen ? lift : 0,
      dim: isChosen ? 0 : DIM * lift * (1 - exit),
    };
  });
};

export const behindCarouselCues = (p: BehindCarouselProps): Cue[] => [
  { frame: 0, kind: "reveal", weight: "support", sfx: "whoosh", label: "the strip slides in behind the speaker" },
  {
    frame: behindCarouselStopAt(p),
    kind: "land",
    weight: "hero",
    sfx: "click",
    label: "the chosen tile stops above the shoulder",
  },
  { frame: exitAt(p), kind: "exit", weight: "support", sfx: "none", label: "the strip slides on" },
];

/** At rest: the readable core of the strip (the tiles wholly inside the safe zone) with the lifted chosen tile. */
export const behindCarouselBox = (p: BehindCarouselProps) => {
  const rest = behindCarouselRest(p);
  const tileH = p.tileWidth * 1.12;
  const rects = p.items
    .map((_, index) => ({ x: rest.x + (index - chosenOf(p)) * rest.pitch, y: rest.y, w: p.tileWidth, h: tileH }))
    .filter((rect) => inSafe(rect.x, p.tileWidth));
  const chosen = { x: rest.x, y: rest.y - p.tileWidth * 0.16, w: p.tileWidth * 1.14, h: tileH * 1.14 };
  return boxOfRects([...rects, chosen]);
};

export const BehindCarousel: React.FC<BehindCarouselProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const size = useTileLabelSize(
    p.items.map((item) => item.label),
    p.tileWidth * unit,
    p.tileWidth * unit * 0.21,
  );
  const tiles = behindCarouselState(frame, p).sort((a, b) => a.lift - b.lift);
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
                tone={p.tone}
                labelSize={size}
                highlight={tile.lift}
                accent={p.accent}
                dim={tile.dim}
                overflow={!inSafe(tile.x, p.tileWidth * tile.scale)}
              />
            ),
          )}
    </BehindStage>
  );
};
