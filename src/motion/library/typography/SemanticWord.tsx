import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { flexFont } from "../../fonts-flex";
import type { Cue } from "../types";
import { useSharedFit } from "./fit";
import {
  collisionGlyphs,
  collisionOffset,
  impactLandingOffset,
  resolveWordIntent,
  variationStyle,
  WORD_INTENTS,
  wordPose,
} from "./semantic-word-plan";

export const semanticWordSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .refine((text) => !/[\r\n]/u.test(text), "Only one line is supported"),
  intent: z.enum(WORD_INTENTS).optional(),
  at: z.number().int().nonnegative().max(86_400).optional(),
  motionFrames: z.number().int().min(8).max(60).optional(),
  widthShare: z.number().min(0.15).max(0.94).optional(),
  colour: z.string().optional(),
});

export type SemanticWordProps = z.infer<typeof semanticWordSchema>;

const limits = [
  { weight: 795, width: 119, tracking: -0.033 },
  { weight: 785, width: 100, tracking: 0.13 },
] as const;

export const semanticWordCues = (p: SemanticWordProps): Cue[] => {
  const { text, at = 0, motionFrames = 24, intent = "auto" } = p;
  const resolved = resolveWordIntent(text, intent);
  const glyphs = resolved === "impact" ? collisionGlyphs(text) : undefined;
  const open: Cue = { frame: at, kind: "reveal", sfx: "none", label: text };
  if (resolved === "still" || (resolved === "impact" && !glyphs)) return [open];
  return [
    open,
    ...(glyphs
      ? [{ frame: at + impactLandingOffset(0, motionFrames), kind: "hit" as const, sfx: "impact" as const }]
      : []),
    { frame: at + motionFrames, kind: "land", sfx: "none", label: "Reading hold" },
  ];
};

/** Position inside a frame-sized overlay. Use a containing transform when placing behind a subject. */
export const SemanticWord: React.FC<SemanticWordProps> = ({
  text,
  intent = "auto",
  at = 0,
  motionFrames = 24,
  widthShare = 0.82,
  colour = "#F4F0E4",
}) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const resolved = resolveWordIntent(text, intent);
  const glyphs = resolved === "impact" ? collisionGlyphs(text) : undefined;
  const pose = wordPose(frame, at, motionFrames, resolved);
  const font = useSharedFit(
    limits.map(({ weight, width: axis, tracking }) => ({
      text,
      fontFamily: flexFont,
      fontWeight: weight,
      letterSpacing: `${tracking}em`,
      additionalStyles: { fontVariationSettings: variationStyle(weight, axis) },
    })),
    width * widthShare * 0.96,
    height * 0.32,
  );
  if (font === null || frame < at) return null;
  const collision = glyphs !== undefined;
  const baseline = (height - font) / 2;
  const variation = variationStyle(pose.weight, pose.width);
  if (!collision)
    return (
      <AbsoluteFill style={{ pointerEvents: "none" }}>
        <svg width={width} height={height} role="img" aria-label={text} style={{ overflow: "visible" }}>
          <text
            x={width / 2}
            y={0}
            transform={`translate(0 ${height / 2 + font * 0.28}) scale(1 ${pose.scaleY})`}
            fill={colour}
            textAnchor="middle"
            fontFamily={flexFont}
            fontSize={font}
            fontWeight={pose.weight}
            style={{ fontVariationSettings: variation, letterSpacing: `${pose.tracking}em`, whiteSpace: "pre" }}
          >
            {text}
          </text>
        </svg>
      </AbsoluteFill>
    );
  return (
    <AbsoluteFill style={{ color: colour, pointerEvents: "none" }}>
      <div
        aria-label={text}
        style={{
          position: "absolute",
          width: "100%",
          top: baseline,
          display: "flex",
          alignItems: "baseline",
          justifyContent: "center",
          fontSize: font,
          fontFamily: flexFont,
          fontWeight: pose.weight,
          fontVariationSettings: variation,
          lineHeight: 1,
        }}
      >
        <span aria-hidden style={{ whiteSpace: "pre", letterSpacing: "0.002em", fontKerning: "none" }}>
          {glyphs.map((glyph, index) => (
            <span
              key={index}
              style={{
                display: "inline-block",
                transform: `translateY(${collisionOffset(frame - at, impactLandingOffset(index, motionFrames), motionFrames, index)}em)`,
              }}
            >
              {glyph}
            </span>
          ))}
        </span>
      </div>
    </AbsoluteFill>
  );
};

