import React from "react";
import { AbsoluteFill, random, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { primaryFont } from "../../../../lib/fonts";
import { useFittedFontSize } from "../../../text";
import { scrapPlan } from "../../../text-modes";
import { splitGraphemes } from "../../../text-split";
import { intentCurves, progress } from "../../../timing";
import { FACE_NAMES, faceStyle } from "../../typography/faces";
import type { Cue } from "../../types";
import {
  anchorShape,
  centredBox,
  centreY,
  envelopeShape,
  exitProgress,
  SAFE_WIDTH_SHARE,
  fitShare,
  spreadShape,
} from "./shared";

/**
 * Cut-paper letters assembled behind the speaker: each letter on its own torn red scrap (some cream), in a face of its
 * own, slapped on from slightly large on twos in a seeded order, each on its own frame, with a paper shadow. The ransom
 * note look, loud: a hook or the punchy side of a contrast. Scrap shapes and faces come from `scrapPlan` (print-type).
 */
export const redCollageSchema = z.object({
  text: z.string().min(1).max(14).default("HOT TAKE"),
  /** Scrap fills, cycled with a seeded start; reds with one cream. */
  scraps: z.array(z.string()).min(1).max(6).default(["#d42a20", "#b3141c", "#e5493a", "#f3eee4"]),
  /** Ink on a light scrap, and the two inks alternated on red scraps. */
  inkOnLight: z.string().default("#c41d17"),
  inksOnRed: z.array(z.string()).min(1).max(3).default(["#fbf6ec", "#141414"]),
  widthShare: z.number().min(0.3).max(SAFE_WIDTH_SHARE).default(SAFE_WIDTH_SHARE),
  /** Largest tilt of a scrap in degrees. */
  tilt: z.number().min(0).max(20).default(9),
  /** Frames between two scraps landing. */
  step: z.number().int().min(1).max(8).default(2),
  seed: z.string().default("collage"),
  ...spreadShape,
  ...anchorShape({ anchorX: 540, anchorY: 720 }),
  ...envelopeShape({ inFrames: 2, holdFrames: 36, exitFrames: 6 }),
  /** Paints behind the letters in previews; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("#ece6da"),
});
export type RedCollageProps = z.infer<typeof redCollageSchema>;
export const redCollageDefaults = redCollageSchema.parse({});

/** Frames a scrap takes from first showing (large) to pressed down; on twos. */
const SLAP_FRAMES = 4;

/**
 * Each glyph's scrap (null for spaces) with its landing frame: the glyphs land in a seeded order, `step` frames apart,
 * the first one `inFrames + SLAP_FRAMES` in.
 */
export const redCollagePlan = (p: RedCollageProps) => {
  const glyphs = splitGraphemes(p.text);
  const plan = scrapPlan(glyphs, {
    at: 0,
    step: 1,
    faces: FACE_NAMES.length,
    colours: p.scraps.length,
    tilt: p.tilt,
    seed: p.seed,
  });
  const order = plan
    .map((scrap, i) => ({ i, key: scrap ? random(`${p.seed}-order-${i}`) : 2 }))
    .sort((a, b) => a.key - b.key || a.i - b.i);
  const rank = new Map(order.map((entry, k) => [entry.i, k]));
  return plan.map((scrap, i) =>
    scrap
      ? {
          ...scrap,
          land: p.inFrames + SLAP_FRAMES + rank.get(i)! * p.step,
          ink: random(`${p.seed}-ink-${i}`),
        }
      : null,
  );
};

/** The hit: the last scrap pressed down. */
export const redCollageHit = (p: RedCollageProps): number =>
  Math.max(p.inFrames + SLAP_FRAMES, ...redCollagePlan(p).flatMap((scrap) => (scrap ? [scrap.land] : [])));
export const redCollageFrames = (p: RedCollageProps): number => redCollageHit(p) + p.holdFrames + p.exitFrames;

/** Per glyph: shown, scale and extra tilt while slapped down (stepped on twos); the word's exit opacity. */
export const redCollageState = (
  frame: number,
  p: RedCollageProps,
): { scraps: ({ shown: boolean; scale: number; spin: number } | null)[]; opacity: number } => {
  const scraps = redCollagePlan(p).map((scrap) => {
    if (!scrap) return null;
    const from = scrap.land - SLAP_FRAMES;
    // Cut-out animation moves on twos: the pose changes every second frame.
    const stepped = from + Math.floor((frame - from) / 2) * 2;
    const t = progress(stepped, from, SLAP_FRAMES, intentCurves.brake);
    return { shown: frame >= from, scale: 1.35 - 0.35 * t, spin: 10 * (1 - t) * (scrap.rotate >= 0 ? 1 : -1) };
  });
  const out = exitProgress(frame, redCollageHit(p), p.holdFrames, p.exitFrames);
  return { scraps, opacity: 1 - out };
};

export const redCollageCues = (p: RedCollageProps): Cue[] => [
  { frame: p.inFrames + SLAP_FRAMES, kind: "land", weight: "support", sfx: "pop", label: "first scrap slaps on" },
  { frame: redCollageHit(p), kind: "hit", weight: "hero", sfx: "impact", label: "last scrap pressed down" },
];

/**
 * Share of the fitted size the scraps' letters take: set tight, the scraps' padding and the wide faces need the rest;
 * spread edge to edge, the letters have the head's gap between them, so they can take more of it.
 */
const scrapShare = (p: RedCollageProps) => (p.spread ? 0.8 : 0.62);
/** Scraps with mixed faces average about 0.78 em wide per glyph at 0.62; a scrap is about 1.2 em tall with its tilt. */
const sizeFor = (p: RedCollageProps) =>
  Math.min(
    ((fitShare(p) * 1080) / (Math.max(1, splitGraphemes(p.text).length) * 0.78)) * (scrapShare(p) / 0.62),
    1920 * 0.16,
  );

export const redCollageBox = (p: RedCollageProps) => {
  const h = sizeFor(p) * 1.25;
  return centredBox(p.anchorX, centreY(p.anchorY, p.align, h), p.widthShare * 1080, h);
};

const isLight = (hex: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return false;
  const n = parseInt(m[1]!, 16);
  return 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) > 170;
};

export const RedCollage: React.FC<RedCollageProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const glyphs = splitGraphemes(p.text);
  // Fitted on a heavy grotesk and kept to a share of it (scrapShare): the scraps' padding and the wide face take the rest.
  const fitted = useFittedFontSize({
    text: p.text.toUpperCase(),
    withinWidth: width * fitShare(p),
    fontFamily: primaryFont,
    fontWeight: 900,
  });
  if (fitted === null) return <AbsoluteFill style={{ backgroundColor: p.ground }} />;
  const size = Math.min(fitted * scrapShare(p), 1920 * 0.16 * unit);
  const plan = redCollagePlan(p);
  const s = redCollageState(frame, p);
  const boxW = width * p.widthShare;
  const h = size * 1.25;
  const top = centreY(p.anchorY, p.align, h / unit) * unit - h / 2;
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      <div
        style={{
          position: "absolute",
          left: p.anchorX * unit - boxW / 2,
          top,
          width: boxW,
          height: h,
          display: "flex",
          alignItems: "center",
          justifyContent: p.spread ? "space-between" : "center",
          gap: p.spread ? 0 : size * 0.03,
          opacity: s.opacity,
        }}
      >
        {glyphs.map((glyph, i) => {
          const scrap = plan[i];
          const pose = s.scraps[i];
          if (!scrap || !pose)
            return <span key={i} style={{ display: "inline-block", flexShrink: 0, width: size * 0.4 }} />;
          const face = faceStyle(FACE_NAMES[scrap.face]!);
          const fill = p.scraps[scrap.colour]!;
          const ink = isLight(fill)
            ? p.inkOnLight
            : p.inksOnRed[Math.floor(scrap.ink * p.inksOnRed.length) % p.inksOnRed.length]!;
          return (
            <span
              key={i}
              style={{
                position: "relative",
                display: "inline-block",
                // Every scrap keeps its place from the start (hidden until it lands), so nothing reflows.
                visibility: pose.shown ? "visible" : "hidden",
                transform: `translateY(${scrap.lift * size}px) rotate(${scrap.rotate + pose.spin}deg) scale(${pose.scale})`,
                filter: `drop-shadow(0 ${size * 0.03}px ${size * 0.035}px rgba(0,0,0,0.32))`,
              }}
            >
              <span style={{ position: "absolute", inset: 0, backgroundColor: fill, clipPath: scrap.clip }} />
              <span
                style={{
                  position: "relative",
                  display: "inline-block",
                  fontFamily: face.fontFamily,
                  fontWeight: face.fontWeight,
                  fontVariationSettings: face.fontVariationSettings,
                  fontSize: size,
                  lineHeight: 1,
                  padding: `${size * 0.1}px ${size * 0.11}px`,
                  color: ink,
                }}
              >
                {glyph.toUpperCase()}
              </span>
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
