import React from "react";
import { AbsoluteFill, random, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { primaryFont } from "../../../../lib/fonts";
import { useFittedFontSize } from "../../../text";
import { intentCurves, progress } from "../../../timing";
import type { Cue } from "../../types";
import { GlassCard, cardColourSchema, cardPresence, cardTimingSchema, centredBox } from "./glass";

/**
 * An audio waveform on a glass card with trim handles that close in from both ends to the span worth keeping; the
 * cut parts dim, the kept span lights in the accent, a duration readout counts down to the kept length, then a
 * playhead runs through what is left. For "cut the fluff", "keep only this part" or an editing demo.
 */
export const waveTrimSchema = z.object({
  title: z.string().max(32).default("Cut the fluff"),
  /** Length of the whole clip in seconds, shown before the trim. */
  totalSec: z.number().min(1).max(3599).default(42),
  /** Kept span as shares of the waveform. */
  keepStart: z.number().min(0).max(0.9).default(0.36),
  keepEnd: z.number().min(0.1).max(1).default(0.66),
  /** Normalised amplitude per time bin. Provide measured peaks for a source edit. */
  amplitudes: z.array(z.number().min(0).max(1)).min(16).max(96).optional(),
  bars: z.number().int().min(16).max(96).default(54),
  seed: z.string().default("wave-trim"),
  /** Frames the handles travel, after the card's entrance. */
  trimFrames: z.number().int().min(8).max(60).default(20),
  widthShare: z.number().min(0.5).max(0.74).default(0.7),
  anchorX: z.number().min(0).max(1080).default(540),
  anchorY: z.number().min(0).max(1920).default(1260),
  ...cardTimingSchema,
  holdFrames: z.number().int().min(20).max(450).default(34),
  ...cardColourSchema,
});
export type WaveTrimProps = z.infer<typeof waveTrimSchema>;
export const waveTrimDefaults = waveTrimSchema.parse({});

/** The beat before the handles move, so the whole waveform reads first. */
const LOOK_FRAMES = 6;
export const waveTrimLand = (p: WaveTrimProps) => p.inFrames + LOOK_FRAMES + p.trimFrames;
export const waveTrimFrames = (p: WaveTrimProps) => waveTrimLand(p) + p.holdFrames + p.exitFrames;

/** Seeded bar heights 0.18..1, louder in the kept span so the cut looks earned. */
export const waveBars = (p: WaveTrimProps): number[] =>
  p.amplitudes ??
  Array.from({ length: p.bars }, (_, i) => {
    const x = (i + 0.5) / p.bars;
    const inside = x >= p.keepStart && x <= p.keepEnd;
    const envelope = 0.55 + 0.45 * Math.sin(Math.PI * x * 3.2 + random(`${p.seed}-phase`) * 6);
    const r = random(`${p.seed}-b${i}`);
    return Math.min(1, Math.max(0.18, (inside ? 0.55 : 0.25) + r * 0.45 * envelope));
  });

const clock = (sec: number) => {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export const waveTrimState = (frame: number, p: WaveTrimProps) => {
  const land = waveTrimLand(p);
  const t = progress(frame, p.inFrames + LOOK_FRAMES, p.trimFrames, intentCurves.snap);
  const left = p.keepStart * t;
  const right = 1 - (1 - p.keepEnd) * t;
  const seconds = frame >= land ? p.totalSec * (p.keepEnd - p.keepStart) : p.totalSec * (right - left);
  // After the landing the playhead runs once through the kept span, then rests at its end.
  const play = progress(frame, land + 4, Math.max(8, p.holdFrames - 12), intentCurves.glide);
  return {
    ...cardPresence(frame, p.inFrames, land + p.holdFrames, p.exitFrames),
    left,
    right,
    trimmed: t,
    readout: clock(seconds),
    play: frame >= land + 4 ? play : -1,
  };
};

export const waveTrimCues = (p: WaveTrimProps): Cue[] => [
  { frame: p.inFrames + LOOK_FRAMES, kind: "cut", weight: "support", sfx: "whoosh", label: "handles move" },
  { frame: waveTrimLand(p), kind: "click", weight: "hero", sfx: "click", label: "trim locks" },
];

const geometry = (p: WaveTrimProps) => {
  const w = p.widthShare * 1080;
  const wave = 150;
  return { w, wave, h: 34 + 54 + 22 + wave + 34 };
};

export const waveTrimBox = (p: WaveTrimProps) => {
  const g = geometry(p);
  return centredBox(p.anchorX, p.anchorY, g.w, g.h);
};

export const WaveTrim: React.FC<WaveTrimProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const s = waveTrimState(frame, p);
  const g = geometry(p);
  const bars = waveBars(p);
  const innerW = (g.w - 68) * unit;
  const waveH = g.wave * unit;
  const titleFit = useFittedFontSize({
    text: p.title,
    withinWidth: innerW * 0.62,
    fontFamily: primaryFont,
    fontWeight: 800,
  });
  const titleSize = Math.min(titleFit ?? 0, 46 * unit);
  const handleW = 22 * unit;
  const barGap = innerW / bars.length;
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      {titleFit === null ? null : (
        <GlassCard
          centreX={p.anchorX}
          centreY={p.anchorY}
          width={g.w}
          height={g.h}
          unit={unit}
          tint={p.tint}
          presence={s}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              height: 54 * unit,
            }}
          >
            <div style={{ fontFamily: primaryFont, fontWeight: 800, fontSize: titleSize, color: p.text }}>
              {p.title}
            </div>
            <div
              style={{
                fontFamily: primaryFont,
                fontWeight: 700,
                fontSize: 40 * unit,
                fontVariantNumeric: "tabular-nums",
                color: s.trimmed > 0 ? p.accent : p.muted,
              }}
            >
              {s.readout}
            </div>
          </div>
          <div style={{ position: "relative", marginTop: 22 * unit, width: innerW, height: waveH }}>
            {bars.map((b, i) => {
              const x = (i + 0.5) / bars.length;
              const kept = x >= s.left && x <= s.right;
              const played = s.play >= 0 && x <= p.keepStart + (p.keepEnd - p.keepStart) * s.play;
              const bh = b * waveH * 0.8;
              return (
                <div
                  key={i}
                  style={{
                    position: "absolute",
                    left: i * barGap + barGap * 0.2,
                    width: barGap * 0.6,
                    top: (waveH - bh) / 2,
                    height: bh,
                    borderRadius: barGap,
                    background: kept ? (played ? p.text : p.accent) : p.muted,
                    opacity: kept ? 1 : 0.32 + 0.4 * (1 - s.trimmed),
                  }}
                />
              );
            })}
            {/* Cut parts darken under the handles. */}
            <div
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                width: s.left * innerW,
                height: waveH,
                background: "rgba(0,0,0,0.38)",
                borderRadius: `${12 * unit}px 0 0 ${12 * unit}px`,
              }}
            />
            <div
              style={{
                position: "absolute",
                left: s.right * innerW,
                top: 0,
                width: (1 - s.right) * innerW,
                height: waveH,
                background: "rgba(0,0,0,0.38)",
                borderRadius: `0 ${12 * unit}px ${12 * unit}px 0`,
              }}
            />
            {/* The trim frame: two handles joined by a top and bottom edge. */}
            <div
              style={{
                position: "absolute",
                left: s.left * innerW - handleW,
                width: (s.right - s.left) * innerW + handleW * 2,
                top: -6 * unit,
                height: waveH + 12 * unit,
                boxSizing: "border-box",
                borderTop: `${5 * unit}px solid ${p.accent}`,
                borderBottom: `${5 * unit}px solid ${p.accent}`,
                borderRadius: 12 * unit,
              }}
            />
            {[s.left * innerW - handleW, s.right * innerW].map((x, i) => (
              <div
                key={i}
                style={{
                  position: "absolute",
                  left: x,
                  top: -6 * unit,
                  width: handleW,
                  height: waveH + 12 * unit,
                  background: p.accent,
                  borderRadius: i === 0 ? `${12 * unit}px 0 0 ${12 * unit}px` : `0 ${12 * unit}px ${12 * unit}px 0`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <div
                  style={{
                    width: 4 * unit,
                    height: waveH * 0.3,
                    borderRadius: 4 * unit,
                    background: "rgba(0,0,0,0.45)",
                  }}
                />
              </div>
            ))}
            {s.play >= 0 && s.play < 1 ? (
              <div
                style={{
                  position: "absolute",
                  left: (p.keepStart + (p.keepEnd - p.keepStart) * s.play) * innerW - 2 * unit,
                  top: -14 * unit,
                  width: 4 * unit,
                  height: waveH + 28 * unit,
                  borderRadius: 4 * unit,
                  background: p.text,
                  boxShadow: `0 0 ${12 * unit}px rgba(255,255,255,0.6)`,
                }}
              />
            ) : null}
          </div>
        </GlassCard>
      )}
    </AbsoluteFill>
  );
};
