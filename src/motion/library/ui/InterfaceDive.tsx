import { Video } from "@remotion/media";
import React, { useId } from "react";
import { AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { progress } from "../../timing";
import {
  interfacePlaneAt,
  type InterfaceDiveProps,
  pointerAt,
  regionOutside,
  type Region,
} from "./interface-motion-plan";

export {
  interfaceDiveCues,
  interfaceDiveDefaults,
  interfaceDiveDuration,
  interfaceDiveSchema,
} from "./interface-motion-plan";

const dimensions = { width: 1120, height: 720 };
const surface = "#F4F0E0";
const ink = "#172925";

const box = ({ x, y, width, height }: Region): React.CSSProperties => ({
  position: "absolute",
  left: `${100 * x}%`,
  top: `${100 * y}%`,
  width: `${100 * width}%`,
  height: `${100 * height}%`,
});

const coast =
  "M-20 470C110 450 161 383 233 374C315 364 371 415 424 399C499 376 537 306 527 248C514 182 482 152 514 97C567 9 726 90 839-51L867 576H-20Z";
const soundings = [
  [608, 127, "38"],
  [435, 262, "42"],
  [272, 217, "56"],
  [166, 97, "83"],
  [66, 346, "34"],
  [718, 409, "09"],
] as const;

/** An original vector stage with one chart and several separate contour passes. */
export const SoundingsChart: React.FC<{ frame: number; reveal: number; detail?: boolean }> = ({
  frame,
  reveal,
  detail = true,
}) => {
  const gradientId = useId().replace(/:/g, "");
  const tide = frame / 250;
  return (
    <svg width="100%" height="100%" viewBox="0 0 820 558" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id={gradientId} x1="0" x2="1" y1="0" y2="1">
          <stop stopColor="#DFE6D3" />
          <stop offset="1" stopColor="#82AFA0" />
        </linearGradient>
      </defs>
      <rect width="820" height="558" fill={`url(#${gradientId})`} />
      <g fill="none" stroke="#2F685E" opacity={0.16}>
        {Array.from({ length: 16 }, (_, i) => (
          <path key={i} d={`M${i * 55} 0v558 M0 ${i * 44}h820`} />
        ))}
      </g>
      <g fill="none" stroke="#347566" opacity={0.72}>
        {Array.from({ length: 9 }, (_, index) => {
          const x = -20 - 11 * index;
          const y = 453 - index * 24 + Math.sin(index + tide) * 1.5;
          return (
            <path
              key={index}
              d={`M${x} ${y}c126 -19 136 -85 230 -93s124 56 182 41c79 -18 104 -102 89 -146S${505 - index * 21} 28 805 -70`}
            />
          );
        })}
      </g>
      <path d={coast} fill="#D3C6A4" stroke="#384B3B" strokeWidth="2" />
      <path
        d="M489 434c68-47 87-117 75-191-12-71-8-114 25-133 52-29 128-5 248-62M546 461c76-60 103-158 90-215-14-65 0-83 45-89 54-8 117-15 157-50M547 526c137-83 154-185 148-253-4-49 20-62 56-70l79-27"
        fill="none"
        stroke="#9D8F70"
        strokeWidth="1.2"
      />
      {detail ? (
        <g fontFamily="monospace" fontSize="13" fill="#27473E" opacity={0.18 + reveal * 0.82}>
          {soundings.map(([x, y, value]) => (
            <text key={x} x={x} y={y}>
              {value}
            </text>
          ))}
          <path
            d="M81 454L187 333L375 284L460 161"
            fill="none"
            stroke="#CE522B"
            strokeWidth="3"
            strokeDasharray="6 7"
            opacity={reveal}
          />
          <circle cx="375" cy="284" r={4 + reveal * 3} fill="#D95C30" opacity={reveal} />
          <path d="M711 487h57m-56-5v6m56-6v6M761 68V34l-8 14m8-14 8 14" fill="none" stroke="#27473E" strokeWidth="2" />
          <text x="720" y="507">
            500 m
          </text>
          <text x="756" y="83">
            N
          </text>
        </g>
      ) : null}
    </svg>
  );
};

const ChartCapture: React.FC<{
  title: string;
  frame: number;
  result: Region;
  control: Region;
  reveal: number;
  press: number;
}> = ({ title, frame, result, control, reveal, press }) => (
  <AbsoluteFill style={{ background: surface, color: ink, fontFamily: "Arial, sans-serif" }}>
    <div
      style={{
        position: "absolute",
        left: "4%",
        right: "4%",
        top: "4.5%",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "baseline",
        paddingBottom: 13,
        borderBottom: "1px solid #A7B2A1",
      }}
    >
      <div style={{ fontFamily: "Georgia, serif", fontSize: 33, letterSpacing: "-0.04em" }}>{title}</div>
      <span style={{ font: "12px monospace", letterSpacing: "0.11em" }}>NORTH COAST SURVEY</span>
    </div>
    <div
      style={{
        position: "absolute",
        left: "4%",
        top: "23%",
        width: "16%",
        font: "13px/1.7 monospace",
        color: "#3A5C50",
      }}
    >
      <span style={{ fontWeight: 700, color: ink }}>CAPE THIRTEEN</span>
      <br />
      56° 12′ N<br />
      Depth in metres
    </div>
    <div style={{ ...box(result), overflow: "hidden" }}>
      <SoundingsChart frame={frame} reveal={reveal} />
    </div>
    <div
      style={{
        ...box(control),
        display: "grid",
        placeItems: "center",
        fontSize: 16,
        borderRadius: 3,
        letterSpacing: "-0.01em",
        color: reveal > 0.1 ? "#F3F3E3" : ink,
        border: "1px solid #537468",
        background: reveal > 0.1 ? "#184B3E" : "#D6E0D1",
        transform: `scale(${1 - press * 0.045})`,
      }}
    >
      {reveal > 0.5 ? "Route shown" : "Show route"}
    </div>
  </AbsoluteFill>
);

export const InterfaceDive: React.FC<InterfaceDiveProps> = ({
  timing,
  control,
  result,
  capture,
  pointerStart,
  ground,
  title,
  bend = 0.08,
  isolation = 0.35,
}) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const source = capture ?? dimensions;
  const plane = interfacePlaneAt(frame, { width, height }, source, result, timing, width < height ? 0.9 : 0.79);
  const { press, x, y, opacity } = pointerAt(frame, timing, pointerStart, control, bend);
  const reveal = progress(frame, timing.clickFrame, 14, "drift");
  const shade = reveal * (1 - plane.dive) * isolation;
  return (
    <AbsoluteFill style={{ overflow: "hidden", background: ground }}>
      <div
        style={{
          position: "absolute",
          left: plane.left,
          top: plane.top,
          width: source.width,
          height: source.height,
          transform: `scale(${plane.scale})`,
          transformOrigin: "0 0",
          borderRadius: 12 * (1 - plane.dive),
          boxShadow: "0 32px 110px #001812AA",
          overflow: "hidden",
        }}
      >
        {capture ? (
          capture.kind === "video" ? (
            <Video
              src={staticFile(capture.src)}
              style={{ width: "100%", height: "100%" }}
              objectFit="fill"
              muted
              trimBefore={capture.trimBefore}
            />
          ) : (
            <Img src={staticFile(capture.src)} style={{ width: "100%", height: "100%", objectFit: "fill" }} />
          )
        ) : (
          <ChartCapture title={title} frame={frame} result={result} control={control} reveal={reveal} press={press} />
        )}
        {shade > 0.005
          ? regionOutside(result).map((strip, index) => (
              <div key={index} style={{ ...box(strip), background: `rgb(16 37 31 / ${shade})` }} />
            ))
          : null}
        <svg
          viewBox="0 0 27 37"
          width="29"
          height="40"
          aria-hidden
          style={{
            position: "absolute",
            top: `${y * 100}%`,
            left: `${x * 100}%`,
            opacity,
            transform: `scale(${1 - 0.14 * press})`,
            transformOrigin: "0 0",
            filter: "drop-shadow(0 2px 3px #0008)",
          }}
        >
          <path
            d="M2 1.5 24.4 21l-9 .2-1.4 12.6L2 19Z"
            fill="#F6F2E5"
            stroke="#15251E"
            strokeLinejoin="round"
            strokeWidth="2.15"
          />
        </svg>
      </div>
    </AbsoluteFill>
  );
};
