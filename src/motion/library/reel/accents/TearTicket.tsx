import React from "react";
import { AbsoluteFill, random } from "remotion";
import { artwork, brake, centre, display, slug, type Art } from "./Editorial";
export { editorialSchema } from "./Editorial";
const perforations = Array.from({ length: 80 }, (_, i) => (i % 2 ? 1 + random("tear" + i) * 3 : 0));
const Ticket: React.FC<Art> = ({ text, kicker, kickerSize, enter, leave, accent, ink, paper, size }) => {
  const open = brake(enter * 1.45),
    tab = brake((enter - 0.29) / 0.71),
    tear = leave ** 2;
  return (
    <AbsoluteFill
      style={{
        filter: "drop-shadow(1px 9px 12px #0006)",
        transform: `perspective(960px) rotateX(${(open - 1) * 52}deg) translateY(${(1 - open) * 116}px)`,
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: "18px 121px 18px 10px",
          background: paper,
          color: ink,
          clipPath: `polygon(0 0,100% 0,100% 100%,0 100%,${perforations.map((x, i) => x + "px " + (100 - i * 1.25) + "%").join(",")})`,
          overflow: "hidden",
        }}
      >
        <div
          style={{ ...slug, fontSize: kickerSize, margin: "16px 28px 0", borderBottom: "3px solid", paddingBottom: 9 }}
        >
          {kicker}
        </div>
        <div
          style={{
            ...display,
            ...centre,
            height: 172,
            fontSize: size,
            transform: `translateY(${(1 - brake(enter)) * 110}px)`,
          }}
        >
          {text}
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          inset: "18px 10px 18px 628px",
          backgroundColor: accent,
          borderLeft: `4px dashed ${ink}88`,
          transformOrigin: "left top",
          transform: `perspective(700px) rotateY(${(tab - 1) * 108}deg) rotate(${-tear * 17}deg) translate(${tear * 60}px,${tear * 104}px)`,
          opacity: tab,
        }}
      >
        <svg width="108" height="248">
          {Array.from({ length: 35 }, (_, i) => (
            <rect key={i} fill={ink} x="20" y={21 + 6 * i} height={1 + random("tab" + i) * 4} width="68" />
          ))}
        </svg>
      </div>
    </AbsoluteFill>
  );
};

export const TearTicket = artwork(Ticket);
