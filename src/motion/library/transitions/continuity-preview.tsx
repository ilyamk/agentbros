import type { TransitionPresentation } from "@remotion/transitions";
import React from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";
import { z } from "zod";
import { displayFont, primaryFont } from "../../../lib/fonts";
import { demoCutCue, TransitionDemo } from "./demo";
import type { SfxKind } from "../types";

export const CONTINUITY_PREVIEW_FRAMES = 90;
export const continuityTiming = {
  transitionFrames: z.number().int().min(8).max(60),
  seamFrame: z.number().int().min(0).optional(),
};
export const anchor = z.number().min(0).max(1);
export const cssHex = z.string().regex(/^#[\da-f]{6}$/i);

export const continuityCue = (
  props: { transitionFrames: number; seamFrame?: number },
  peak: number,
  sfx: SfxKind,
  label: string,
) => demoCutCue(CONTINUITY_PREVIEW_FRAMES, props.transitionFrames, peak, sfx, label, props.seamFrame);

type Palette = {
  ground: string;
  ink: string;
  accent: string;
  muted: string;
};

export const continuityPalettes = {
  dune: { ground: "#ECD7B5", ink: "#29170D", accent: "#BCD3EF", muted: "#B5835D" },
  infrared: { ground: "#26110D", ink: "#FBE9D6", accent: "#F7673D", muted: "#684636" },
  mint: { ground: "#D5E1D7", ink: "#101D1C", accent: "#3F5A54", muted: "#9AAEA5" },
  tide: { ground: "#0A2025", ink: "#DBF7EB", accent: "#91CDBB", muted: "#376961" },
  ultramarine: { ground: "#14166A", ink: "#E5E7FF", accent: "#7F90FF", muted: "#3C42B6" },
  pearl: { ground: "#E7E5ED", ink: "#211D38", accent: "#B292D9", muted: "#BAB0CA" },
};

type Artwork = "iris" | "ridges" | "sphere" | "cutaway" | "horizon" | "foil";

/** Composed original plates for previews. Layout uses the short side so the artwork reads in portrait. */
export const ContinuityPlate: React.FC<{
  palette: Palette;
  art: Artwork;
  title: string;
  detail: string;
}> = ({ palette, art, title, detail }) => {
  const { width, height } = useVideoConfig();
  const u = Math.min(width, height) / 1080;
  const ink = palette.ink;
  const accent = palette.accent;
  const muted = palette.muted;
  const wide = width / height > 1.2;
  const disc = (wide ? 760 : 710) * u;
  return (
    <AbsoluteFill style={{ overflow: "hidden", backgroundColor: palette.ground }}>
      <AbsoluteFill
        style={{
          opacity: 0.5,
          background: `radial-gradient(ellipse at 63% 38%, ${muted}, transparent 70%)`,
        }}
      />
      {art === "ridges" && (
        <AbsoluteFill
          style={{ alignItems: "center", justifyContent: "center", transform: "rotate(-28deg) scale(1.6)" }}
        >
          {Array.from({ length: 19 }, (_, index) => (
            <div
              key={index}
              style={{
                height: `${2 + index * 0.13}%`,
                background: `linear-gradient(180deg, ${muted}, ${palette.ground} 18%, ${palette.ground} 55%, ${accent} 94%, ${muted})`,
                opacity: 0.84 - index * 0.012,
              }}
            />
          ))}
        </AbsoluteFill>
      )}
      {art === "horizon" && (
        <AbsoluteFill>
          <div
            style={{
              position: "absolute",
              inset: "55% 0 0",
              background: `linear-gradient(10deg, ${palette.ground} 30%, ${muted} 80%, ${accent})`,
              clipPath: "polygon(0 25%, 40% 16%, 60% 0, 80% 19%, 100% 27%, 100% 100%, 0 100%)",
            }}
          />
          <div
            style={{
              position: "absolute",
              height: disc * 0.46,
              width: disc * 0.46,
              borderRadius: "50%",
              top: "16%",
              left: "50%",
              transform: "translateX(-50%)",
              background: `linear-gradient(138deg, ${accent}, ${muted})`,
              boxShadow: `0 0 ${80 * u}px ${accent}55`,
            }}
          />
        </AbsoluteFill>
      )}
      {art !== "ridges" && art !== "horizon" && (
        <div
          style={{
            position: "absolute",
            left: wide ? "61%" : "50%",
            top: "46%",
            width: disc,
            height: disc,
            transform: "translate(-50%, -50%)",
            borderRadius: "50%",
            background:
              art === "foil"
                ? `conic-gradient(from 50deg, ${palette.ground}, ${accent}, ${muted}, ${ink}, ${accent}, ${palette.ground}, ${accent}, ${palette.ground})`
                : art === "cutaway"
                  ? `repeating-conic-gradient(from 4deg, ${palette.ground} 0 15deg, ${muted} 16deg, ${accent} 18deg, ${palette.ground} 20deg)`
                  : `radial-gradient(circle at 36% 30%, ${accent}, ${muted} 47%, ${palette.ground} 83%, ${accent})`,
            border: `1px solid ${accent}`,
            boxShadow: `inset 0 0 ${disc * 0.08}px ${palette.ground}, 0 ${disc * 0.05}px ${disc * 0.12}px #0005`,
            overflow: "hidden",
          }}
        >
          {(art === "iris" || art === "cutaway") &&
            Array.from({ length: 7 }, (_, index) => (
              <div
                key={index}
                style={{
                  position: "absolute",
                  inset: `${3 + index * 4.1}%`,
                  borderRadius: "50%",
                  border: `1px solid ${accent}`,
                  background: `conic-gradient(from ${index * 65}deg, ${palette.ground}, transparent 90deg, ${muted} 210deg, ${palette.ground})`,
                  boxShadow: `inset 0 ${8 * u}px ${24 * u}px #0005`,
                }}
              />
            ))}
        </div>
      )}
      <div
        style={{
          position: "absolute",
          left: "7%",
          right: "7%",
          bottom: "8%",
          color: ink,
          textShadow: art === "ridges" ? `0 0 ${12 * u}px ${palette.ground}AA` : undefined,
        }}
      >
        <div style={{ fontFamily: primaryFont, fontWeight: 600, fontSize: 26 * u, letterSpacing: "0.12em" }}>
          {detail}
        </div>
        <div
          style={{
            marginTop: 12 * u,
            fontFamily: displayFont,
            fontSize: 113 * u,
            fontWeight: 700,
            letterSpacing: "-0.065em",
            lineHeight: 0.94,
          }}
        >
          {title}
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const ContinuityDemo = <P extends Record<string, unknown>>({
  presentation,
  frames,
  before,
  after,
}: {
  presentation: TransitionPresentation<P>;
  frames: number;
  before: React.ReactNode;
  after: React.ReactNode;
}) => (
  <TransitionDemo
    presentation={presentation}
    transitionFrames={frames}
    totalFrames={CONTINUITY_PREVIEW_FRAMES}
    before={before}
    after={after}
  />
);
