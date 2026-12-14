import React, { useId } from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { noise2D } from "@remotion/noise";
import { z } from "zod";
import { mixHex } from "../../../text-modes";
import { splitGraphemes } from "../../../text-split";
import type { Cue } from "../../types";
import { FACE_NAMES, faceRun, faceStyle } from "../faces";
import { useSharedFit } from "../fit";
import { Stage, useSafeArea } from "../Stage";
import {
  CONDENSE_ORDERS,
  condenseCues,
  condenseFrames,
  condenseSlots,
  glyphHaze,
  plumeAt,
  type CondenseTiming,
} from "./condense-plan";

export const condenseSchema = z.object({
  /** One string per line. */
  lines: z.array(z.string()).min(1),
  /** Used instead of `lines` in vertical format when non-empty. */
  verticalLines: z.array(z.string()),
  face: z.enum(FACE_NAMES),
  /** Ink of the settled word. */
  color: z.string(),
  /** Tint of the haze the glyphs condense from (6-digit hex). */
  hazeColor: z.string(),
  /** CSS colour, or "transparent" to lay the block over footage. */
  ground: z.string(),
  order: z.enum(CONDENSE_ORDERS),
  /** Seed of the `seeded` order and of every glyph's turbulence. */
  seed: z.string(),
  startFrame: z.number().int().nonnegative(),
  /** Frames between neighbouring glyphs (slots). */
  stagger: z.number().min(0).max(12),
  /** Frames one glyph takes from haze to ink. */
  glyphFrames: z.number().int().min(4).max(60),
  /** Frames the plume over the finished word takes to fade. */
  plumeFrames: z.number().int().min(0).max(40),
  /** Frames the still, readable end state holds (before the exit, if any). */
  holdFrames: z.number().int().min(20),
  exit: z.enum(["none", "evaporate"]),
  /** Warp of the haze, 0 to 2. */
  turbulence: z.number().min(0).max(2),
  /** Blur and spread of the haze, 0 to 2. */
  softness: z.number().min(0).max(2),
  /** Share of the safe width the longest line may take. */
  width: z.number().min(0.3).max(1),
  grain: z.number().min(0).max(0.2),
});

export type CondenseProps = z.infer<typeof condenseSchema>;

const LINE_HEIGHT = 1.02;

const timingOf = (p: CondenseProps): CondenseTiming => ({
  startFrame: p.startFrame,
  stagger: p.stagger,
  glyphFrames: p.glyphFrames,
  plumeFrames: p.plumeFrames,
  holdFrames: p.holdFrames,
  exit: p.exit,
});

const setText = (face: CondenseProps["face"], text: string) =>
  faceStyle(face).textTransform === "uppercase" ? text.toUpperCase() : text;

/** Slot count for any rows; the longest of the two layouts decides the duration so both formats fit it. */
const planOf = (p: CondenseProps, rows: readonly string[]) => {
  const glyphs = rows.map((row) => splitGraphemes(setText(p.face, row)));
  const slots = condenseSlots(glyphs, p.order, p.seed);
  const slotCount = Math.max(0, ...slots.flat()) + 1;
  return { glyphs, slots, slotCount };
};

const framesFor = (p: CondenseProps) => {
  const counts = [p.lines, p.verticalLines.length > 0 ? p.verticalLines : p.lines].map((r) => planOf(p, r).slotCount);
  return condenseFrames(Math.max(...counts), timingOf(p));
};

export const condenseDuration = (p: CondenseProps): number => framesFor(p).end;
export const condenseCuesOf = (p: CondenseProps): Cue[] => condenseCues(framesFor(p), timingOf(p));

/**
 * A headline condenses out of a drifting coloured haze, glyph by glyph: each starts as a soft, wide, warped smear below
 * its place and settles into crisp ink with no overshoot; a faint plume rises off the finished word and thins away.
 */
