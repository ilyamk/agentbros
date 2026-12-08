import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { serifFont } from "../../../../lib/fonts";
import { cyrillicCondensedFont } from "../../../../lib/fonts-cyrillic";
import { intentCurves, progress } from "../../../timing";
import { intendedOverflow } from "../../overflow";
import type { Cue } from "../../types";
import { anchorShape, centredBox, centreY, envelopeShape, exitProgress, SAFE_PX } from "./shared";

/**
 * Rows of newspaper headlines tile the wall behind the speaker: newsprint strips slide in from alternate sides one
 * after another, brake, then keep drifting slowly in opposite directions while the speaker talks over them. One row
 * can carry the accent. For an example or a comparison ("everyone is writing about it"). Headlines are illustrative
 * by default; real ones come from the plan's source.
 */
export const headlineWallSchema = z.object({
  headlines: z
    .array(z.string().min(1).max(60))
    .min(2)
    .max(8)
    .default([
      "MARKETS RALLY AS NEW TOOL GOES VIRAL",
      "Experts split over the four-day week",
      "WHY EVERYONE IS TALKING ABOUT IT",
      "Small teams now ship like big ones",
      "THE END OF THE OLD WAY TO WORK?",
      "Readers write in: we tried it for a month",
    ]),
  /** Index of the row set in the accent colour; -1 for none. */
  highlight: z.number().int().min(-1).max(7).default(2),
  paper: z.string().default("#efe9dc"),
  ink: z.string().default("#1b1a17"),
  accent: z.string().default("#c8231b"),
  /** Row height in px at 1080 wide; the wall's height is rows × this. */
  rowHeight: z.number().min(60).max(220).default(118),
  /** Drift speed in px per frame once the rows have braked. */
  drift: z.number().min(0).max(6).default(1.2),
  /** Frames between two rows sliding in, and frames each slide takes. */
  rowStep: z.number().int().min(0).max(10).default(3),
  slideFrames: z.number().int().min(4).max(30).default(14),
  ...anchorShape({ anchorX: 540, anchorY: 640 }),
  ...envelopeShape({ inFrames: 2, holdFrames: 60, exitFrames: 8 }),
  /** Paints behind the wall in previews; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("#7d8794"),
});
export type HeadlineWallProps = z.infer<typeof headlineWallSchema>;
export const headlineWallDefaults = headlineWallSchema.parse({});

/** The hit: the last row has braked into place. */
export const headlineWallHit = (p: HeadlineWallProps): number =>
  p.inFrames + (p.headlines.length - 1) * p.rowStep + p.slideFrames;
export const headlineWallFrames = (p: HeadlineWallProps): number => headlineWallHit(p) + p.holdFrames + p.exitFrames;

/**
 * Per row: its horizontal offset in px at 1080 wide (from ±1080 off its side to 0, then drifting on in the same
 * direction it came) and whether it is on; the wall's exit opacity.
 */
export const headlineWallState = (
  frame: number,
  p: HeadlineWallProps,
): { rows: { x: number; shown: boolean }[]; opacity: number } => {
  const rows = p.headlines.map((_, i) => {
    const start = p.inFrames + i * p.rowStep;
    const side = i % 2 === 0 ? -1 : 1;
    const t = progress(frame, start, p.slideFrames, intentCurves.brake);
    const settled = Math.max(0, frame - (start + p.slideFrames));
    return { x: side * 1080 * (1 - t) - side * settled * p.drift, shown: frame >= start };
  });
  const out = exitProgress(frame, headlineWallHit(p), p.holdFrames, p.exitFrames);
  return { rows, opacity: 1 - out };
};

export const headlineWallCues = (p: HeadlineWallProps): Cue[] => [
  { frame: p.inFrames, kind: "reveal", weight: "support", sfx: "whoosh", label: "first headline slides in" },
  { frame: headlineWallHit(p), kind: "land", weight: "hero", sfx: "tick", label: "the wall is complete" },
];

/**
 * The wall bleeds off both sides of the frame by design (`intendedOverflow`); its box for the face and zone checks is
 * the readable core: the safe width, rows × row height tall.
 */
export const headlineWallBox = (p: HeadlineWallProps) => {
  const h = p.headlines.length * p.rowHeight;
  return centredBox(
    (SAFE_PX.left + SAFE_PX.right) / 2,
    centreY(p.anchorY, p.align, h),
    SAFE_PX.right - SAFE_PX.left,
    h,
  );
};

/** A headline repeated with a rule between, long enough to fill the frame plus the drift of a long hold. */
const repeated = (text: string) => Array.from({ length: 6 }, () => text).join("   ■   ");

export const HeadlineWall: React.FC<HeadlineWallProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const s = headlineWallState(frame, p);
  const rowH = p.rowHeight * unit;
  const h = p.headlines.length * rowH;
  const top = centreY(p.anchorY, p.align, h / unit) * unit - h / 2;
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      <div style={{ position: "absolute", left: 0, top, width, height: h, opacity: s.opacity, overflow: "hidden" }}>
        {p.headlines.map((headline, i) => {
          const row = s.rows[i]!;
          if (!row.shown) return null;
          const serif = i % 2 === 1;
          const accent = i === p.highlight;
          // Even rows enter from the left and drift right, so their text runs from the right edge leftwards.
          const anchorRight = i % 2 === 0;
          return (
            <div
              key={i}
              {...intendedOverflow(true, "headline rows bleed off both sides of the frame")}
              style={{
                position: "absolute",
                top: i * rowH + rowH * 0.06,
                height: rowH * 0.88,
                ...(anchorRight ? { right: -row.x * unit } : { left: row.x * unit }),
                display: "flex",
                alignItems: "center",
                whiteSpace: "pre",
                backgroundColor: accent ? p.accent : p.paper,
                color: accent ? p.paper : p.ink,
                padding: `0 ${rowH * 0.3}px`,
                boxShadow: `0 ${rowH * 0.05}px ${rowH * 0.12}px rgba(0,0,0,0.22)`,
                fontFamily: serif ? serifFont : cyrillicCondensedFont,
                fontWeight: serif ? 800 : 900,
                fontStyle: serif ? "italic" : "normal",
                fontSize: rowH * (serif ? 0.56 : 0.72),
                letterSpacing: serif ? "-0.01em" : "0.01em",
                lineHeight: 1,
              }}
            >
              {repeated(headline)}
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
