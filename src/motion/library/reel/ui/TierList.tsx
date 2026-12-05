import React from "react";
import { AbsoluteFill, random, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { cyrillicCondensedFont, cyrillicGroteskFont } from "../../../../lib/fonts-cyrillic";
import { useFittedLinesFontSize } from "../../../text";
import { intentCurves, progress } from "../../../timing";
import type { Cue } from "../../types";
import { cardPresence } from "../data/glass";
import { centredBox, exitOpacity, itemTicks, tickSchema, uiTimingSchema } from "./kit";

/**
 * A generic, unbranded tier list: rows of coloured tier labels (S, A, B, C) on a dark frosted card, and item chips
 * that drop from above into their row, one per spoken item, landing with a small overshoot and a seeded tilt that
 * settles. For a ranking said aloud, a comparison of options, or "what I'd keep and what I'd cut".
 */
const tierSchema = z.object({ label: z.string().min(1).max(3), colour: z.string() });
const itemSchema = z.object({ label: z.string().min(1).max(18), tier: z.number().int().min(0).max(5) });

export const tierListSchema = z.object({
  title: z.string().max(36).default("Productivity habits"),
  tiers: z
    .array(tierSchema)
    .min(2)
    .max(6)
    .default([
      { label: "S", colour: "#FF7F7F" },
      { label: "A", colour: "#FFBF7F" },
      { label: "B", colour: "#FFDF7F" },
      { label: "C", colour: "#BFFF7F" },
    ]),
  /** Chips in the order they drop; `tier` is the row index. */
  items: z
    .array(itemSchema)
    .min(1)
    .max(10)
    .default([
      { label: "Deep work", tier: 0 },
      { label: "Inbox zero", tier: 2 },
      { label: "Pomodoro", tier: 1 },
      { label: "Meetings", tier: 3 },
    ]),
  ...tickSchema,
  /** Frames a chip takes from above the card to its row. */
  dropFrames: z.number().int().min(4).max(20).default(9),
  widthPx: z.number().min(500).max(800).default(780),
  /** Row height, output px. */
  rowPx: z.number().min(64).max(130).default(96),
  text: z.string().default("#F5F4F0"),
  chip: z.string().default("#F2EFE8"),
  chipText: z.string().default("#16171B"),
  tint: z.string().default("rgba(16,17,21,0.74)"),
  anchorX: z.number().min(0).max(1080).default(540),
  anchorY: z.number().min(0).max(1920).default(1250),
  ...uiTimingSchema,
  seed: z.string().default("tier-list"),
  /** Paints behind the card in previews; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("#5d6874"),
});
export type TierListProps = z.infer<typeof tierListSchema>;
export const tierListDefaults = tierListSchema.parse({});

const PAD = 18;
const TITLE_H = 70;
const ROW_GAP = 8;

const cardHeight = (p: TierListProps) =>
  PAD * 2 + (p.title ? TITLE_H : 0) + p.tiers.length * p.rowPx + (p.tiers.length - 1) * ROW_GAP;

export const tierListBox = (p: TierListProps) => centredBox(p.anchorX, p.anchorY, p.widthPx, cardHeight(p));

export const tierListDrops = (p: TierListProps) => itemTicks(p.items.length, p, p.inFrames - 2);
/** The frame a chip first reaches its row (the curve passes its target once, then settles back). */
export const tierListHitOffset = (dropFrames: number) => {
  for (let f = 0; f <= dropFrames; f++) if (progress(f, 0, dropFrames, intentCurves.punch) >= 1) return f;
  return dropFrames;
};
export const tierListLand = (p: TierListProps) => Math.max(...tierListDrops(p)) + p.dropFrames;
export const tierListFrames = (p: TierListProps) => tierListLand(p) + p.holdFrames + p.exitFrames;

/** Card presence and each chip's fall (0 above, 1 in its row, passing 1 once), opacity and tilt (deg). */
export const tierListState = (frame: number, p: TierListProps) => {
  const exitAt = tierListLand(p) + p.holdFrames;
  const card = cardPresence(frame, p.inFrames, exitAt, p.exitFrames);
  const chips = tierListDrops(p).map((at, i) => {
    const fall = progress(frame, at, p.dropFrames, intentCurves.punch);
    const settle = progress(frame, at, p.dropFrames + 6, intentCurves.settle);
    // Small enough that a tilted chip stays inside its clipped row band.
    const tilt = (random(`${p.seed}-${i}`) * 2 - 1) * 4 * (1 - settle);
    return { fall, opacity: progress(frame, at, 3, "linear"), tilt };
  });
  // Title, rows and chips fade as one group ahead of the glass, so no chip hangs over the speaker on exit.
  return { ...card, chips, content: card.opacity * exitOpacity(frame, exitAt, p.exitFrames) };
};

export const tierListCues = (p: TierListProps): Cue[] => [
  { frame: Math.max(0, p.inFrames - 3), kind: "land", weight: "support", sfx: "whoosh", label: "tier card lands" },
  ...tierListDrops(p).map((at, i) => ({
    frame: at + tierListHitOffset(p.dropFrames),
    kind: "hit" as const,
    weight: (i === 0 ? "hero" : "support") as "hero" | "support",
    sfx: "pop" as const,
    label: `${p.items[i]!.label} lands`,
  })),
];

export const TierList: React.FC<TierListProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const s = tierListState(frame, p);
  const h = cardHeight(p);
  const labelW = p.rowPx;
  const trackW = p.widthPx - PAD * 2 - labelW - 8;
  const counts = p.tiers.map((_, t) => p.items.filter((it) => it.tier === t).length);
  const perRow = Math.max(2, ...counts);
  const chipGap = 10;
  const chipW = (trackW - chipGap * (perRow + 1)) / perRow;
  const chipH = p.rowPx - 16;
  const chipFit = useFittedLinesFontSize({
    lines: p.items.map((it) => it.label),
    withinWidth: chipW - 28,
    fontFamily: cyrillicGroteskFont,
    fontWeight: 600,
  });
  const titleFit = useFittedLinesFontSize({
    lines: [p.title || " "],
    withinWidth: p.widthPx - PAD * 2 - 16,
    fontFamily: cyrillicGroteskFont,
    fontWeight: 700,
  });
  if (chipFit === null || titleFit === null) return <AbsoluteFill style={{ backgroundColor: p.ground }} />;
  const chipSize = Math.min(chipFit, chipH * 0.5);
  const titleSize = Math.min(titleFit, 40);
  const rowsTop = PAD + (p.title ? TITLE_H : 0);
  const rowY = (t: number) => rowsTop + t * (p.rowPx + ROW_GAP);
  const slot = p.items.map((it, i) => p.items.slice(0, i).filter((o) => o.tier === it.tier).length);
  const u = (v: number) => v * unit;
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      <div
        style={{
          position: "absolute",
          left: u(p.anchorX - p.widthPx / 2),
          top: u(p.anchorY - h / 2),
          width: u(p.widthPx),
          height: u(h),
          transform: `translateY(${u(s.lift)}px) scale(${s.scale})`,
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: u(30),
            background: `linear-gradient(160deg, rgba(255,255,255,0.08), rgba(255,255,255,0) 40%), ${p.tint}`,
            backdropFilter: `blur(${u(20)}px) saturate(1.3)`,
            WebkitBackdropFilter: `blur(${u(20)}px) saturate(1.3)`,
            border: `${u(1.5)}px solid rgba(255,255,255,0.14)`,
            boxShadow: `0 ${u(24)}px ${u(60)}px rgba(0,0,0,0.3)`,
            // Opacity on the glass itself, never on an ancestor, so the blur keeps the picture behind it.
            opacity: s.opacity,
          }}
        />
        <div style={{ position: "absolute", inset: 0, opacity: s.content, overflow: "hidden", borderRadius: u(30) }}>
          {p.title ? (
            <div
              style={{
                position: "absolute",
                left: u(PAD + 8),
                top: u(PAD),
                height: u(TITLE_H),
                display: "flex",
                alignItems: "center",
                fontFamily: cyrillicGroteskFont,
                fontWeight: 700,
                fontSize: u(titleSize),
                color: p.text,
                letterSpacing: "-0.01em",
                whiteSpace: "nowrap",
              }}
            >
              {p.title}
            </div>
          ) : null}
          {p.tiers.map((tier, t) => (
            <React.Fragment key={t}>
              <div
                style={{
                  position: "absolute",
                  left: u(PAD),
                  top: u(rowY(t)),
                  width: u(labelW),
                  height: u(p.rowPx),
                  borderRadius: u(14),
                  background: tier.colour,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontFamily: cyrillicCondensedFont,
                  fontWeight: 900,
                  fontSize: u(p.rowPx * 0.62),
                  lineHeight: 1,
                  color: "#1A1A1E",
                }}
              >
                {tier.label}
              </div>
              <div
                style={{
                  position: "absolute",
                  left: u(PAD + labelW + 8),
                  top: u(rowY(t)),
                  width: u(trackW),
                  height: u(p.rowPx),
                  borderRadius: u(14),
                  background: "rgba(255,255,255,0.06)",
                }}
              />
            </React.Fragment>
          ))}
          {p.items.map((it, i) => {
            const c = s.chips[i]!;
            if (c.opacity <= 0 || it.tier >= p.tiers.length) return null;
            const restY = rowY(it.tier) + (p.rowPx - chipH) / 2;
            // Each chip drops less than a row from above its own slot and is clipped to its own row band, so it
            // never crosses the title or another row's chip.
            const fromY = restY - 0.8 * p.rowPx;
            const y = fromY + (restY - fromY) * c.fall;
            const x = PAD + labelW + 8 + chipGap + slot[i]! * (chipW + chipGap);
            const bandTop = rowY(it.tier) - ROW_GAP / 2;
            return (
              <div
                key={i}
                style={{
                  position: "absolute",
                  left: u(PAD + labelW + 8),
                  top: u(bandTop),
                  width: u(trackW),
                  height: u(p.rowPx + ROW_GAP),
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    position: "absolute",
                    left: u(x - (PAD + labelW + 8)),
                    top: u(y - bandTop),
                    width: u(chipW),
                    height: u(chipH),
                    borderRadius: u(12),
                    background: p.chip,
                    boxShadow: `0 ${u(6)}px ${u(14)}px rgba(0,0,0,0.25)`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontFamily: cyrillicGroteskFont,
                    fontWeight: 600,
                    fontSize: u(chipSize),
                    lineHeight: 1,
                    color: p.chipText,
                    whiteSpace: "nowrap",
                    opacity: c.opacity,
                    transform: `rotate(${c.tilt}deg)`,
                  }}
                >
                  {it.label}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};
