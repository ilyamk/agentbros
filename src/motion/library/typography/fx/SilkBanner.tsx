import React, { useId } from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { z } from "zod";
import { mixHex } from "../../../text-modes";
import type { Cue } from "../../types";
import { FACE_NAMES, faceRun, faceStyle } from "../faces";
import { useTextWidths } from "../fit";
import { Stage, resolveInk, useSafeArea } from "../Stage";
import {
  GUST_RISE,
  SILK_UNFURL,
  type SilkTiming,
  silkAmplitude,
  silkDuration,
  silkPhase,
  silkShade,
  silkStillFrame,
  silkUnfurl,
  silkWave,
} from "./silk-plan";

export const silkBannerSchema = z.object({
  /** One to three lines of the headline, broken by hand. */
  lines: z.array(z.string().min(1)).min(1).max(3),
  face: z.enum(FACE_NAMES),
  /** Colour of the cloth, or "none" for the type alone. */
  clothColor: z.string(),
  /** Ink; "auto" picks the ink that reads on the cloth (or the ground). */
  ink: z.string(),
  /** A colour, or "transparent" over footage. */
  ground: z.string(),
  grain: z.number().min(0).max(0.2),
  startFrame: z.number().int().nonnegative(),
  /** Frame a gust doubles the ripple for 20 frames; set past the end for none. */
  gustFrame: z.number().int().nonnegative(),
  /** Let the cloth settle flat and still for the final hold. */
  calm: z.boolean(),
  /** Frame the cloth starts to settle. */
  calmStart: z.number().int().nonnegative(),
  /** Frames it takes to settle. */
  calmFrames: z.number().int().min(6).max(120),
  /** Frames the end holds (at least 20). */
  endHold: z.number().int().min(20).max(300),
  /** Ripple height as a share of the cloth's height. */
  amplitude: z.number().min(0).max(0.4),
  /** Waves across the cloth. */
  waves: z.number().min(0.3).max(4),
  /** Cloth width as a share of the safe width. */
  width: z.number().min(0.4).max(1),
  /** Seed of the noise in the ripple. */
  seed: z.string(),
});

export type SilkBannerProps = z.infer<typeof silkBannerSchema>;

const timingOf = (p: SilkBannerProps): SilkTiming => ({
  startFrame: p.startFrame,
  gustFrame: p.gustFrame,
  calm: p.calm,
  calmStart: p.calmStart,
  calmFrames: p.calmFrames,
  endHold: p.endHold,
});

const SLICE = 6;

/**
 * A headline printed on soft cloth that ripples in a breeze: a travelling wave with slow noise lifts and drops each
 * column of cloth and the letters with it, folds lighter where they rise and darker in the troughs. A gust doubles the
 * ripple for a moment; with `calm` the cloth settles flat and still so the line reads cleanly at the end.
 */
