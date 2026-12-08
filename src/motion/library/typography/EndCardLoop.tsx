import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { primaryFont } from "../../../lib/fonts";
import { useFittedLinesFontSize } from "../../text";
import { intentCurves, progress } from "../../timing";
import type { Cue } from "../types";

/**
 * The reel's last card: a call to action in large type with a quieter second line and an accent chip whose arrow
 * keeps nudging, so the held last frame still lives and loops cleanly. It rises in and never fades out: the last
 * frame is the loop frame and the thumbnail. `anchorX`/`anchorY` are its centre in output pixels.
 */
export const endCardLoopSchema = z.object({
  title: z.string().min(1).max(40).default("Save this for later"),
  subtitle: z.string().max(60).default("Part 2 tomorrow"),
  /** Short label of the chip under the card ("Follow", "Comment", a handle); empty hides it. */
  chip: z.string().max(28).default("Follow"),
  accent: z.string().default("#ffd43b"),
  card: z.string().default("rgba(14,14,18,0.86)"),
  ink: z.string().default("#ffffff"),
  widthShare: z.number().min(0.5).max(0.95).default(0.86),
  /** Cap on the title size in output pixels; the subtitle and chip follow it. */
  maxSize: z.number().min(48).max(160).default(96),
  anchorX: z.number().min(0).max(1920).default(540),
  anchorY: z.number().min(0).max(1920).default(560),
  enterFrames: z.number().int().min(0).max(20).default(8),
  holdFrames: z.number().int().min(0).max(600).default(90),
  /** Paints behind the card in previews; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("#3a3d46"),
});
export type EndCardLoopProps = z.infer<typeof endCardLoopSchema>;
export const endCardLoopDefaults = endCardLoopSchema.parse({});
export const endCardLoopFrames = (p: EndCardLoopProps) => p.enterFrames + p.holdFrames;

/** Rise, opacity and the arrow's nudge (share of its size) at `frame`; the nudge repeats every 24 frames. */
export const endCardLoopState = (frame: number, p: EndCardLoopProps) => {
  const t = progress(frame, 0, p.enterFrames, intentCurves.settle);
  const cycle = (Math.max(0, frame - p.enterFrames) % 24) / 24;
  return { rise: 1 - t, opacity: p.enterFrames === 0 ? 1 : Math.min(1, t * 1.6), nudge: Math.sin(cycle * Math.PI * 2) };
};

export const endCardLoopCues = (p: EndCardLoopProps): Cue[] => [
  { frame: p.enterFrames, kind: "land", weight: "hero", sfx: "pop", label: "end card lands" },
];

/** The box the card occupies at rest, as shares of a 1080×1920 frame. */
export const endCardLoopBox = (p: EndCardLoopProps) => {
  const h = (((p.chip ? 470 : 340) - 60) * (p.maxSize / 96) + 60) / 1920;
  return { x: p.anchorX / 1080 - p.widthShare / 2, y: p.anchorY / 1920 - h / 2, w: p.widthShare, h };
};

export const EndCardLoop: React.FC<EndCardLoopProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const cardW = width * p.widthShare;
  const pad = cardW * 0.07;
  const title = useFittedLinesFontSize({
    lines: [p.title],
    withinWidth: cardW - pad * 2,
    fontFamily: primaryFont,
    fontWeight: 900,
    letterSpacing: "-0.02em",
  });
  const state = endCardLoopState(frame, p);
  if (title === null) return <AbsoluteFill style={{ backgroundColor: p.ground }} />;
  const titleSize = Math.min(title, p.maxSize * unit);
  const subSize = titleSize * 0.58;
  const chipSize = titleSize * 0.42;
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      <div
        style={{
          position: "absolute",
          left: p.anchorX * unit,
          top: p.anchorY * unit,
          width: cardW,
          transform: `translate(-50%, -50%) translateY(${state.rise * 90 * unit}px)`,
          opacity: state.opacity,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: chipSize * 0.9,
        }}
      >
        <div
          style={{
            width: "100%",
            boxSizing: "border-box",
            padding: `${pad * 0.8}px ${pad}px`,
            borderRadius: 36 * unit,
            backgroundColor: p.card,
            boxShadow: `0 ${18 * unit}px ${60 * unit}px rgba(0,0,0,0.35)`,
            textAlign: "center",
            fontFamily: primaryFont,
            color: p.ink,
          }}
        >
          <div style={{ fontWeight: 900, fontSize: titleSize, lineHeight: 1.05, letterSpacing: "-0.02em" }}>
            {p.title}
          </div>
          {p.subtitle ? (
            <div style={{ fontWeight: 600, fontSize: subSize, marginTop: subSize * 0.4, opacity: 0.88 }}>
              {p.subtitle}
            </div>
          ) : null}
        </div>
        {p.chip ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: chipSize * 0.45,
              padding: `${chipSize * 0.42}px ${chipSize * 0.9}px`,
              borderRadius: chipSize * 2,
              backgroundColor: p.accent,
              color: "#111114",
              fontFamily: primaryFont,
              fontWeight: 800,
              fontSize: chipSize,
            }}
          >
            {p.chip}
            <span style={{ display: "inline-block", transform: `translateX(${state.nudge * chipSize * 0.22}px)` }}>
              →
            </span>
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
