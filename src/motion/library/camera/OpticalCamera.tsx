import React, { useId } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { Camera, DepthLayer } from "../../camera";
import { primaryFont } from "../../../lib/fonts";
import type { Cue } from "../types";
import { OPTICAL_TAKES, opticalPlanSchema, opticalPose, opticalTake, type OpticalPlan } from "./optical-track";

export const OPTICAL_CAMERA_FRAMES = 120;
export const opticalCameraSchema = z.object({ take: z.enum(OPTICAL_TAKES), plan: opticalPlanSchema.optional() });
type OpticalCameraProps = z.infer<typeof opticalCameraSchema>;
export const opticalCameraDefaults: OpticalCameraProps = { take: "macro" };

export const opticalCameraCues = ({ take, plan = opticalTake(take) }: OpticalCameraProps): Cue[] => {
  const events = [plan.travel.at(-1)?.at, plan.focus?.at(-1)?.at, plan.targetX?.at(-1)?.at];
  return [
    ...new Set(events.filter((at): at is number => typeof at === "number" && at > 0 && at < OPTICAL_CAMERA_FRAMES)),
  ]
    .sort((a, b) => a - b)
    .map((frame) => ({ frame, kind: "land", label: "Optical track settles" }));
};

/** Move independent depth plates under an output-space overlay. Use RegionCamera for a flat capture. */
export const OpticalCamera: React.FC<{ plan: OpticalPlan; children: React.ReactNode; overlay?: React.ReactNode }> = ({
  plan,
  children,
  overlay,
}) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const { pose, lens } = opticalPose(frame, Math.min(width, height), plan);
  return (
    <AbsoluteFill>
      <Camera pose={pose} lens={lens}>
        {children}
      </Camera>
      {overlay}
    </AbsoluteFill>
  );
};

const Dial: React.FC<{ short: number; frame: number; x: number; y: number }> = ({ short, frame, x, y }) => {
  const uid = useId().replace(/[^\w-]/g, "");
  const r = short * 0.215;
  return (
    <svg width="100%" height="100%" style={{ display: "block" }}>
      <defs>
        <linearGradient id={`${uid}-metal`} x2="100%" y2="85%">
          <stop stopColor="#50565c" />
          <stop offset="0.19" stopColor="#bcc3bd" />
          <stop offset="0.31" stopColor="#7c8584" />
          <stop offset="0.54" stopColor="#d9d0b2" />
          <stop offset="0.72" stopColor="#575a58" />
          <stop offset="1" stopColor="#191c1c" />
        </linearGradient>
        <radialGradient id={`${uid}-face`} cx="35%" cy="34%" r="70%">
          <stop stopColor="#292f2d" />
          <stop offset="1" stopColor="#111518" />
        </radialGradient>
      </defs>
      <g transform={`translate(${x} ${y})`}>
        <circle cx={r * 0.028} cy={r * 0.072} r={r * 1.07} fill="#151a1b" opacity={0.55} />
        <circle r={r * 1.04} fill={`url(#${uid}-metal)`} />
        <circle r={r * 0.977} fill="#1f2524" stroke="#cbbea1" strokeWidth={r * 0.008} />
        <circle r={r * 0.924} fill={`url(#${uid}-face)`} stroke="#727a72" strokeWidth={r * 0.008} />
        <circle r={r * 0.71} fill="none" stroke="#615b4c" strokeWidth={r * 0.003} />
        {Array.from({ length: 96 }, (_, i) => {
          const angle = (i / 96) * Math.PI * 2;
          const inner = r * (i % 8 === 0 ? 0.78 : 0.835);
          const outer = r * 0.875;
          return (
            <line
              key={i}
              x1={Math.cos(angle) * inner}
              y1={Math.sin(angle) * inner}
              x2={Math.cos(angle) * outer}
              y2={Math.sin(angle) * outer}
              stroke={i % 8 === 0 ? "#e5cda5" : "#7e8275"}
              strokeWidth={r * (i % 8 === 0 ? 0.008 : 0.004)}
            />
          );
        })}
        <text
          y={r * 0.54}
          textAnchor="middle"
          fill="#c7bba1"
          fontFamily={primaryFont}
          fontSize={r * 0.066}
          letterSpacing={r * 0.012}
        >
          FOCUS
        </text>
        <g transform={`rotate(${-21 + frame * 0.34})`}>
          <path d={`M${-r * 0.16} 0L${r * 0.83} ${-r * 0.005}L${r * 0.13} ${r * 0.022}Z`} fill="#ed6849" />
          <circle r={r * 0.055} fill="#d3b891" />
          <circle r={r * 0.021} fill="#1e2423" />
        </g>
      </g>
    </svg>
  );
};

export const OpticalCameraPreview: React.FC<OpticalCameraProps> = ({ take, plan = opticalTake(take) }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const short = Math.min(width, height);
  const x = width * (height > width ? 0.52 : 0.58);
  const y = height * (height > width ? 0.48 : 0.47);
  return (
    <AbsoluteFill style={{ backgroundColor: "#162126", color: "#dbcba8" }}>
      <OpticalCamera
        plan={plan}
        overlay={
          <AbsoluteFill
            style={{
              padding: short * 0.06,
              display: "flex",
              justifyContent: "space-between",
              pointerEvents: "none",
              fontFamily: primaryFont,
            }}
          >
            <span style={{ fontSize: short * 0.018, fontWeight: 600, letterSpacing: "0.14em" }}>OPTICAL STUDIES</span>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
              <span
                style={{
                  fontSize: short * 0.045,
                  fontWeight: 600,
                  letterSpacing: "-0.035em",
                  textTransform: "capitalize",
                }}
              >
                {take.replace("-", " ")}
              </span>
              <span style={{ fontSize: short * 0.016, fontVariantNumeric: "tabular-nums" }}>
                {String(frame).padStart(3, "0")} / 119
              </span>
            </div>
          </AbsoluteFill>
        }
      >
        <DepthLayer
          depth={short * 0.28}
          overscan={short * 0.53}
          style={{ background: "radial-gradient(ellipse at 51% 46%, #526459, #263639 47%, #172226 80%)" }}
        >
          <div
            style={{
              position: "absolute",
              left: "22%",
              right: "22%",
              top: "52%",
              height: "1px",
              background: "#a8997185",
            }}
          />
        </DepthLayer>
        <DepthLayer depth={short * 0.16}>
          <div
            style={{
              position: "absolute",
              top: y - short * 0.265,
              left: x - short * 0.262,
              width: short * 0.52,
              height: short * 0.52,
              border: `solid ${short * 0.0011}px #a8997185`,
              borderRadius: "50%",
            }}
          />
        </DepthLayer>
        <DepthLayer depth={-short * 0.21}>
          <Dial short={short} frame={frame} x={x} y={y} />
        </DepthLayer>
      </OpticalCamera>
    </AbsoluteFill>
  );
};
