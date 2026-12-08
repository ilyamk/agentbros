import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { primaryFont } from "../../../../lib/fonts";
import { useFittedFontSize } from "../../../text";
import { intentCurves, progress } from "../../../timing";
import type { Cue } from "../../types";
import { anchorShape, centredBox, centreY, envelopeShape, exitProgress, SAFE_PX } from "./shared";

/**
 * A receipt prints out upward behind the speaker: the paper feeds up out of a slot at the shoulders one line at a time,
 * each feed a short stepped push like a till printer, until the total prints in bold. Numbers come from the plan's
 * `source`; the default lines are illustrative. `side` puts the strip beside the head so its amounts stay readable.
 */
export const theBillSchema = z.object({
  title: z.string().max(28).default("RECEIPT"),
  lines: z
    .array(z.object({ label: z.string().min(1).max(28), amount: z.string().max(12) }))
    .min(1)
    .max(10)
    .default([
      { label: "Design tool", amount: "$15.00" },
      { label: "Cloud storage", amount: "$9.99" },
      { label: "Notes app", amount: "$8.00" },
      { label: "AI assistant", amount: "$20.00" },
      { label: "Video editor", amount: "$24.99" },
    ]),
  totalLabel: z.string().max(16).default("TOTAL / MONTH"),
  total: z.string().max(14).default("$77.98"),
  paper: z.string().default("#f7f4ec"),
  ink: z.string().default("#24221e"),
  /** Ink of the total, the line the eye should land on. */
  totalColor: z.string().default("#e5342b"),
  /**
   * Print the line labels. Off, the strip shows amounts only (right-aligned) and the total: a narrow receipt that fits
   * the room beside a close-up head, with numbers big enough to read.
   */
  labels: z.boolean().default(true),
  /** Width of the strip in px at 1080 wide, and the height of one printed line. */
  paperWidth: z.number().min(160).max(800).default(430),
  rowHeight: z.number().min(30).max(100).default(52),
  /** Where the strip stands against the anchor: centred on it, or beside the head on the left or right. */
  side: z.enum(["center", "left", "right"]).default("right"),
  /** Frames between two lines feeding out, and frames one feed takes. */
  lineStep: z.number().int().min(2).max(20).default(6),
  feedFrames: z.number().int().min(1).max(10).default(3),
  ...anchorShape({ anchorX: 540, anchorY: 900 }),
  ...envelopeShape({ inFrames: 2, holdFrames: 45, exitFrames: 6 }),
  /** Paints behind the strip in previews; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("#5f6b78"),
});
export type TheBillProps = z.infer<typeof theBillSchema>;
export const theBillDefaults = theBillSchema.parse({});

/** Rows of the strip: title, a rule, the lines, a rule, the total, a margin. */
const rowsOf = (p: TheBillProps) => p.lines.length + 5;
const paperHeight = (p: TheBillProps) => rowsOf(p) * p.rowHeight;

/** The strip's centre x in px at 1080 wide: on the anchor, or shifted beside the head and kept in the safe width. */
export const theBillX = (p: TheBillProps): number => {
  if (p.side === "center") return p.anchorX;
  const half = p.paperWidth / 2;
  const x = p.anchorX + (p.side === "right" ? 1 : -1) * 0.27 * 1080;
  return Math.min(SAFE_PX.right - half, Math.max(SAFE_PX.left + half, x));
};

/** Frame the n-th feed starts (0: title and rule out; 1..lines: each line; last: the total). */
const feedAt = (p: TheBillProps, n: number) => p.inFrames + n * p.lineStep;
const FEEDS = (p: TheBillProps) => p.lines.length + 2;

/** The hit: the total has fed out. */
export const theBillHit = (p: TheBillProps): number => feedAt(p, FEEDS(p) - 1) + p.feedFrames;
export const theBillFrames = (p: TheBillProps): number => theBillHit(p) + p.holdFrames + p.exitFrames;

/** Rows of paper out of the slot (fractional while a feed moves), lines printed so far, and the exit opacity. */
export const theBillState = (frame: number, p: TheBillProps): { out: number; printed: number; opacity: number } => {
  // Feed 0 pushes out the title and its rule (2 rows), each line one row, the total its rule, row and margin (3 rows).
  const sizes = [2, ...p.lines.map(() => 1), 3];
  let out = 0;
  let printed = 0;
  sizes.forEach((rows, n) => {
    const t = progress(frame, feedAt(p, n), p.feedFrames, intentCurves.brake);
    out += rows * t;
    if (frame >= feedAt(p, n)) printed = n;
  });
  const exit = exitProgress(frame, theBillHit(p), p.holdFrames, p.exitFrames);
  return { out, printed, opacity: frame < p.inFrames ? 0 : 1 - exit };
};

export const theBillCues = (p: TheBillProps): Cue[] => [
  {
    frame: feedAt(p, 0) + p.feedFrames,
    kind: "reveal",
    weight: "support",
    sfx: "tick",
    label: "receipt starts printing",
  },
  { frame: theBillHit(p), kind: "land", weight: "hero", sfx: "chime", label: "the total prints" },
];

/** The whole strip at rest, its bottom on the slot (the anchor with `align: "bottom"`). */
export const theBillBox = (p: TheBillProps) => {
  const h = paperHeight(p);
  return centredBox(theBillX(p), centreY(p.anchorY, p.align, h), p.paperWidth, h);
};

const zigzag = (teeth: number) =>
  `polygon(${[
    ...Array.from({ length: teeth * 2 + 1 }, (_, k) => `${((k / (teeth * 2)) * 100).toFixed(2)}% ${k % 2 ? 0 : 1.2}%`),
    "100% 100%",
    "0% 100%",
  ].join(", ")})`;

export const TheBill: React.FC<TheBillProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const s = theBillState(frame, p);
  const paperW = p.paperWidth * unit;
  const rowH = p.rowHeight * unit;
  const inner = paperW * 0.86;
  const longest = [
    ...p.lines.map((line) => (p.labels ? `${line.label}  ${line.amount}` : line.amount)),
    // The total prints 12% larger: fit it as if a little longer.
    p.labels ? `${p.totalLabel}  ${p.total}` : `${p.total}0`,
  ].reduce((a, b) => (b.length > a.length ? b : a), "");
  const fitted = useFittedFontSize({
    text: longest.toUpperCase(),
    withinWidth: inner,
    fontFamily: primaryFont,
    fontWeight: 600,
  });
  const titleFitted = useFittedFontSize({
    text: p.title.toUpperCase(),
    withinWidth: inner,
    fontFamily: primaryFont,
    fontWeight: 800,
    letterSpacing: "0.2em",
  });
  if (fitted === null || titleFitted === null) return <AbsoluteFill style={{ backgroundColor: p.ground }} />;
  // Amounts alone are the reading text: they take more of the row than a label line does.
  const font = Math.min(fitted, rowH * (p.labels ? 0.5 : 0.62));
  const titleFont = Math.min(font * 1.1, titleFitted);
  const totalH = paperHeight(p) * unit;
  const slot = centreY(p.anchorY, p.align, totalH / unit) * unit + totalH / 2;
  const x = theBillX(p) * unit;
  const shown = s.out * rowH;
  const row = (key: string, label: string, amount: string, bold = false, visible = true) => (
    <div
      key={key}
      style={{
        height: rowH,
        display: "flex",
        alignItems: "center",
        justifyContent: p.labels ? "space-between" : "flex-end",
        fontWeight: bold ? 800 : p.labels ? 500 : 600,
        fontSize: bold ? font * 1.12 : font,
        color: bold ? p.totalColor : undefined,
        visibility: visible ? "visible" : "hidden",
      }}
    >
      {p.labels ? <span>{label.toUpperCase()}</span> : null}
      <span>{amount}</span>
    </div>
  );
  const rule = (key: string) => (
    <div key={key} style={{ height: rowH, display: "flex", alignItems: "center" }}>
      <div style={{ width: "100%", borderTop: `${Math.max(2, rowH * 0.05)}px dashed ${p.ink}`, opacity: 0.55 }} />
    </div>
  );
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      {/* The slot: everything below it is still inside the printer. */}
      <div
        style={{
          position: "absolute",
          left: x - paperW / 2 - rowH,
          width: paperW + rowH * 2,
          top: slot - totalH - rowH,
          height: totalH + rowH,
          overflow: "hidden",
          opacity: s.opacity,
        }}
      >
        <div
          style={{
            position: "absolute",
            left: rowH,
            width: paperW,
            top: totalH + rowH - shown,
            height: totalH,
            backgroundColor: p.paper,
            clipPath: zigzag(14),
            boxShadow: `0 ${rowH * 0.1}px ${rowH * 0.4}px rgba(0,0,0,0.25)`,
            padding: `0 ${(paperW - inner) / 2}px`,
            boxSizing: "border-box",
            color: p.ink,
            fontFamily: primaryFont,
            fontVariantNumeric: "tabular-nums",
            letterSpacing: "0.03em",
            lineHeight: 1,
          }}
        >
          <div
            style={{
              height: rowH,
              display: "flex",
              alignItems: "flex-end",
              justifyContent: "center",
              fontWeight: 800,
              fontSize: titleFont,
              letterSpacing: "0.2em",
            }}
          >
            {p.title.toUpperCase()}
          </div>
          {rule("r1")}
          {p.lines.map((line, i) => row(`l${i}`, line.label, line.amount, false, s.printed >= i + 1))}
          {rule("r2")}
          {row("total", p.totalLabel, p.total, true, s.printed >= p.lines.length + 1)}
        </div>
      </div>
    </AbsoluteFill>
  );
};
