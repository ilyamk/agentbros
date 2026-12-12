import React, { useId } from "react";
import { AbsoluteFill, random, useCurrentFrame, useVideoConfig } from "remotion";
import { primaryFont } from "../../../lib/fonts";
import type { Cue } from "../types";
import { baySunAnchor, redDotFrame, redDotLayout, type RedDotProps } from "./red-dot-plan";

export { RED_DOT_FRAMES, redDotDefaults, redDotSchema } from "./red-dot-plan";

const PAPER = "#f1e9d9";
const INK = "#22282b";
const RED = "#f24729";
const MONO = "'SF Mono', 'Menlo', monospace";
const HORIZON = 0.595;

const profile = (width: number, height: number, seed: string, base: number, unevenness: number): string => {
  const ridge = Array.from({ length: 152 }, (_, i) => {
    const x = i / 151;
    const phase = random(seed) * Math.PI * 2;
    const landscape = width >= height;
    const spread = landscape ? x : x * 0.78;
    const relief = landscape ? unevenness : unevenness * 0.62;
    const large = Math.sin(spread * 10 + phase) * 0.56 + Math.cos(spread * 17 - phase * 2) * 0.31;
    const small = Math.sin(spread * 31 + phase) * 0.3 + Math.sin(spread * 63 - phase) * 0.18;
    const edge = (random(`${seed}-${i}`) - 0.5) * 0.14;
    return `${Math.round(x * width)},${Math.round((base + relief * (large + small + edge)) * height)}`;
  });
  return `M${ridge.join("L")}L${width},${height}L0,${height}Z`;
};

const shoreline = (width: number, height: number, right: boolean, variation: number) => {
  const points = Array.from({ length: 86 }, (_, i) => {
    const curve = i / 85;
    const shape = curve * 1.2 + Math.sin(curve * 2.7 + variation * 0.1) * 0.17;
    const px = curve * (right ? 0.44 : 0.55) * width;
    const portrait = height > width;
    const shoulder = portrait ? (right ? 0.65 : 0.53) : 0.48;
    const slope = portrait ? (right ? 0.34 : 0.47) : 0.49;
    const ripple = Math.sin(curve * 15) * (portrait ? 0.019 : 0.04);
    const py = height * (shoulder + shape * slope + ripple);
    return `${Math.round(right ? width - px : px)},${Math.round(py + (random(`coast-${right}-${i}`) - 0.5) * 7)}`;
  });
  const edge = right ? width : 0;
  return `M${edge},${height}L${points.join("L")}Z`;
};

const CLOUDS = Array.from({ length: 32 }, (_, i) => ({
  x: random(`sky-x-${i}`),
  y: random(`sky-y-${i}`),
  length: random(`sky-length-${i}`),
  opacity: random(`sky-opacity-${i}`),
}));

const WAVES = Array.from({ length: 136 }, (_, i) => ({
  x: random(`water-x-${i}`),
  y: random(`water-y-${i}`),
  length: random(`water-length-${i}`),
  opacity: random(`water-opacity-${i}`),
}));

const GLINTS = Array.from({ length: 54 }, (_, i) => ({
  x: random(`glint-x-${i}`),
  y: random(`glint-y-${i}`),
  length: random(`glint-length-${i}`),
  phase: random(`glint-phase-${i}`),
}));

type Plate = { x: number; y: number; width: number; height: number };

