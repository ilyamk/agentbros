import React, { useId } from "react";
import { AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { progress } from "../../timing";
import type { Cue } from "../types";
import { localAssetSchema, spreadAt } from "./interface-motion-plan";

const layerSchema = z.object({ src: localAssetSchema, title: z.string().trim().min(1).max(32) }).strict();
export const layerStudySchema = z
  .object({
    /** Co-registered artwork, back to front, with alpha on every layer in front of the base. */
    layers: z.array(layerSchema).min(2).max(5).optional(),
    aspect: z.number().min(0.55).max(2.4),
    start: z.number().int().nonnegative(),
    travel: z.number().int().min(12).max(90),
    hold: z.number().int().min(15).max(180),
    ground: z.string(),
    ink: z.string(),
    title: z.string().min(1).max(36),
  })
  .strict();

type LayerStudyProps = z.infer<typeof layerStudySchema>;
export const layerStudyDefaults = {
  aspect: 1.45,
  start: 24,
  travel: 36,
  hold: 43,
  title: "Field Atlas",
  ground: "#1B2525",
  ink: "#F0ECD8",
} satisfies LayerStudyProps;

export const layerStudyDuration = (p: LayerStudyProps) => p.start + p.travel * 2 + p.hold + 30;
export const layerStudyCues = (p: LayerStudyProps): Cue[] => [
  { frame: p.start, kind: "reveal", sfx: "none", label: "Separate the layers" },
  { frame: p.start + p.travel, kind: "land", sfx: "none", label: "Hold the layers apart" },
  { frame: p.start + p.travel * 2 + p.hold, kind: "land", sfx: "none", label: "Register the layers" },
];

const layers = ["01 Base", "02 Contours", "03 Route"] as const;

const AtlasSheet: React.FC<{ index: number }> = ({ index }) => {
  const paper = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 580 400" preserveAspectRatio="none" width="100%" height="100%" aria-hidden>
      {index === 0 ? (
        <>
          <defs>
            <linearGradient id={paper} x1="0" x2="1" y1="0" y2="1">
              <stop stopColor="#EFECDC" />
              <stop offset="1" stopColor="#C1C8A9" />
            </linearGradient>
          </defs>
          <rect width="580" height="400" fill={`url(#${paper})`} />
          <path d="M42 111h496v238H42Z" fill="#B0C6B7" stroke="#687E71" />
          <g fill="#1E3832">
            <text x="42" y="65" fontFamily="Georgia, serif" fontSize="34" letterSpacing="-1.1">
              Inland Waters
            </text>
            <text x="43" y="88" fontFamily="monospace" fontSize="8" letterSpacing="1.7">
              CONTOUR SURVEY
            </text>
          </g>
          <path d="M48 321c132-8 137-44 232-37 103 7 126-83 250-132v191H48Z" fill="#CFBD94" opacity=".68" />
        </>
      ) : null}
      {index === 1 ? (
        <g transform="translate(43 116)" fill="none" stroke="#375D50" strokeWidth="1.05" opacity=".77">
          {Array.from({ length: 12 }, (_, i) => (
            <path
              key={i}
              d={`M8 ${224 - 11.8 * i}c94 -6 118 -42 196 -39S${405 - i * 7} ${135 - i * 9} 486 ${44 - i * 3.7}`}
            />
          ))}
          <path d="M8 210h480M34 16v205M162 16v205M288 16v205M412 16v205M8 154h480M8 94h480M8 34h480" opacity=".31" />
        </g>
      ) : null}
      {index === 2 ? (
        <g transform="translate(44 112)">
          <path d="m107 171 48-38 79-8 75-39 61-32 57-25" stroke="#BA4A2D" fill="none" strokeWidth="3" />
          {[
            [107, 171],
            [234, 125],
            [309, 86],
            [427, 29],
          ].map(([cx, cy]) => (
            <circle key={cx} cx={cx} cy={cy} r="4.5" fill="#BC4E30" stroke="#F2E5C9" strokeWidth="1.3" />
          ))}
          <text x="87" y="179" fontFamily="monospace" fontSize="9" fill="#8D3921">
            01
          </text>
          <text x="438" y="32" fontFamily="monospace" fontSize="9" fill="#8D3921">
            04
          </text>
        </g>
      ) : null}
    </svg>
  );
};