export const SilkBanner: React.FC<SilkBannerProps> = (p) => {
  const frame = useCurrentFrame();
  const safe = useSafeArea();
  const gradient = `silk-${useId().replace(/[^A-Za-z0-9_-]/g, "")}`;
  const set = faceStyle(p.face);
  const upper = set.textTransform === "uppercase";
  const texts = p.lines.map((line) => (upper ? line.toUpperCase() : line));
  const measured = useTextWidths(
    p.lines.map((line) => faceRun(p.face, line)),
    100,
  );
  if (measured === null || frame < p.startFrame)
    return (
      <Stage background={p.ground} grain={p.grain}>
        {null}
      </Stage>
    );

  const timing = timingOf(p);
  const cloth = p.clothColor !== "none";
  const maxW = safe.width * p.width;
  const lineH = 1.06;
  const padY = cloth ? 0.42 : 0.1;
  const padX = cloth ? 0.5 : 0.1;
  const widest = Math.max(...measured, 1) / 100;
  // The widest line plus its margins fills the cloth; the block of lines must fit a share of the safe height. The
  // cloth then hugs the type, so a short headline in landscape is not lost on a wide sheet.
  const cap = (safe.height * (safe.vertical ? 0.5 : 0.66)) / (p.lines.length * lineH + padY * 2);
  const size = Math.min(cap, maxW / (widest + padX * 2));
  const clothW = Math.min(maxW, size * (widest + padX * 2));
  const clothH = size * (p.lines.length * lineH + padY * 2);
  const left = safe.side + (safe.width - clothW) / 2;
  const top = safe.top + (safe.height - clothH) / 2;
  const ink = resolveInk(p.ink, cloth ? p.clothColor : p.ground);
  const amp = p.amplitude * clothH * silkAmplitude(frame, timing);
  const phase = silkPhase(frame, timing);
  const unfurled = frame >= p.startFrame + SILK_UNFURL;

  const block = (offsetX: number, colour: string) => (
    <div
      style={{
        position: "absolute",
        left: -offsetX,
        top: 0,
        width: clothW,
        height: clothH,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: set.fontFamily,
        fontWeight: set.fontWeight,
        fontVariationSettings: set.fontVariationSettings,
        letterSpacing: set.letterSpacing,
        fontSize: size,
        lineHeight: lineH,
        whiteSpace: "pre",
        color: colour,
      }}
    >
      {texts.map((line, i) => (
        <div key={i}>{line}</div>
      ))}
    </div>
  );

  // Flat and fully unfurled: draw it whole, with no slices, so the held end frame is seamless.
  if (amp === 0 && unfurled)
    return (
      <Stage background={p.ground} grain={p.grain}>
        <AbsoluteFill>
          <div
            style={{
              position: "absolute",
              left,
              top,
              width: clothW,
              height: clothH,
              backgroundColor: cloth ? p.clothColor : undefined,
              overflow: "hidden",
            }}
          >
            {block(0, ink)}
          </div>
        </AbsoluteFill>
      </Stage>
    );

  const n = Math.ceil(clothW / SLICE);
  const w = clothW / n;
  const edges = Array.from({ length: n + 1 }, (_, i) => amp * silkWave(i / n, phase, p.waves, p.seed));
  const columns = Array.from({ length: n }, (_, i) => {
    const s = (i + 0.5) / n;
    const shade = silkShade((edges[i + 1]! - edges[i]!) / w);
    const unfurl = silkUnfurl(frame, s, timing);
    const drop = (1 - unfurl) * size * 0.35;
    return { i, shade, unfurl, drop };
  });
  // The cloth is one outline with a gradient whose stops follow each edge's shade and unfurl, so it has no seams.
  const edgeLook = edges.map((_, i) => {
    const slope = (edges[Math.min(n, i + 1)]! - edges[Math.max(0, i - 1)]!) / (w * (i === 0 || i === n ? 1 : 2));
    const unfurl = silkUnfurl(frame, i / n, timing);
    return { shade: silkShade(slope), unfurl, y: edges[i]! + (1 - unfurl) * size * 0.35 };
  });
  const outline = [
    ...edgeLook.map((edge, i) => `${(i * w).toFixed(2)},${edge.y.toFixed(2)}`),
    ...edgeLook.map((edge, i) => `${(i * w).toFixed(2)},${(edge.y + clothH).toFixed(2)}`).reverse(),
  ].join(" ");
  const tone = (colour: string, shade: number) =>
    shade >= 0 ? mixHex(colour, "#FFFFFF", shade) : mixHex(colour, "#000000", -shade);

  return (
    <Stage background={p.ground} grain={p.grain}>
      <AbsoluteFill>
        <div style={{ position: "absolute", left, top, width: clothW, height: clothH }}>
          {cloth ? (
            <svg width={clothW} height={clothH} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
              <defs>
                <linearGradient id={gradient} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={clothW} y2={0}>
                  {edgeLook.map((edge, i) => (
                    <stop
                      key={i}
                      offset={(i / n).toFixed(5)}
                      stopColor={tone(p.clothColor, edge.shade)}
                      stopOpacity={edge.unfurl}
                    />
                  ))}
                </linearGradient>
              </defs>
              <polygon points={outline} fill={`url(#${gradient})`} />
            </svg>
          ) : null}
          {columns.map(({ i, shade, unfurl, drop }) => {
            if (unfurl <= 0) return null;
            const y0 = edges[i]! + drop;
            const slope = Math.atan2(edges[i + 1]! - edges[i]!, w);
            return (
              <div
                key={i}
                style={{
                  position: "absolute",
                  left: i * w,
                  top: y0,
                  width: w + 0.75,
                  height: clothH,
                  overflow: "hidden",
                  transformOrigin: "0 0",
                  transform: `skewY(${slope.toFixed(5)}rad)`,
                  opacity: unfurl,
                }}
              >
                {block(i * w, tone(ink, shade * (cloth ? 1 : 1.6)))}
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    </Stage>
  );
};

export const silkBannerDefaults: SilkBannerProps = {
  lines: ["Made to", "move you"],
  face: "serif",
  clothColor: "#E9E2D3",
  ink: "auto",
  ground: "#1B1A1F",
  grain: 0.04,
  startFrame: 6,
  gustFrame: 50,
  calm: true,
  calmStart: 86,
  calmFrames: 30,
  endHold: 30,
  amplitude: 0.09,
  waves: 1.3,
  width: 0.9,
  seed: "silk",
};

export const silkBannerFrames = (p: SilkBannerProps): number => silkDuration(timingOf(p));

export const silkBannerCues = (p: SilkBannerProps): Cue[] => {
  const t = timingOf(p);
  const end = silkDuration(t);
  const cues: Cue[] = [];
  if (p.gustFrame + GUST_RISE < end)
    cues.push({ frame: p.gustFrame + GUST_RISE, kind: "peak", sfx: "whoosh", weight: "hero", label: "gust" });
  cues.push({
    frame: p.calm ? silkStillFrame(t) : p.startFrame + SILK_UNFURL,
    kind: "reveal",
    sfx: "none",
    weight: cues.length ? "support" : "hero",
    label: p.calm ? "cloth settles flat" : "cloth unfurled",
  });
  return cues;
};
