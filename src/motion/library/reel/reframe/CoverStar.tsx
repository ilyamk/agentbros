import { PrintPortrait } from "../../scenes/PrintPortrait";
import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { primaryFont } from "../../../../lib/fonts";
import { cyrillicCondensedFont } from "../../../../lib/fonts-cyrillic";
import { useFittedFontSize, useFittedLinesFontSize } from "../../../text";
import { intentCurves, progress } from "../../../timing";
import type { Cue } from "../../types";
import { REFRAME_PALETTE, SAFE, type Box } from "./reframe-math";

/**
 * `re-cover-star`: a magazine cover made of the picture itself. A huge invented masthead ("CREATOR") drops in letter by
 * letter at the top of the frame on the `behind-subject` layer, so the speaker's head stands in front of it as on a
 * cover; `re-cover-star-lines`, the front half, sets cover lines low beside the body and a round sticker, clear of the
 * face. Generic: no real magazine's name, logo or layout.
 */

export const reCoverStarSchema = z.object({
  /**
   * The masthead: one invented word. Six to eight letters read best: a centred head covers the middle two, the outer
   * letters carry the word, as on a real cover (a four-letter word loses half of itself behind the hair).
   */
  text: z.string().min(1).max(10).default("CREATOR"),
  color: z.string().default(REFRAME_PALETTE.accent),
  /** The masthead's band, as shares of the frame height: from the safe zone's top. */
  top: z.number().min(0.1).max(0.3).default(SAFE.top),
  height: z.number().min(0.08).max(0.26).default(0.2),
  /** Share of the frame width the masthead spans (inside the safe zone at 0.74). */
  widthShare: z.number().min(0.4).max(0.74).default(0.74),
  letterFrames: z.number().int().min(3).max(16).default(8),
  /** Frames between letters as they drop. */
  staggerFrames: z.number().int().min(0).max(6).default(2),
  holdFrames: z.number().int().min(0).max(450).default(70),
  exitFrames: z.number().int().min(0).max(20).default(8),
  /** Paints behind the masthead in previews; an overlay sets "transparent". */
  ground: z.string().default(REFRAME_PALETTE.mist),
});
export type ReCoverStarProps = z.infer<typeof reCoverStarSchema>;
export const reCoverStarDefaults = reCoverStarSchema.parse({});

/** The frame the last letter lands (the hero). */
export const coverMastheadLandFrame = (p: ReCoverStarProps) =>
  (Array.from(p.text).length - 1) * p.staggerFrames + p.letterFrames;
export const reCoverStarFrames = (p: ReCoverStarProps) => coverMastheadLandFrame(p) + p.holdFrames + p.exitFrames;

/** Per letter: how far it has dropped into place (0 above its mask, 1 in place); the masthead's opacity. */
export const reCoverStarState = (frame: number, p: ReCoverStarProps) => {
  const letters = Array.from(p.text).map((_, index) =>
    progress(frame, index * p.staggerFrames, p.letterFrames, intentCurves.brake),
  );
  const exitAt = coverMastheadLandFrame(p) + p.holdFrames;
  const opacity = p.exitFrames > 0 ? 1 - progress(frame, exitAt, p.exitFrames, intentCurves.snap) : 1;
  return { letters, opacity };
};

export const reCoverStarCues = (p: ReCoverStarProps): Cue[] => [
  { frame: coverMastheadLandFrame(p), kind: "land", weight: "hero", sfx: "impact", label: "masthead lands" },
];

export const reCoverStarBox = (p: ReCoverStarProps): Box => ({
  x: (1 - p.widthShare) / 2,
  y: p.top,
  w: p.widthShare,
  h: p.height,
});

export const ReCoverStar: React.FC<ReCoverStarProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const text = p.text.toUpperCase();
  const box = reCoverStarBox(p);
  const fitted = useFittedLinesFontSize({
    lines: [text],
    withinWidth: box.w * width,
    fontFamily: cyrillicCondensedFont,
    fontWeight: 900,
    letterSpacing: "-0.01em",
  });
  const state = reCoverStarState(frame, p);
  if (fitted === null) return <AbsoluteFill style={{ backgroundColor: p.ground }} />;
  // Capitals of this face stand about 0.72 of the size: fit the band's height too.
  const size = Math.min(fitted, (box.h * height) / 0.8);
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      <div
        style={{
          position: "absolute",
          left: box.x * width,
          top: box.y * height,
          width: box.w * width,
          height: box.h * height,
          overflow: "hidden",
          display: "flex",
          justifyContent: "center",
          alignItems: "flex-start",
          opacity: state.opacity,
        }}
      >
        {Array.from(text).map((letter, index) => (
          <span
            key={index}
            style={{
              display: "inline-block",
              fontFamily: cyrillicCondensedFont,
              fontWeight: 900,
              fontSize: size,
              lineHeight: 0.8,
              letterSpacing: "-0.01em",
              color: p.color,
              whiteSpace: "pre",
              transform: `translateY(${-(1 - (state.letters[index] ?? 1)) * 105}%)`,
            }}
          >
            {letter}
          </span>
        ))}
      </div>
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------ cover lines ------------------------------- */

