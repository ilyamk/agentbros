import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { primaryFont } from "../../../../lib/fonts";
import { odometerReels } from "../../../kinetic-math";
import { useFittedFontSize } from "../../../text";
import { intentCurves, progress } from "../../../timing";
import type { Cue } from "../../types";
import { GlassCard, cardColourSchema, cardPresence, cardTimingSchema, centredBox } from "./glass";

/**
 * One big number rolls up on odometer reels inside a dark glass card, a label under it and an optional delta chip
 * (+38%) that pops once the reels land. The number then holds still. Every figure needs a plan `source`; the
 * defaults are plainly illustrative.
 */
export const statOdometerSchema = z.object({
  value: z.number().min(0).max(999_999_999).default(12_400),
  decimals: z.number().int().min(0).max(3).default(0),
  prefix: z.string().max(3).default(""),
  suffix: z.string().max(4).default(""),
  /** Character between groups of three digits ("," in English, a thin space in Russian, "" for none). */
  separator: z.string().max(1).default(","),
  label: z.string().max(48).default("new followers in 30 days (example)"),
  /** Chip after the landing; empty hides it. */
  delta: z.string().max(10).default("+38%"),
  deltaTone: z.enum(["up", "down", "neutral"]).default("up"),
  /** Frames the reels roll, after the card's entrance. */
  countFrames: z.number().int().min(10).max(90).default(34),
  /** Share of the frame width the card spans. */
  widthShare: z.number().min(0.4).max(0.74).default(0.66),
  anchorX: z.number().min(0).max(1080).default(540),
  anchorY: z.number().min(0).max(1920).default(1250),
  ...cardTimingSchema,
  /** Frames the landed number holds before the exit; the chip settles in the first 11. */
  holdFrames: z.number().int().min(32).max(450).default(36),
  ...cardColourSchema,
});
export type StatOdometerProps = z.infer<typeof statOdometerSchema>;
export const statOdometerDefaults = statOdometerSchema.parse({});

/** Frame the reels land on: the hero frame. */
export const statOdometerLand = (p: StatOdometerProps) => p.inFrames + p.countFrames;
export const statOdometerFrames = (p: StatOdometerProps) => statOdometerLand(p) + p.holdFrames + p.exitFrames;

/** Slow tail so the last digits lock readably. */
const countCurve = (t: number) => 1 - (1 - t) ** 4;
const CHIP_FRAMES = 10;

export const statOdometerState = (frame: number, p: StatOdometerProps) => {
  const land = statOdometerLand(p);
  const t = progress(frame, p.inFrames - 2, p.countFrames + 2, countCurve);
  const tNext = progress(frame + 1, p.inFrames - 2, p.countFrames + 2, countCurve);
  const scale = 10 ** p.decimals;
  // Whole steps of the last digit, so the landed value is exact.
  const shown = frame >= land ? p.value : Math.round(p.value * t * scale) / scale;
  const next = frame + 1 >= land ? p.value : p.value * tNext;
  const chip = p.delta ? progress(frame, land + 1, CHIP_FRAMES, intentCurves.punch) : 0;
  return {
    ...cardPresence(frame, p.inFrames, land + p.holdFrames, p.exitFrames),
    value: p.value * t,
    shown,
    speed: Math.min(Math.abs(next - p.value * t) * scale, 1.5),
    chip,
  };
};

export const statOdometerCues = (p: StatOdometerProps): Cue[] => [
  { frame: 0, kind: "reveal", weight: "support", sfx: "whoosh", label: "card rises" },
  { frame: statOdometerLand(p), kind: "land", weight: "hero", sfx: "impact", label: "number lands" },
  ...(p.delta
    ? [
        {
          frame: statOdometerLand(p) + 3,
          kind: "reveal" as const,
          weight: "support" as const,
          sfx: "pop" as const,
          label: "delta chip",
        },
      ]
    : []),
];

/** Opacity of a leading reel the value has not reached yet (a ghost zero). */
const GHOST = 0.18;

const integerColumns = (p: StatOdometerProps) => String(Math.floor(p.value)).length;
/** Card height in output px: number line, label, chip row, padding. */
const cardHeight = (p: StatOdometerProps) => {
  const w = p.widthShare * 1080;
  return Math.round(w * 0.25 + 60 + 64 + (p.delta ? 88 : 0) + 24);
};

export const statOdometerBox = (p: StatOdometerProps) =>
  centredBox(p.anchorX, p.anchorY, p.widthShare * 1080, cardHeight(p));

