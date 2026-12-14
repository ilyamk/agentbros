import React, { useId } from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { z } from "zod";
import { mixHex } from "../../../text-modes";
import type { Cue } from "../../types";
import { intendedOverflow } from "../../overflow";
import { FACE_NAMES, faceRun, faceStyle, type FaceStyle } from "../faces";
import { useTextWidths } from "../fit";
import { Stage, resolveInk, useSafeArea } from "../Stage";
import {
  RIBBON_DRAW,
  type RibbonParams,
  type RibbonTiming,
  ribbonClock,
  ribbonDrawn,
  ribbonDuration,
  ribbonGeometry,
  ribbonStillFrame,
  wrap,
} from "./ribbon-plan";

export const ribbonBandSchema = z.object({
  /** The phrase printed along the band, repeated. */
  text: z.string().min(1),
  /** Between repeats of the phrase. */
  separator: z.string(),
  face: z.enum(FACE_NAMES),
  /** Colour of the band's front. */
  ribbonColor: z.string(),
  /** Colour of the band's back, where it twists away. */
  backColor: z.string(),
  /** Ink on the front; "auto" picks the ink that reads on `ribbonColor`. */
  ink: z.string(),
  /** `s`: a gentle wave across the frame; `helix`: the band winds round an unseen axis. */
  shape: z.enum(["s", "helix"]),
  /** Half-turns of twist across the frame (one to two reads best). */
  twists: z.number().min(0.5).max(4),
  /** Swing of the curve as a share of the band's length. */
  amplitude: z.number().min(0).max(0.25),
  /** Angle of the whole band in degrees. */
  angle: z.number().min(-40).max(40),
  /** Band height as a share of the frame's shorter side. */
  bandHeight: z.number().min(0.08).max(0.4),
  /** How fast the text runs along the band, in em per second. */
  speed: z.number().min(0).max(12),
  /** A second band behind at lower contrast. */
  secondBand: z.boolean(),
  /** A colour, or "transparent" over footage. */
  ground: z.string(),
  grain: z.number().min(0).max(0.2),
  startFrame: z.number().int().nonnegative(),
  /** Frames the band runs before it brakes. */
  runFrames: z.number().int().min(10).max(600),
  /** Frames it takes to brake to a still rest. */
  brakeFrames: z.number().int().min(4).max(120),
  /** Frames it holds still at the end (at least 20). */
  endHold: z.number().int().min(20).max(300),
});

export type RibbonBandProps = z.infer<typeof ribbonBandSchema>;

const timingOf = (p: RibbonBandProps): RibbonTiming => ({
  startFrame: p.startFrame,
  runFrames: p.runFrames,
  brakeFrames: p.brakeFrames,
  endHold: p.endHold,
});

const SLICE = 6;

type BandProps = {
  params: RibbonParams;
  clock: number;
  drawn: number;
  height: number;
  size: number;
  strip: string;
  unit: number;
  /** Strip coordinate of the band's left end at this clock. */
  offset: number;
  front: string;
  back: string;
  ink: string;
  set: FaceStyle;
  /** Opacity of the whole band (a second band is dimmer). */
  alpha: number;
};

/**
 * One band. Its body is one SVG quad per slice sharing exact edge vertices, so the outline is smooth and seamless; the
 * text sits above in thin clipped slices, each sheared to the curve's slope and squashed by its twist. Back slices are
 * drawn first so the front passes over them.
 */