const Bay: React.FC<{
  plate: Plate;
  width: number;
  height: number;
  time: number;
  variation: number;
  reflection: number;
  sun?: { x: number; y: number; radius: number };
  detail?: boolean;
}> = ({ plate, width, height, time, variation, reflection, sun, detail = false }) => {
  const id = useId().replace(/[^\w-]/g, "");
  const pivot = baySunAnchor(width, height);
  const u = Math.min(width, height) / 1080;
  const portrait = height > width;
  const w = width * 1.1;
  const h = height;
  const nearSeed = `coast-${variation}`;
  const centre = width * pivot.x;
  const tide = width * 0.009;
  const horizonY = height * HORIZON;
  const skyColour = variation === -1 ? "#547779" : variation === 1 ? "#777493" : "#567b8f";
  const skyMid = variation === -1 ? "#b7be9c" : variation === 1 ? "#dbab9a" : "#acb6ad";
  return (
    <svg
      x={plate.x}
      y={plate.y}
      width={plate.width}
      height={plate.height}
      viewBox={`0 0 ${width} ${height}`}
      overflow="hidden"
    >
      <defs>
        <linearGradient id={`${id}-sky`} x2="0" y2="100%">
          <stop stopColor={skyColour} />
          <stop offset="0.55" stopColor={skyMid} />
          <stop offset="1" stopColor="#efd1a5" />
        </linearGradient>
        <linearGradient id={`${id}-water`} x2="0" y2="100%">
          <stop stopColor="#c3b59a" />
          <stop offset="0.31" stopColor="#859994" />
          <stop offset="1" stopColor="#31555d" />
        </linearGradient>
        <linearGradient id={`${id}-shore`} x2="0" y2="100%">
          <stop stopColor="#35474a" />
          <stop offset="1" stopColor="#101e2b" />
        </linearGradient>
        <linearGradient id={`${id}-cloud`}>
          <stop stopColor="#f6e9d7" stopOpacity="0" />
          <stop offset="0.4" stopColor="#f6e9d7" stopOpacity="0.9" />
          <stop offset="1" stopColor="#f6e9d7" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${id}-disc`} x2="0" y2="100%">
          <stop stopColor={RED} />
          <stop offset="1" stopColor="#eb673c" />
        </linearGradient>
      </defs>
      <rect width={width} height={horizonY + 1} fill={`url(#${id}-sky)`} />
      {CLOUDS.map((cloud, i) => (
        <rect
          key={i}
          x={width * (cloud.x * 1.02 - 0.09) + time * 2 * u}
          y={height * (0.08 + cloud.y * 0.45)}
          width={width * (0.06 + cloud.length * 0.36)}
          height={Math.max(u, (cloud.length ** 2 * 5 + 0.4) * u)}
          fill={`url(#${id}-cloud)`}
          opacity={0.06 + cloud.opacity * 0.3}
        />
      ))}
      {sun ? <circle cx={sun.x} cy={sun.y} r={sun.radius} fill={`url(#${id}-disc)`} /> : null}
      <g transform={`translate(${-width * 0.05 - time * 1.7 * u} 0)`}>
        <path d={profile(w, h, `${nearSeed}-a`, 0.51, 0.075)} fill="#a1a09a" />
        <path d={profile(w, h, `${nearSeed}-b`, 0.537, 0.08)} fill="#808a84" />
        <path d={profile(w, h, `${nearSeed}-c`, 0.563, 0.067)} fill="#636f6e" />
        <path d={profile(w, h, `${nearSeed}-d`, 0.588, 0.055)} fill="#4d5c5c" />
      </g>
      <rect y={horizonY} width={width} height={height - horizonY} fill={`url(#${id}-water)`} />
      <path d={`M0 ${horizonY + u}H${width}`} stroke="#f0cf98" strokeWidth={2 * u} opacity={0.48} />
      {WAVES.slice(0, detail ? WAVES.length : 42).map((wave, i) => {
        const depth = wave.y ** 1.6;
        const x = wave.x * width + Math.sin(time * 1.3 + i * 2) * tide;
        const y = horizonY + depth * height * (1 - HORIZON);
        const length = (0.005 + wave.length ** 2 * 0.08 * (0.4 + depth)) * width;
        return (
          <path
            key={i}
            d={`M${x} ${y}h${length}`}
            stroke={i % 3 ? "#e5d5b6" : "#234956"}
            strokeWidth={(0.4 + depth * 1.4) * u}
            opacity={0.13 + wave.opacity * 0.32}
          />
        );
      })}
      {reflection > 0 && (
        <g opacity={reflection}>
          {GLINTS.slice(0, detail ? GLINTS.length : 20).map((glint, i) => {
            const y = horizonY + glint.y ** 1.55 * height * 0.405;
            const spread = width * (0.015 + 0.15 * glint.y);
            const drift = Math.sin(time * 2.8 + i * 1.9);
            const x = centre + spread * (glint.x - 0.5) + tide * drift;
            const luminance = (1 - glint.y * 0.65) * (0.5 + 0.5 * Math.sin(time * 2 + glint.phase * 12) ** 2);
            return (
              <path
                key={i}
                d={`M${x} ${y}h${width * (0.004 + 0.037 * glint.y * glint.length)}`}
                stroke={i % 3 === 0 ? "#fecc86" : "#d56a44"}
                strokeWidth={u * (1.1 + glint.y * 1.7)}
                opacity={luminance}
              />
            );
          })}
        </g>
      )}
      <g transform={`translate(${-time * 6.2 * u} 0)`}>
        <path d={shoreline(width * 1.07, height, false, variation)} fill={`url(#${id}-shore)`} />
      </g>
      <g transform={`translate(${time * 4.1 * u} 0)`}>
        <path d={shoreline(width, height, true, variation + 2)} fill="#26333b" />
      </g>
      {detail ? (
        <g fill="none" stroke="#364a4e" strokeLinecap="round" strokeWidth={1.55 * u}>
          {Array.from({ length: 6 }, (_, n) => {
            const x = width * (0.3 - n * 0.031) + time * 43 * u;
            const y = height * (portrait ? 0.215 : 0.28) + Math.sin(n * 0.62 + time * 0.38) * 19 * u - time * 7 * u;
            const wing = (6 + random(`wing-size-${n}`) * 5) * u;
            const flap = wing * Math.sin(time * 9 + n * 1.4) * 0.34;
            return (
              <path
                key={n}
                d={`M${x - wing},${y - flap}q${wing * 0.62},${-flap} ${wing},${flap + u}q${wing * 0.42},${-flap * 2} ${wing},${-flap}`}
              />
            );
          })}
        </g>
      ) : null}
    </svg>
  );
};

export const redDotCues = ({ edit }: RedDotProps): Cue[] => [
  { frame: 0, kind: "hit", label: "Read the word" },
  ...(edit === "carry" ? [{ frame: 30, kind: "peak" as const, label: "Release the point" }] : []),
  {
    frame: 54,
    kind: edit === "carry" ? "land" : "cut",
    sfx: "tick",
    foley: { material: "paper" },
    label: "The mark meets the ruler",
  },
  {
    frame: 89,
    kind: "land",
    sfx: "click",
    weight: "hero",
    foley: { material: "switch", speed: "quick" },
    label: "The strip finds the bay",
  },
  { frame: 113, kind: edit === "carry" ? "reveal" : "cut", label: "The mark becomes the sun" },
];

export const OneRedDot: React.FC<RedDotProps> = ({ edit, language }) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const grainId = useId().replace(/[^\w-]/g, "");
  const { short, title, portrait } = redDotLayout(width, height);
  const u = short / 1080;
  const titleDot = { x: width * 0.867, y: title.baseline - short * 0.039 };
  const state = redDotFrame(frame, width, height, edit, titleDot);
  const { dot, plate, dive, rulerFade } = state;
  const y = state.planeY;
  const edge = state.selected.width + width * 0.012;
  const waveY = state.selected.y + state.selected.height + short * 0.085;
  const titleText = language === "ru" ? "Кадр" : "Frame";
  const label = language === "ru" ? "МОНТАЖ" : "THE EDIT";
  const second = String(Math.floor(frame / fps)).padStart(2, "0");
  const frameNumber = String(Math.floor(frame % fps)).padStart(2, "0");
  const drawBay = state.filmstrip > 0 || state.complete;
  const reflectedSun = state.complete || (edit === "carry" && frame >= 102) ? state.sunFade : 0;
  const disc = {
    x: ((dot.x - plate.x) / plate.width) * width,
    y: ((dot.y - plate.y) / plate.height) * height,
    radius: (dot.radius / plate.width) * width,
  };
  return (
    <AbsoluteFill style={{ backgroundColor: PAPER }}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <defs>
          <filter id={grainId} x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency={0.63 / u} numOctaves="2" seed="47" stitchTiles="stitch" />
            <feColorMatrix type="saturate" values="0" />
          </filter>
        </defs>
        {state.titleLift < height * 0.7 && (
          <g transform={`translate(0,${-state.titleLift})`}>
            <text
              x={width * 0.108}
              y={title.baseline}
              fontFamily={primaryFont}
              fontWeight={700}
              fontSize={title.size}
              textLength={width * 0.685}
              lengthAdjust="spacingAndGlyphs"
              fill={INK}
            >
              {titleText}
            </text>
            <line
              x1={width * 0.118}
              x2={width * 0.208}
              y1={title.baseline + short * 0.119}
              y2={title.baseline + short * 0.119}
              stroke={INK}
              strokeWidth={1.2 * u}
            />
            <text
              x={width * 0.118}
              y={title.baseline + short * 0.159}
              fill={INK}
              fontFamily={MONO}
              fontSize={short * 0.014}
              letterSpacing={2.4 * u}
            >
              {label}
            </text>
          </g>
        )}
        {drawBay && !state.complete && rulerFade > 0.015 && (
          <g transform={`translate(0 ${y})`} opacity={rulerFade}>
            {[-2, -1, 1, 2].map((variation) => (
              <Bay
                key={variation}
                plate={{
                  ...plate,
                  width: state.selected.width,
                  height: state.selected.height,
                  x: state.selected.x + (plate.x - state.selected.x) * (1 - dive) + variation * edge,
                  y: state.selected.y,
                }}
                width={width}
                height={height}
                time={0}
                variation={variation}
                reflection={0}
              />
            ))}
            <g stroke={INK} opacity={0.5}>
              <path d={`M0 ${state.ruler}H${width}M0 ${waveY}H${width}`} strokeWidth={0.7 * u} />
              {Array.from({ length: 81 }, (_, i) => {
                const x = (i * width) / 80 + (plate.x % (width / 80));
                return <path key={i} d={`M${x} ${state.ruler}v${-(i % 10 ? 5 : 14) * u}`} strokeWidth={u} />;
              })}
              {Array.from({ length: portrait ? 126 : 182 }, (_, i) => {
                const a = random(`strip-wave-${i}`) * (0.22 + 0.78 * Math.sin(i * 0.112 + 1.65) ** 4) * short * 0.033;
                const x = (i / (portrait ? 125 : 181)) * width;
                return <path key={i} d={`M${x} ${waveY - a / 2}v${a}`} strokeWidth={u * (i % 3 ? 1.2 : 1.7)} />;
              })}
            </g>
            <text
              x={width * 0.11}
              y={state.ruler - short * 0.032}
              fill={INK}
              fontFamily={MONO}
              fontSize={short * 0.019}
              letterSpacing={1.5 * u}
            >
              01 / 03
            </text>
            <text
              x={width * 0.89}
              y={waveY + short * 0.063}
              textAnchor="end"
              fill={INK}
              fontFamily={MONO}
              fontSize={short * 0.018}
              letterSpacing={u}
            >
              00:00:{second}:{frameNumber}
            </text>
          </g>
        )}
        {drawBay && (
          <Bay
            plate={{ ...plate, y: plate.y + y }}
            width={width}
            height={height}
            time={state.bayTime}
            variation={0}
            reflection={reflectedSun}
            detail={dive > 0.5}
            sun={state.complete || (edit === "carry" && frame >= 102) ? disc : undefined}
          />
        )}
        {drawBay && !state.complete && (
          <path
            d={`M${dot.x} ${dot.y}V${waveY + y + short * 0.038}`}
            stroke={RED}
            strokeWidth={2.2 * u}
            opacity={rulerFade * state.filmstrip}
          />
        )}
        {!state.complete && (edit !== "carry" || frame < 102) && (
          <circle cx={dot.x} cy={dot.y} r={dot.radius} fill={RED} />
        )}
        <rect
          width={width}
          height={height}
          fill="#7d7370"
          filter={`url(#${grainId})`}
          opacity={0.13}
          style={{ mixBlendMode: "multiply" }}
        />
      </svg>
    </AbsoluteFill>
  );
};
