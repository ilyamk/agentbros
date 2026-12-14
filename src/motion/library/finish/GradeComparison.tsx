import React, { useId } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { FilmFinish } from "./FilmFinish";
import { gradeSchema, halationSchema } from "./grade-plan";

const GRADE_FRAMES = 96;
const swatches = ["#111211", "#424541", "#8d908a", "#ced0ca", "#eeeee8", "#866050", "#b08774", "#dcad8d", "#c64529"];

export const gradeComparisonSchema = z
  .object({
    grade: gradeSchema,
    halation: halationSchema,
  })
  .strict();

export const gradeComparisonDefaults: z.infer<typeof gradeComparisonSchema> = {
  grade: {
    exposure: 0.08,
    saturation: 0.88,
    contrast: 1.025,
    warmth: 0.04,
    shoulder: 0.13,
    lut: [
      [0.01, 0.012, 0.014],
      [0.252, 0.255, 0.258],
      [0.505, 0.5, 0.494],
      [0.76, 0.754, 0.748],
      [0.99, 0.987, 0.975],
    ],
  },
  halation: { strength: 0.36, threshold: 0.72, radius: 0.011 },
};

const Plate: React.FC<{ width: number; height: number; sweep: number }> = ({ width, height, sweep }) => {
  const id = useId().replaceAll(":", "");
  const margin = width * 0.064;
  const chart = height * 0.69;
  const available = width - margin * 2;
  const swatchWidth = available / swatches.length;
  const widthOfRing = Math.min(width * 0.37, height * 0.25);
  const mid = width * 0.52;
  const shapeY = height * 0.414;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ display: "block" }}>
      <defs>
        <radialGradient id={`studio-${id}`} cx="54%" cy="42%" r="68%">
          <stop offset="0%" stopColor="#383e3e" />
          <stop offset="100%" stopColor="#191c1e" />
        </radialGradient>
        <linearGradient id={`ring-${id}`} x1="12%" x2="82%" y1="12%" y2="83%">
          <stop offset="0%" stopColor="#716960" />
          <stop offset="23%" stopColor="#c8b6a0" />
          <stop offset="56%" stopColor="#272724" />
          <stop offset="83%" stopColor="#8e7361" />
          <stop offset="100%" stopColor="#1c221f" />
        </linearGradient>
        <linearGradient id={`silver-${id}`} x1="0%" x2="100%">
          <stop stopColor="#272a27" />
          <stop offset="100%" stopColor="#faf8ef" />
        </linearGradient>
        <radialGradient id={`bulb-${id}`}>
          <stop offset="0%" stopColor="#fffefa" />
          <stop offset="70%" stopColor="#fff6db" />
          <stop offset="100%" stopColor="#b69e78" />
        </radialGradient>
      </defs>
      <rect width={width} height={height} fill={`url(#studio-${id})`} />
      <ellipse
        cx={mid}
        cy={shapeY + widthOfRing * 0.84}
        rx={widthOfRing * 1.52}
        ry={widthOfRing * 0.29}
        fill="#111517"
        opacity={0.85}
      />
      <circle cx={mid} cy={shapeY} r={widthOfRing} fill={`url(#ring-${id})`} />
      <circle cx={mid} cy={shapeY} r={widthOfRing * 0.784} fill="#171b1a" />
      <circle
        cx={mid}
        cy={shapeY}
        r={widthOfRing * 0.728}
        fill="none"
        stroke="#9a876e"
        strokeWidth={widthOfRing * 0.009}
      />
      <path
        d={`M${mid - widthOfRing * 0.77} ${shapeY - widthOfRing * 0.62}A${widthOfRing} ${widthOfRing} 0 0 1 ${mid + widthOfRing * 0.7} ${shapeY - widthOfRing * 0.7}`}
        fill="none"
        stroke="#faeed9"
        strokeWidth={widthOfRing * 0.027}
        strokeLinecap="round"
      />
      <circle
        cx={mid + sweep * widthOfRing * 0.36}
        cy={shapeY - widthOfRing * 0.15}
        r={widthOfRing * 0.223}
        fill={`url(#bulb-${id})`}
      />
      <rect x={margin} y={chart} width={available} height={height * 0.036} fill={`url(#silver-${id})`} />
      {swatches.map((colour, i) => (
        <rect
          key={colour}
          x={margin + swatchWidth * i}
          y={chart + height * 0.055}
          width={swatchWidth}
          height={height * 0.065}
          fill={colour}
        />
      ))}
    </svg>
  );
};

export const GradeComparison: React.FC<z.infer<typeof gradeComparisonSchema>> = ({ grade, halation }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const half = width / 2;
  const label = {
    position: "absolute",
    top: height * 0.095,
    left: half * 0.064,
    color: "#f1eee5",
    font: `${height * 0.029}px "Courier New", monospace`,
    letterSpacing: height * 0.0025,
  } satisfies React.CSSProperties;
  const sweep = Math.sin((Math.PI * frame) / (GRADE_FRAMES - 1) - Math.PI / 2);
  const sample = <Plate width={half} height={height} sweep={sweep} />;
  return (
    <AbsoluteFill style={{ display: "grid", gridTemplateColumns: "1fr 1fr", backgroundColor: "#191c1e" }}>
      <div style={{ position: "relative" }}>
        {sample}
        <div style={label}>01 / SOURCE</div>
      </div>
      <div style={{ position: "relative", outline: "1px solid #efe3c58c", zIndex: 1 }}>
        <FilmFinish grade={grade} halation={halation} grain={0} protectedOverlay={<div style={label}>02 / PRINT</div>}>
          {sample}
        </FilmFinish>
      </div>
      <div style={{ ...label, top: "auto", bottom: height * 0.11, left: width * 0.032, zIndex: 2 }}>
        GREYSCALE · SKIN-TONE SWATCHES · BRAND RED
      </div>
    </AbsoluteFill>
  );
};

export { GRADE_FRAMES };
