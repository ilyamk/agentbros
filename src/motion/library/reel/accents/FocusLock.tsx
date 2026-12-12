import React from "react";
import { splitGraphemes } from "../../../text-split";
import { AbsoluteFill } from "remotion";
import { artwork, brake, centre, display, slug, type Art } from "./Editorial";
export { editorialSchema } from "./Editorial";
const Lock: React.FC<Art> = ({ text, kicker, kickerSize, enter, leave, accent, paper, size }) => {
  const letters = splitGraphemes(text);
  return (
    <>
      <AbsoluteFill
        style={{ ...centre, ...display, color: paper, fontSize: size, height: 218, textShadow: "0 4px 22px #0009" }}
      >
        {letters.map((ch, i) => {
          const focus = brake((enter - (0.48 * i) / letters.length) / 0.52),
            defocus = 1 - focus + leave ** 2;
          return (
            <span
              key={i}
              style={{
                filter: defocus ? `blur(${defocus * 22}px)` : undefined,
                opacity: focus,
                transform: `translate(${(i / (letters.length - 1 || 1) - 0.5) * defocus * 95}px,${defocus * 38}px)`,
              }}
            >
              {ch}
            </span>
          );
        })}
      </AbsoluteFill>
      <AbsoluteFill
        style={{
          ...centre,
          ...slug,
          fontSize: kickerSize,
          color: accent,
          height: 60,
          top: 208,
          clipPath: `inset(0 ${(1 - brake(enter * 1.5)) * 100}% 0 0)`,
        }}
      >
        {kicker}
      </AbsoluteFill>
      {[-1, 1].map((s) => (
        <div
          key={s}
          style={{
            position: "absolute",
            left: 353 + s * (342 - 52 * (1 - brake(enter))),
            top: 96,
            width: 44,
            height: 52,
            borderLeft: `6px solid ${accent}`,
            transform: `scaleX(${-s})`,
            borderBlock: `6px solid ${accent}`,
          }}
        />
      ))}
    </>
  );
};

export const FocusLock = artwork(Lock);