const Band: React.FC<BandProps> = ({
  params,
  clock,
  drawn,
  height,
  size,
  strip,
  unit,
  offset,
  front,
  back,
  ink,
  set,
  alpha,
}) => {
  const g = ribbonGeometry(params, clock);
  const backInk = mixHex(ink, back, 0.78);
  const gradientBase = `ribbon-${useId().replace(/[^A-Za-z0-9_-]/g, "")}`;
  const half = height / 2;
  type Slice = { i: number; facing: boolean; reveal: number; edgeDark: number; c: number };
  const slices: Slice[] = [];
  g.twist.forEach((phi, i) => {
    const s = (i + 0.5) / params.slices;
    const reveal = Math.min(1, Math.max(0, (drawn - s) / 0.06));
    if (reveal <= 0) return;
    const c = Math.cos(phi);
    slices.push({ i, facing: c >= 0, reveal, edgeDark: 1 - Math.abs(c), c });
  });
  // The body: one outline per run of slices showing the same side, its gradient following each edge's twist and
  // reveal, so the band is smooth and seamless.
  const edgeReveal = (e: number) => Math.min(1, Math.max(0, (drawn - e / params.slices) / 0.06));
  const bodies = (facing: boolean) => {
    const runs: [number, number][] = [];
    for (const slice of slices) {
      if (slice.facing !== facing) continue;
      const last = runs.at(-1);
      if (last && last[1] === slice.i) last[1] = slice.i + 1;
      else runs.push([slice.i, slice.i + 1]);
    }
    return runs.map(([from, to]) => {
      const id = `${gradientBase}-${facing ? "f" : "b"}-${from}`;
      const idx = Array.from({ length: to - from + 1 }, (_, k) => from + k);
      const pt = (e: number, sign: number) =>
        `${(e * g.width).toFixed(2)},${(g.edgeY[e]! + sign * Math.abs(Math.cos(g.edgeTwist[e]!)) * half).toFixed(2)}`;
      const outline = [...idx.map((e) => pt(e, -1)), ...[...idx].reverse().map((e) => pt(e, 1))].join(" ");
      const x0 = from * g.width;
      const x1 = to * g.width;
      return (
        <React.Fragment key={id}>
          <defs>
            <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={x0} y1={0} x2={x1} y2={0}>
              {idx.map((e) => {
                const dark = 1 - Math.abs(Math.cos(g.edgeTwist[e]!));
                return (
                  <stop
                    key={e}
                    offset={((e - from) / Math.max(1, to - from)).toFixed(5)}
                    stopColor={facing ? mixHex(front, "#000000", 0.5 * dark) : mixHex(back, "#000000", 0.45 * dark)}
                    stopOpacity={edgeReveal(e)}
                  />
                );
              })}
            </linearGradient>
          </defs>
          <polygon points={outline} fill={`url(#${id})`} />
        </React.Fragment>
      );
    });
  };
  const text = (slice: Slice) => {
    const { i, c } = slice;
    const y0 = g.edgeY[i]!;
    const slope = Math.atan2(g.edgeY[i + 1]! - y0, g.width);
    const squash = Math.sign(c || 1) * Math.max(0.015, Math.abs(c));
    const k = g.width / g.span[i]!;
    const u = wrap(offset + g.arc[i]!, unit);
    return (
      <div
        key={`t${i}`}
        style={{
          position: "absolute",
          left: i * g.width,
          top: y0 - half,
          width: g.width + 0.75,
          height,
          overflow: "hidden",
          transformOrigin: "0 50%",
          transform: `skewY(${slope.toFixed(5)}rad) scaleY(${squash.toFixed(4)})`,
          opacity: slice.reveal,
        }}
      >
        <span
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            height,
            lineHeight: `${height}px`,
            transformOrigin: "0 0",
            transform: `scaleX(${k.toFixed(5)}) translateX(${(-u).toFixed(2)}px)`,
            fontFamily: set.fontFamily,
            fontWeight: set.fontWeight,
            fontVariationSettings: set.fontVariationSettings,
            letterSpacing: set.letterSpacing,
            fontSize: size,
            whiteSpace: "pre",
            color: slice.facing ? mixHex(ink, "#000000", 0.4 * slice.edgeDark) : backInk,
          }}
        >
          {strip}
        </span>
      </div>
    );
  };
  const layer = (facing: boolean) => {
    const own = slices.filter((slice) => slice.facing === facing);
    return (
      <>
        <svg
          width={params.length}
          height={height + params.amplitude * 2 + 4}
          viewBox={`0 ${-(half + params.amplitude + 2)} ${params.length} ${height + params.amplitude * 2 + 4}`}
          style={{ position: "absolute", left: 0, top: -(half + params.amplitude + 2), overflow: "visible" }}
        >
          {bodies(facing)}
        </svg>
        {own.map(text)}
      </>
    );
  };
  return (
    <div style={{ position: "absolute", inset: 0, opacity: alpha }}>
      {layer(false)}
      {layer(true)}
    </div>
  );
};

/**
 * A long band runs across the frame on a gentle S or a helix and twists about its own length; the phrase printed on
 * it scrolls along the band, letters squashing where it turns edge-on, the back darker with its text mirrored and dim.
 * It draws in from the left, runs, then brakes to a still pose with the middle of the band square to the viewer.
 */
