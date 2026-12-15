import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { z } from "zod";
import type { Cue } from "../../types";
import { FACE_NAMES, faceRun, faceStyle } from "../faces";
import { useTextWidths } from "../fit";
import { Stage, resolveInk, useSafeArea } from "../Stage";
import { useFacesReady } from "../fit";
import {
  SLICE,
  cutPolygons,
  fallPose,
  lineDrawn,
  recoil,
  risePose,
  seamFlash,
  sliceSchedule,
  sliceWhole,
  type PiecePose,
  type Point,
} from "./slice-plan";

export const sliceFallSchema = z.object({
  /** The word or short headline; `\n` breaks lines (the cut runs through the block at `cutAt`). */
  text: z.string().min(1),
  /** Used instead of `text` in vertical format when non-empty. */
  verticalText: z.string(),
  face: z.enum(FACE_NAMES),
  /** Ink colour, or "auto" for the ground's readable ink. */
  ink: z.string(),
  /** Ground colour, or "transparent" to lay the block over footage. */
  ground: z.string(),
  /** Colour of the cut line and the seam flash. */
  lineColor: z.string(),
  /** Angle of the cut in degrees; negative rises to the right. */
  angle: z.number().min(-35).max(35),
  /** Height of the cut through the text block at its centre, as a share of the block (0 top, 1 bottom). */
  cutAt: z.number().min(0.2).max(0.8),
  /** Frame the line starts drawing; the word stands clean before it. */
  startFrame: z.number().int().nonnegative(),
  /** Frames the word stays cut before the piece comes back. */
  restFrames: z.number().int().nonnegative(),
  /** `true`: the lower part rises back and snaps in with a flash along the seam. `false`: it stays gone. */
  rebuild: z.boolean(),
  /** Frames the end state holds still (the thumbnail). */
  holdFrames: z.number().int().min(20),
  /** Share of the safe width the longest line may take. */
  width: z.number().min(0.3).max(1),
  grain: z.number().min(0).max(0.2),
});

export type SliceFallProps = z.infer<typeof sliceFallSchema>;

const LINE_HEIGHT = 0.98;
/** Bleed of each piece's clip box around the text block, in em. */
const PAD_X = 0.35;
const PAD_Y = 0.3;

export const sliceScheduleFor = (props: SliceFallProps) =>
  sliceSchedule(props.startFrame, props.restFrames, props.rebuild);

export const sliceFallFrames = (props: SliceFallProps) => sliceScheduleFor(props).settled + props.holdFrames;

const polygon = (points: Point[]) =>
  `polygon(${points.map((p) => `${p.x.toFixed(4)}em ${p.y.toFixed(4)}em`).join(", ")})`;

/**
 * A thin bright line cuts across the word at an angle; the part below slips along the cut and falls away, tipping and
 * fading, leaving the top half. After a rest the lower part rises back and snaps in with a flash along the seam
 * (`rebuild: true`) or stays gone. For a price cut, a split, a before and after, anything cut in two.
 */
export const SliceFall: React.FC<SliceFallProps> = (props) =>
  useFacesReady(props.face) ? (
    <SliceFallBody {...props} />
  ) : (
    <Stage background={props.ground} grain={props.ground === "transparent" ? 0 : props.grain}>
      {null}
    </Stage>
  );

