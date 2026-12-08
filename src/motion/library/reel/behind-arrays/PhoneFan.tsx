import React from "react";
import { Img, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { intentCurves, progress } from "../../../timing";
import type { Cue } from "../../types";
import {
  arcPoses,
  boundsOf,
  boundsSchema,
  boxOfRects,
  floatOffset,
  headOf,
  pastSafe,
  staggerStarts,
  timingSchema,
} from "./array-plan";
import { BehindStage, imageSrc } from "./Tile";
import { intendedOverflow } from "../../overflow";

/**
 * `behind-phone-fan`: three to five generic phone frames (a plain rounded body with an even bezel and a blank tinted
 * screen; no notch, island or buttons of any real model) rise as a stack from behind the speaker's head and fan out
 * around it, outer phones last, each settling (`settle`) on its own frame. For a product that lives on phones, an
 * app's screens or "on every device". A screen is a tint, or `{ tint, src }` with `src` the product's real, dated
 * screenshot (a public/ path, drawn through staticFile, covering the screen from its top); never a made-up screen.
 */
export const behindPhoneFanSchema = z.object({
  /** One screen per phone (3–5): a tint, or a tint with a real screenshot (`src`) drawn over it. */
  screens: z
    .array(z.union([z.string(), z.object({ tint: z.string().default("#1d1e22"), src: z.string().min(1).optional() })]))
    .min(3)
    .max(5)
    .default(["#4f8cff", "#a46bff", "#ff7a59", "#2fbf71", "#ffb020"]),
  anchorX: z.number().min(0).max(1920).default(540),
  anchorY: z.number().min(0).max(1920).default(700),
  faceWidth: z.number().min(120).max(1080).default(460),
  /** Rise from the face centre to the skull top, px (filled by the fx compiler); unset: the head model's 0.8 face heights. */
  headRise: z.number().min(0).max(1500).optional(),
  /** Phone width in px at 1080 wide; the body is 2.05 times as tall. */
  phoneWidth: z.number().min(120).max(320).default(190),
  /** Distance of the phones from the face centre, in face widths. */
  radius: z.number().min(0.3).max(1.6).default(0.85),
  spread: z.number().min(30).max(160).default(110),
  turn: z.number().min(0).max(1).default(0.35),
  body: z.string().default("#16171b"),
  /** Height of the fan's arc as a share of its width (less lays the phones beside a head with no room above it). */
  squash: z.number().min(0.3).max(1).default(1),
  /** Keep the phones in the safe zone, or let them use the frame's width on a close-up (array-plan `boundsSchema`). */
  bounds: boundsSchema,
  /** Frames a phone takes to rise and fan to its place. */
  inFrames: timingSchema.inFrames.default(16),
  gapFrames: timingSchema.gapFrames.default(4),
  holdFrames: timingSchema.holdFrames.default(60),
  exitFrames: timingSchema.exitFrames.default(10),
  seed: z.string().default("phones"),
  ground: z.string().default("#cfd6dc"),
});
export type BehindPhoneFanProps = z.infer<typeof behindPhoneFanSchema>;
export const behindPhoneFanDefaults = behindPhoneFanSchema.parse({});

const ASPECT = 2.05;
/** Fan order: the centre phone first, then outward pairs (left, right), so the fan opens from the middle. */
const order = (count: number) =>
  Array.from({ length: count }, (_, index) => index).sort(
    (a, b) => Math.abs(a - (count - 1) / 2) - Math.abs(b - (count - 1) / 2) || a - b,
  );
const starts = (p: BehindPhoneFanProps) => {
  const count = p.screens.length;
  const byRank = staggerStarts(count, p.gapFrames, p.seed);
  const ranks = order(count);
  return Array.from({ length: count }, (_, index) => byRank[ranks.indexOf(index)]!);
};
/** Frame the last phone has settled: the fan is open. */
export const behindPhoneFanOpenAt = (p: BehindPhoneFanProps) => Math.max(...starts(p)) + p.inFrames;
const exitAt = (p: BehindPhoneFanProps) => behindPhoneFanOpenAt(p) + p.holdFrames;
/** Exit start of each phone: the outer ones fold a frame or two after the centre. */
const backAt = (p: BehindPhoneFanProps, index: number) =>
  exitAt(p) + Math.round(Math.abs(index - (p.screens.length - 1) / 2) * 2);
export const behindPhoneFanFrames = (p: BehindPhoneFanProps) =>
  Math.max(...p.screens.map((_, index) => backAt(p, index))) + p.exitFrames + 1;

const rest = (p: BehindPhoneFanProps) => {
  const head = headOf(p);
  return {
    head,
    poses: arcPoses(p.screens.length, {
      cx: head.cx,
      cy: head.cy,
      radius: p.radius * p.faceWidth,
      spread: p.spread,
      turn: p.turn,
      w: p.phoneWidth,
      h: p.phoneWidth * ASPECT,
      squash: p.squash,
      bounds: boundsOf(p.bounds),
      crown: { top: head.top, half: head.half },
    }),
  };
};

export type FanPhone = { index: number; x: number; y: number; rotate: number; scale: number; opacity: number };

export const behindPhoneFanState = (frame: number, p: BehindPhoneFanProps): FanPhone[] => {
  const { head, poses } = rest(p);
  const s = starts(p);
  // The stack waits behind the face, a little low, before each phone rises and swings to its place.
  const from = { x: head.cx, y: head.cy + head.h * 0.2 };
  return poses.map((pose, index) => {
    const rise = progress(frame, s[index]!, p.inFrames, intentCurves.settle);
    const swing = progress(frame, s[index]! + 2, p.inFrames - 2, intentCurves.settle);
    const back = progress(frame, backAt(p, index), p.exitFrames, intentCurves.snap);
    const bob = floatOffset(frame, p.seed, index, p.phoneWidth * 0.03, 80) * rise;
    return {
      index,
      x: from.x + (pose.x - from.x) * swing * (1 - back),
      y: from.y + (pose.y - from.y) * rise * (1 - back) + bob,
      rotate: pose.rotate * swing * (1 - back),
      scale: 0.82 + 0.18 * rise,
      opacity: Math.min(1, Math.max(0, (frame - s[index]! + 1) / 3)) * (1 - back),
    };
  });
};

export const behindPhoneFanCues = (p: BehindPhoneFanProps): Cue[] => [
  {
    frame: Math.min(...starts(p)),
    kind: "reveal",
    weight: "support",
    sfx: "whoosh",
    label: "phones rise from behind the head",
  },
  { frame: behindPhoneFanOpenAt(p), kind: "land", weight: "hero", sfx: "click", label: "the fan is open" },
  { frame: exitAt(p), kind: "exit", weight: "support", sfx: "none", label: "phones fold back" },
];

export const behindPhoneFanBox = (p: BehindPhoneFanProps) =>
  boxOfRects(rest(p).poses.map((pose) => ({ x: pose.x, y: pose.y, w: pose.hx * 2, h: pose.hy * 2 })));

/** A generic phone: an even dark bezel round a blank tinted screen with a soft sheen. No real device's features. */
const Phone: React.FC<{
  x: number;
  y: number;
  w: number;
  tint: string;
  src?: string;
  body: string;
  rotate: number;
  scale: number;
  opacity: number;
  overflow: boolean;
}> = ({ x, y, w, tint, src, body, rotate, scale, opacity, overflow }) => {
  const h = w * ASPECT;
  const bezel = w * 0.045;
  return (
    <div
      {...intendedOverflow(overflow, "phone past the safe zone by design (bounds frame)")}
      style={{
        position: "absolute",
        left: x - w / 2,
        top: y - h / 2,
        width: w,
        height: h,
        borderRadius: w * 0.16,
        backgroundColor: body,
        padding: bezel,
        boxSizing: "border-box",
        opacity,
        transform: `rotate(${rotate}deg) scale(${scale})`,
        boxShadow: `0 ${w * 0.06}px ${w * 0.22}px rgba(0,0,0,0.3), inset 0 0 0 ${Math.max(1, w * 0.008)}px rgba(255,255,255,0.12)`,
      }}
    >
      <div
        style={{
          width: "100%",
          height: "100%",
          borderRadius: w * 0.12,
          background: src ? tint : `linear-gradient(165deg, ${tint} 0%, ${tint}cc 55%, ${tint}88 100%)`,
          overflow: "hidden",
          position: "relative",
        }}
      >
        {src ? (
          <Img
            src={imageSrc(src)}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
              objectPosition: "top",
            }}
          />
        ) : null}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: `linear-gradient(120deg, rgba(255,255,255,${src ? 0.12 : 0.22}) 0%, rgba(255,255,255,0) 38%)`,
          }}
        />
      </div>
    </div>
  );
};

export const BehindPhoneFan: React.FC<BehindPhoneFanProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const phones = behindPhoneFanState(frame, p);
  // Outer phones under the inner ones, the centre phone on top.
  const drawOrder = [...order(p.screens.length)].reverse();
  return (
    <BehindStage ground={p.ground} anchorX={p.anchorX} anchorY={p.anchorY} faceWidth={p.faceWidth}>
      {drawOrder.map((index) => {
        const phone = phones[index]!;
        const screen = p.screens[index]!;
        const h = p.phoneWidth * ASPECT;
        return phone.opacity <= 0.001 ? null : (
          <Phone
            key={index}
            x={phone.x * unit}
            y={phone.y * unit}
            w={p.phoneWidth * unit}
            tint={typeof screen === "string" ? screen : screen.tint}
            src={typeof screen === "string" ? undefined : screen.src}
            body={p.body}
            rotate={phone.rotate}
            scale={phone.scale}
            opacity={phone.opacity}
            overflow={pastSafe(phone.x, phone.y, p.phoneWidth * phone.scale, h * phone.scale)}
          />
        );
      })}
    </BehindStage>
  );
};
