import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { cyrillicGroteskFont } from "../../../../lib/fonts-cyrillic";
import { useFittedLinesFontSize } from "../../../text";
import { intentCurves, progress } from "../../../timing";
import type { Cue } from "../../types";
import { CHECK_FILL, clockSweep, tickDraw } from "../../ui/ui-plan";
import { itemTicks, tickSchema, uiTimingSchema } from "./kit";

/**
 * Generic, unbranded rounded pills stacking beside the speaker, one per spoken item: each slides in from its side a
 * few frames before its word and its check circle fills with a clock wipe and draws a tick on the word
 * (`ui-check-list`'s `clockSweep` and `tickDraw`). Dark frosted pills with light text read on any picture.
 */
export const checkPillsSchema = z.object({
  items: z
    .array(z.string().min(1).max(32))
    .min(1)
    .max(6)
    .default(["Batch your emails", "Mute notifications", "One deep-work block"]),
  /** The side the stack hugs: `left` grows rightward from `anchorX`, `right` leftward. */
  side: z.enum(["left", "right"]).default("left"),
  accent: z.string().default("#4ADE80"),
  text: z.string().default("#F6F5F2"),
  /** Pill fill, `rgba`; darker reads better over bright footage. */
  tint: z.string().default("rgba(17,19,23,0.74)"),
  ...tickSchema,
  /** Frames a pill slides in before its tick. */
  leadFrames: z.number().int().min(2).max(12).default(6),
  /** Widest a pill may be, output px; text shrinks to fit it. */
  maxWidth: z.number().min(300).max(800).default(740),
  /** Largest text size, output px. */
  maxFontSize: z.number().min(28).max(72).default(46),
  /** The stack's outer edge (left edge with `side: "left"`, right edge with `right`) and vertical centre, px. */
  anchorX: z.number().min(0).max(1080).default(160),
  anchorY: z.number().min(0).max(1920).default(1250),
  ...uiTimingSchema,
  /** Paints behind the pills in previews; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("#6d7a86"),
});
export type CheckPillsProps = z.infer<typeof checkPillsSchema>;
export const checkPillsDefaults = checkPillsSchema.parse({});

/** Pill height and gap as multiples of the text size at most `maxFontSize`. */
const PILL_H = 1.9;
const PILL_GAP = 0.42;

export const checkPillsTicks = (p: CheckPillsProps) => itemTicks(p.items.length, p, p.leadFrames);
export const checkPillsLand = (p: CheckPillsProps) => Math.max(...checkPillsTicks(p)) + CHECK_FILL + 3;
export const checkPillsFrames = (p: CheckPillsProps) => checkPillsLand(p) + p.holdFrames + p.exitFrames;

/** The stack at rest on 1080×1920 (its full width allowance, its height at the largest text size). */
export const checkPillsBox = (p: CheckPillsProps) => {
  const h = p.maxFontSize * (p.items.length * PILL_H + (p.items.length - 1) * PILL_GAP);
  const left = p.side === "left" ? p.anchorX : p.anchorX - p.maxWidth;
  return { x: left / 1080, y: (p.anchorY - h / 2) / 1920, w: p.maxWidth / 1080, h: h / 1920 };
};

/** Each pill's entrance (0..1), the stack's fade-out and each check's sweep (deg) and tick (0..1). */
export const checkPillsState = (frame: number, p: CheckPillsProps) => {
  const ticks = checkPillsTicks(p);
  const exitAt = checkPillsLand(p) + p.holdFrames;
  const out = p.exitFrames > 0 ? progress(frame, exitAt, p.exitFrames, intentCurves.snap) : 0;
  return {
    opacity: 1 - out,
    pills: ticks.map((t) => progress(frame, t - p.leadFrames, p.leadFrames + 2, intentCurves.settle)),
    sweeps: ticks.map((t) => clockSweep(frame, t, CHECK_FILL)),
    marks: ticks.map((t) => tickDraw(frame, t, CHECK_FILL)),
  };
};

export const checkPillsCues = (p: CheckPillsProps): Cue[] =>
  checkPillsTicks(p).map((t, i) => ({
    frame: t + CHECK_FILL,
    kind: "hit" as const,
    weight: (i === 0 ? "hero" : "support") as "hero" | "support",
    sfx: "tick" as const,
    label: `item ${i + 1} checked`,
  }));

const Check: React.FC<{ size: number; sweep: number; mark: number; accent: string; ring: string }> = ({
  size,
  sweep,
  mark,
  accent,
  ring,
}) => (
  <div style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
    <div
      style={{
        position: "absolute",
        inset: 0,
        borderRadius: size,
        border: `${Math.max(2, size * 0.09)}px solid ${ring}`,
        boxSizing: "border-box",
      }}
    />
    {sweep > 0 ? (
      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: size,
          background: `conic-gradient(${accent} ${sweep}deg, transparent ${sweep}deg)`,
        }}
      />
    ) : null}
    {mark > 0 ? (
      <svg width={size} height={size} viewBox="0 0 24 24" style={{ position: "absolute", inset: 0 }} aria-hidden>
        <path
          d="M6.8 12.6l3.4 3.4 7-7.4"
          fill="none"
          stroke="#0E1411"
          strokeWidth={2.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={1}
          strokeDasharray={1}
          strokeDashoffset={1 - mark}
        />
      </svg>
    ) : null}
  </div>
);

export const CheckPills: React.FC<CheckPillsProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const s = checkPillsState(frame, p);
  const fitted = useFittedLinesFontSize({
    lines: p.items,
    // The pill less its check circle, the gap and the padding (in text sizes, at the largest size).
    withinWidth: p.maxWidth - p.maxFontSize * 2.3,
    fontFamily: cyrillicGroteskFont,
    fontWeight: 600,
  });
  const size = fitted === null ? null : Math.min(fitted, p.maxFontSize);
  const box = checkPillsBox(p);
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      {size === null ? null : (
        <div
          style={{
            position: "absolute",
            left: box.x * 1080 * unit,
            top: box.y * 1920 * unit,
            width: p.maxWidth * unit,
            height: box.h * 1920 * unit,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems: p.side === "left" ? "flex-start" : "flex-end",
            gap: size * PILL_GAP * unit,
          }}
        >
          {p.items.map((item, i) => {
            const t = s.pills[i]!;
            const dir = p.side === "left" ? -1 : 1;
            return (
              <div
                key={i}
                style={{
                  height: size * PILL_H * unit,
                  boxSizing: "border-box",
                  display: "flex",
                  alignItems: "center",
                  gap: size * 0.42 * unit,
                  padding: `0 ${size * 0.62 * unit}px 0 ${size * 0.4 * unit}px`,
                  borderRadius: size * PILL_H * unit,
                  background: p.tint,
                  backdropFilter: `blur(${14 * unit}px) saturate(1.3)`,
                  WebkitBackdropFilter: `blur(${14 * unit}px) saturate(1.3)`,
                  border: `${1.5 * unit}px solid rgba(255,255,255,0.14)`,
                  boxShadow: `0 ${10 * unit}px ${30 * unit}px rgba(0,0,0,0.28)`,
                  // Opacity on each pill, never on the stack, so the blur keeps the picture behind it.
                  opacity: Math.min(1, t * 1.6) * s.opacity,
                  transform: `translateX(${dir * (1 - t) * 70 * unit}px) scale(${0.92 + 0.08 * t})`,
                  transformOrigin: p.side === "left" ? "0% 50%" : "100% 50%",
                }}
              >
                <Check
                  size={size * 1.08 * unit}
                  sweep={s.sweeps[i]!}
                  mark={s.marks[i]!}
                  accent={p.accent}
                  ring="rgba(255,255,255,0.42)"
                />
                <div
                  style={{
                    fontFamily: cyrillicGroteskFont,
                    fontWeight: 600,
                    fontSize: size * unit,
                    lineHeight: 1,
                    color: p.text,
                    whiteSpace: "nowrap",
                    letterSpacing: "-0.01em",
                  }}
                >
                  {item}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </AbsoluteFill>
  );
};
