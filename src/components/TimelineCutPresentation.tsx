import type { TransitionPresentation } from "@remotion/transitions";
import React from "react";
import { useCurrentFrame } from "remotion";
import { CUT_ZOOM_DEPTH, cutProgress, isCutPresentation } from "../lib/fx/cut-transitions";
import { whipPan, type WhipDirection } from "../motion/transitions";
import { lightBurn } from "../motion/library/transitions/LightBurn";
import { zoomThrough } from "../motion/library/transitions/ZoomThrough";
import { cutFlash } from "../motion/library/reel/accents/CutFlash";
import { matchCut } from "../motion/library/reel/accents/MatchCut";
import { slicePanels } from "../motion/library/transitions/SlicePanels";
import { noiseMatteWipe, type NoiseMatteOrigin } from "../motion/library/transitions/NoiseMatteWipe";
import { crystalGate } from "../motion/library/transitions/CrystalGate";
import { pixelResolve } from "../motion/library/transitions/PixelResolve";

type Presentation = TransitionPresentation<Record<string, unknown>>;

/** The library presentation of a cut transition block with the plan's props (craft defaults otherwise). */
const presentationOf = (block: string, props: Record<string, unknown> = {}): Presentation | null => {
  if (!isCutPresentation(block)) return null;
  if (block === "crystal-gate")
    return crystalGate({
      direction: props.direction === "left" ? "left" : "right",
      facets: typeof props.facets === "number" ? props.facets : 7,
      edge: typeof props.edge === "string" ? props.edge : "#ffcf90",
    }) as unknown as Presentation;
  if (block === "whip-pan")
    return whipPan({
      direction: (props.direction as WhipDirection | undefined) ?? "left",
      maxBlur: typeof props.maxBlur === "number" ? props.maxBlur : 20,
      ...(typeof props.shutter === "number" ? { shutter: props.shutter } : {}),
    }) as unknown as Presentation;
  if (block === "light-burn")
    return lightBurn({
      ...(typeof props.core === "string" ? { core: props.core } : {}),
      ...(typeof props.halo === "string" ? { halo: props.halo } : {}),
      // On footage the front starts at the frame's edge: from inside (the film default 0.15) its one visible frame is a
      // small orange disc beside the speaker's face.
      fromX: typeof props.fromX === "number" ? props.fromX : 0,
      // Footage keeps the flash short of white-out; the film default (0.9) burns a talking head's face away.
      intensity: typeof props.intensity === "number" ? props.intensity : 0.75,
    }) as unknown as Presentation;
  if (block === "cut-flash")
    return cutFlash({
      ...(typeof props.color === "string" ? { color: props.color } : {}),
      ...(typeof props.intensity === "number" ? { intensity: props.intensity } : {}),
    }) as unknown as Presentation;
  if (block === "match-cut")
    return matchCut({
      ...(typeof props.originX === "number" ? { originX: props.originX } : {}),
      ...(typeof props.originY === "number" ? { originY: props.originY } : {}),
      ...(typeof props.toX === "number" ? { toX: props.toX } : {}),
      ...(typeof props.toY === "number" ? { toY: props.toY } : {}),
      ...(typeof props.scale === "number" ? { scale: props.scale } : {}),
      ...(typeof props.maxBlur === "number" ? { maxBlur: props.maxBlur } : {}),
    }) as unknown as Presentation;
  if (block === "slice-panels")
    return slicePanels({
      count: typeof props.count === "number" ? props.count : 3,
      direction: (props.direction as WhipDirection | undefined) ?? "up",
      spread: typeof props.spread === "number" ? props.spread : 0.25,
      curve: "power2.inOut",
      motion: "clip",
      sink: 0,
      shade: 0.12,
    }) as unknown as Presentation;
  if (block === "noise-matte-wipe")
    return noiseMatteWipe({
      mode: "reveal",
      origin: (props.origin as NoiseMatteOrigin | undefined) ?? "right",
      curve: "power1.inOut",
      roughness: typeof props.roughness === "number" ? props.roughness : 0.3,
      feather: typeof props.feather === "number" ? props.feather : 0.06,
      seed: typeof props.seed === "number" ? props.seed : 7,
    }) as unknown as Presentation;
  if (block === "pixel-resolve")
    return pixelResolve({
      mode: "ring",
      originX: typeof props.originX === "number" ? props.originX : 0.5,
      originY: typeof props.originY === "number" ? props.originY : 0.5,
      cell: typeof props.cell === "number" ? props.cell : 0.055,
      ringColour: typeof props.ringColour === "string" ? props.ringColour : "#F2A28A",
      gaps: 0.12,
    }) as unknown as Presentation;
  if (block !== "zoom-through") return null;
  return zoomThrough({
    ...(typeof props.originX === "number" ? { originX: props.originX } : {}),
    ...(typeof props.originY === "number" ? { originY: props.originY } : {}),
    // Footage takes a short dive; the library's film default (7) would tear a talking head apart (fx:check caps 2).
    depth: typeof props.depth === "number" ? props.depth : CUT_ZOOM_DEPTH,
    maxBlur: typeof props.maxBlur === "number" ? props.maxBlur : 18,
  }) as unknown as Presentation;
};

/** One side of a cut: the block, its frames, and the local frame its progress starts from. */
export type CutSide = { block: string; props?: Record<string, unknown>; frames: number; from: number };

const Side: React.FC<{ side: CutSide; direction: "entering" | "exiting"; children: React.ReactNode }> = ({
  side,
  direction,
  children,
}) => {
  const frame = useCurrentFrame();
  if (!isCutPresentation(side.block)) return <>{children}</>;
  const presentation = presentationOf(side.block, side.props);
  if (!presentation) return <>{children}</>;
  const Component = presentation.component as React.FC<Record<string, unknown>>;
  const progress = cutProgress(side.block, side.frames, frame - side.from);
  return (
    <Component
      presentationProgress={progress}
      presentationDirection={direction}
      presentationDurationInFrames={side.frames}
      passedProps={presentation.props}
      onElementImage={() => {}}
      onUnmount={() => {}}
      bothEnteringAndExiting={false}
    >
      {children}
    </Component>
  );
};

/**
 * Wraps a clip's picture in the presentations of the cuts it enters and leaves by. Progress is clamped, so outside a
 * cut the presentation sits at rest (exiting at 0, entering at 1) and the tree never changes shape mid-clip.
 */
export const CutPresentation: React.FC<{ entering?: CutSide; exiting?: CutSide; children: React.ReactNode }> = ({
  entering,
  exiting,
  children,
}) => {
  let node = children;
  if (entering)
    node = (
      <Side side={entering} direction="entering">
        {node}
      </Side>
    );
  if (exiting)
    node = (
      <Side side={exiting} direction="exiting">
        {node}
      </Side>
    );
  return <>{node}</>;
};