export const Condense: React.FC<CondenseProps> = (props) => {
  const frame = useCurrentFrame();
  const safe = useSafeArea();
  const uid = useId().replace(/[^A-Za-z0-9_-]/g, "");
  const set = faceStyle(props.face);
  const rows = safe.vertical && props.verticalLines.length > 0 ? props.verticalLines : props.lines;
  const cap = (safe.height * (safe.vertical ? 0.4 : 0.62)) / (rows.length * LINE_HEIGHT);
  const size = useSharedFit(
    rows.map((row) => faceRun(props.face, row)),
    safe.width * props.width,
    cap,
  );
  if (size === null)
    return (
      <Stage background={props.ground} grain={props.grain}>
        {null}
      </Stage>
    );

  const timing = timingOf(props);
  const { glyphs, slots } = planOf(props, rows);
  const frames = framesFor(props);
  const states = slots.map((row) => row.map((slot) => (slot < 0 ? null : glyphHaze(frame, slot, timing, frames))));
  const live = states.flat().filter((s) => s !== null);
  const settled = live.filter((s) => s!.haze === 0 && s!.opacity === 1).length / Math.max(live.length, 1);
  const unsettled = live.reduce((sum, s) => sum + s!.haze * Math.min(1, s!.opacity * 3), 0) / Math.max(live.length, 1);
  const plume =
    props.exit === "evaporate" && frame >= frames.exitAt
      ? { strength: 0, rise: 0 }
      : plumeAt(frame, settled, timing, frames);
  const hazeTint = /^#[0-9a-f]{6}$/i.test(props.hazeColor) ? props.hazeColor : "#C8BEDF";
  const ink = /^#[0-9a-f]{6}$/i.test(props.color) ? props.color : "#F4F1FA";

  // Turbulence cells about a third of the type size; the field rises through each glyph as it condenses.
  const baseFrequency = 2.6 / size;
  const region = { x: -1.4 * size, y: -1.6 * size, w: 4 * size, h: 4.2 * size };

  const filters: React.ReactNode[] = [];
  let index = 0;
  const textStyle: React.CSSProperties = {
    fontFamily: set.fontFamily,
    fontWeight: set.fontWeight,
    letterSpacing: set.letterSpacing,
    fontVariationSettings: set.fontVariationSettings,
    fontSize: size,
    lineHeight: LINE_HEIGHT,
    whiteSpace: "pre",
  };

  const renderRow = (row: readonly string[], r: number) => (
    <div key={r} style={{ display: "flex", justifyContent: "center" }}>
      {row.map((glyph, c) => {
        const state = states[r]![c];
        if (state === null || state === undefined)
          return (
            <span key={c} style={{ display: "inline-block" }}>
              {glyph}
            </span>
          );
        const i = index++;
        const h = state.haze;
        let filter: string | undefined;
        if (h > 0.002 && state.opacity > 0) {
          const id = `${uid}-cg-${i}`;
          const drift = 1 + 0.16 * Math.sin(frame * 0.09 + i * 1.7);
          const t = Math.max(0, frame - props.startFrame);
          const warp = props.turbulence * size * 0.75 * h ** 1.1;
          const blurX = props.softness * size * 0.17 * h ** 1.3;
          const blurY = props.softness * size * 0.1 * h ** 1.3;
          filters.push(
            <filter
              key={id}
              id={id}
              filterUnits="userSpaceOnUse"
              primitiveUnits="userSpaceOnUse"
              x={region.x}
              y={region.y}
              width={region.w}
              height={region.h}
              colorInterpolationFilters="sRGB"
            >
              <feTurbulence
                type="fractalNoise"
                baseFrequency={`${(baseFrequency * drift * 0.8).toFixed(5)} ${(baseFrequency * drift * 1.25).toFixed(5)}`}
                numOctaves={2}
                seed={Math.floor((noise2D(`${props.seed}-s`, i, 0) + 1) * 500)}
                result="noise"
              />
              <feOffset in="noise" dx={0} dy={-t * size * 0.012} result="rising" />
              <feDisplacementMap
                in="SourceGraphic"
                in2="rising"
                scale={warp}
                xChannelSelector="R"
                yChannelSelector="G"
                result="warped"
              />
              <feGaussianBlur in="warped" stdDeviation={`${blurX.toFixed(2)} ${blurY.toFixed(2)}`} />
            </filter>,
          );
          filter = `url(#${id})`;
        }
        const sway = h * size * 0.05 * noise2D(`${props.seed}-x`, i * 0.37, frame * 0.04);
        return (
          <span
            key={c}
            style={{
              display: "inline-block",
              color: mixHex(hazeTint, ink, state.ink ** 1.6),
              opacity: state.opacity,
              transformOrigin: "50% 65%",
              transform:
                h > 0
                  ? `translate(${sway.toFixed(2)}px, ${state.rise.toFixed(4)}em) scale(${(1 + 0.42 * h).toFixed(4)}, ${(1 + 0.12 * h).toFixed(4)})`
                  : undefined,
              filter,
              textShadow:
                h > 0.002
                  ? `0 0 ${(0.25 * size).toFixed(1)}px ${hazeTint}${Math.round(Math.min(1, h * 1.4) * 150)
                      .toString(16)
                      .padStart(2, "0")}`
                  : undefined,
            }}
          >
            {glyph}
          </span>
        );
      })}
    </div>
  );

  const block = glyphs.map(renderRow);

  // Ambient vapour: a few broad, faint clouds of the haze tint drifting upward while glyphs are still unsettled.
  const ambient = Math.min(1, unsettled * 2.2) * Math.min(1, Math.max(0, frame - props.startFrame + 4) / 8);
  const clouds = [0, 1, 2, 3].map((k) => {
    const x = 50 + 26 * noise2D(`${props.seed}-cx`, k * 1.3, frame * 0.012) + (k - 1.5) * 9;
    const y = 52 + 10 * noise2D(`${props.seed}-cy`, k * 1.9, frame * 0.012) - frame * 0.06;
    return `radial-gradient(ellipse ${safe.vertical ? "46% 16%" : "30% 26%"} at ${x.toFixed(2)}% ${y.toFixed(2)}%, ${hazeTint}${Math.round(
      ambient * (k % 2 ? 40 : 52),
    )
      .toString(16)
      .padStart(2, "0")} 0%, ${hazeTint}00 100%)`;
  });

  const plumeId = `${uid}-plume`;
  return (
    <Stage background={props.ground} grain={props.grain}>
      {ambient > 0.01 ? <AbsoluteFill style={{ backgroundImage: clouds.join(", ") }} /> : null}
      <svg width={0} height={0} style={{ position: "absolute" }} aria-hidden>
        <defs>
          {filters}
          {plume.strength > 0.005 ? (
            <filter
              id={plumeId}
              filterUnits="userSpaceOnUse"
              primitiveUnits="userSpaceOnUse"
              x={-size * 2}
              y={-size * 2}
              width={safe.width + size * 6}
              height={size * (rows.length + 4)}
              colorInterpolationFilters="sRGB"
            >
              <feTurbulence
                type="fractalNoise"
                baseFrequency={`${(baseFrequency * 0.7).toFixed(5)} ${(baseFrequency * 1.4).toFixed(5)}`}
                numOctaves={2}
                seed={7}
                result="noise"
              />
              <feOffset in="noise" dy={-frame * size * 0.02} result="rising" />
              <feDisplacementMap
                in="SourceGraphic"
                in2="rising"
                scale={size * 0.6}
                xChannelSelector="R"
                yChannelSelector="G"
              />
              <feGaussianBlur stdDeviation={`${(size * 0.08).toFixed(2)} ${(size * 0.12).toFixed(2)}`} />
            </filter>
          ) : null}
        </defs>
      </svg>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ position: "relative", ...textStyle }}>
          {plume.strength > 0.005 ? (
            <div
              aria-hidden
              style={{
                position: "absolute",
                inset: 0,
                color: hazeTint,
                opacity: 0.34 * plume.strength,
                transform: `translateY(${(-0.08 - 0.42 * plume.rise).toFixed(4)}em) scale(1.04, 1.1)`,
                filter: `url(#${plumeId})`,
              }}
            >
              {glyphs.map((row, r) => (
                <div key={r} style={{ display: "flex", justifyContent: "center" }}>
                  {row.join("")}
                </div>
              ))}
            </div>
          ) : null}
          <div style={{ position: "relative" }}>{block}</div>
        </div>
      </AbsoluteFill>
    </Stage>
  );
};

export const condenseDefaults: CondenseProps = {
  lines: ["Out of thin air."],
  verticalLines: ["Out of", "thin air."],
  face: "serif",
  color: "#F4F1FA",
  hazeColor: "#C8BEDF",
  ground: "#0E0D13",
  order: "left",
  seed: "condense",
  startFrame: 6,
  stagger: 3,
  glyphFrames: 16,
  plumeFrames: 12,
  holdFrames: 30,
  exit: "none",
  turbulence: 1,
  softness: 1,
  width: 0.86,
  grain: 0.04,
};
