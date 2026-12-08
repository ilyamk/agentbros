import React, { useMemo } from "react";
import { AbsoluteFill, Freeze, useCurrentFrame, useVideoConfig } from "remotion";
import { cameraCss, combineCameras, insetCss, type CombinedCamera } from "../motion/fx-camera";
import { overlayBlock } from "../motion/library/overlay-registry";
import type { CameraState } from "../motion/library/types";
import { overlayRenders } from "../lib/timeline-ir/overlays";
import type { Rational, TimelineOverlay } from "../types/timeline";

/** The camera overlays of a timeline with their parsed props and `cameraAt`, once per render. */
function useCameraMoves(overlays: readonly TimelineOverlay[] | undefined, timebase: Rational, fps: number) {
  return useMemo(
    () =>
      overlayRenders(overlays, "camera", timebase, fps).map((render) => {
        const item = overlayBlock(render.block);
        if (!item?.cameraAt) throw new Error(`Camera overlay ${render.id}: block ${render.block} has no cameraAt`);
        const props = item.schema.parse({ ...item.defaultProps, ...render.props }) as Record<string, unknown>;
        const durationInFrames = item.durationForProps?.(props) ?? item.durationInFrames;
        return { render, props, durationInFrames, cameraAt: item.cameraAt };
      }),
    [overlays, timebase, fps],
  );
}

/** The combined camera of the timeline's `camera` overlays at one output frame. */
export function cameraStateAt(moves: ReturnType<typeof useCameraMoves>, frame: number, fps: number): CombinedCamera {
  const states: CameraState[] = [];
  for (const move of moves) {
    const { from, durationInFrames, offsetFrames, id } = move.render;
    if (frame < from || frame >= from + durationInFrames) continue;
    const state = move.cameraAt(frame - from + offsetFrames, move.props, {
      fps,
      durationInFrames: move.durationInFrames,
      seed: id,
    });
    // A freeze is relative to the block's start; the layer holds the output frame it names.
    states.push(state.freeze === undefined ? state : { ...state, freeze: from - offsetFrames + state.freeze });
  }
  return combineCameras(states);
}

/**
 * Moves the picture (and, later, the behind-subject plate and its matte) by the timeline's camera overlays: a pure
 * function of the frame, so every layer inside moves together. Captions and front overlays stay outside it.
 */
export const CameraLayer: React.FC<{
  overlays: readonly TimelineOverlay[] | undefined;
  timebase: Rational;
  children: React.ReactNode;
}> = ({ overlays, timebase, children }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const moves = useCameraMoves(overlays, timebase, fps);
  if (!moves.length) return <>{children}</>;
  const state = cameraStateAt(moves, frame, fps);
  const held =
    state.freeze !== undefined && state.freeze <= frame ? <Freeze frame={state.freeze}>{children}</Freeze> : children;
  const moved = <AbsoluteFill style={cameraCss(state, width, height)}>{held}</AbsoluteFill>;
  if (!state.inset) return <AbsoluteFill style={{ overflow: "hidden" }}>{moved}</AbsoluteFill>;
  const inset = insetCss(state.inset, width, height);
  return (
    <AbsoluteFill style={{ overflow: "hidden", backgroundColor: state.inset.ground ?? "#000" }}>
      <div style={inset.card}>
        <div style={inset.picture}>{moved}</div>
      </div>
    </AbsoluteFill>
  );
};
