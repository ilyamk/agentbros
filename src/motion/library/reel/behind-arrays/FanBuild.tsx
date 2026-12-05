import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { intentCurves, progress } from "../../../timing";
import type { Cue } from "../../types";
import {
  MAX_ITEMS,
  arcPoses,
  arrayItemsSchema,
  boundsOf,
  boundsSchema,
  boxOfRects,
  pastSafe,
  floatOffset,
  headOf,
  landFrames,
  timingSchema,
  toneSchema,
  type ArrayItem,
} from "./array-plan";
import { BehindStage, Tile, useTileLabelSize } from "./Tile";

/**
 * `behind-fan-build`: cards come out from behind the speaker's head one at a time and fan into an arc around the top
 * of the head, each landing (`settle`) on its own frame: the frames a plan's `ticks` give (one per spoken item), or
 * `gapFrames` apart. A card travels from the head's centre, so it is hidden first and slides out past the hair; the
 * landed cards keep a slow bob on their own phases. At the end they fold back behind the head, last in first.
 */
const FAN_ITEMS: ArrayItem[] = [
  { label: "Plan", icon: "calendar", color: "#4f8cff" },
  { label: "Write", icon: "pencil", color: "#22b8cf" },
  { label: "Film", icon: "video", color: "#ff7a59" },
  { label: "Edit", icon: "sparkles", color: "#a46bff" },
  { label: "Post", icon: "rocket", color: "#2fbf71" },
];

export const behindFanBuildSchema = z.object({
  items: arrayItemsSchema(2, FAN_ITEMS),
  /** Landing frame of each card, relative to the block's start (a plan's spoken items); missing ones follow gapFrames. */
  ticks: z.array(z.number().int().min(0).max(900)).max(MAX_ITEMS).default([]),
  anchorX: z.number().min(0).max(1920).default(540),
  anchorY: z.number().min(0).max(1920).default(700),
  faceWidth: z.number().min(120).max(1080).default(460),
  /** Rise from the face centre to the skull top, px (filled by the fx compiler); unset: the head model's 0.8 face heights. */
  headRise: z.number().min(0).max(1500).optional(),
  /** Distance of the cards from the head's centre, in face widths. */
  radius: z.number().min(0.4).max(1.6).default(0.95),
  /** Total angle of the fan, degrees. */
  spread: z.number().min(30).max(170).default(150),
  /** How much each card leans with its place on the arc (0 upright, 1 radial). */
  turn: z.number().min(0).max(1).default(0.25),
  /** Height of the arc as a share of its width (1 a circle; less lays the fan beside a head with no room above it). */
  squash: z.number().min(0.3).max(1).default(1),
  /** Keep the cards in the safe zone, or let them use the frame's width on a close-up (array-plan `boundsSchema`). */
  bounds: boundsSchema,
  tileWidth: z.number().min(100).max(240).default(150),
  /** Frames a card travels out from behind the head. */
  travelFrames: z.number().int().min(4).max(24).default(10),
  gapFrames: timingSchema.gapFrames.default(8),
  holdFrames: timingSchema.holdFrames.default(45),
  exitFrames: timingSchema.exitFrames.default(9),
  tone: toneSchema,
  seed: z.string().default("fan"),
  ground: z.string().default("#cfd6dc"),
});
export type BehindFanBuildProps = z.infer<typeof behindFanBuildSchema>;
export const behindFanBuildDefaults = behindFanBuildSchema.parse({});

/** Each card's landing frame: ticks first, strictly two frames apart at least, so no two land together. */
export const behindFanBuildLands = (p: BehindFanBuildProps) => {
  const lands = landFrames(p.items.length, p.ticks, p.travelFrames, p.gapFrames);
  for (let index = 1; index < lands.length; index++) lands[index] = Math.max(lands[index]!, lands[index - 1]! + 2);
  return lands;
};
const exitAt = (p: BehindFanBuildProps) => behindFanBuildLands(p).at(-1)! + p.holdFrames;
const exitStart = (p: BehindFanBuildProps, index: number) => exitAt(p) + Math.round((p.items.length - 1 - index) * 2);
export const behindFanBuildFrames = (p: BehindFanBuildProps) => exitStart(p, 0) + p.exitFrames + 1;

const poses = (p: BehindFanBuildProps) => {
  const head = headOf(p);
  return {
    head,
    poses: arcPoses(p.items.length, {
      cx: head.cx,
      cy: head.cy,
      radius: p.radius * p.faceWidth,
      spread: p.spread,
      turn: p.turn,
      w: p.tileWidth,
      h: p.tileWidth * 1.12,
      squash: p.squash,
      bounds: boundsOf(p.bounds),
      crown: { top: head.top, half: head.half },
    }),
  };
};

export type FanCard = { index: number; x: number; y: number; rotate: number; scale: number; opacity: number };

export const behindFanBuildState = (frame: number, p: BehindFanBuildProps): FanCard[] => {
  const { head, poses: rest } = poses(p);
  const lands = behindFanBuildLands(p);
  // Cards start at the head's centre (hidden behind the face) and slide out to their place on the arc.
  const from = { x: head.cx, y: head.cy - head.h * 0.15 };
  return rest.map((pose, index) => {
    const land = lands[index]!;
    const start = Math.max(0, land - p.travelFrames);
    const out = progress(frame, start, land - start, intentCurves.settle);
    const back = progress(frame, exitStart(p, index), p.exitFrames, intentCurves.snap);
    const t = out * (1 - back);
    const shown = frame >= start ? Math.min(1, (frame - start + 1) / 3) : 0;
    const bob = frame >= land ? floatOffset(frame, p.seed, index, p.tileWidth * 0.035) : 0;
    return {
      index,
      x: from.x + (pose.x - from.x) * t,
      y: from.y + (pose.y - from.y) * t + bob,
      rotate: pose.rotate * t,
      scale: 0.6 + 0.4 * t,
      opacity: shown * (1 - progress(frame, exitStart(p, index) + p.exitFrames * 0.5, p.exitFrames * 0.5, "linear")),
    };
  });
};

export const behindFanBuildCues = (p: BehindFanBuildProps): Cue[] =>
  behindFanBuildLands(p).map((frame, index) => ({
    frame,
    kind: "land",
    weight: index === 0 ? ("hero" as const) : ("support" as const),
    sfx: index === 0 ? ("pop" as const) : ("tick" as const),
    label: `card ${index + 1} lands`,
  }));

export const behindFanBuildBox = (p: BehindFanBuildProps) =>
  boxOfRects(poses(p).poses.map((pose) => ({ x: pose.x, y: pose.y, w: pose.hx * 2, h: pose.hy * 2 })));

export const BehindFanBuild: React.FC<BehindFanBuildProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const size = useTileLabelSize(
    p.items.map((item) => item.label),
    p.tileWidth * unit,
    p.tileWidth * unit * 0.22,
  );
  const cards = behindFanBuildState(frame, p);
  return (
    <BehindStage ground={p.ground} anchorX={p.anchorX} anchorY={p.anchorY} faceWidth={p.faceWidth}>
      {size === null
        ? null
        : cards.map((card) =>
            card.opacity <= 0.001 ? null : (
              <Tile
                key={card.index}
                item={p.items[card.index]!}
                x={card.x * unit}
                y={card.y * unit}
                w={p.tileWidth * unit}
                scale={card.scale}
                rotate={card.rotate}
                opacity={card.opacity}
                tone={p.tone}
                labelSize={size}
                overflow={pastSafe(card.x, card.y, p.tileWidth * card.scale, p.tileWidth * 1.12 * card.scale)}
              />
            ),
          )}
    </BehindStage>
  );
};
