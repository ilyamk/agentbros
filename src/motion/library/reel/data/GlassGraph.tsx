import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { primaryFont } from "../../../../lib/fonts";
import { useFittedLinesFontSize } from "../../../text";
import { intentCurves, progress } from "../../../timing";
import { smoothPath } from "../../data/kit";
import type { Cue } from "../../types";
import { GlassCard, cardColourSchema, cardPresence, cardTimingSchema, centredBox } from "./glass";

/**
 * A solid dark card whose line or bar chart draws on, its last point pulsing once it lands, under a title and
 * the headline value; `variant: "bento"` instead lays two or three small stat tiles in a grid that pop in one after
 * another. For a number or a comparison beside the speaker; the plan gives every figure's source.
 */
const tileSchema = z.object({
  label: z.string().max(24),
  value: z.string().max(8),
  delta: z.string().max(10).default(""),
});

export const glassGraphSchema = z.object({
  variant: z.enum(["chart", "bento"]).default("chart"),
  kind: z.enum(["line", "bars"]).default("line"),
  title: z.string().max(32).default("Weekly signups (example)"),
  value: z.string().max(10).default("2,480"),
  delta: z.string().max(10).default("+38%"),
  /** The series, oldest first; the last point is the one that pulses. */
  values: z.array(z.number()).min(2).max(24).default([12, 18, 15, 24, 22, 31, 36, 48]),
  tiles: z
    .array(tileSchema)
    .min(2)
    .max(3)
    .default([
      { label: "Retention", value: "64%", delta: "+9 pts" },
      { label: "Avg watch", value: "41s", delta: "+12s" },
      { label: "Shares", value: "3.1K", delta: "+52%" },
    ]),
  /** Frames the chart draws, after the card's entrance. */
  drawFrames: z.number().int().min(8).max(60).default(22),
  widthShare: z.number().min(0.5).max(0.74).default(0.68),
  anchorX: z.number().min(0).max(1080).default(540),
  anchorY: z.number().min(0).max(1920).default(1230),
  ...cardTimingSchema,
  holdFrames: z.number().int().min(20).max(450).default(36),
  ...cardColourSchema,
});
export type GlassGraphProps = z.infer<typeof glassGraphSchema>;
export const glassGraphDefaults = glassGraphSchema.parse({});

/** Frames between bento tiles. */
export const BENTO_STAGGER = 5;
const PULSE_PERIOD = 26;

export const glassGraphLand = (p: GlassGraphProps) =>
  p.variant === "bento" ? (p.tiles.length - 1) * BENTO_STAGGER + p.inFrames : p.inFrames + p.drawFrames;
export const glassGraphFrames = (p: GlassGraphProps) => glassGraphLand(p) + p.holdFrames + p.exitFrames;

const HEADER_H = 126;
/** The frame the chart starts drawing: right behind the card's first frames, so the line is already moving as it rises. */
export const DRAW_START = 2;
const CHART_H = 250;
const PAD = 34;
const TILE_TOP_H = 176;
const TILE_H = 190;
const TILE_GAP = 16;

const cardSize = (p: GlassGraphProps) => {
  const w = p.widthShare * 1080;
  if (p.variant === "bento") return { w, h: p.tiles.length === 3 ? TILE_TOP_H + TILE_GAP + TILE_H : TILE_H };
  return { w, h: PAD + HEADER_H + 18 + CHART_H + PAD };
};

export const glassGraphBox = (p: GlassGraphProps) => {
  const c = cardSize(p);
  return centredBox(p.anchorX, p.anchorY, c.w, c.h);
};

