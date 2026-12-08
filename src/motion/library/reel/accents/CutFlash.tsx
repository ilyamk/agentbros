import type { TransitionPresentation, TransitionPresentationComponentProps } from "@remotion/transitions";
import React from "react";
import { AbsoluteFill } from "remotion";
import { clamp01 } from "./shared";

/**
 * cut-flash: one flash frame on a cut, as a camera flash or an overexposed splice reads. The light rises fast into the
 * cut, the picture swaps under its brightest frame, and it falls off the incoming shot a little slower. One pulse,
 * 4–8 frames in all (CUT_PRESENTATIONS in src/lib/fx/cut-transitions.ts), so it never strobes. Drawn by the timeline's
 * TimelineCutPresentation on a cut between two clips; there is no library item.
 */

/** Share of the seam where the flash peaks and the cut sits: a quick rise, a slower fall. */
export const CUT_FLASH_PEAK = 0.4;

export type CutFlashOptions = {
  /** Flash colour: a warm white by default; a tint (amber, pink) works for a branded cut. */
  color: string;
  /** 0..1, the flash's strength at its peak; short of a full white-out so the faces either side never vanish. */
  intensity: number;
};

/** The flash's opacity at seam progress `p`: 0 at both ends, `intensity` on the cut. One pulse. Pure. */
export const cutFlashOpacity = (p: number, intensity: number): number => {
  const t = clamp01(p);
  if (t <= CUT_FLASH_PEAK) return intensity * (t / CUT_FLASH_PEAK) ** 2;
  return intensity * (1 - (t - CUT_FLASH_PEAK) / (1 - CUT_FLASH_PEAK)) ** 2;
};

const CutFlashPresentation: React.FC<TransitionPresentationComponentProps<CutFlashOptions>> = ({
  children,
  presentationProgress: p,
  presentationDirection,
  passedProps,
}) => {
  // The outgoing picture until the cut, then nothing (the incoming clip is drawn above it).
  if (presentationDirection === "exiting") return p < CUT_FLASH_PEAK ? <AbsoluteFill>{children}</AbsoluteFill> : null;
  if (p >= 1) return <AbsoluteFill>{children}</AbsoluteFill>;
  const flash = (
    <AbsoluteFill
      style={{
        backgroundColor: passedProps.color,
        opacity: cutFlashOpacity(p, passedProps.intensity),
        mixBlendMode: "screen",
      }}
    />
  );
  // Before the cut the incoming side draws only the light, over the outgoing picture below it.
  if (p < CUT_FLASH_PEAK) return flash;
  return (
    <AbsoluteFill>
      <AbsoluteFill>{children}</AbsoluteFill>
      {flash}
    </AbsoluteFill>
  );
};

export const cutFlash = ({
  color = "#FFF6EA",
  intensity = 0.85,
}: Partial<CutFlashOptions> = {}): TransitionPresentation<CutFlashOptions> => ({
  component: CutFlashPresentation,
  props: { color, intensity: clamp01(intensity) },
});
