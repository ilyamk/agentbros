import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { intentCurves, progress } from "../../../timing";
import type { Cue } from "../../types";
import {
  MAX_ITEMS,
  arrayItemsSchema,
  boundsOf,
  boundsSchema,
  boxOfRects,
  clamp,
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
 * `behind-lineup`: a row of tall cards rises from behind the speaker's shoulders one after another (`brake`: thrown up,
 * stopping hard), labels on top so they read while the shoulders still cover the bottoms; then the chosen card lifts
 * higher with an accent ring (`punch`) and the others sink a little and dim. For options compared, a ranking or the
 * one pick out of several. Cards rise on a plan's `ticks` (one per spoken option) or `gapFrames` apart. On a close-up
 * (the head wider than 40% of the room) the row splits into two stacks beside the head, first half left, the rest right:
 * each next card stands a label higher behind the one before, so every label reads above the card in front.
 */
const LINEUP_ITEMS: ArrayItem[] = [
  { label: "Basic", icon: "star", color: "#8c9eff" },
  { label: "Plus", icon: "zap", color: "#22b8cf" },
  { label: "Team", icon: "users", color: "#a46bff" },
  { label: "Pro", icon: "rocket", color: "#ff7a59" },
];

export const behindLineupSchema = z.object({
  items: arrayItemsSchema(2, LINEUP_ITEMS),
  /** The card that lifts (0-based, clamped to the list). */
  chosen: z.number().int().min(0).max(7).default(3),
  /** Frame each card finishes rising, relative to the block's start; missing ones follow gapFrames. */
  ticks: z.array(z.number().int().min(0).max(900)).max(MAX_ITEMS).default([]),
  anchorX: z.number().min(0).max(1920).default(540),
  anchorY: z.number().min(0).max(1920).default(700),
  faceWidth: z.number().min(120).max(1080).default(460),
  /** Rise from the face centre to the skull top, px (filled by the fx compiler); unset: the head model's 0.8 face heights. */
  headRise: z.number().min(0).max(1500).optional(),
  /** Card centre at rest below the face centre, in face heights. */
  level: z.number().min(-0.4).max(1.2).default(0.42),
  cardWidth: z.number().min(100).max(240).default(160),
  /** Card height as a multiple of its width. */
  aspect: z.number().min(1.4).max(2.6).default(2),
  riseFrames: z.number().int().min(4).max(24).default(11),
  gapFrames: timingSchema.gapFrames.default(5),
  liftFrames: z.number().int().min(4).max(16).default(9),
  /** Frames after the last card rises before the chosen one lifts. */
  beforeLift: z.number().int().min(0).max(60).default(6),
  holdFrames: timingSchema.holdFrames.default(50),
  exitFrames: timingSchema.exitFrames.default(10),
  accent: z.string().default("#ffd45a"),
  tone: toneSchema,
  /** One row across the room, two stacks beside the head, or `auto`: stacks when the head takes over 40% of the room. */
  layout: z.enum(["auto", "row", "sides"]).default("auto"),
  /** Keep the cards in the safe zone, or let them use the frame's width on a close-up (array-plan `boundsSchema`). */
  bounds: boundsSchema,
  seed: z.string().default("lineup"),
  ground: z.string().default("#cfd6dc"),
});
export type BehindLineupProps = z.infer<typeof behindLineupSchema>;
export const behindLineupDefaults = behindLineupSchema.parse({});

const chosenOf = (p: BehindLineupProps) => Math.min(p.chosen, p.items.length - 1);
export const behindLineupRisen = (p: BehindLineupProps) => {
  const lands = landFrames(p.items.length, p.ticks, p.riseFrames, p.gapFrames);
  for (let index = 1; index < lands.length; index++) lands[index] = Math.max(lands[index]!, lands[index - 1]! + 2);
  return lands;
};
/** Frame the chosen card starts lifting, and the frame it peaks (the hero). */
const liftAt = (p: BehindLineupProps) => behindLineupRisen(p).at(-1)! + p.beforeLift;
export const behindLineupPickAt = (p: BehindLineupProps) => liftAt(p) + p.liftFrames;
const exitAt = (p: BehindLineupProps) => behindLineupPickAt(p) + p.holdFrames;
/** Each card sinks back a frame and a half after its left neighbour. */
const sinkAt = (p: BehindLineupProps, index: number) => exitAt(p) + Math.round(index * 1.5);
export const behindLineupFrames = (p: BehindLineupProps) => sinkAt(p, p.items.length - 1) + p.exitFrames + 1;

/** Whether the cards stand in two stacks beside the head rather than one row across it. */
export const behindLineupSides = (p: BehindLineupProps) => {
  if (p.layout !== "auto") return p.layout === "sides" && p.items.length > 1;
  const room = boundsOf(p.bounds);
  return p.items.length > 1 && headOf(p).half * 2 > 0.4 * (room.right - room.left);
};

/**
 * Card centres at rest (px), each card's depth in its stack (0 in front), and the lift of the chosen card. A row spreads
 * evenly across the room; two stacks stand in the room left and right of the head, each next card a label's height
 * higher and a little nearer the head.
 */