export const glassGraphState = (frame: number, p: GlassGraphProps) => {
  const land = glassGraphLand(p);
  const exitAt = land + p.holdFrames;
  const card = cardPresence(frame, p.inFrames, exitAt, p.exitFrames);
  // Fast first (brake), so the line leaves its first point at once and slows into the last one on the land.
  const span = land - DRAW_START;
  const draw = progress(frame, DRAW_START, span, intentCurves.brake);
  const bars = p.values.map((_, i) => {
    const n = p.values.length;
    const start = DRAW_START + ((span - 10) * i) / Math.max(1, n - 1);
    return progress(frame, start, 10, intentCurves.settle);
  });
  const tiles = p.tiles.map((_, i) =>
    cardPresence(frame - i * BENTO_STAGGER, p.inFrames, exitAt - i * BENTO_STAGGER, p.exitFrames),
  );
  // The landed point breathes: a ring grows and fades on a fixed period; the numbers never move.
  const pulse = frame >= land ? ((frame - land) % PULSE_PERIOD) / PULSE_PERIOD : -1;
  // The headline value counts up with the draw and lands exactly on the land frame.
  const count = frame >= land ? 1 : draw;
  return { ...card, draw, bars, tiles, pulse, count };
};

export const glassGraphCues = (p: GlassGraphProps): Cue[] =>
  p.variant === "bento"
    ? [
        ...p.tiles.slice(0, -1).map((_, i) => ({
          frame: i * BENTO_STAGGER + 2,
          kind: "reveal" as const,
          weight: "support" as const,
          sfx: "pop" as const,
          label: `tile ${i + 1}`,
        })),
        { frame: glassGraphLand(p), kind: "land", weight: "hero", sfx: "pop", label: "last tile lands" },
      ]
    : [
        { frame: DRAW_START, kind: "reveal", weight: "support", sfx: "whoosh", label: "chart starts drawing" },
        { frame: glassGraphLand(p), kind: "land", weight: "hero", sfx: "pop", label: "last point lands" },
      ];