const Reels: React.FC<{ p: StatOdometerProps; value: number; speed: number; size: number }> = ({
  p,
  value,
  speed,
  size,
}) => {
  const scale = 10 ** p.decimals;
  const columns = integerColumns(p) + p.decimals;
  const reels = odometerReels(Math.round(value * scale * 1000) / 1000, columns);
  const height = size * 1.06;
  return (
    <>
      {reels.map((reel, column) => {
        const fromRight = columns - 1 - column;
        const intPlace = fromRight - p.decimals;
        // Leading columns keep their width (nothing re-centres): until the value reaches them they show as ghost zeros,
        // so the number fills the card from the first frame instead of a lone digit at its right.
        const ghost = intPlace > 0 && value * scale < 10 ** fromRight - 0.5;
        const digit = Math.floor(reel) % 10;
        const offset = reel - Math.floor(reel);
        return (
          <React.Fragment key={column}>
            <span
              style={{
                position: "relative",
                display: "inline-block",
                width: "0.62em",
                height,
                overflow: "hidden",
                opacity: ghost ? GHOST : 1,
                maskImage: "linear-gradient(transparent 0, black 16%, black 84%, transparent 100%)",
                WebkitMaskImage: "linear-gradient(transparent 0, black 16%, black 84%, transparent 100%)",
              }}
            >
              <span
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  top: 0,
                  textAlign: "center",
                  transform: `translateY(${-offset * height}px)`,
                  filter: speed > 0.05 && offset > 0.001 ? `blur(${speed * size * 0.025}px)` : undefined,
                  lineHeight: `${height}px`,
                }}
              >
                <span style={{ display: "block" }}>{digit}</span>
                <span style={{ display: "block" }}>{(digit + 1) % 10}</span>
              </span>
            </span>
            {intPlace > 0 && intPlace % 3 === 0 && p.separator ? (
              <span
                style={{ display: "inline-block", width: "0.26em", textAlign: "center", opacity: ghost ? GHOST : 1 }}
              >
                {p.separator}
              </span>
            ) : null}
            {p.decimals > 0 && fromRight === p.decimals ? (
              <span style={{ display: "inline-block", width: "0.26em", textAlign: "center" }}>.</span>
            ) : null}
          </React.Fragment>
        );
      })}
    </>
  );
};

export const StatOdometer: React.FC<StatOdometerProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const s = statOdometerState(frame, p);
  const cardW = p.widthShare * 1080;
  const cardH = cardHeight(p);
  // Fit the number at its full width, so the size never changes while it counts.
  const sample = `${p.prefix}${"0".repeat(integerColumns(p) + p.decimals)}${p.suffix}`;
  const groups = Math.floor((integerColumns(p) - 1) / 3);
  const numberSize = useFittedFontSize({
    text: `${sample}${p.separator.repeat(groups)}${p.decimals ? "." : ""}`,
    withinWidth: (cardW - 80) * unit,
    fontFamily: primaryFont,
    fontWeight: 800,
  });
  const size = Math.min(numberSize ?? 0, cardW * 0.25 * unit);
  const labelFit = useFittedFontSize({
    text: p.label,
    withinWidth: (cardW - 70) * unit,
    fontFamily: primaryFont,
    fontWeight: 600,
  });
  const labelSize = Math.min(labelFit ?? 0, 44 * unit);
  const chipColour = p.deltaTone === "up" ? p.accent : p.deltaTone === "down" ? "#FF7A6B" : p.muted;
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      {numberSize === null || labelFit === null ? null : (
        <GlassCard
          centreX={p.anchorX}
          centreY={p.anchorY}
          width={cardW}
          height={cardH}
          unit={unit}
          tint={p.tint}
          presence={s}
          padding={30}
        >
          {/* Centred in the card (the chip keeps its place while hidden), so no empty band sits under the label. */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              height: "100%",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: primaryFont,
                fontWeight: 800,
                fontSize: size,
                lineHeight: 1,
                letterSpacing: "-0.02em",
                fontVariantNumeric: "tabular-nums",
                color: p.text,
                whiteSpace: "pre",
              }}
            >
              {p.prefix ? <span style={{ fontSize: "0.7em", marginRight: "0.04em" }}>{p.prefix}</span> : null}
              <Reels p={p} value={s.value} speed={s.speed} size={size} />
              {p.suffix ? (
                <span style={{ fontSize: "0.6em", marginLeft: "0.05em", color: p.muted }}>{p.suffix}</span>
              ) : null}
            </div>
            <div
              style={{
                marginTop: 10 * unit,
                fontFamily: primaryFont,
                fontWeight: 600,
                fontSize: labelSize,
                lineHeight: 1.2,
                color: p.text,
                opacity: 0.86,
                textAlign: "center",
              }}
            >
              {p.label}
            </div>
            {p.delta ? (
              <div
                style={{
                  marginTop: 18 * unit,
                  padding: `${8 * unit}px ${22 * unit}px`,
                  borderRadius: 999,
                  fontFamily: primaryFont,
                  fontWeight: 800,
                  fontSize: 0.04 * 1080 * unit,
                  fontVariantNumeric: "tabular-nums",
                  color: "#0E1014",
                  backgroundColor: chipColour,
                  opacity: Math.min(1, s.chip * 1.4),
                  transform: `translateY(${(1 - s.chip) * 14 * unit}px) scale(${0.7 + 0.3 * s.chip})`,
                }}
              >
                {p.delta}
              </div>
            ) : null}
          </div>
        </GlassCard>
      )}
    </AbsoluteFill>
  );
};
