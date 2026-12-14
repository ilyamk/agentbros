import React, { useId } from "react";
import { AbsoluteFill, interpolateColors, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { primaryFont } from "../../../lib/fonts";
import type { Cue } from "../types";
import { ContinuityPlate, continuityPalettes } from "./continuity-preview";
import { farthestCorner, lerp, motionMatchPose, smoothStep } from "./continuity-math";
import {
  STUDIES,
  STUDY_PEAK,
  depthCell,
  liquidContour,
  phaseOfStudy,
  reflectionPlane,
  type ContinuityStudyKind,
} from "./continuity-studies-plan";

export const continuityStudySchema = z.object({
  study: z.enum(STUDIES),
  heading: z.number().min(-180).max(180),
  matteTrust: z.number().min(0).max(1),
});
export type ContinuityStudyProps = z.infer<typeof continuityStudySchema>;

export const continuityStudyDefaults: ContinuityStudyProps = { study: "object-wipe", heading: -158, matteTrust: 1 };

export const continuityStudyCues = ({ study }: ContinuityStudyProps): Cue[] => [
  {
    frame: STUDY_PEAK,
    kind: study === "motion-match" || study === "reflection-cut" ? "cut" : "peak",
    label: study.replaceAll("-", " "),
  },
  { frame: 78, kind: "land", label: "Settle on the destination image" },
];

const cellColours = ["#a15139", "#ddab65", "#3b776e", "#4d6f81", "#eccda0", "#252f36"];
const shapeSvg = [
  <circle key="disc" r="47" fill="none" stroke="currentColor" strokeWidth="2" />,
  <path key="slope" d="M-50,24L-5,-31L54,24Z" fill="none" stroke="currentColor" strokeWidth="2" />,
  <path key="line" d="M-52,0H52M0,-52V52" fill="none" stroke="currentColor" strokeWidth="2" />,
];

/** Hermite tracks, clipped plates and an event frame share one clock. Before/after slots accept visual-only plates. */
export const ContinuityStudy: React.FC<
  ContinuityStudyProps & {
    before?: React.ReactNode;
    after?: React.ReactNode;
    foreground?: React.ReactNode;
  }
> = ({ study, heading, matteTrust, foreground, before, after }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const identifier = useId().replace(/[^\w-]/g, "");
  const t = phaseOfStudy(frame);
  const short = Math.min(width, height);
  const x = width * 0.5;
  const y = height * 0.47;
  const moving = study === "reflection-cut" || study === "motion-match";
  const a = before ?? (
    <ContinuityPlate
      palette={continuityPalettes.dune}
      art="foil"
      title={moving ? "" : "Surface"}
      detail={moving ? "" : "OPTICAL STUDY"}
    />
  );
  const b = after ?? (
    <ContinuityPlate
      palette={continuityPalettes.tide}
      art="horizon"
      title={moving ? "" : "Distance"}
      detail={moving ? "" : "OPTICAL STUDY"}
    />
  );

  if (study === "object-wipe") {
    if (matteTrust < 0.7) return <AbsoluteFill>{frame < STUDY_PEAK ? a : b}</AbsoluteFill>;
    const angle = -13;
    const edge = lerp(-0.41, 1.41, t) * width;
    const diagonal = height * 0.5 * Math.tan((Math.abs(angle) * Math.PI) / 180);
    const cutX = Math.min(width + diagonal, Math.max(-diagonal, edge));
    return (
      <AbsoluteFill style={{ overflow: "hidden" }}>
        {a}
        <AbsoluteFill style={{ clipPath: `polygon(0 0,${cutX + diagonal}px 0,${cutX - diagonal}px 100%,0 100%)` }}>
          {b}
        </AbsoluteFill>
        {t > 0.03 &&
          t < 0.97 &&
          (foreground ?? (
            <AbsoluteFill style={{ pointerEvents: "none", overflow: "hidden" }}>
              <div
                style={{
                  position: "absolute",
                  left: cutX - short * 0.16,
                  top: "-36%",
                  width: short * 0.32,
                  height: "172%",
                  transform: `skewX(${angle}deg)`,
                  background:
                    "linear-gradient(90deg,#181c1c,#4b3324 25%,#a87a50 42%,#312621 61%,#101616 86%,#b0815c 98%)",
                  boxShadow: `0 0 ${short * 0.041}px #0c1512ab`,
                  filter: `blur(${short * 0.004}px)`,
                }}
              />
            </AbsoluteFill>
          ))}
      </AbsoluteFill>
    );
  }

  if (study === "portal-dive") {
    const radius = farthestCorner(x, y, width, height) * t;
    const expansion = smoothStep((t - 0.08) / 0.78);
    return (
      <AbsoluteFill style={{ overflow: "hidden" }}>
        {a}
        <AbsoluteFill style={{ clipPath: `circle(${radius}px at ${x}px ${y}px)` }}>
          <AbsoluteFill style={{ transform: `scale(${lerp(1.28, 1, expansion)})`, transformOrigin: "50% 47%" }}>
            {b}
          </AbsoluteFill>
        </AbsoluteFill>
        {t > 0.03 && t < 0.95 && (
          <div
            style={{
              position: "absolute",
              left: x - radius,
              top: y - radius,
              width: radius * 2,
              height: radius * 2,
              borderRadius: "50%",
              border: `${short * 0.012}px solid #392922`,
              boxShadow: `0 0 ${short * 0.022}px #21191580, inset 0 0 ${short * 0.029}px #231b1cba`,
            }}
          />
        )}
      </AbsoluteFill>
    );
  }

  if (study === "reflection-cut") {
    const plane = height * 0.47;
    const mirrored = reflectionPlane(x, y, plane);
    const approaches = frame < STUDY_PEAK;
    const clean = smoothStep((frame - 22) / 28);
    const settle = smoothStep((frame - STUDY_PEAK) / 28);
    return (
      <AbsoluteFill style={{ overflow: "hidden", backgroundColor: "#182428" }}>
        {approaches ? (
          <>
            <AbsoluteFill style={{ height: plane, overflow: "hidden", filter: "saturate(0.55) brightness(0.6)" }}>
              {a}
            </AbsoluteFill>
            <AbsoluteFill
              style={{
                transform: `translateY(${(mirrored.y - y) * (1 - clean)}px) scaleY(-1) scale(${1 + 0.21 * clean})`,
                transformOrigin: `50% ${plane}px`,
                clipPath: `inset(0 0 ${(height - plane) * (1 - clean)}px 0)`,
                filter: `brightness(${0.74 + 0.26 * clean})`,
              }}
            >
              <AbsoluteFill style={{ transform: `scaleY(-1)`, transformOrigin: `50% ${plane}px` }}>{b}</AbsoluteFill>
            </AbsoluteFill>
            <div
              style={{
                position: "absolute",
                top: plane,
                width,
                height: short * 0.004,
                background: "#8d9b89",
                opacity: 1 - clean,
              }}
            />
          </>
        ) : (
          <AbsoluteFill style={{ transform: `scale(${1.21 - 0.21 * settle})`, transformOrigin: `50% ${plane}px` }}>
            {b}
          </AbsoluteFill>
        )}
        {!before && !after ? <StudyLabel label="Reflection Cut" scale={short} /> : null}
      </AbsoluteFill>
    );
  }

  if (study === "motion-match") {
    const k = motionMatchPose(Math.max(0, Math.min(1, (frame - 22) / 56)), short * 0.22, heading, width, height);
    return (
      <AbsoluteFill style={{ overflow: "hidden" }}>
        <AbsoluteFill style={{ transform: `translate(${k.x}px,${k.y}px) scale(${k.scale})` }}>
          {frame < STUDY_PEAK ? a : b}
        </AbsoluteFill>
        {!before && !after ? (
          <StudyLabel label="Motion Match" ink={frame < STUDY_PEAK ? "#291f18" : "#fff3d7"} scale={short} />
        ) : null}
      </AbsoluteFill>
    );
  }

  const caption = study.replaceAll("-", " ");
  const paper = "#e8dbc1";
  const ink = "#352f28";
  const radius = short * 0.29;

  if (study === "liquid-morph") {
    const path = liquidContour(t)
      .map(({ x: px, y: py }) => `${x + px * radius},${y + py * radius}`)
      .join("L");
    return (
      <AbsoluteFill style={{ backgroundColor: "#14282a" }}>
        <svg width={width} height={height}>
          <defs>
            <radialGradient id={identifier} cx={`${lerp(21, 63, t)}%`} cy="25%" r="78%">
              <stop stopColor="#e0df9e" />
              <stop offset="0.32" stopColor="#9ab36d" />
              <stop offset="0.88" stopColor="#487570" />
              <stop offset="1" stopColor="#193c43" />
            </radialGradient>
          </defs>
          <path d={`M${path}Z`} fill={`url(#${identifier})`} stroke="#adc887" strokeWidth={short * 0.0013} />
        </svg>
        <StudyLabel label={caption} scale={short} />
      </AbsoluteFill>
    );
  }

  if (study === "material-transform") {
    const specularSize = lerp(4, 31, t);
    const light = lerp(26, 71, t);
    const objectX = x - radius * 0.9;
    const objectY = y - radius * 0.9;
    const brush = (1 - t) * 0.38;
    return (
      <AbsoluteFill style={{ backgroundColor: "#2a2521" }}>
        <svg width={width} height={height}>
          <defs>
            <radialGradient id={`${identifier}-surface`} cx={`${light}%`} cy="31%" r={`${75 + specularSize}%`}>
              <stop stopColor="#fff0c0" />
              <stop offset={specularSize / 100} stopColor={interpolateColors(t, [0, 1], ["#c69964", "#d3bfa2"])} />
              <stop offset="0.57" stopColor={interpolateColors(t, [0, 1], ["#695746", "#ae7860"])} />
              <stop offset="1" stopColor="#27252a" />
            </radialGradient>
            <pattern id={`${identifier}-brush`} width="4" height="7" patternUnits="userSpaceOnUse">
              <path d="M0 0H4M0 3H4" stroke="#e9e8da" strokeWidth="0.45" />
            </pattern>
            <filter id={`${identifier}-shadow`} x="-100%" y="-200%" width="300%" height="500%">
              <feGaussianBlur stdDeviation={short * 0.022} />
            </filter>
          </defs>
          <ellipse
            cx={x}
            cy={y + radius * 0.92}
            rx={radius * 0.97}
            ry={radius * 0.17}
            fill="#060b0c"
            filter={`url(#${identifier}-shadow)`}
          />
          <rect
            x={objectX}
            y={objectY}
            width={radius * 1.8}
            height={radius * 1.8}
            rx={radius * 0.26}
            fill={`url(#${identifier}-surface)`}
            stroke="#d4b38a"
            strokeWidth={short * 0.0015}
          />
          <rect
            x={objectX}
            y={objectY}
            width={radius * 1.8}
            height={radius * 1.8}
            rx={radius * 0.26}
            fill={`url(#${identifier}-brush)`}
            opacity={brush}
          />
          <path
            d={`M${x - radius * 0.42} ${y}h${radius * 0.84}`}
            stroke="#4b3a2c"
            strokeWidth={short * 0.006}
            opacity="0.65"
          />
          <path
            d={`M${x - radius * 0.42} ${y + short * 0.003}h${radius * 0.84}`}
            stroke="#e0c7a2"
            strokeWidth={short * 0.0013}
            opacity="0.62"
          />
        </svg>
        <StudyLabel label={caption} scale={short} />
      </AbsoluteFill>
    );
  }

  if (study === "depth-collapse") {
    return (
      <AbsoluteFill style={{ backgroundColor: paper, color: ink }}>
        <svg width={width} height={height}>
          {cellColours.map((fill, i) => {
            const pose = depthCell(i, t, width, height);
            const cell = short * 0.18;
            return (
              <g
                key={fill}
                transform={`translate(${pose.x},${pose.y}) rotate(${pose.rotate}) scale(${pose.scale})`}
                color="#f5e5c7"
              >
                <rect
                  x={-cell / 2}
                  y={-cell / 2 + short * 0.006}
                  width={cell}
                  height={cell}
                  fill="#6b5141"
                  opacity={lerp(0.32, 0.1, t)}
                />
                <rect x={-cell / 2} y={-cell / 2} width={cell} height={cell} fill={fill} />
                <g transform={`scale(${cell / 160})`}>{shapeSvg[i % 3]}</g>
              </g>
            );
          })}
        </svg>
        <StudyLabel label={caption} scale={short} ink={ink} />
      </AbsoluteFill>
    );
  }

  const boardStep = short * 0.75;
  const origin = lerp(0, -boardStep * 2, t);
  return (
    <AbsoluteFill style={{ backgroundColor: paper, color: ink, overflow: "hidden" }}>
      <svg width={width} height={height}>
        <g transform={`translate(${origin} 0)`}>
          <path d={`M0 ${y}H${width + boardStep * 2}`} stroke="#ada288" strokeWidth={short * 0.002} />
          {[0, 1, 2].map((i) => (
            <g key={i} transform={`translate(${x + i * boardStep} ${y})`}>
              <rect
                x={-short * 0.24}
                y={-short * 0.19}
                width={short * 0.48}
                height={short * 0.38}
                fill={cellColours[i]}
              />
              <g transform={`scale(${short / 280})`} color="#f5e5c7">
                {shapeSvg[i]}
              </g>
            </g>
          ))}
        </g>
        <circle cx={x} cy={y + short * 0.23} r={short * 0.012} fill="#f24729" />
      </svg>
      <StudyLabel label={caption} scale={short} ink={ink} />
    </AbsoluteFill>
  );
};

const StudyLabel: React.FC<{ label: string; scale: number; ink?: string }> = ({ label, scale, ink = "#fff3d7" }) => (
  <div
    style={{
      position: "absolute",
      left: scale * 0.07,
      bottom: scale * 0.075,
      color: ink,
      fontFamily: primaryFont,
      fontSize: scale * 0.038,
      fontWeight: 600,
      textTransform: "capitalize",
      letterSpacing: "-0.04em",
    }}
  >
    {label}
  </div>
);
