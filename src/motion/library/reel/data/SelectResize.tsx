import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { primaryFont } from "../../../../lib/fonts";
import { useFittedLinesFontSize } from "../../../text";
import { intentCurves, progress } from "../../../timing";
import type { Cue } from "../../types";
import { cardPresence, cardTimingSchema, centredBox } from "./glass";

/**
 * A value inside a dashed design-tool selection box with eight handles; a pointer grabs the corner and drags the box
 * larger, and the value inside rolls from the old figure to the new one as the box grows (a compact number, "1.2K" to
 * "48K", counts through the drag; other text crossfades over it), with a W×H readout ticking under it. For a
 * before-and-after figure ("from 1.2K to 48K") or a number made to matter. The plan gives the figures' source.
 */
export const selectResizeSchema = z.object({
  label: z.string().max(36).default("Views per post (example)"),
  from: z.string().min(1).max(10).default("1.2K"),
  to: z.string().min(1).max(10).default("48K"),
  /** The box's starting width as a share of its final width. */
  startScale: z.number().min(0.3).max(0.9).default(0.52),
  /** Frames the first value is looked at before the drag. */
  lookFrames: z.number().int().min(4).max(60).default(12),
  /** Frames the drag takes. */
  resizeFrames: z.number().int().min(6).max(40).default(14),
  /** Share of the frame width the final box spans. */
  widthShare: z.number().min(0.3).max(0.7).default(0.6),
  anchorX: z.number().min(0).max(1080).default(540),
  anchorY: z.number().min(0).max(1920).default(1240),
  ...cardTimingSchema,
  /** The selection colour of a design tool. */
  selection: z.string().default("#3C8CFF"),
  text: z.string().default("#F7F7F4"),
  muted: z.string().default("#D9DEE6"),
  tint: z.string().default("rgba(14,16,20,0.46)"),
  /** Paints behind it in previews; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("#5b6a78"),
});
export type SelectResizeProps = z.infer<typeof selectResizeSchema>;
export const selectResizeDefaults = selectResizeSchema.parse({});

export const selectResizeLand = (p: SelectResizeProps) => p.inFrames + p.lookFrames + p.resizeFrames;
export const selectResizeFrames = (p: SelectResizeProps) => selectResizeLand(p) + p.holdFrames + p.exitFrames;

/** Final box size in output px: the value fills it at about 0.8 of the width. */
const finalBox = (p: SelectResizeProps) => {
  const w = p.widthShare * 1080;
  return { w, h: Math.round(w * 0.42) };
};
const LABEL_H = 54;
const CHIP_H = 52;
const GAP = 22;
const totalHeight = (p: SelectResizeProps) => LABEL_H + GAP + finalBox(p).h + GAP + CHIP_H;

const COMPACT: Record<string, number> = { "": 1, K: 1e3, k: 1e3, M: 1e6, B: 1e9 };

/** A compact figure ("1.2K", "$48K", "12%") as its prefix, value and unit suffix; null when it is not one. */
const parseFigure = (text: string) => {
  const match = /^([^\d]*)(\d+(?:\.\d+)?)([kKMB]?)(\D*)$/.exec(text.trim());
  if (!match) return null;
  const [, prefix, number, scale, rest] = match as unknown as [string, string, string, string, string];
  return { prefix, value: Number(number) * COMPACT[scale]!, rest, decimals: number.split(".")[1]?.length ?? 0 };
};

/** A value in the compact style of the figures: K, M or B with one decimal under 10 of the unit. */
const formatCompact = (value: number, prefix: string, rest: string, plainDecimals: number) => {
  const unit = value >= 1e9 ? "B" : value >= 1e6 ? "M" : value >= 1e3 ? "K" : "";
  const shown = value / COMPACT[unit]!;
  const decimals = unit ? (shown < 10 ? 1 : 0) : plainDecimals;
  return `${prefix}${shown.toFixed(decimals).replace(/\.0$/, "")}${unit}${rest}`;
};

/**
 * The figure shown at `t` (0..1) of the drag: exactly `from` at 0 and `to` at 1, counting between them in between when
 * both are numbers with the same prefix and suffix (geometric, so 1.2K to 48K reads evenly); null when they are not.
 */
export const selectResizeFigure = (p: Pick<SelectResizeProps, "from" | "to">, t: number): string | null => {
  const a = parseFigure(p.from);
  const b = parseFigure(p.to);
  if (!a || !b || a.prefix !== b.prefix || a.rest !== b.rest) return null;
  if (t <= 0) return p.from;
  if (t >= 1) return p.to;
  const value = a.value > 0 && b.value > 0 ? a.value * (b.value / a.value) ** t : a.value + (b.value - a.value) * t;
  return formatCompact(value, a.prefix, a.rest, Math.max(a.decimals, b.decimals));
};

export const selectResizeState = (frame: number, p: SelectResizeProps) => {
  const land = selectResizeLand(p);
  const grab = p.inFrames + p.lookFrames;
  const t = progress(frame, grab, p.resizeFrames, intentCurves.brake);
  const fb = finalBox(p);
  const k = p.startScale + (1 - p.startScale) * t;
  // The value follows the drag: a figure counts on the box's own curve; other text crossfades over the drag.
  const figure = selectResizeFigure(p, t);
  const swap = figure === null ? t : t >= 1 ? 1 : 0;
  const draw = progress(frame, 0, p.inFrames, intentCurves.brake);
  const pointer =
    frame < grab - 6
      ? 0
      : progress(frame, grab - 6, 6, intentCurves.brake) * (1 - progress(frame, land + 4, 8, intentCurves.snap));
  return {
    ...cardPresence(frame, p.inFrames, land + p.holdFrames, p.exitFrames),
    boxW: fb.w * k,
    boxH: fb.h * k,
    swap,
    figure,
    draw,
    pointer,
    dims: `${Math.round(fb.w * k)} × ${Math.round(fb.h * k)}`,
  };
};

export const selectResizeCues = (p: SelectResizeProps): Cue[] => [
  { frame: p.inFrames + p.lookFrames, kind: "click", weight: "support", sfx: "click", label: "corner grabbed" },
  { frame: selectResizeLand(p), kind: "land", weight: "hero", sfx: "pop", label: "new size lands" },
];

export const selectResizeBox = (p: SelectResizeProps) =>
  centredBox(p.anchorX, p.anchorY, finalBox(p).w + 40, totalHeight(p) + 20);

const Pointer: React.FC<{ size: number; opacity: number }> = ({ size, opacity }) => (
  <svg width={size} height={size * 1.3} viewBox="0 0 20 26" style={{ opacity, overflow: "visible" }} aria-hidden>
    <path
      d="M1 1 L1 20 L6 15.5 L9.6 23.5 L13 22 L9.5 14.2 L16 14 Z"
      fill="#111317"
      stroke="#FFFFFF"
      strokeWidth={1.6}
      strokeLinejoin="round"
    />
  </svg>
);

export const SelectResize: React.FC<SelectResizeProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const s = selectResizeState(frame, p);
  const fb = finalBox(p);
  // One size for both values at the final box, scaled with the box while it grows: nothing jumps on the swap.
  const fitted = useFittedLinesFontSize({
    // The in-between figures too, so none is wider than the box while it counts.
    lines: [p.from, p.to, ...[0.25, 0.5, 0.75].map((t) => selectResizeFigure(p, t) ?? p.to)],
    withinWidth: fb.w * 0.8 * unit,
    fontFamily: primaryFont,
    fontWeight: 800,
  });
  const labelFit = useFittedLinesFontSize({
    lines: [p.label.toUpperCase()],
    withinWidth: fb.w * unit,
    fontFamily: primaryFont,
    fontWeight: 700,
    letterSpacing: "0.08em",
  });
  if (fitted === null || labelFit === null) return <AbsoluteFill style={{ backgroundColor: p.ground }} />;
  const valueSize = Math.min(fitted, fb.h * 0.78 * unit) * (s.boxW / fb.w);
  const labelSize = Math.min(labelFit, 34 * unit);
  const top = p.anchorY - totalHeight(p) / 2;
  const boxCentreY = top + LABEL_H + GAP + fb.h / 2;
  const bx = (p.anchorX - s.boxW / 2) * unit;
  const by = (boxCentreY - s.boxH / 2) * unit;
  const bw = s.boxW * unit;
  const bh = s.boxH * unit;
  const handle = 18 * unit;
  const line = 3 * unit;
  const perimeter = 2 * (bw + bh);
  const handles = [0, 0.5, 1]
    .flatMap((hx) => [0, 0.5, 1].map((hy) => [hx, hy] as const))
    .filter(([hx, hy]) => hx !== 0.5 || hy !== 0.5);
  const valueStyle: React.CSSProperties = {
    position: "absolute",
    inset: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontFamily: primaryFont,
    fontWeight: 800,
    fontSize: valueSize,
    lineHeight: 1,
    letterSpacing: "-0.02em",
    fontVariantNumeric: "tabular-nums",
    whiteSpace: "pre",
  };
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          opacity: s.opacity,
          transform: `translateY(${s.lift * unit}px)`,
        }}
      >
        <div
          style={{
            position: "absolute",
            left: (p.anchorX - fb.w / 2) * unit,
            width: fb.w * unit,
            top: top * unit,
            height: LABEL_H * unit,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              padding: `${6 * unit}px ${18 * unit}px`,
              borderRadius: 10 * unit,
              background: p.tint,
              backdropFilter: `blur(${14 * unit}px)`,
              WebkitBackdropFilter: `blur(${14 * unit}px)`,
              fontFamily: primaryFont,
              fontWeight: 700,
              fontSize: labelSize,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: p.muted,
              whiteSpace: "nowrap",
            }}
          >
            {p.label}
          </div>
        </div>
        {/* The selected object: a frosted fill so the value reads over a bright picture. */}
        <div
          style={{
            position: "absolute",
            left: bx,
            top: by,
            width: bw,
            height: bh,
            background: p.tint,
            backdropFilter: `blur(${18 * unit}px) saturate(1.3)`,
            WebkitBackdropFilter: `blur(${18 * unit}px) saturate(1.3)`,
            boxShadow: `0 ${20 * unit}px ${56 * unit}px rgba(0,0,0,0.3)`,
            color: p.text,
          }}
        >
          {s.figure !== null ? (
            <div style={valueStyle}>{s.figure}</div>
          ) : (
            <>
              <div style={{ ...valueStyle, opacity: 1 - s.swap, transform: `translateY(${-s.swap * 10 * unit}px)` }}>
                {p.from}
              </div>
              <div style={{ ...valueStyle, opacity: s.swap, transform: `translateY(${(1 - s.swap) * 10 * unit}px)` }}>
                {p.to}
              </div>
            </>
          )}
        </div>
        <svg style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }} width={1} height={1} aria-hidden>
          <rect
            x={bx}
            y={by}
            width={bw}
            height={bh}
            fill="none"
            stroke={p.selection}
            strokeWidth={line}
            strokeDasharray={`${12 * unit} ${8 * unit}`}
            strokeDashoffset={-frame * 1.2 * unit}
            opacity={s.draw}
          />
        </svg>
        {handles.map(([hx, hy], i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              left: bx + hx * bw - handle / 2,
              top: by + hy * bh - handle / 2,
              width: handle,
              height: handle,
              boxSizing: "border-box",
              background: "#FFFFFF",
              border: `${line}px solid ${p.selection}`,
              borderRadius: 3 * unit,
              transform: `scale(${s.draw})`,
            }}
          />
        ))}
        <div
          style={{
            position: "absolute",
            left: bx + bw - 4 * unit,
            top: by + bh - 2 * unit,
          }}
        >
          <Pointer size={36 * unit} opacity={s.pointer} />
        </div>
        <div
          style={{
            position: "absolute",
            left: (p.anchorX - fb.w / 2) * unit,
            width: fb.w * unit,
            top: by + bh + GAP * unit,
            display: "flex",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              height: CHIP_H * unit,
              display: "flex",
              alignItems: "center",
              padding: `0 ${16 * unit}px`,
              borderRadius: 10 * unit,
              background: p.selection,
              fontFamily: primaryFont,
              fontWeight: 700,
              fontSize: 30 * unit,
              fontVariantNumeric: "tabular-nums",
              color: "#FFFFFF",
              opacity: s.draw,
              whiteSpace: "pre",
            }}
          >
            {s.dims}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