export const RibbonBand: React.FC<RibbonBandProps> = (p) => {
  const frame = useCurrentFrame();
  const safe = useSafeArea();
  const set = faceStyle(p.face);
  const upper = set.textTransform === "uppercase";
  const phrase = (upper ? p.text.toUpperCase() : p.text) + (upper ? p.separator.toUpperCase() : p.separator);
  const unitText = phrase.replace(/ /g, " ");
  const measured = useTextWidths([faceRun(p.face, unitText), faceRun(p.face, p.text.replace(/ /g, " "))], 100);
  if (measured === null || frame < p.startFrame)
    return (
      <Stage background={p.ground} grain={p.grain}>
        {null}
      </Stage>
    );

  const timing = timingOf(p);
  const frameWidth = safe.width + safe.side * 2;
  const frameHeight = safe.height + safe.top + safe.bottom;
  // The phrase fits the frame's width at rest, so the still end reads whole; the band follows the type.
  const size = Math.min(
    Math.min(frameWidth, frameHeight) * p.bandHeight * 0.62,
    (frameWidth * 0.8 * 100) / Math.max(measured[1]!, 1),
  );
  const height = size / 0.62;
  const unit = (measured[0]! * size) / 100;
  const textWidth = (measured[1]! * size) / 100;
  const rad = (p.angle * Math.PI) / 180;
  const length = frameWidth / Math.max(0.5, Math.cos(rad)) + height * 2;
  const slices = Math.ceil(length / SLICE);
  const clock = ribbonClock(frame, timing);
  const drawn = ribbonDrawn(frame, timing);
  const params: RibbonParams = {
    shape: p.shape,
    length,
    slices,
    amplitude: p.amplitude * length,
    halfTurns: p.twists,
    twistRate: 0.05,
    twistSwing: 1.25,
    waveRate: 0.03,
    phase: 0,
  };
  // At rest the middle of the band shows the middle of one phrase.
  const rest = ribbonGeometry(params, 0);
  const restMid = rest.arc[Math.floor(slices / 2)]!;
  const speedPx = (p.speed * size) / 30;
  const offsetAt = (rate: number) => wrap(textWidth / 2 - restMid, unit) + rate * clock;
  const strip = phrase.repeat(Math.max(2, Math.ceil((SLICE * 3) / Math.max(unit, 1)) + 1));
  const ink = resolveInk(p.ink, p.ribbonColor);
  const cx = frameWidth / 2;
  const cy = safe.top + safe.height / 2;
  const moving = frame < ribbonStillFrame(timing);

  const second: RibbonParams = {
    ...params,
    amplitude: params.amplitude * 0.8,
    halfTurns: p.twists * 0.7 + 0.4,
    twistRate: -0.04,
    twistSwing: 1.5,
    waveRate: -0.024,
    phase: 2.1,
  };

  return (
    <Stage background={p.ground} grain={p.grain}>
      <AbsoluteFill {...intendedOverflow(moving, "the band runs off both sides of the frame by design")}>
        {p.secondBand ? (
          <div
            style={{
              position: "absolute",
              left: cx - length / 2,
              top: cy,
              width: length,
              height: 0,
              transform: `rotate(${(-p.angle * 0.7).toFixed(3)}deg) translateY(${height * 0.15}px)`,
            }}
          >
            <Band
              params={second}
              clock={clock}
              drawn={drawn}
              height={height * 0.66}
              size={size * 0.66}
              strip={strip}
              unit={unit * 0.66}
              offset={wrap(-unit * 0.66 * 0.37, unit * 0.66) - speedPx * 0.6 * clock}
              front={p.ground === "transparent" ? p.ribbonColor : mixHex(p.ribbonColor, p.ground, 0.62)}
              back={p.ground === "transparent" ? p.backColor : mixHex(p.backColor, p.ground, 0.62)}
              ink={p.ground === "transparent" ? ink : mixHex(ink, p.ground, 0.6)}
              set={set}
              alpha={p.ground === "transparent" ? 0.4 : 1}
            />
          </div>
        ) : null}
        <div
          style={{
            position: "absolute",
            left: cx - length / 2,
            top: cy,
            width: length,
            height: 0,
            transform: `rotate(${p.angle.toFixed(3)}deg)`,
          }}
        >
          <Band
            params={params}
            clock={clock}
            drawn={drawn}
            height={height}
            size={size}
            strip={strip}
            unit={unit}
            offset={offsetAt(speedPx)}
            front={p.ribbonColor}
            back={p.backColor}
            ink={ink}
            set={set}
            alpha={1}
          />
        </div>
      </AbsoluteFill>
    </Stage>
  );
};

export const ribbonBandDefaults: RibbonBandProps = {
  text: "Made to move",
  separator: "  ✦  ",
  face: "wide",
  ribbonColor: "#FF6A3D",
  backColor: "#7A2A14",
  ink: "auto",
  shape: "s",
  twists: 1.3,
  amplitude: 0.07,
  angle: -9,
  bandHeight: 0.2,
  speed: 2.4,
  secondBand: true,
  ground: "#0F0F12",
  grain: 0.04,
  startFrame: 6,
  runFrames: 84,
  brakeFrames: 36,
  endHold: 30,
};

export const ribbonBandFrames = (p: RibbonBandProps): number => ribbonDuration(timingOf(p));

export const ribbonBandCues = (p: RibbonBandProps): Cue[] => [
  { frame: p.startFrame, kind: "hit", sfx: "whoosh", weight: "support", label: "band sweeps in" },
  { frame: p.startFrame + RIBBON_DRAW, kind: "reveal", sfx: "none", weight: "hero", label: "band fully drawn" },
  { frame: ribbonStillFrame(timingOf(p)), kind: "stop", sfx: "none", weight: "support", label: "band at rest" },
];
