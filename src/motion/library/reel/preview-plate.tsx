import { usePreviewSource } from "../preview-source";
import React, { useId } from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";

type Face = { x: number; y: number; w: number };

export const previewFaceWidth = (face: Face, width: number, height: number) => Math.min(width * face.w, height * 0.42);

const faceAt: Face = { x: 0.5, y: 0.4, w: 0.39 };
const ink = "#142625";
const light = "#eddfb7";

const Instrument: React.FC<{ rim: string; label?: boolean; rotation?: number }> = ({
  rim,
  label = true,
  rotation = 0,
}) => (
  <>
    <circle r="57" cx="2" cy="4" fill="#101b17" opacity=".55" />
    <circle r="54" fill="#d4c79d" />
    <circle r="50" fill={rim} />
    <circle r="45" fill="#283b34" stroke="#f1d996" strokeWidth=".8" />
    <circle r="40" fill="#12211f" stroke="#78865c" strokeWidth="1.4" />
    <g transform={`rotate(${rotation})`}>
      {Array.from({ length: 40 }, (_, i) => (
        <line
          key={i}
          x1="0"
          x2="0"
          y1="-48"
          y2={i % 5 ? -45 : -42}
          transform={`rotate(${i * 9})`}
          stroke={i % 5 ? "#a1996d" : "#f1d996"}
          strokeWidth={i % 5 ? 0.6 : 1}
        />
      ))}
      <path d="M -24 17 L -15 -22 L 17 -30 L 32 -8 L 18 21 L -6 29 Z" fill="#a9b47b" opacity=".7" />
      <path d="M -10 -24 L 22 -23 L 30 0 L 6 25 L -24 9 L -27 -8 Z" fill="#304d40" />
      <circle r="17" fill="#102928" />
      <path
        d="M -24 2 A 25 25 0 0 1 11 -22 M 11 20 A 23 23 0 0 0 21 6"
        stroke="#e0e4ae"
        fill="none"
        strokeWidth="1.5"
      />
    </g>
    {label ? <path d="M -6 -57 L 6 -57 L 0 -50 Z" fill="#f48c4d" /> : null}
  </>
);

