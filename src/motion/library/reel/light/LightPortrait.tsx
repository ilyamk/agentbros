import React from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";

/**
 * Preview plate for the light and grade blocks: a speaker framed as a reel frames one (face in the upper middle, the
 * shoulders filling the bottom), in skin and wardrobe tones, so a grade's effect on skin and a light's pool on a face
 * can be judged on the preview sheet. On a timeline the blocks draw over the user's footage instead.
 */
export const PORTRAIT_FACE = { x: 540, y: 760 } as const;

export const LightPortrait: React.FC = () => {
  const { width, height } = useVideoConfig();
  // Laid out on a 1080×1920 frame, scaled to cover the output and centred on the face.
  const s = Math.max(width / 1080, height / 1920);
  const dx = (width - 1080 * s) / 2;
  const dy = (height - 1920 * s) / 2;
  return (
    <AbsoluteFill style={{ backgroundColor: "#cfd6dc", overflow: "hidden" }}>
      <svg
        width={width}
        height={height}
        viewBox={`${-dx / s} ${-dy / s} ${width / s} ${height / s}`}
        style={{ position: "absolute", inset: 0 }}
        aria-hidden
      >
        <defs>
          <linearGradient id="lp-wall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e6ebef" />
            <stop offset="60%" stopColor="#c7d0d7" />
            <stop offset="100%" stopColor="#9aa4ac" />
          </linearGradient>
          <radialGradient id="lp-skin" cx="42%" cy="38%" r="70%">
            <stop offset="0%" stopColor="#f0c9ae" />
            <stop offset="55%" stopColor="#d9a383" />
            <stop offset="100%" stopColor="#a8704f" />
          </radialGradient>
          <linearGradient id="lp-coat" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#d4b48a" />
            <stop offset="100%" stopColor="#a5845c" />
          </linearGradient>
        </defs>
        <rect x={-2000} y={-2000} width={5080} height={5920} fill="url(#lp-wall)" />
        {/* Window blinds: bright horizontal slats behind the speaker. */}
        {Array.from({ length: 30 }, (_, i) => (
          <rect key={i} x={60} y={120 + i * 34} width={960} height={14} fill="#f4f7f9" opacity={0.75} />
        ))}
        {/* Shoulders and coat, the shirt under it. */}
        <path
          d="M 60 1920 L 120 1330 Q 160 1180 360 1130 L 720 1130 Q 920 1180 960 1330 L 1020 1920 Z"
          fill="url(#lp-coat)"
        />
        <path d="M 400 1140 L 680 1140 L 640 1920 L 440 1920 Z" fill="#efece6" />
        {/* Neck, head, hair. */}
        <path d="M 470 960 L 610 960 L 620 1150 Q 540 1190 460 1150 Z" fill="#c58e6e" />
        <ellipse cx={PORTRAIT_FACE.x} cy={PORTRAIT_FACE.y} rx={205} ry={260} fill="url(#lp-skin)" />
        <path
          d="M 330 760 Q 320 470 540 450 Q 760 470 750 760 Q 720 590 600 560 Q 470 560 390 620 Q 350 680 330 760 Z"
          fill="#2b221d"
        />
        {/* Features, kept soft so the plate reads as a face at preview size. */}
        <ellipse cx={465} cy={760} rx={30} ry={13} fill="#3a2a22" />
        <ellipse cx={615} cy={760} rx={30} ry={13} fill="#3a2a22" />
        <path d="M 425 718 Q 465 700 505 714" stroke="#3a2a22" strokeWidth={9} fill="none" strokeLinecap="round" />
        <path d="M 575 714 Q 615 700 655 718" stroke="#3a2a22" strokeWidth={9} fill="none" strokeLinecap="round" />
        <path d="M 540 780 Q 528 840 545 860" stroke="#b07a5c" strokeWidth={7} fill="none" strokeLinecap="round" />
        <path d="M 488 912 Q 540 940 592 912 Q 540 958 488 912 Z" fill="#b5645a" />
      </svg>
    </AbsoluteFill>
  );
};