export const reCoverStarLinesSchema = z.object({
  /** A small chip above the cover line; empty for none. */
  kicker: z.string().max(20).default("EXCLUSIVE"),
  /** The main cover line, one to three short lines ("\n" breaks them). */
  text: z.string().min(1).max(60).default("HOW I FILM\nA WEEK OF REELS\nIN ONE HOUR"),
  /** A smaller line under it; empty for none. */
  sub: z.string().max(40).default("+ the setup I actually use"),
  /** The round sticker's word; empty for none. */
  sticker: z.string().max(8).default("NEW"),
  ink: z.string().default(REFRAME_PALETTE.navy),
  accent: z.string().default(REFRAME_PALETTE.accent),
  paper: z.string().default(REFRAME_PALETTE.cream),
  /** The lines' block, as shares of the frame: low on the left, beside the body, clear of the face. */
  x: z.number().min(SAFE.left).max(0.5).default(SAFE.left),
  top: z.number().min(0.45).max(0.7).default(0.55),
  widthShare: z.number().min(0.3).max(0.6).default(0.5),
  bottom: z.number().min(0.6).max(SAFE.bottom).default(0.78),
  delayFrames: z.number().int().min(0).max(30).default(10),
  inFrames: z.number().int().min(3).max(20).default(8),
  staggerFrames: z.number().int().min(1).max(8).default(3),
  holdFrames: z.number().int().min(0).max(450).default(56),
  exitFrames: z.number().int().min(0).max(20).default(8),
  /** Paints behind the lines in previews; an overlay sets "transparent". */
  ground: z.string().default(REFRAME_PALETTE.mist),
});
export type ReCoverStarLinesProps = z.infer<typeof reCoverStarLinesSchema>;
export const reCoverStarLinesDefaults = reCoverStarLinesSchema.parse({});

/** Reading order: kicker, each line, sub, then the sticker; returns each element's start frame. */
const coverLineStarts = (p: ReCoverStarLinesProps) => {
  const lines = p.text.split("\n").length;
  const starts = Array.from({ length: lines + 3 }, (_, index) => p.delayFrames + index * p.staggerFrames);
  return {
    kicker: starts[0]!,
    lines: starts.slice(1, lines + 1),
    sub: starts[lines + 1]!,
    sticker: starts[lines + 2]!,
  };
};

/** The sticker lands (the hero): the last element in reading order. */
export const coverStickerLandFrame = (p: ReCoverStarLinesProps) => coverLineStarts(p).sticker + p.inFrames;
export const reCoverStarLinesFrames = (p: ReCoverStarLinesProps) =>
  coverStickerLandFrame(p) + p.holdFrames + p.exitFrames;

export const reCoverStarLinesState = (frame: number, p: ReCoverStarLinesProps) => {
  const starts = coverLineStarts(p);
  const rise = (start: number) => progress(frame, start, p.inFrames, intentCurves.brake);
  const exitAt = coverStickerLandFrame(p) + p.holdFrames;
  return {
    kicker: rise(starts.kicker),
    lines: starts.lines.map(rise),
    sub: rise(starts.sub),
    sticker: progress(frame, starts.sticker, p.inFrames, intentCurves.punch),
    opacity: p.exitFrames > 0 ? 1 - progress(frame, exitAt, p.exitFrames, intentCurves.snap) : 1,
  };
};

export const reCoverStarLinesCues = (p: ReCoverStarLinesProps): Cue[] => [
  {
    frame: coverLineStarts(p).lines[0]! + p.inFrames,
    kind: "land",
    weight: "support",
    sfx: "tick",
    label: "cover line",
  },
  { frame: coverStickerLandFrame(p), kind: "land", weight: "hero", sfx: "pop", label: "sticker lands" },
];

/** The sticker's box: a circle at the right, at the lines' height. */
export const coverStickerBox = (p: ReCoverStarLinesProps): Box => {
  const d = 0.17;
  return { x: SAFE.right - d, y: p.top, w: d, h: (d * 1080) / 1920 };
};

/** The lines' block and the sticker together, for the checks. */
export const reCoverStarLinesBox = (p: ReCoverStarLinesProps): Box => {
  const sticker = coverStickerBox(p);
  const right = p.sticker ? sticker.x + sticker.w : p.x + p.widthShare;
  return { x: p.x, y: p.top, w: right - p.x, h: p.bottom - p.top };
};