/** Original illustration with a fixed tracking point. Only the library compositions use this plate. */
export const ReelPreviewPlate: React.FC<{
  face?: Face;
  mode?: "portrait" | "apparatus";
  subjectFrame?: number;
  detail?: { x: number; y: number };
}> = ({ face = faceAt, mode = "portrait", subjectFrame = 0, detail }) => {
  const { width, height } = useVideoConfig();
  const id = useId().replace(/[^a-z0-9]/gi, "");
  const source = usePreviewSource();
  if (source) return <>{source}</>;
  const tint = (name: string) => `url(#${id}-${name})`;
  const u = Math.min(width, height);
  const w = previewFaceWidth(face, width, height);
  const motion = Math.sin(subjectFrame * 0.13);
  const x = face.x * width + motion * u * 0.024;
  const y = face.y * height;
  const type = Math.max(24, Math.round(u * 0.03));
  const lens = detail ?? (mode === "apparatus" ? face : { x: 0.75, y: 0.67 });
  const lensSize = mode === "apparatus" ? Math.min(w * 0.96, u * 0.45) : u * 0.19;
  return (
    <AbsoluteFill style={{ backgroundColor: ink, overflow: "hidden" }}>
      <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true">
        <defs>
          <linearGradient id={`${id}-wall`} x1="6%" y1="13%" x2="97%" y2="95%">
            <stop stopColor="#527b6c" />
            <stop offset=".53" stopColor="#234743" />
            <stop offset="1" stopColor="#102724" />
          </linearGradient>
          <linearGradient id={`${id}-skin`} x1="5%" y1="5%" x2="91%" y2="80%">
            <stop stopColor="#e4b685" />
            <stop offset=".48" stopColor="#ba7955" />
            <stop offset="1" stopColor="#73432e" />
          </linearGradient>
          <linearGradient id={`${id}-coat`} x1="0%" y1="0%" x2="100%" y2="65%">
            <stop stopColor="#f1b870" />
            <stop offset=".48" stopColor="#b86736" />
            <stop offset="1" stopColor="#814227" />
          </linearGradient>
          <linearGradient id={`${id}-rim`} x1="7%" y1="0%" x2="94%" y2="100%">
            <stop stopColor="#dfc780" />
            <stop offset=".22" stopColor="#99996a" />
            <stop offset=".36" stopColor="#d9c483" />
            <stop offset=".62" stopColor="#3b5041" />
            <stop offset="1" stopColor="#939f69" />
          </linearGradient>
          <pattern id={`${id}-grain`} width="7" height="7" patternUnits="userSpaceOnUse">
            <path d="M0 1h1 M4 4h1 M6 6h1 M2 5h1" stroke="#e2d3a0" opacity=".1" />
          </pattern>
        </defs>
        <rect width={width} height={height} fill={tint("wall")} />
        <rect width={width} height={height} fill={tint("grain")} />
        <path
          d={`M${width * 0.04} 0 H${width * 0.26} L${width * 0.54} ${height} H${width * 0.37}Z`}
          fill="#d8e9b8"
          opacity=".07"
        />
        <path
          d={`M ${width * 0.07} ${height * 0.14} V ${height * 0.85} H ${width * 0.93} V ${height * 0.14} Z`}
          stroke="#d8dd97"
          strokeWidth={1.6}
          fill="none"
          opacity=".48"
        />
        <text
          x={width * 0.1}
          y={height * 0.113}
          fill={light}
          fontFamily="Arial, sans-serif"
          fontSize={type}
          letterSpacing={type * 0.15}
        >
          FIELD RECORD
        </text>
        <path d={`M ${width * 0.77} ${height * 0.103} H ${width * 0.9}`} stroke={light} strokeWidth="2" opacity=".65" />
        {mode === "portrait" ? (
          <g transform={`translate(${x} ${y}) scale(${w / 110})`}>
            <path
              d="M-121 256 L-111 155 Q-109 107 -59 95 L-25 83 L20 78 L67 100 Q116 114 127 174 L134 256Z"
              fill={tint("coat")}
            />
            <path d="M-75 102 L-26 82 H23 L67 100 L44 169 L0 219 L-47 167 Z" fill="#655049" />
            <path d="M-22 60 C-21 83 -34 89 -37 106 Q-13 128 17 124 L36 95 Q15 83 26 58Z" fill="#9a563d" />
            <path
              d="M-54 7 Q-63 -20 -54 -46 Q-44 -75 -14 -79 Q34 -80 50 -58 Q66 -26 54 19 L43 51 Q20 79 -4 80 Q-32 73 -48 50Z"
              fill={tint("skin")}
            />
            <path
              d="M-53 19 Q-72 2 -61 -31 Q-63 -57 -40 -62 Q-33 -87 -8 -85 Q18 -94 38 -72 Q62 -63 63 -43 L56 3 L45 -12 L44 -37 Q26 -43 17 -60 Q-11 -42 -41 -43Z"
              fill="#252721"
            />
            <path
              d="M-56 -36 Q-47 -55 -30 -52 Q-9 -72 16 -69 M -35 -65 Q-7 -96 22 -78 M29 -72 Q55 -64 55 -42"
              stroke="#777053"
              opacity=".78"
              strokeWidth="2.3"
              fill="none"
              strokeLinecap="round"
            />
            <path d="M-44 8 Q-59 -3 -57 12 Q-56 31 -46 30 M49 10 Q62 1 57 22 Q54 31 49 33Z" fill="#b1704d" />
            <path
              d="M-40 -9 Q-30 -17 -17 -10 M14 -11 Q29 -14 42 -7"
              stroke="#2b2a21"
              fill="none"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path
              d="M-39 2 Q-30 8 -19 2 M15 2 Q26 9 37 3"
              fill="none"
              stroke="#2b2a21"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <path
              d="M1 4 Q-2 20 -5 24 Q-2 27 5 25 M-18 46 Q-3 52 13 46"
              stroke="#7e4e34"
              strokeWidth="2.6"
              fill="none"
              strokeLinecap="round"
            />
            <path
              d="M-75 103 L-48 154 L-21 139 L-34 186 M67 100 L42 154 L21 143 L33 183 M-99 185 L-75 175 L-55 178 M70 176 L90 174 L103 182"
              fill="none"
              stroke="#f1ad74"
              strokeWidth="1.9"
              opacity=".64"
            />
            <path
              d="M-101 196 L-77 191 L-60 197 M68 194 L86 190 L108 192"
              fill="none"
              stroke="#653c30"
              strokeWidth="3"
              opacity=".64"
            />
          </g>
        ) : null}
        <g transform={`translate(${lens.x * width} ${lens.y * height}) scale(${lensSize / 110})`}>
          {mode === "apparatus" ? (
            <path
              d="M-78 -65 H68 L85 -48 V60 L67 76 H-80 L-93 51 V-52Z"
              fill="#1a2e2a"
              stroke="#74805d"
              strokeWidth="1.4"
            />
          ) : null}
          <Instrument rim={tint("rim")} rotation={subjectFrame * 3.65} />
        </g>
      </svg>
    </AbsoluteFill>
  );
};
