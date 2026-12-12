import React, { useId } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { FilmFinish } from "../finish/FilmFinish";
import { OpticalInstrument } from "./OpticalInstrument";
import { PlateLayer } from "./PlateLayer";
import { INK_PASSES, printPose, SURFACE_CUT, type SurfaceToObjectProps } from "./surface-to-object-plan";

const palette = { ink: "#202722", paper: "#e6dfcd", red: "#c24325", khaki: "#9b997d" };
const marks = Array.from({ length: 60 }, (_, index) => index);
const ticks = marks.map((index) => {
  const angle = (index / 60) * Math.PI * 2;
  return { index, x: Math.cos(angle), y: Math.sin(angle) };
});

const Cross: React.FC<{ x: number; y: number; size: number }> = ({ x, y, size }) => (
  <g transform={`translate(${x} ${y})`} fill="none" stroke="currentColor" strokeWidth={size / 20}>
    <circle r={size * 0.24} />
    <path d={`M${-size} 0H${size}M0 ${-size}V${size}`} />
  </g>
);

const Print: React.FC<{ frame: number; width: number; height: number; title: string }> = ({
  frame,
  width,
  height,
  title,
}) => {
  const { x, y, radius, p, square } = printPose(frame, width, height);
  const id = useId().replaceAll(":", "");
  const u = Math.min(width, height);
  const m = 0.063 * u;
  const textX = square ? m + 26 : width * 0.522;
  const textY = square ? height * 0.792 : height * 0.423;
  const serifSize = Math.min(u * (square ? 0.114 : 0.149), (width - textX - 0.06 * u) / (title.length * 0.55));
  const heading = Math.max(21, serifSize);
  const font = "Georgia, serif";
  const caption = "'Courier New', monospace";
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ display: "block" }}>
      <defs>
        <filter id={`paper-${id}`} x="0%" y="0%" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency=".37 .66" numOctaves={3} seed="32" />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <clipPath id={`ink-${id}`}>
          <circle r={radius * 0.678} />
        </clipPath>
      </defs>
      <rect width={width} height={height} fill={palette.paper} />
      <rect
        width={width}
        height={height}
        filter={`url(#paper-${id})`}
        opacity={0.13}
        style={{ mixBlendMode: "multiply" }}
      />
      <g color={palette.ink} opacity={0.75 * p}>
        <Cross x={m} y={m} size={m * 0.28} />
        <Cross x={width - m} y={m} size={m * 0.28} />
        <Cross x={m} y={height - m} size={m * 0.28} />
        <Cross x={width - m} y={height - m} size={m * 0.28} />
        <path
          d={`M${m * 1.52} ${m}H${width - m * 1.52}M${m * 1.52} ${height - m}H${width - m * 1.52}`}
          stroke="currentColor"
          strokeWidth={1.2}
        />
        <text
          x={width - m * 1.68}
          y={m * 1.41}
          textAnchor="end"
          fontFamily={caption}
          fontSize={u * 0.018}
          fill={palette.ink}
        >
          OPTICAL STUDIES / FIG. 01
        </text>
      </g>
      <g transform={`translate(${x} ${y})`}>
        <circle r={radius * 0.995} fill={palette.ink} />
        <circle r={radius * 0.856} fill="none" stroke={palette.paper} strokeWidth={radius * 0.0046} />
        <circle r={radius * 0.689} stroke={palette.paper} strokeWidth={radius * 0.0064} fill={palette.khaki} />
        {ticks.map(({ index, x, y }) => {
          const major = index % 5 === 0;
          const inner = radius * (major ? 0.897 : 0.927);
          const outer = radius * 0.956;
          return (
            <line
              key={index}
              x1={x * inner}
              x2={x * outer}
              y1={y * inner}
              y2={y * outer}
              stroke={index === 45 ? "#e76b45" : palette.paper}
              strokeWidth={radius * (major ? 0.0082 : 0.0041)}
            />
          );
        })}
        <g clipPath={`url(#ink-${id})`}>
          {frame >= INK_PASSES[1] && (
            <g transform={`translate(${-radius * 0.045 * (1 - p)} ${radius * 0.023 * (1 - p)})`}>
              <circle r={radius * 0.654} fill={palette.paper} />
              {Array.from({ length: 32 }, (_, index) => {
                const q = radius * (0.024 * index + 0.088);
                return (
                  <ellipse
                    key={index}
                    rx={q}
                    ry={q * 0.65}
                    transform="rotate(-23)"
                    fill="none"
                    stroke={palette.ink}
                    strokeWidth={radius * 0.0038}
                  />
                );
              })}
            </g>
          )}
          {frame >= INK_PASSES[2] && (
            <circle
              cx={radius * (0.195 + 0.016 * (1 - p))}
              cy={-radius * 0.101}
              r={radius * 0.216}
              fill={palette.red}
              style={{ mixBlendMode: "multiply" }}
            />
          )}
        </g>
        {frame >= INK_PASSES[3] && <Cross x={0} y={0} size={radius * 0.069} />}
      </g>
      {frame >= INK_PASSES[2] && (
        <g fill={palette.ink}>
          <text
            x={textX}
            y={textY - heading * 0.72}
            fontFamily={caption}
            fontSize={u * 0.022}
            letterSpacing={u * 0.0025}
            fill={palette.red}
          >
            MATERIAL / LIGHT
          </text>
          <text x={textX} y={textY} fontFamily={font} fontSize={heading} letterSpacing={-heading * 0.053}>
            {title}
          </text>
          <path d={`M${textX} ${textY + heading * 0.27}h${u * 0.062}`} stroke={palette.red} strokeWidth={2} />
          <text x={textX} y={textY + heading * 0.62} fontFamily={caption} fontSize={u * 0.018}>
            ENGRAVED STEEL / PIGMENT ON PAPER
          </text>
        </g>
      )}
      <rect
        width={width}
        height={height}
        filter={`url(#paper-${id})`}
        opacity={0.095}
        style={{ mixBlendMode: "multiply", pointerEvents: "none" }}
      />
    </svg>
  );
};

/** An engraved optic catches a light sweep, turns towards the viewer and becomes its printed likeness. */
export const SurfaceToObject: React.FC<SurfaceToObjectProps> = (controls) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  if (frame >= SURFACE_CUT) return <Print frame={frame} width={width} height={height} title={controls.title} />;
  if (controls.plate) return <PlateLayer plate={controls.plate} background="#121618" />;
  const picture = <OpticalInstrument frame={frame} width={width} height={height} controls={controls} />;
  return (
    <AbsoluteFill style={{ backgroundColor: "#121618" }}>
      {controls.finish ? (
        <FilmFinish
          seed="engraved-metal"
          grain={0.035}
          grade={{ saturation: 0.86, shoulder: 0.11, warmth: 0.07 }}
          halation={{ strength: 0.22, threshold: 0.72, radius: 0.011, colour: "#f18042" }}
        >
          {picture}
        </FilmFinish>
      ) : (
        picture
      )}
    </AbsoluteFill>
  );
};

export {
  SURFACE_TO_OBJECT_FRAMES,
  surfaceToObjectCues,
  surfaceToObjectDefaults,
  surfaceToObjectSchema,
  type SurfaceToObjectProps,
} from "./surface-to-object-plan";
