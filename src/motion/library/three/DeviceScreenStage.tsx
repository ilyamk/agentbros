import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { DeviceScene, ProjectedScreen } from "../screen/Device3D";
import { DEVICE_MOTIONS, deviceSpec, screenQuad, shotState } from "../screen/device-shot";
import { gradient, gradientSchema, GROUND, SCREEN, ScreenContent, screenSchema } from "../screen/ScreenContent";
import { StageBackground } from "../screen/StageFrame";

/** A product's screen on the glass of a modelled device, with a camera that moves around it. */

export const deviceScreenSchema = z.object({
  screen: screenSchema,
  device: z.enum(["phone", "tablet", "laptop", "monitor", "window"]),
  finish: z.enum(["silver", "graphite", "midnight", "white", "sand"]),
  ground: gradientSchema,
  motion: z.enum(DEVICE_MOTIONS),
  yaw: z.number().min(-60).max(60),
  pitch: z.number().min(-30).max(45),
  fov: z.number().min(10).max(70),
  fill: z.number().min(0.3).max(1.2),
  introSec: z.number().min(0.3).max(6),
  intensity: z.number().min(0).max(2),
  /** The screen's light on the scene around it. */
  glow: z.number().min(0).max(1),
});
export type DeviceScreenProps = z.infer<typeof deviceScreenSchema>;

export const deviceScreenDefaults: DeviceScreenProps = {
  screen: SCREEN,
  device: "laptop",
  finish: "silver",
  ground: GROUND,
  motion: "orbit",
  yaw: -18,
  pitch: 12,
  fov: 28,
  fill: 0.74,
  introSec: 1.6,
  intensity: 1,
  glow: 0.2,
};

export const DeviceScreenBlock: React.FC<DeviceScreenProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height, fps, durationInFrames } = useVideoConfig();
  const spec = deviceSpec(p.device, p.screen.height / p.screen.width);
  const { motion, yaw, pitch, fov, fill, introSec, intensity } = p;
  const state = shotState(frame, {
    fps,
    durationInFrames,
    shot: { motion, yaw, pitch, fov, fill, introSec, intensity, roll: 0, follow: 0 },
    spec,
    aspect: width / height,
  });
  return (
    <AbsoluteFill>
      <StageBackground background={gradient(p.ground)} />
      <DeviceScene
        spec={spec}
        state={state}
        finish={p.finish}
        tone="light"
        glow={p.glow}
        width={width}
        height={height}
      />
      <ProjectedScreen
        quad={screenQuad(state, spec, { width, height })}
        width={p.screen.width}
        height={p.screen.height}
        radius={(spec.screen.radius / spec.screen.w) * p.screen.width}
      >
        <ScreenContent screen={p.screen} />
      </ProjectedScreen>
    </AbsoluteFill>
  );
};
