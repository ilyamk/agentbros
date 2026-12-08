import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { cameraCss, combineCameras, insetCss } from "../../../fx-camera";
import { DemoSceneA } from "../../transitions/demo";
import type { CameraState } from "../../types";

/**
 * Preview of a camera block: a demo scene moved by the block's camera, drawn as the timeline's camera layer draws it
 * (src/components/TimelineFx.tsx: the move, then the inset card on its ground), with an optional front layer on top,
 * the paired block a plan would place with it. On a timeline the camera block paints nothing itself.
 */
export const CameraPreview: React.FC<{
  state: (frame: number) => CameraState;
  front?: React.ReactNode;
  /** A neutral head and shoulders in the picture (face centre and width as shares of the frame), so the move reads. */
  face?: { x: number; y: number; w: number };
  title?: string;
  kicker?: string;
}> = ({ state, front, face, title = "Doubled my views.", kicker = "The camera moves; the words stay put." }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const combined = combineCameras([state(frame)]);
  const moved = (
    <AbsoluteFill style={cameraCss(combined, width, height)}>
      <DemoSceneA title={title} kicker={kicker} />
      {face ? <Speaker face={face} /> : null}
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

/** A flat stand-in speaker: a face oval (1.2 times as tall as wide) over a shoulder block. */
export const Speaker: React.FC<{ face: { x: number; y: number; w: number } }> = ({ face }) => {
  const { width, height } = useVideoConfig();
  const w = face.w * width;
  const cx = face.x * width;
  const cy = face.y * height;
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: cx - w * 1.6,
          top: cy + w * 0.9,
          width: w * 3.2,
          height: height,
          borderRadius: `${w * 0.9}px ${w * 0.9}px 0 0`,
          background: "linear-gradient(180deg, #8a6f55, #5d4a39)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: cx - w / 2,
          top: cy - w * 0.6,
          width: w,
          height: w * 1.2,
          borderRadius: "50%",
          background: "radial-gradient(circle at 50% 40%, #d9b79a, #a8826a)",
        }}
      />
    </>
  );
};
