import React from "react";
import { AbsoluteFill, random, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { primaryFont } from "../../../../lib/fonts";
import { useFittedFontSize } from "../../../text";
import { intentCurves, progress } from "../../../timing";
import type { Cue } from "../../types";
import { cardPresence, cardTimingSchema, centredBox } from "./glass";

/**
 * Split-flap digits flip from a start number to an end number. Each digit runs its own seeded schedule (a start lag
 * and an extra lap or two), every flap falling at the hinge, fast first and slow last, and all of them lock on the
 * hit frame. For a countdown, a "from X to Y" or a number that opens a reel. The plan gives the figure's source.
 */
export const countdownFlipSchema = z.object({
  from: z.number().int().min(0).max(999_999).default(365),
  to: z.number().int().min(0).max(999_999).default(30),
  label: z.string().max(40).default("days to launch (example)"),
  /** Frames the flipping runs, from the end of the entrance to the hit. */
  flipFrames: z.number().int().min(10).max(90).default(30),
  /** Seeds each digit's lag and laps; the same seed gives the same schedule. */
  seed: z.string().default("countdown-flip"),
  /**
   * Leading zeros show as blank flaps, as on a departure board, and after the lock those blank flaps fold away so the
   * number re-centres ("30", not "030" or "30" beside an empty flap).
   */
  blankZeros: z.boolean().default(true),
  /** Share of the frame width the row of flaps spans. */
  widthShare: z.number().min(0.3).max(0.74).default(0.62),
  anchorX: z.number().min(0).max(1080).default(540),
  anchorY: z.number().min(0).max(1920).default(1240),
  ...cardTimingSchema,
  /** Frames the locked number holds (after the blank flaps fold away) before the exit. */
  holdFrames: z.number().int().min(20).max(450).default(48),
  flap: z.string().default("#1A1C21"),
  digit: z.string().default("#F4F3EE"),
  accent: z.string().default("#F2C14E"),
  text: z.string().default("#F5F6F2"),
  /** Paints behind the flaps in previews; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("#5b6a78"),
});
export type CountdownFlipProps = z.infer<typeof countdownFlipSchema>;
export const countdownFlipDefaults = countdownFlipSchema.parse({});

export const countdownFlipHit = (p: CountdownFlipProps) => p.inFrames + p.flipFrames;
export const countdownFlipFrames = (p: CountdownFlipProps) => countdownFlipHit(p) + p.holdFrames + p.exitFrames;

export const countdownColumns = (p: CountdownFlipProps) => Math.max(String(p.from).length, String(p.to).length);
const digitsOf = (value: number, columns: number) => String(value).padStart(columns, "0").split("").map(Number);

/** Frames a blank flap takes to fold away after the lock. */
export const FOLD_FRAMES = 8;

/** Frames the last flap takes to fall at the slowest point; the fastest flaps fall within a frame. */
const FLAP_TAIL = 3;

/**
 * Each column's schedule: the digits it passes through (start digit, then one flap at a time, ending on the end digit)
 * and the frame its flipping starts. Pure and seeded.
 */
export const countdownSchedule = (p: CountdownFlipProps) => {
  const columns = countdownColumns(p);
  const a = digitsOf(p.from, columns);
  const b = digitsOf(p.to, columns);
  const dir = p.to <= p.from ? -1 : 1;
  return a.map((start, i) => {
    const r = random(`${p.seed}-d${i}`);
    const base = ((((b[i]! - start) * dir) % 10) + 10) % 10;
    // Lower digits churn more: the last column takes one or two extra laps, the others up to one.
    const fromRight = columns - 1 - i;
    const laps = start === b[i] && p.from === p.to ? 0 : fromRight === 0 ? 1 + Math.floor(r * 2) : Math.floor(r * 2);
    const flips = base + 10 * laps;
    const digits = Array.from({ length: flips + 1 }, (_, k) => (((start + dir * k) % 10) + 10) % 10);
    // A blank flap (-1) before a leading zero of the start and after a leading zero of the end: one flap more.
    const blankFrom = p.blankZeros && i < columns - String(p.from).length;
    const blankTo = p.blankZeros && i < columns - String(p.to).length;
    const sequence = [...(blankFrom ? [-1] : []), ...digits, ...(blankTo ? [-1] : [])];
    const lag = Math.floor(random(`${p.seed}-lag${i}`) * Math.min(6, p.flipFrames / 4));
    return { sequence, startAt: p.inFrames + lag };
  });
};

/** Flap position of each column at `frame`: the digit it shows, the one coming, and the falling flap's phase 0..1. */
export const countdownFlipState = (frame: number, p: CountdownFlipProps) => {
  const hit = countdownFlipHit(p);
  const columns = countdownSchedule(p).map(({ sequence, startAt }) => {
    const flips = sequence.length - 1;
    if (frame >= hit || flips === 0) {
      const d = sequence[flips]!;
      return { current: d, next: d, phase: 0 };
    }
    // Fast first, slow last: the position eases over the column's window and the last flap falls over FLAP_TAIL frames.
    const pos = flips * progress(frame, startAt, hit - startAt, intentCurves.brake);
    const k = Math.min(Math.floor(pos), flips - 1);
    const phase = pos >= flips ? 0 : pos - k;
    const done = pos >= flips;
    return {
      current: done ? sequence[flips]! : sequence[k]!,
      next: done ? sequence[flips]! : sequence[k + 1]!,
      phase: done ? 0 : phase,
    };
  });
  // After the lock, a column that ends blank folds away (width to 0) so the digits re-centre on the anchor.
  const folds = columns.map((c) =>
    c.current < 0 && frame >= hit ? progress(frame, hit, FOLD_FRAMES, intentCurves.brake) : 0,
  );
  const label = progress(frame, hit - 4, 10, intentCurves.brake);
  const thud = frame >= hit ? Math.max(0, 1 - (frame - hit) / 6) : 0;
  return { ...cardPresence(frame, p.inFrames, hit + p.holdFrames, p.exitFrames), columns, folds, label, thud };
};

export const countdownFlipCues = (p: CountdownFlipProps): Cue[] => [
  { frame: p.inFrames, kind: "click", weight: "support", sfx: "tick", label: "flaps start" },
  { frame: countdownFlipHit(p), kind: "hit", weight: "hero", sfx: "impact", label: "flaps lock" },
];

const geometry = (p: CountdownFlipProps) => {
  const columns = countdownColumns(p);
  const rowW = p.widthShare * 1080;
  const gap = rowW * 0.035;
  const tileW = Math.min((rowW - gap * (columns - 1)) / columns, rowW * 0.42);
  const tileH = tileW * 1.42;
  const labelH = 66;
  return {
    columns,
    rowW: tileW * columns + gap * (columns - 1),
    gap,
    tileW,
    tileH,
    labelH,
    height: tileH + 20 + labelH,
  };
};

export const countdownFlipBox = (p: CountdownFlipProps) => {
  const g = geometry(p);
  return centredBox(p.anchorX, p.anchorY, g.rowW + 24, g.height + 24);
};

/** One half of a flap showing the top or bottom of a digit. */
const Half: React.FC<{
  d: number;
  half: "top" | "bottom";
  w: number;
  h: number;
  p: CountdownFlipProps;
  style?: React.CSSProperties;
}> = ({ d, half, w, h, p, style }) => (
  <div
    style={{
      position: "absolute",
      left: 0,
      width: w,
      top: half === "top" ? 0 : h / 2,
      height: h / 2,
      overflow: "hidden",
      background:
        half === "top" ? `linear-gradient(180deg, #2a2d33, ${p.flap})` : `linear-gradient(180deg, ${p.flap}, #15171b)`,
      borderRadius: half === "top" ? `${w * 0.09}px ${w * 0.09}px 0 0` : `0 0 ${w * 0.09}px ${w * 0.09}px`,
      backfaceVisibility: "hidden",
      ...style,
    }}
  >
    <div
      style={{
        position: "absolute",
        left: 0,
        width: w,
        height: h,
        top: half === "top" ? 0 : -h / 2,
        lineHeight: `${h}px`,
        textAlign: "center",
        fontFamily: primaryFont,
        fontWeight: 800,
        fontSize: h * 0.74,
        fontVariantNumeric: "tabular-nums",
        color: p.digit,
      }}
    >
      {d < 0 ? "" : d}
    </div>
  </div>
);

export const CountdownFlip: React.FC<CountdownFlipProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const s = countdownFlipState(frame, p);
  const g = geometry(p);
  const w = g.tileW * unit;
  const h = g.tileH * unit;
  const left = (p.anchorX - g.rowW / 2) * unit;
  const top = (p.anchorY - g.height / 2) * unit;
  const labelFit = useFittedFontSize({
    text: p.label.toUpperCase(),
    withinWidth: (g.rowW - 60) * unit,
    fontFamily: primaryFont,
    fontWeight: 700,
    letterSpacing: "0.06em",
  });
  const labelSize = Math.min(labelFit ?? 0, 36 * unit);
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      <div
        style={{
          position: "absolute",
          left,
          top,
          width: g.rowW * unit,
          height: g.height * unit,
          opacity: s.opacity,
          transform: `translateY(${(s.lift + s.thud * 5) * unit}px) scale(${s.scale})`,
        }}
      >
        {labelFit === null ? null : (
          <div style={{ display: "flex", justifyContent: "center", width: "100%" }}>
            {s.columns.map((c, i) => {
              const falling = c.phase > 0;
              const firstHalf = c.phase < 0.5;
              const angle = firstHalf ? -180 * c.phase : 180 * (1 - c.phase);
              const keep = 1 - (s.folds[i] ?? 0);
              // The gap before a column closes when either side of it folds.
              const gapBefore = i === 0 ? 0 : g.gap * Math.min(keep, 1 - (s.folds[i - 1] ?? 0));
              if (keep <= 0) return null;
              return (
                <div
                  key={i}
                  style={{
                    width: w * keep,
                    height: h,
                    marginLeft: gapBefore * unit,
                    flexShrink: 0,
                    opacity: keep,
                  }}
                >
                  <div
                    style={{
                      position: "relative",
                      width: w,
                      height: h,
                      perspective: h * 4,
                      borderRadius: w * 0.09,
                      boxShadow: `0 ${16 * unit}px ${40 * unit}px rgba(0,0,0,0.38)`,
                      transform: keep < 1 ? `scaleX(${keep})` : undefined,
                      transformOrigin: "0 50%",
                    }}
                  >
                    {/* Behind: the coming digit's top, the current digit's bottom. */}
                    <Half d={falling ? c.next : c.current} half="top" w={w} h={h} p={p} />
                    <Half d={c.current} half="bottom" w={w} h={h} p={p} />
                    {falling ? (
                      firstHalf ? (
                        <Half
                          d={c.current}
                          half="top"
                          w={w}
                          h={h}
                          p={p}
                          style={{
                            transformOrigin: "50% 100%",
                            transform: `rotateX(${angle}deg)`,
                            filter: `brightness(${1 - c.phase * 0.6})`,
                          }}
                        />
                      ) : (
                        <Half
                          d={c.next}
                          half="bottom"
                          w={w}
                          h={h}
                          p={p}
                          style={{
                            transformOrigin: "50% 0%",
                            transform: `rotateX(${angle}deg)`,
                            filter: `brightness(${0.7 + (c.phase - 0.5) * 0.6})`,
                          }}
                        />
                      )
                    ) : null}
                    {/* The hinge line. */}
                    <div
                      style={{
                        position: "absolute",
                        left: 0,
                        right: 0,
                        top: h / 2 - 1.5 * unit,
                        height: 3 * unit,
                        background: "rgba(0,0,0,0.65)",
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <div
          style={{
            marginTop: 20 * unit,
            height: g.labelH * unit,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              padding: `${10 * unit}px ${26 * unit}px`,
              borderRadius: 999,
              background: "rgba(14,16,20,0.62)",
              backdropFilter: `blur(${16 * unit}px)`,
              WebkitBackdropFilter: `blur(${16 * unit}px)`,
              fontFamily: primaryFont,
              fontWeight: 700,
              fontSize: labelSize,
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              color: p.text,
              whiteSpace: "nowrap",
              opacity: 0.35 + 0.65 * s.label,
              boxShadow: `inset 0 0 0 ${2 * unit}px ${p.accent}`,
            }}
          >
            {p.label}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