const specimenFrames = 64;
export const semanticWordDefaults = {
  text: "Рост",
  intent: "auto",
  at: 12,
  motionFrames: 23,
  widthShare: 0.85,
  colour: "#F4F0E4",
  ground: "#161B18",
  specimen: true,
} satisfies SemanticWordPreviewProps;

export const semanticWordPreviewSchema = semanticWordSchema.extend({
  ground: z.string(),
  specimen: z.boolean().optional(),
});
type SemanticWordPreviewProps = z.infer<typeof semanticWordPreviewSchema>;

const specimens = [
  { text: "Рост", note: "РОСТ", ground: "#19261D", ink: "#E4F1D5", intent: "grow" },
  { text: "Вместе", note: "СБЛИЖЕНИЕ", ground: "#2B2536", ink: "#EEE7CE", intent: "gather" },
  { text: "Точность", note: "СОВПАДЕНИЕ", ground: "#DCDCC8", ink: "#202B22", intent: "align" },
  { text: "УДАР", note: "КОНТАКТ", ground: "#ED6039", ink: "#271A14", intent: "impact" as const },
] as const;

const showSpecimen = (p: SemanticWordPreviewProps) => p.specimen && p.ground !== "transparent";
const specimenAt = (p: SemanticWordPreviewProps) => Math.min(p.at ?? 0, 18);
const specimenMove = (p: SemanticWordPreviewProps) => Math.min(p.motionFrames ?? 24, 30);

export const semanticWordDuration = (p: SemanticWordPreviewProps) =>
  showSpecimen(p) ? specimens.length * specimenFrames : (p.at ?? 0) + (p.motionFrames ?? 24) + 35;

export const semanticWordPreviewCues = (p: SemanticWordPreviewProps): Cue[] =>
  showSpecimen(p)
    ? specimens.flatMap((specimen, index) =>
        semanticWordCues({
          ...p,
          ...specimen,
          at: index * specimenFrames + specimenAt(p),
          motionFrames: specimenMove(p),
        }),
      )
    : semanticWordCues(p);

export const SemanticWordPreview: React.FC<SemanticWordPreviewProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const step = Math.min(specimens.length - 1, Math.floor(frame / specimenFrames));
  const specimen = showSpecimen(p);
  const plate = specimen
    ? specimens[step]!
    : { text: p.text, note: "ДВИЖЕНИЕ", ground: p.ground, ink: p.colour, intent: p.intent };
  return (
    <AbsoluteFill style={{ background: specimen ? plate.ground : p.ground, color: plate.ink }}>
      {specimen ? (
        <>
          <div
            style={{
              position: "absolute",
              top: "18%",
              left: "10%",
              right: "10%",
              paddingTop: 14,
              borderTop: "1px solid currentColor",
              display: "flex",
              justifyContent: "space-between",
              font: `500 ${Math.max(18, Math.min(width, height) * 0.023)}px monospace`,
              letterSpacing: "0.08em",
              opacity: 0.73,
            }}
          >
            <span>{plate.note}</span>
            <span>{`0${step + 1} / 04`}</span>
          </div>
          <div
            aria-hidden
            style={{
              position: "absolute",
              top: "83%",
              left: "10%",
              right: "10%",
              height: 8,
              borderBottom: "1px solid currentColor",
              opacity: 0.54,
              background: "repeating-linear-gradient(90deg,currentColor 0 1px,transparent 1px 6.25%)",
            }}
          />
        </>
      ) : null}
      <SemanticWord
        {...p}
        text={plate.text}
        at={specimen ? step * specimenFrames + specimenAt(p) : p.at}
        motionFrames={specimen ? specimenMove(p) : p.motionFrames}
        intent={plate.intent}
        colour={plate.ink}
      />
    </AbsoluteFill>
  );
};
