import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { cameraCss, combineCameras, insetCss } from "../../../fx-camera";
import { DemoSceneA } from "../../transitions/demo";
import { ReelPreviewPlate } from "../preview-plate";
import type { CameraState } from "../../types";

/**
 * Preview of a camera block: a demo scene moved by the block's camera, drawn as the timeline's camera layer draws it
 * (src/components/TimelineFx.tsx: the move, then the inset card on its ground), with an optional front layer on top,
 * the paired block a plan would place with it. On a timeline the camera block paints nothing itself.
 */
export const CameraPreview: React.FC<{
  state: (frame: number) => CameraState;
  front?: React.ReactNode;
  plate?: React.ReactNode;
  /** A neutral head and shoulders in the picture (face centre and width as shares of the frame), so the move reads. */
  face?: { x: number; y: number; w: number };
  title?: string;
  kicker?: string;
}> = ({ state, front, plate, face, title = "Doubled my views.", kicker = "The camera moves; the words stay put." }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const combined = combineCameras([state(frame)]);
  const moved = (
    <AbsoluteFill style={cameraCss(combined, width, height)}>
      {plate ??
        (face ? <ReelPreviewPlate face={face} subjectFrame={frame} /> : <DemoSceneA title={title} kicker={kicker} />)}
    </AbsoluteFill>
  );
  const inset = combined.inset ? insetCss(combined.inset, width, height) : null;
  return (
    <AbsoluteFill style={{ overflow: "hidden", backgroundColor: combined.inset?.ground ?? "#0b0b0c" }}>
      {inset ? (
        <div style={inset.card}>
          <div style={inset.picture}>{moved}</div>
        </div>
      ) : (
        moved
      )}
      {front}
    </AbsoluteFill>
  );
};
