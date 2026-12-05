import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { cyrillicGroteskFont } from "../../../../lib/fonts-cyrillic";
import { useFittedFontSize } from "../../../text";
import { intentCurves, progress } from "../../../timing";
import type { Cue } from "../../types";
import { LightPortrait } from "../light/LightPortrait";
import { PREVIEW_CHIN, clamp01, placeInSafe, shareBox } from "./shared";

/**
 * A brand pill slides in beside the speaker when they name a product: a generic mark (a coloured rounded square with
 * the brand's initial, never a real logo file), the brand name and an optional small line ("link in bio"). Show a brand
 * only where it is spoken (fx:check FX_TRADEMARK); defaults and demos use an invented brand. `anchorX`/`anchorY` are a
 * point on the speaker; `offsetX`/`offsetY` place the pill from it inside the safe zone; `side` is where it slides from.
 */
export const logoLinkSchema = z.object({
  brand: z.string().min(1).max(24).default("Northwind"),
  /** Small second line under the name; empty for none. */
  detail: z.string().max(32).default(""),
  /** The mark's letter; empty takes the brand's first letter. */
  initial: z.string().max(2).default(""),
  markColor: z.string().default("#2F6BFF"),
  markInk: z.string().default("#FFFFFF"),
  pill: z.string().default("#F7F4EF"),
  ink: z.string().default("#17171A"),
  /** Pill width as a share of the frame width. */
  widthShare: z.number().min(0.3).max(0.74).default(0.52),
  side: z.enum(["left", "right"]).default("right"),
  anchorX: z.number().min(0).max(1920).default(PREVIEW_CHIN.x),
  anchorY: z.number().min(0).max(1920).default(PREVIEW_CHIN.y),
  offsetX: z.number().min(-900).max(900).default(80),
  offsetY: z.number().min(-900).max(900).default(190),
  inFrames: z.number().int().min(2).max(10).default(6),
  holdFrames: z.number().int().min(0).max(450).default(54),
  exitFrames: z.number().int().min(0).max(12).default(6),
  ground: z.string().default("portrait"),
});
export type LogoLinkProps = z.infer<typeof logoLinkSchema>;
export const logoLinkDefaults = logoLinkSchema.parse({});
export const logoLinkFrames = (p: LogoLinkProps) => p.inFrames + p.holdFrames + p.exitFrames;

const pillSize = (p: LogoLinkProps) => {
  const w = p.widthShare * 1080;
  return { w, h: Math.min(150, w * 0.25) };
};

export const logoLinkCentre = (p: LogoLinkProps) => {
  const { w, h } = pillSize(p);
  return placeInSafe(p, w, h);
};

export const logoLinkBox = (p: LogoLinkProps) => {
  const { w, h } = pillSize(p);
  return shareBox(logoLinkCentre(p), w, h);
};

/**
 * Slide (px, from the side), opacity, the mark's pop scale and the text's reveal (0..1) at `frame`: the pill brakes in
 * from its side, the mark lands a frame later with one overshoot, the name wipes in behind it.
 */
export const logoLinkState = (
  frame: number,
  p: LogoLinkProps,
): { slide: number; opacity: number; mark: number; text: number } => {
  const dir = p.side === "right" ? 1 : -1;
  if (frame < 0) return { slide: 90 * dir, opacity: 0, mark: 0, text: 0 };
  const exitAt = p.inFrames + p.holdFrames;
  if (p.exitFrames > 0 && frame >= exitAt) {
    const out = progress(frame, exitAt, p.exitFrames, intentCurves.snap);
    return { slide: 60 * dir * out, opacity: 1 - out, mark: 1, text: 1 };
  }
  const t = progress(frame + 1, 0, p.inFrames, intentCurves.brake);
  return {
    slide: 90 * dir * (1 - t),
    opacity: clamp01(progress(frame + 1, 0, 2, intentCurves.brake)),
    mark: progress(frame, 1, Math.max(2, p.inFrames - 1), intentCurves.punch),
    text: progress(frame, 1, Math.max(2, p.inFrames - 1), intentCurves.brake),
  };
};