export const ReCoverStarLines: React.FC<ReCoverStarLinesProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const lines = p.text.toUpperCase().split("\n");
  const fitted = useFittedLinesFontSize({
    lines,
    withinWidth: p.widthShare * width,
    fontFamily: cyrillicCondensedFont,
    fontWeight: 900,
  });
  // The sub stays one line: fitted to the block's width, at most 1.05 of the chip's size.
  const subFit = useFittedFontSize({
    text: p.sub || " ",
    withinWidth: p.widthShare * width,
    fontFamily: primaryFont,
    fontWeight: 600,
  });
  const state = reCoverStarLinesState(frame, p);
  if (fitted === null || subFit === null) return <AbsoluteFill style={{ backgroundColor: p.ground }} />;
  const blockH = (p.bottom - p.top) * height;
  // The chip and the sub keep a 0.04-width floor (43 px at 1080) so they read at half size.
  const small = Math.round(width * 0.04);
  // Room for the chip (about 1.7 small with its padding), the sub (1.3 small) and three gaps; the line takes the rest.
  const size = Math.min(fitted, (blockH - small * 4.3) / (lines.length * 0.95));
  const sticker = coverStickerBox(p);
  const stickerD = sticker.w * width;
  const shadow = `0 ${width * 0.002}px ${width * 0.012}px rgba(242,234,219,0.55)`;
  const masked = (t: number, children: React.ReactNode, key: string | number) => (
    <div key={key} style={{ overflow: "hidden", flexShrink: 0 }}>
      <div style={{ transform: `translateY(${(1 - t) * 105}%)` }}>{children}</div>
    </div>
  );
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      <AbsoluteFill style={{ opacity: state.opacity }}>
        <div
          style={{
            position: "absolute",
            left: p.x * width,
            top: p.top * height,
            width: p.widthShare * width,
            height: blockH,
            display: "flex",
            flexDirection: "column",
            justifyContent: "flex-end",
            alignItems: "flex-start",
            gap: small * 0.4,
          }}
        >
          {p.kicker
            ? masked(
                state.kicker,
                <div
                  style={{
                    fontFamily: primaryFont,
                    fontWeight: 800,
                    fontSize: small,
                    letterSpacing: "0.16em",
                    color: p.paper,
                    backgroundColor: p.accent,
                    padding: `${small * 0.25}px ${small * 0.55}px`,
                    borderRadius: small * 0.2,
                  }}
                >
                  {p.kicker.toUpperCase()}
                </div>,
                "kicker",
              )
            : null}
          <div>
            {lines.map((line, index) =>
              masked(
                state.lines[index] ?? 1,
                <div
                  style={{
                    fontFamily: cyrillicCondensedFont,
                    fontWeight: 900,
                    fontSize: size,
                    lineHeight: 0.95,
                    color: p.ink,
                    whiteSpace: "pre",
                    textShadow: shadow,
                  }}
                >
                  {line}
                </div>,
                index,
              ),
            )}
          </div>
          {p.sub
            ? masked(
                state.sub,
                <div
                  style={{
                    fontFamily: primaryFont,
                    fontWeight: 600,
                    fontSize: Math.min(small * 1.05, subFit),
                    color: p.ink,
                    whiteSpace: "nowrap",
                    textShadow: shadow,
                  }}
                >
                  {p.sub}
                </div>,
                "sub",
              )
            : null}
        </div>
        {p.sticker ? (
          <div
            style={{
              position: "absolute",
              left: sticker.x * width,
              top: sticker.y * height,
              width: stickerD,
              height: stickerD,
              borderRadius: "50%",
              backgroundColor: p.accent,
              color: p.paper,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: cyrillicCondensedFont,
              fontWeight: 900,
              fontSize: stickerD * (0.62 / Math.max(2.4, p.sticker.length * 0.62)),
              transform: `rotate(-10deg) scale(${state.sticker})`,
              boxShadow: `0 ${width * 0.004}px ${width * 0.018}px rgba(0,0,0,0.25)`,
            }}
          >
            {p.sticker.toUpperCase()}
          </div>
        ) : null}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** Keep the transparent timeline layer independent of the demonstration portrait. */
export const ReCoverStarPreview: React.FC<ReCoverStarProps> = (p) =>
  p.ground === "transparent" ? (
    <ReCoverStar {...p} />
  ) : (
    <PrintPortrait ground={p.ground} top={p.top + p.height * 0.7} push={0.9}>
      <ReCoverStar {...p} ground="transparent" />
    </PrintPortrait>
  );

/** On a timeline the cover lines draw themselves; their sheet shows them on their `ground`. */
export const ReCoverStarLinesPreview: React.FC<ReCoverStarLinesProps> = (p) =>
  p.ground === "transparent" ? (
    <ReCoverStarLines {...p} />
  ) : (
    <AbsoluteFill>
      <ReCoverStarPreview {...reCoverStarDefaults} ground={p.ground} />
      <AbsoluteFill style={{ background: "linear-gradient(transparent 45%,#101520aa 62%,#10152099)" }} />
      <ReCoverStarLines {...p} ground="transparent" ink={p.paper} />
    </AbsoluteFill>
  );
