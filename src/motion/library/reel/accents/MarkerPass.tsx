import React from "react";
import { AbsoluteFill, random } from "remotion";
import { artwork, brake, centre, display, slug, type Art, width } from "./Editorial";
export { editorialSchema } from "./Editorial";
const Marker: React.FC<Art> = ({ text, kicker, kickerSize, enter, accent, ink, size, paper }) => {
  const wipe = brake((enter - 0.12) / 0.88);
  return (
    <AbsoluteFill style={{ transform: "rotate(-2deg) scale(.9)" }}>
      <div style={{ ...slug, fontSize: kickerSize, color: paper, marginLeft: 40, opacity: brake(enter * 3) }}>
        {kicker}
      </div>
      <svg
        width={width}
        height="210"
        style={{ position: "absolute", top: 46, clipPath: `inset(0 ${(1 - wipe) * 100}% 0 0)` }}
      >
        {Array.from({ length: 65 }, (_, i) => {
          const y = 10 + i * 2.9;
          return (
            <path
              key={i}
              stroke={accent}
              opacity={0.6 + random("grain" + i) * 0.4}
              strokeWidth={3.6}
              d={`M ${31 - i * 0.27 + random("lead" + i) * 13} ${y} Q 327 ${y - 8} ${735 - i * 0.27 - random("trail" + i) * 11} ${y + 2}`}
            />
          );
        })}
      </svg>
      <AbsoluteFill style={{ ...display, ...centre, fontSize: size, height: 224, top: 38, color: paper }}>
        {text}
      </AbsoluteFill>
      <AbsoluteFill
        style={{
          ...display,
          ...centre,
          fontSize: size,
          height: 224,
          top: 38,
          color: ink,
          clipPath: `inset(0 ${(1 - wipe) * 100}% 0 0)`,
        }}
      >
        {text}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const MarkerPass = artwork(Marker);