export const logoLinkCues = (p: LogoLinkProps): Cue[] => [
  { frame: p.inFrames, kind: "land", weight: "hero", sfx: "pop", label: "brand pill lands" },
];

export const LogoLink: React.FC<LogoLinkProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const { w, h } = pillSize(p);
  const pad = h * 0.16;
  const markSize = h - pad * 2;
  const textW = w - markSize - pad * 3.2;
  const name = useFittedFontSize({
    text: p.brand,
    withinWidth: textW,
    fontFamily: cyrillicGroteskFont,
    fontWeight: 800,
  });
  const detailFit = useFittedFontSize({
    text: p.detail || " ",
    withinWidth: textW,
    fontFamily: cyrillicGroteskFont,
    fontWeight: 500,
  });
  const s = logoLinkState(frame, p);
  const centre = logoLinkCentre(p);
  const initial = (p.initial || p.brand.trim().charAt(0) || "N").toUpperCase();
  const nameSize = name === null ? 0 : Math.min(name, h * (p.detail ? 0.42 : 0.5));
  // The detail line reads at half size: at least 30 px at 1080 wide unless the fit needs it smaller.
  const detailSize = detailFit === null ? 0 : Math.min(detailFit, Math.max(30, h * 0.24));
  return (
    <AbsoluteFill>
      {p.ground === "portrait" ? (
        <LightPortrait />
      ) : p.ground !== "transparent" ? (
        <AbsoluteFill style={{ backgroundColor: p.ground }} />
      ) : null}
      {name === null || detailFit === null || s.opacity <= 0 ? null : (
        <div
          style={{
            position: "absolute",
            left: (centre.x - w / 2 + s.slide) * unit,
            top: (centre.y - h / 2) * unit,
            width: w * unit,
            height: h * unit,
            opacity: s.opacity,
            borderRadius: (h / 2) * unit,
            backgroundColor: p.pill,
            boxShadow: `0 ${8 * unit}px ${26 * unit}px rgba(0,0,0,0.26), 0 ${1 * unit}px ${3 * unit}px rgba(0,0,0,0.18)`,
            display: "flex",
            alignItems: "center",
            padding: `0 ${pad * 1.2 * unit}px 0 ${pad * unit}px`,
            boxSizing: "border-box",
            gap: pad * unit,
          }}
        >
          <div
            style={{
              width: markSize * unit,
              height: markSize * unit,
              flex: "none",
              borderRadius: markSize * 0.28 * unit,
              backgroundColor: p.markColor,
              color: p.markInk,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: cyrillicGroteskFont,
              fontWeight: 800,
              fontSize: markSize * 0.56 * unit,
              lineHeight: 1,
              transform: `scale(${s.mark})`,
              boxShadow: `inset 0 ${-3 * unit}px 0 rgba(0,0,0,0.14)`,
            }}
          >
            {initial}
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              minWidth: 0,
              clipPath: `inset(0 ${(1 - s.text) * 100}% 0 0)`,
              transform: `translateX(${(1 - s.text) * -16 * unit}px)`,
            }}
          >
            <div
              style={{
                fontFamily: cyrillicGroteskFont,
                fontWeight: 800,
                fontSize: nameSize * unit,
                lineHeight: 1.05,
                color: p.ink,
                whiteSpace: "pre",
                letterSpacing: "-0.01em",
              }}
            >
              {p.brand}
            </div>
            {p.detail ? (
              <div
                style={{
                  fontFamily: cyrillicGroteskFont,
                  fontWeight: 500,
                  fontSize: detailSize * unit,
                  lineHeight: 1.15,
                  color: p.ink,
                  opacity: 0.82,
                  whiteSpace: "pre",
                  marginTop: 2 * unit,
                }}
              >
                {p.detail}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};
