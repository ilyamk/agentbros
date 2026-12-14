import type { TransitionPresentation, TransitionPresentationComponentProps } from "@remotion/transitions";
import React from "react";
import { AbsoluteFill } from "remotion";
import { z } from "zod";
import { Optical } from "../effects/optical/Optical";
import { opticalStock } from "../effects/optical/plan";
import { TransitionDemo, demoCutCue } from "./demo";

export const gateSchema = z.object({
  direction: z.enum(["left", "right"]),
  facets: z.number().int().min(3).max(12),
  edge: z.string(),
  transitionFrames: z.number().int().min(10).max(36),
  seamFrame: z.number().int().min(0).optional(),
});
type Gate = z.infer<typeof gateSchema>;
type Options = Pick<Gate, "direction" | "edge" | "facets">;
export const gateDefaults: Gate = { direction: "right", facets: 7, edge: "#ffcf90", transitionFrames: 26 };
export const gateFrames = 84;
export const gateCues = (p: Gate) =>
  demoCutCue(gateFrames, p.transitionFrames, 0.5, "whoosh", "Crystal shutter", p.seamFrame);

export function gatePosition(progress: number) {
  const x = Math.min(1, Math.max(0, progress));
  return -1.32 + 2.64 * x * x * (3 - 2 * x);
}

const Shutter: React.FC<TransitionPresentationComponentProps<Options>> = ({
  children,
  presentationDirection,
  presentationProgress: t,
  passedProps: p,
}) => {
  const active = presentationDirection === "entering" ? t >= 0.5 : t < 0.5;
  // The opaque central band covers both outside corners at the swap, including portrait framing.
  const slide = gatePosition(t);
  return (
    <AbsoluteFill style={{ visibility: active ? "visible" : "hidden", overflow: "hidden" }}>
      {children}
      {active && t > 0 && t < 1 ? (
        <AbsoluteFill style={{ transform: p.direction === "right" ? "none" : "scaleX(-1)" }}>
          <div
            style={{
              position: "absolute",
              top: "-5%",
              bottom: "-5%",
              left: (slide - 0.22) * 100 + "%",
              width: "144%",
              background: "#090c13",
              clipPath: "polygon(12% 0,100% 0,88% 100%,0 100%)",
            }}
          >
            {Array.from({ length: p.facets }, (_, i) => {
              const phase = i / (p.facets - 1),
                centre = 50 + 44 * Math.sin(t * Math.PI * 2 + phase * 2.2);
              return (
                <div
                  key={i}
                  style={{
                    position: "absolute",
                    top: 0,
                    bottom: 0,
                    left: phase * (1 - 1 / p.facets) * 0.88 * 100 + "%",
                    width: (0.88 / p.facets + 0.12) * 100 + "%",
                    clipPath:
                      "polygon(" +
                      (100 * 0.12) / (0.88 / p.facets + 0.12) +
                      "% 0,100% 0," +
                      (100 * (0.88 / p.facets)) / (0.88 / p.facets + 0.12) +
                      "% 100%,0 100%)",
                    background: `linear-gradient(124deg,transparent 9%,#37bcef35 ${centre * 0.8}%,transparent ${centre + 3}%),linear-gradient(107deg,#0b0d19,#22294a ${centre * 0.62}%,#a95946 ${centre - 2}%,${p.edge} ${centre}%,#fff9eb ${centre + 0.6}%,#628ac2 ${centre + 1.6}%,#141628 ${centre + 4}%,#090b13)`,
                  }}
                />
              );
            })}
          </div>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};
export const crystalGate = (opts: Partial<Options> = {}): TransitionPresentation<Options> => ({
  component: Shutter,
  props: { ...gateDefaults, ...opts },
});
export const CrystalGatePreview: React.FC<Gate> = (p) => (
  <TransitionDemo
    presentation={crystalGate(p)}
    transitionFrames={p.transitionFrames}
    totalFrames={gateFrames}
    before={<Optical {...opticalStock("terrain")} />}
    after={<Optical {...opticalStock("fabric")} />}
  />
);