const SliceFallBody: React.FC<SliceFallProps> = (props) => {
  const { face, ground, angle, cutAt, width, grain, lineColor } = props;
  const frame = useCurrentFrame();
  const safe = useSafeArea();
  const set = faceStyle(face);
  const uppercase = set.textTransform === "uppercase";
  const source = safe.vertical && props.verticalText.trim() !== "" ? props.verticalText : props.text;
  const rows = source.split(/\r?\n/u).map((line) => (uppercase ? line.toUpperCase() : line));
  const measured = useTextWidths(
    rows.map((row) => faceRun(face, row)),
    100,
  );
  const ink = resolveInk(props.ink, ground);
  const stageGrain = ground === "transparent" ? 0 : grain;
  if (measured === null)
    return (
      <Stage background={ground} grain={stageGrain}>
        {null}
      </Stage>
    );

  const widest = Math.max(...measured, 1) / 100;
  const blockHeight = rows.length * LINE_HEIGHT;
  const cap = (safe.height * (safe.vertical ? 0.4 : 0.6)) / blockHeight;
  const size = Math.min(cap, (safe.width * width) / widest);
  const s = sliceScheduleFor(props);
  const boxW = widest + PAD_X * 2;
  const boxH = blockHeight + PAD_Y * 2;
  const centre = { x: boxW / 2, y: PAD_Y + blockHeight * cutAt };
  const cut = cutPolygons({ x0: 0, x1: boxW, y0: 0, y1: boxH }, centre, angle);

  const text = rows.map((row, i) => (
    <div key={i} style={{ lineHeight: LINE_HEIGHT, whiteSpace: "pre" }}>
      {row}
    </div>
  ));
  const piece = (clip: string | undefined, pose: PiecePose, key: string) => (
    <div
      key={key}
      style={{
        position: "absolute",
        left: `${-PAD_X}em`,
        top: `${-PAD_Y}em`,
        width: `${boxW}em`,
        height: `${boxH}em`,
        padding: `${PAD_Y}em ${PAD_X}em`,
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        clipPath: clip,
        transformOrigin: `${centre.x}em ${centre.y}em`,
        transform:
          pose.x === 0 && pose.y === 0 && pose.rot === 0
            ? undefined
            : `translate(${pose.x.toFixed(4)}em, ${pose.y.toFixed(4)}em) rotate(${pose.rot.toFixed(3)}deg)`,
        opacity: pose.opacity,
      }}
    >
      {text}
    </div>
  );

  const whole = sliceWhole(frame, s);
  const flash = seamFlash(frame, s);
  const drawn = lineDrawn(frame, s);
  const lineAlpha = frame < s.cut ? 0 : frame < s.hit ? 1 : Math.max(0, 1 - (frame - s.hit) / SLICE.lineFade) ** 1.5;
  const lineAlphaAll = Math.max(lineAlpha, flash);
  const lift = recoil(frame - s.hit);

  let lower: PiecePose | null = null;
  if (!whole) {
    if (frame < s.gone) lower = fallPose(frame - s.hit, angle);
    else if (s.rise !== null && frame >= s.rise) lower = risePose(frame - s.rise);
  }

  const thickness = Math.max(4, size * 0.018);
  const length = Math.hypot(cut.right.x - cut.left.x, cut.right.y - cut.left.y) + 0.5;
  const startX = cut.left.x - 0.25 * Math.cos((angle * Math.PI) / 180);
  const startY = cut.left.y - 0.25 * Math.sin((angle * Math.PI) / 180);

  return (
    <Stage background={ground} grain={stageGrain}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div
          style={{
            ...set,
            textTransform: undefined,
            fontSize: size,
            color: ink,
            position: "relative",
            width: `${widest}em`,
            height: `${blockHeight}em`,
          }}
        >
          {whole ? (
            piece(undefined, { x: 0, y: 0, rot: 0, opacity: 1 }, "whole")
          ) : (
            <>
              {piece(polygon(cut.top), { x: 0, y: lift, rot: 0, opacity: 1 }, "top")}
              {lower ? piece(polygon(cut.bottom), lower, "bottom") : null}
            </>
          )}
          {lineAlphaAll > 0.001 ? (
            <div
              style={{
                position: "absolute",
                left: `${startX - PAD_X}em`,
                top: `${startY - PAD_Y}em`,
                width: `${length * (flash > 0 ? 1 : drawn)}em`,
                height: thickness,
                marginTop: -thickness / 2,
                transformOrigin: "0 50%",
                transform: `rotate(${angle}deg)`,
                background: lineColor,
                borderRadius: thickness,
                opacity: lineAlphaAll,
                boxShadow: `0 0 ${(size * 0.04).toFixed(1)}px ${lineColor}, 0 0 ${(size * 0.12).toFixed(1)}px ${lineColor}`,
              }}
            />
          ) : null}
        </div>
      </AbsoluteFill>
    </Stage>
  );
};

export const sliceFallDefaults: SliceFallProps = {
  text: "CLEAN CUT",
  verticalText: "CUT",
  face: "condensed",
  ink: "#F5F1EA",
  ground: "#111014",
  lineColor: "#FFD84A",
  angle: -12,
  cutAt: 0.52,
  startFrame: 10,
  restFrames: 14,
  rebuild: true,
  holdFrames: 26,
  width: 0.9,
  grain: 0.04,
};

export const sliceFallCues = (props: SliceFallProps): Cue[] => {
  const s = sliceScheduleFor(props);
  return [
    { frame: s.cut, kind: "peak", sfx: "whoosh", weight: "support", label: "cut line draws" },
    { frame: s.hit, kind: "hit", sfx: "impact", weight: "hero", label: "the cut" },
    ...(s.land === null
      ? []
      : [
          {
            frame: s.land,
            kind: "land" as const,
            sfx: "click" as const,
            weight: "support" as const,
            label: "piece snaps back",
          },
        ]),
    { frame: s.settled, kind: "reveal", sfx: "none", weight: "support", label: "word reads still" },
  ];
};