const Chart: React.FC<{
  p: GlassGraphProps;
  s: ReturnType<typeof glassGraphState>;
  w: number;
  h: number;
  unit: number;
}> = ({ p, s, w, h, unit }) => {
  const id = React.useId().replaceAll(":", "");
  const lo = Math.min(0, ...p.values);
  const hi = Math.max(...p.values);
  const n = p.values.length;
  const inset = 14 * unit;
  const y = (v: number) => inset + (h - inset * 2) * (1 - (v - lo) / (hi - lo || 1));
  const grid = [0.25, 0.5, 0.75].map((g) => inset + (h - inset * 2) * g);
  let last: { x: number; y: number };
  let body: React.ReactNode;
  if (p.kind === "bars") {
    const slot = (w - inset) / n;
    const bw = slot * 0.62;
    body = p.values.map((v, i) => {
      const full = y(lo) - y(v);
      const bh = full * s.bars[i]!;
      const isLast = i === n - 1;
      return (
        <rect
          key={i}
          x={inset / 2 + i * slot + (slot - bw) / 2}
          y={y(lo) - bh}
          width={bw}
          height={bh}
          rx={Math.min(8 * unit, bw / 3)}
          fill={isLast ? p.accent : p.text}
          fillOpacity={isLast ? 1 : 0.32}
        />
      );
    });
    last = { x: inset / 2 + (n - 1) * slot + slot / 2, y: y(p.values[n - 1]!) };
  } else {
    const pts = p.values.map((v, i) => ({ x: inset + ((w - inset * 2) * i) / (n - 1), y: y(v) }));
    const d = smoothPath(pts);
    const head = s.draw * (n - 1);
    const i0 = Math.min(Math.floor(head), n - 2);
    const f = head - i0;
    const hp = { x: pts[i0]!.x + (pts[i0 + 1]!.x - pts[i0]!.x) * f, y: pts[i0]!.y + (pts[i0 + 1]!.y - pts[i0]!.y) * f };
    body = (
      <>
        <defs>
          <linearGradient id={`${id}-fill`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={p.accent} stopOpacity={0.34} />
            <stop offset="100%" stopColor={p.accent} stopOpacity={0} />
          </linearGradient>
          <clipPath id={`${id}-clip`}>
            <rect x={0} y={-20 * unit} width={hp.x + 2 * unit} height={h + 40 * unit} />
          </clipPath>
        </defs>
        <g clipPath={`url(#${id}-clip)`}>
          <path d={`${d} L ${pts[n - 1]!.x} ${y(lo)} L ${pts[0]!.x} ${y(lo)} Z`} fill={`url(#${id}-fill)`} />
          <path
            d={d}
            fill="none"
            stroke={p.accent}
            strokeWidth={6 * unit}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
        {s.draw > 0 && s.draw < 1 ? <circle cx={hp.x} cy={hp.y} r={9 * unit} fill={p.text} /> : null}
      </>
    );
    last = pts[n - 1]!;
  }
  return (
    <svg width={w} height={h} style={{ overflow: "visible", display: "block" }} aria-hidden>
      {grid.map((gy, i) => (
        <line
          key={i}
          x1={0}
          x2={w}
          y1={gy}
          y2={gy}
          stroke={p.text}
          strokeOpacity={0.1}
          strokeWidth={2 * unit}
          strokeDasharray={`${6 * unit} ${8 * unit}`}
        />
      ))}
      {body}
      {s.pulse >= 0 ? (
        <>
          <circle
            cx={last.x}
            cy={last.y}
            r={(12 + 30 * s.pulse) * unit}
            fill="none"
            stroke={p.accent}
            strokeWidth={4 * unit}
            strokeOpacity={0.85 * (1 - s.pulse)}
          />
          <circle cx={last.x} cy={last.y} r={12 * unit} fill={p.accent} stroke="#0E1014" strokeWidth={4 * unit} />
        </>
      ) : null}
    </svg>
  );
};

/**
 * A figure string ("2,480", "$1.2K", "64%") at `t` of its count from zero, keeping its prefix, suffix, decimals and
 * thousands separator; a string without a number is returned as is.
 */
export const countedValue = (value: string, t: number): string => {
  const match = /^([^\d]*)(\d[\d,]*(?:\.\d+)?)(.*)$/.exec(value);
  if (!match) return value;
  const [, prefix, number, suffix] = match as unknown as [string, string, string, string];
  const decimals = number.includes(".") ? number.split(".")[1]!.length : 0;
  const grouped = number.includes(",");
  const target = Number(number.replaceAll(",", ""));
  if (!Number.isFinite(target)) return value;
  const k = Math.min(1, Math.max(0, t));
  const shown = k >= 1 ? target : Math.floor(target * k * 10 ** decimals) / 10 ** decimals;
  const [whole, fraction] = shown.toFixed(decimals).split(".") as [string, string | undefined];
  const body = grouped ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") : whole;
  return `${prefix}${body}${fraction !== undefined ? `.${fraction}` : ""}${suffix}`;
};

const Chip: React.FC<{ text: string; colour: string; size: number; unit: number }> = ({ text, colour, size, unit }) => (
  <div
    style={{
      padding: `${6 * unit}px ${16 * unit}px`,
      borderRadius: 999,
      background: colour,
      color: "#0E1014",
      fontFamily: primaryFont,
      fontWeight: 800,
      fontSize: size,
      fontVariantNumeric: "tabular-nums",
      whiteSpace: "nowrap",
    }}
  >
    {text}
  </div>
);

export const GlassGraph: React.FC<GlassGraphProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const s = glassGraphState(frame, p);
  const c = cardSize(p);
  const tileW = (c.w - TILE_GAP) / 2;
  const titleFit = useFittedLinesFontSize({
    lines: p.variant === "bento" ? p.tiles.map((t) => t.label.toUpperCase()) : [p.title],
    withinWidth: (p.variant === "bento" ? (tileW - 56) * 0.58 : c.w * 0.66) * unit,
    fontFamily: primaryFont,
    fontWeight: 700,
    letterSpacing: p.variant === "bento" ? "0.06em" : undefined,
  });
  const valueFit = useFittedLinesFontSize({
    lines: p.variant === "bento" ? p.tiles.map((t) => t.value) : [p.value],
    withinWidth: (p.variant === "bento" ? tileW - 60 : c.w * 0.5) * unit,
    fontFamily: primaryFont,
    fontWeight: 800,
  });
  if (titleFit === null || valueFit === null) return <AbsoluteFill style={{ backgroundColor: p.ground }} />;
  if (p.variant === "bento") {
    const labelSize = Math.min(titleFit, 26 * unit);
    const valueSize = Math.min(valueFit, 76 * unit);
    const top = p.anchorY - c.h / 2;
    const cells =
      p.tiles.length === 3
        ? [
            { x: p.anchorX - c.w / 2, y: top, w: c.w, h: TILE_TOP_H },
            { x: p.anchorX - c.w / 2, y: top + TILE_TOP_H + TILE_GAP, w: tileW, h: TILE_H },
            { x: p.anchorX - c.w / 2 + tileW + TILE_GAP, y: top + TILE_TOP_H + TILE_GAP, w: tileW, h: TILE_H },
          ]
        : [
            { x: p.anchorX - c.w / 2, y: top, w: tileW, h: TILE_H },
            { x: p.anchorX - c.w / 2 + tileW + TILE_GAP, y: top, w: tileW, h: TILE_H },
          ];
    return (
      <AbsoluteFill style={{ backgroundColor: p.ground }}>
        {p.tiles.map((tile, i) => {
          const cell = cells[i]!;
          return (
            <GlassCard
              key={i}
              centreX={cell.x + cell.w / 2}
              centreY={cell.y + cell.h / 2}
              width={cell.w}
              height={cell.h}
              unit={unit}
              tint={p.tint}
              presence={s.tiles[i]!}
              radius={28}
              padding={28}
            >
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  height: "100%",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 * unit }}>
                  <div
                    style={{
                      fontFamily: primaryFont,
                      fontWeight: 700,
                      fontSize: labelSize,
                      letterSpacing: "0.06em",
                      textTransform: "uppercase",
                      color: p.muted,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {tile.label}
                  </div>
                  {tile.delta ? <Chip text={tile.delta} colour={p.accent} size={26 * unit} unit={unit} /> : null}
                </div>
                <div
                  style={{
                    fontFamily: primaryFont,
                    fontWeight: 800,
                    fontSize: valueSize,
                    lineHeight: 1,
                    letterSpacing: "-0.02em",
                    fontVariantNumeric: "tabular-nums",
                    color: p.text,
                    whiteSpace: "pre",
                  }}
                >
                  {tile.value}
                </div>
              </div>
            </GlassCard>
          );
        })}
      </AbsoluteFill>
    );
  }
  const titleSize = Math.min(titleFit, 40 * unit);
  const valueSize = Math.min(valueFit, 72 * unit);
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      <GlassCard
        centreX={p.anchorX}
        centreY={p.anchorY}
        width={c.w}
        height={c.h}
        unit={unit}
        tint={p.tint}
        presence={s}
        padding={PAD}
      >
        <div
          style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", height: HEADER_H * unit }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 6 * unit }}>
            <div
              style={{
                fontFamily: primaryFont,
                fontWeight: 600,
                fontSize: titleSize,
                color: p.muted,
                whiteSpace: "nowrap",
              }}
            >
              {p.title}
            </div>
            <div
              style={{
                fontFamily: primaryFont,
                fontWeight: 800,
                fontSize: valueSize,
                lineHeight: 1,
                letterSpacing: "-0.02em",
                fontVariantNumeric: "tabular-nums",
                color: p.text,
                whiteSpace: "pre",
              }}
            >
              {countedValue(p.value, s.count)}
            </div>
          </div>
          {p.delta ? (
            <div style={{ marginBottom: 6 * unit }}>
              <Chip text={p.delta} colour={p.accent} size={0.04 * 1080 * unit} unit={unit} />
            </div>
          ) : null}
        </div>
        <div style={{ marginTop: 18 * unit }}>
          <Chart p={p} s={s} w={(c.w - PAD * 2) * unit} h={CHART_H * unit} unit={unit} />
        </div>
      </GlassCard>
    </AbsoluteFill>
  );
};