export const behindLineupRest = (p: BehindLineupProps) => {
  const room = boundsOf(p.bounds);
  const head = headOf(p);
  const h = p.cardWidth * p.aspect;
  const count = p.items.length;
  const lift = h * 0.22;
  // Margins for the chosen card's 6% growth, so even an end card lifts inside the room.
  const edge = p.cardWidth * 0.53;
  if (!behindLineupSides(p)) {
    const span = room.right - room.left - 2 * edge;
    const xs = Array.from({ length: count }, (_, index) =>
      count === 1 ? head.cx : room.left + edge + (span * index) / (count - 1),
    );
    const y = clamp(head.cy + p.level * head.h, room.top + h / 2 + lift, room.bottom - h / 2);
    return { xs, ys: xs.map(() => y), depths: xs.map(() => 0), y, h, lift };
  }
  const left = Math.ceil(count / 2);
  // The tab of a card that shows above the one in front: its label band (Tile's tall layout).
  const tab = p.cardWidth * 0.5;
  const stack = Math.max(left, count - left);
  const y = clamp(head.cy + p.level * head.h, room.top + h * 0.53 + lift + tab * (stack - 1), room.bottom - h / 2);
  const side = (index: number) => (index < left ? -1 : 1);
  const depthOf = (index: number) => (index < left ? left - 1 - index : index - left);
  const xs = Array.from({ length: count }, (_, index) => {
    const dir = side(index);
    const outer = dir < 0 ? room.left : room.right;
    const inner = head.cx + dir * head.half;
    const width = Math.abs(inner - outer);
    // In the middle of the room beside the head when a card fits, else against the room's outer edge; each card
    // behind steps a little outward (away from the head), held inside the room.
    const x0 = width >= p.cardWidth * 1.1 ? (outer + inner) / 2 : outer - dir * edge;
    return clamp(x0 + dir * depthOf(index) * p.cardWidth * 0.14, room.left + edge, room.right - edge);
  });
  const ys = xs.map((_, index) => y - depthOf(index) * tab);
  return { xs, ys, depths: xs.map((_, index) => depthOf(index)), y, h, lift };
};

export type LineupCard = {
  index: number;
  /** Place in its stack, 0 in front. */
  depth: number;
  x: number;
  y: number;
  scale: number;
  opacity: number;
  lift: number;
  dim: number;
};

export const behindLineupState = (frame: number, p: BehindLineupProps): LineupCard[] => {
  const rest = behindLineupRest(p);
  const risen = behindLineupRisen(p);
  const chosen = chosenOf(p);
  const lift = progress(frame, liftAt(p), p.liftFrames, intentCurves.punch);
  // Cards start a full card height plus a margin lower: behind the shoulders and chest.
  const drop = rest.h * 1.15;
  return rest.xs.map((x, index) => {
    const start = Math.max(0, risen[index]! - p.riseFrames);
    const rise = progress(frame, start, risen[index]! - start, intentCurves.brake);
    const isChosen = index === chosen;
    const sink = progress(frame, sinkAt(p, index), p.exitFrames, intentCurves.snap);
    const bob = frame >= risen[index]! ? floatOffset(frame, p.seed, index, rest.h * 0.012, 90) : 0;
    return {
      index,
      depth: rest.depths[index]!,
      x,
      y:
        rest.ys[index]! + drop * (1 - rise) + drop * sink - (isChosen ? lift * rest.lift : -lift * rest.h * 0.03) + bob,
      scale: isChosen ? 1 + 0.06 * lift : 1,
      opacity: (frame >= start ? Math.min(1, (frame - start + 1) / 3) : 0) * (1 - sink),
      lift: isChosen ? lift : 0,
      dim: isChosen ? 0 : lift,
    };
  });
};

export const behindLineupCues = (p: BehindLineupProps): Cue[] => [
  ...behindLineupRisen(p).map((frame, index) => ({
    frame,
    kind: "land" as const,
    weight: "support" as const,
    sfx: "tick" as const,
    label: `card ${index + 1} up`,
  })),
  { frame: behindLineupPickAt(p), kind: "peak", weight: "hero", sfx: "pop", label: "the chosen card lifts" },
];

export const behindLineupBox = (p: BehindLineupProps) => {
  const rest = behindLineupRest(p);
  return boxOfRects(
    rest.xs.map((x, index) => ({
      x,
      y: rest.ys[index]! - (index === chosenOf(p) ? rest.lift : 0),
      w: p.cardWidth * (index === chosenOf(p) ? 1.06 : 1),
      h: rest.h * (index === chosenOf(p) ? 1.06 : 1),
    })),
  );
};

export const BehindLineup: React.FC<BehindLineupProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const size = useTileLabelSize(
    p.items.map((item) => item.label),
    p.cardWidth * unit,
    p.cardWidth * unit * 0.24,
  );
  // Back cards first. In a row the lifting card goes last; in a stack it keeps its depth, so it rises behind the card
  // in front and does not cover that card's label.
  const cards = behindLineupState(frame, p).sort((a, b) => b.depth - a.depth || a.lift - b.lift);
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
                w={p.cardWidth * unit}
                aspect={p.aspect}
                scale={card.scale}
                opacity={card.opacity}
                tone={p.tone}
                labelSize={size}
                highlight={card.lift}
                accent={p.accent}
                dim={card.dim}
                overflow={pastSafe(card.x, card.y, p.cardWidth * card.scale, p.cardWidth * p.aspect * card.scale)}
              />
            ),
          )}
    </BehindStage>
  );
};