/** Use real alpha layers to separate artwork. Each layer returns to exactly the same final transform. */
export const LayerStudy: React.FC<LayerStudyProps> = ({
  layers: supplied,
  aspect,
  start,
  travel,
  hold,
  ground,
  ink,
  title,
}) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const full = start + travel;
  const close = full + hold;
  const settle = close + travel;
  const names = supplied?.map((layer) => layer.title) ?? layers;
  const depth = spreadAt(frame, start, full, close, settle, 0);
  const u = Math.min(width, height);
  const size = Math.min(width * 0.69, height * aspect * 0.57);
  const captionSize = u * 0.0195;

  return (
    <AbsoluteFill style={{ overflow: "hidden", background: ground, color: ink }}>
      <div
        style={{
          position: "absolute",
          left: "8%",
          right: "8%",
          top: "11%",
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          paddingTop: 12,
          borderTop: "1px solid #FFFFFF70",
        }}
      >
        <span style={{ font: `${u * 0.031}px Georgia, serif` }}>{title}</span>
        <span style={{ font: `${captionSize}px monospace`, letterSpacing: "0.04em" }}>{names.length} PRINT LAYERS</span>
      </div>
      <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", perspective: u * 3.2 }}>
        <div
          style={{
            position: "relative",
            width: size,
            height: size / aspect,
            transform: `rotateX(${16 * depth}deg) rotateY(${-14 * depth}deg) rotateZ(${-7 * depth}deg)`,
            transformStyle: "preserve-3d",
          }}
        >
          {names.map((name, index) => {
            const spread = spreadAt(frame, start, full, close, settle, index);
            const half = (names.length - 1) / 2;
            const strata = (index - half) / Math.max(1, half);
            const x = spread * strata * size * 0.195;
            const y = -spread * strata * size * 0.104;
            const z = spread * strata * size * 0.16;
            const edge = progress(spread, 0.18, 0.66, "linear");
            return (
              <div
                key={index}
                style={{
                  position: "absolute",
                  inset: 0,
                  transform: `translate3d(${x}px,${y}px,${z}px)`,
                  outline: `1px solid rgb(234 230 211 / ${edge * 0.48})`,
                  boxShadow: index === 0 ? "0 30px 55px #0E15148A" : undefined,
                  background: index && edge > 0.001 ? `rgb(238 233 200 / ${edge * 0.11})` : undefined,
                }}
              >
                {supplied?.[index] ? (
                  <Img
                    src={staticFile(supplied[index].src)}
                    style={{ width: "100%", height: "100%", objectFit: "fill" }}
                  />
                ) : (
                  <AtlasSheet index={index} />
                )}
                <div
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    transform: "translateY(-100%)",
                    padding: "0.26em 0.6em",
                    background: ink,
                    color: "#14231F",
                    font: `${captionSize * 0.7}px monospace`,
                    opacity: edge,
                  }}
                >
                  {name}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          left: "8%",
          right: "8%",
          bottom: "10%",
          borderBottom: "1px solid #FFFFFF55",
          paddingBottom: 13,
          display: "grid",
          gridTemplateColumns: `repeat(${names.length}, minmax(0, 1fr))`,
          gap: 8,
          font: `${captionSize * 0.83}px monospace`,
          opacity: 0.66 + depth * 0.3,
        }}
      >
        {names.map((name, index) => (
          <span
            key={index}
            style={{
              textAlign: index === 0 ? "left" : index === names.length - 1 ? "right" : "center",
              overflowWrap: "anywhere",
            }}
          >
            {name}
          </span>
        ))}
      </div>
    </AbsoluteFill>
  );
};
