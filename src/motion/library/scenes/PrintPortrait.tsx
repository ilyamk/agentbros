import { PreviewSource } from "../preview-source";
import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";

const ink = "#121b29",
  paper = "#fff0c9",
  vermilion = "#f85a36";

/** A two-pass portrait. Text sits between the print ground and the moving silhouette. */
export const PrintPortrait: React.FC<{
  children?: React.ReactNode;
  cool?: boolean;
  top?: number;
  push?: number;
  ground?: string;
  centre?: number;
}> = ({ children, cool = false, top = 0.275, push = 1, ground, centre = 0.5 }) => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const plates = React.useContext(PreviewSource);
  if (plates)
    return (
      <AbsoluteFill style={{ overflow: "hidden" }}>
        <AbsoluteFill style={{ background: ground ?? "#11191c" }} />
        {children}
        <AbsoluteFill style={{ transform: "translateY(" + Math.max(0, top - 0.08) * 100 + "%)" }}>
          {plates.foreground}
        </AbsoluteFill>
      </AbsoluteFill>
    );
  const scale = Math.min(width / 1040, height / 1560) * push;
  const blink = Math.min(1, ...[38, 127, 279, 345].map((b) => Math.abs(f - b) / 3));
  const angle = 2.8 * Math.sin(f / 24) - 2 * Math.sin(f / 53);
  const sway = 8 * Math.sin(f / 31);
  const colour = ground ?? (cool ? "#729aab" : "#c03527");
  return (
    <AbsoluteFill style={{ backgroundColor: colour, overflow: "hidden" }}>
      <AbsoluteFill style={{ background: "linear-gradient(118deg,#ffdda132,transparent 56%,#0e142b30)" }} />
      {children}
      <svg width={width} height={height} style={{ position: "absolute", inset: 0 }} viewBox={`0 0 ${width} ${height}`}>
        <g transform={`translate(${width * centre + sway} ${height * top}) scale(${scale}) translate(-540 0)`}>
          <path fill={ink} d="M-130 1900V1370Q-30 1040 290 949L476 837H665L831 1051Q1100 1118 1270 1620V1900Z" />
          <path fill="#116974" d="M-230 1900L-80 1377Q-25 1112 318 946L424 1041L585 1686L235 1211L416 1580L18 1298Z" />
          <path fill={vermilion} d="M357 600L712 634L658 947L824 1165L304 936L395 858Z" />
          <path fill="#922539" d="M357 600L712 634L668 889L520 1003L308 934L395 858Z" />
          <g transform={`rotate(${angle} 530 760)`}>
            <path
              fill={ink}
              d="M114 840Q186 699 129 520C-55 21 468 -153 792 117Q959 223 864 486Q708 577 598 710Q301 974 114 840Z"
            />
            <path
              fill={vermilion}
              d="M350 207Q814 74 854 347L829 412Q811 454 911 537Q928 560 836 567L843 612L824 632L832 656L810 675Q821 794 744 793Q546 768 424 580L360 544Z"
            />
            <path fill="#922539" d="M343 331L554 309L526 581Q529 694 712 787Q556 760 433 627L352 559Z" />
            <path
              fill={ink}
              d="M123 354C142 -72 741 -124 860 241Q827 221 766 206Q701 302 555 328Q528 379 518 498L466 534Q415 387 343 502Z"
            />
            <path
              fill="none"
              stroke={colour}
              strokeWidth="5"
              d="M104 414Q29 84 368 15M146 481Q52 168 369 42M203 590Q76 206 332 98M196 730Q247 608 205 471"
            />
            <ellipse fill={vermilion} cx="423" cy="512" rx="74" ry="100" transform="rotate(-26 423 512)" />
            <path fill="#922539" d="M378 492Q396 413 457 494L428 510L444 551Q411 546 411 490Z" />
            <path fill={ink} d="M599 361Q710 306 805 370L715 348Z" />
            <g transform={`translate(0 422) scale(1 ${blink}) translate(0 -422)`}>
              <path fill={paper} d="M622 413Q710 359 787 422Q725 471 622 413Z" />
              <circle fill={ink} cx={737 + 6 * Math.sin(f / 19)} cy="415" r="25" />
              <circle fill={paper} cx="748" cy="405" r="6" />
            </g>
            <path fill={ink} d={`M563 376L630 402Q718 ${405 - 65 * blink} 791 426Q697 ${427 - 47 * blink} 636 423Z`} />
            <path fill="#982237" d="M822 453L846 531L903 551L801 569Z" />
            <path fill={ink} d="M736 609Q772 621 811 600L844 613L820 632Z" />
            <path fill="#99233a" d="M752 615L821 631L833 651Q798 675 752 615Z" />
            <g transform={`rotate(${-angle + 4 * Math.sin(f / 12)} 431 584)`}>
              <circle cx="431" cy="584" r="19" fill={paper} />
              <circle cx="431" cy="698" r="96" stroke={paper} fill="none" strokeWidth="25" />
            </g>
          </g>
          <path fill={ink} d="M242 929L319 848Q466 978 690 982L818 1154L827 1770H500Z" />
          <path fill="#149197" d="M302 862L694 1034L560 1043L762 1307Z" />
          <path fill={paper} d="M348 908L641 1026L588 1020Z" />
        </g>
      </svg>
    </AbsoluteFill>
  );
};
