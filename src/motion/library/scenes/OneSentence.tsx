import React from "react";
import { Audio, Video } from "@remotion/media";
import { AbsoluteFill, staticFile, useCurrentFrame } from "remotion";
import { primaryFont } from "../../../lib/fonts";
import { SemanticWord } from "../typography/SemanticWord";
import { PrintPortrait } from "./PrintPortrait";
import { exposureFrames, sentenceFrame, type SentenceProps } from "./sentence-plan";

const paper = "#fff1ce",
  ink = "#121b29";
const colours = [
  "#193c54",
  "#375e76",
  "#497484",
  "#478682",
  "#678e70",
  "#cb9940",
  "#e68131",
  "#d65238",
  "#ac4141",
  "#863854",
  "#4d4059",
  "#203149",
];

// Twelve separate prints. The counter and the copies share exactly the same exposure frames.
const ContactPrints: React.FC<{ frame: number; count: number }> = ({ frame, count }) => (
  <AbsoluteFill style={{ background: paper }}>
    <svg viewBox="0 0 1080 1920">
      <text x="85" y="376" fontFamily={primaryFont} fontWeight={800} fontSize="331" letterSpacing="-23" fill={ink}>
        {String(count).padStart(2, "0")}
      </text>
      <circle cx="876" cy="275" r="84" stroke="#df472a" fill="none" strokeWidth="24" />
      {exposureFrames.slice(0, count).map((at, i) => {
        const q = Math.min(1, (frame - at + 1) / 7),
          y = 471 + Math.floor(i / 3) * 239;
        const sun = 149 - 89 * Math.sin((i * Math.PI) / 11);
        return (
          <g key={at} transform={`translate(${91 + (i % 3) * 304} ${y + 32 * (1 - q) ** 3})`}>
            <rect width="287" height="222" fill={colours[i]} />
            <circle cx={62 + i * 15} cy={sun} r="36" fill={paper} />
            <path d={`M0 162L${72 + 7 * i} ${113 + 3 * i}L213 166L287 124V222H0Z`} fill={ink} />
            <path d="M0 210L162 166L287 198V222H0Z" fill="#07141f" />
          </g>
        );
      })}
    </svg>
  </AbsoluteFill>
);

// A near-lens palm travels left. The seam is fully covered by the palm at frame 163.
const Foreground: React.FC<{ travel: number }> = ({ travel }) => (
  <svg viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
    <g transform={`translate(${2540 - 5230 * travel} ${-520 + 85 * (1 - travel)}) rotate(-8 540 960)`}>
      <path
        fill="#f65a36"
        d="M-425 3000L-470 1560Q-480 1180 -689 720C-800 535 -615 418 -465 564L-270 756L-526 -213Q-567 -424 -392 -436Q-278 -436 -213 -291L111 351L-72 -590Q-105 -794 99 -808Q242 -818 277 -594L403 275L420 -676Q430 -863 609 -847Q757 -841 747 -628L748 320L1242 -501Q1392 -748 1570 -623Q1654 -566 1634 -282L1587 659L1591 1687L1834 3000Z"
      />
      <path fill="#ab2e32" d="M-83 911Q482 972 477 1556Q412 1110 -83 911M88 735L1187 561L403 767Z" />
      <circle cx="805" cy="1284" r="395" fill="none" stroke={paper} strokeWidth="94" />
    </g>
  </svg>
);

export const OneSentence: React.FC<SentenceProps> = (p) => {
  const f = useCurrentFrame();
  const s = sentenceFrame(f, p);
  const word = s.showWord ? (
    <AbsoluteFill style={{ transform: "translateY(-27%)" }}>
      <SemanticWord text={s.word} intent="gather" at={75} motionFrames={24} widthShare={0.94} colour={paper} />
    </AbsoluteFill>
  ) : null;
  const media = { width: "100%", height: "100%", objectFit: "cover" as const };
  const take = p.performance;
  return (
    <AbsoluteFill style={{ backgroundColor: ink, fontFamily: primaryFont, overflow: "hidden" }}>
      {take ? (
        <>
          <Video muted src={staticFile(take.picture)} style={media} />
          {word}
          {s.showWord ? (
            <AbsoluteFill>
              <Video muted src={staticFile(take.subject)} style={media} />
            </AbsoluteFill>
          ) : null}
          {take.voice ? <Audio src={staticFile(take.voice)} /> : null}
        </>
      ) : (
        <PrintPortrait
          top={0.258}
          push={p.edit === "energetic" ? 1 + 0.09 * Math.sin(Math.PI * Math.min(f / 164, 1)) : 1}
        >
          {word}
        </PrintPortrait>
      )}
      {s.showPrints ? <ContactPrints frame={f} count={s.count} /> : null}
      {s.showHand ? <Foreground travel={s.travel} /> : null}
      {s.caption ? (
        <div style={{ position: "absolute", bottom: 340, width: "100%", display: "flex", justifyContent: "center" }}>
          <span
            style={{
              fontSize: 58,
              fontWeight: 600,
              letterSpacing: "-.036em",
              lineHeight: 1.3,
              backgroundColor: ink,
              padding: "6px 22px 11px",
              color: paper,
            }}
          >
            {s.caption}
          </span>
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
