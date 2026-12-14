import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { useFittedFontSize } from "../../text";
import type { Cue } from "../types";
import { labelFont, useStage } from "./kit";
import { rankedEvidenceAt, signedEvidenceValue, type RankedEvidenceProps } from "./ranked-evidence-plan";

export const rankedEvidenceCues = (p: RankedEvidenceProps): Cue[] => [
  { frame: p.start, kind: "reveal", sfx: "none", label: p.nextLabel },
  {
    frame: p.start + p.changeFrames + p.rankFrames,
    kind: "land",
    sfx: "none",
    weight: "hero",
    label: "Verified comparison holds",
  },
];

/** Two measured views on a fixed signed scale. The category identity stays attached to its bar and label. */
export const RankedEvidence: React.FC<RankedEvidenceProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height, u, vertical } = useStage();
  const { rows, state, extent } = rankedEvidenceAt(frame, p);
  const left = width * (vertical ? 0.095 : 0.12);
  const plot = width - 2 * left;
  const top = height * (vertical ? 0.315 : 0.36);
  const rowHeight = Math.min((height * 0.49) / rows.length, u * 114);
  const labelW = plot * (vertical ? 0.33 : 0.27);
  const numbersW = plot * (vertical ? 0.19 : 0.14);
  const chartW = plot - labelW - numbersW;
  const zero = labelW + chartW / 2;
  const label =
    state === "before" ? p.firstLabel : state === "after" ? p.nextLabel : `${p.firstLabel} → ${p.nextLabel}`;
  const font = useFittedFontSize({ text: p.headline, withinWidth: plot, fontFamily: labelFont, fontWeight: 700 });
  const source = `${p.source}  ·  ${p.unit}`;
  const sourceFont = useFittedFontSize({ text: source, withinWidth: plot, fontFamily: labelFont });
  return (
    <AbsoluteFill style={{ background: p.ground, color: p.ink, fontFamily: labelFont }}>
      <div
        style={{
          position: "absolute",
          left,
          width: plot,
          top: height * 0.146,
          paddingTop: 14 * u,
          borderTop: "1px solid currentColor",
        }}
      >
        <div
          style={{
            fontSize: Math.min(104 * u, font ?? 0),
            lineHeight: 1.04,
            fontWeight: 700,
            letterSpacing: "-0.057em",
            whiteSpace: "nowrap",
          }}
        >
          {p.headline}
        </div>
        <div style={{ marginTop: 18 * u, fontSize: 27 * u, opacity: 0.72 }}>{label}</div>
      </div>
      <div style={{ position: "absolute", left, width: plot, top, height: rows.length * rowHeight }}>
        <div
          aria-hidden
          style={{ position: "absolute", width: 1, height: "100%", left: zero, background: p.ink, opacity: 0.57 }}
        />
        {rows.map(({ id, name, rank, offset, plotted, measured }) => {
          const magnitude = (Math.abs(plotted) / extent) * chartW * 0.46;
          return (
            <div
              key={id}
              style={{
                position: "absolute",
                top: rank * rowHeight,
                width: "100%",
                height: rowHeight - 2,
                borderBottom: `1px solid color-mix(in srgb, ${p.ink} 24%, transparent)`,
              }}
            >
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  width: labelW - 8 * u,
                  top: "50%",
                  transform: "translateY(-50%)",
                  overflowWrap: "anywhere",
                  lineHeight: 1.04,
                  fontSize: (vertical ? 24 : 27) * u,
                }}
              >
                {name}
              </div>
              <div
                aria-hidden
                style={{
                  position: "absolute",
                  left: plotted < 0 ? zero - magnitude : zero,
                  width: magnitude,
                  height: Math.min(25 * u, rowHeight * 0.25),
                  top: "50%",
                  transform: `translateY(${-50 + offset * 15}%)`,
                  background: plotted < 0 ? p.negative : p.positive,
                }}
              />
              {plotted === 0 ? (
                <div
                  aria-hidden
                  style={{
                    position: "absolute",
                    width: 6 * u,
                    height: 6 * u,
                    borderRadius: "50%",
                    left: zero - 3 * u,
                    top: "50%",
                    transform: "translateY(-50%)",
                    background: p.ink,
                  }}
                />
              ) : null}
              <div
                style={{
                  position: "absolute",
                  right: 0,
                  width: numbersW,
                  top: "50%",
                  transform: "translateY(-50%)",
                  textAlign: "right",
                  fontSize: 27 * u,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {measured === undefined ? "—" : signedEvidenceValue(measured, p)}
              </div>
            </div>
          );
        })}
      </div>
      <div
        style={{
          position: "absolute",
          left,
          width: plot,
          top: top + rows.length * rowHeight + 34 * u,
          fontSize: Math.min(24 * u, sourceFont ?? 0),
          whiteSpace: "nowrap",
          opacity: 0.8,
        }}
      >
        {source}
      </div>
    </AbsoluteFill>
  );
};
