import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { cameraCss, combineCameras, punchAt, punchLogAt, shakeHitAt, slowPushAt, zoomBlur } from "../../fx-camera";
import { ReelPreviewPlate } from "../reel/preview-plate";
import { defineItem, type CameraState, type Cue, type LibraryItem } from "../types";

/**
 * Reel FX camera blocks: they move the picture of the user's footage on the timeline's `camera` layer through
 * `cameraAt`, a pure function of the frame; the timeline composes every active one (src/motion/fx-camera.ts). Their
 * component is only a preview over a demo scene: on a timeline they paint nothing themselves.
 */

const Unit = z.number().min(0).max(1);

export const camPunchSchema = z.object({
  /** Zoom at the hold; 1.08 is a nudge, 1.2 a punch, 1.4 a slam. The checks refuse anything that reaches 2×. */
  scale: z.number().min(1.02).max(1.8).default(1.18),
  attackFrames: z.number().int().min(1).max(15).default(4),
  holdFrames: z.number().int().min(0).max(450).default(16),
  /** Frames back to 1; 0 cuts back at the end, the jump-cut feel. */
  releaseFrames: z.number().int().min(0).max(30).default(6),
  /** Zoom origin as shares of the frame; the fx compiler fills it from a face anchor. */
  originX: Unit.default(0.5),
  originY: Unit.default(0.4),
  blur: z.boolean().default(true),
});
export type CamPunchProps = z.infer<typeof camPunchSchema>;
const camPunchDefaults = camPunchSchema.parse({});
const punchFrames = (p: CamPunchProps) => p.attackFrames + p.holdFrames + p.releaseFrames;
export const camPunchAt = (frame: number, p: CamPunchProps): CameraState => ({
  scale: punchAt(frame, p),
  x: 0,
  y: 0,
  originX: p.originX,
  originY: p.originY,
  blur: p.blur ? zoomBlur((f) => punchLogAt(f, p), frame) : 0,
});
export const camPunchCues = (p: CamPunchProps): Cue[] => [
  { frame: p.attackFrames, kind: "hit", weight: "hero", sfx: "none", label: "punch lands" },
];

export const camSlowPushSchema = z.object({
  from: z.number().min(1).max(1.5).default(1),
  to: z.number().min(1).max(1.6).default(1.1),
  durationFrames: z.number().int().min(15).max(900).default(120),
  originX: Unit.default(0.5),
  originY: Unit.default(0.4),
});
export type CamSlowPushProps = z.infer<typeof camSlowPushSchema>;
const camSlowPushDefaults = camSlowPushSchema.parse({});
export const camSlowPushAt = (frame: number, p: CamSlowPushProps): CameraState => ({
  scale: slowPushAt(frame, { from: p.from, to: p.to, durationInFrames: p.durationFrames }),
  x: 0,
  y: 0,
  originX: p.originX,
  originY: p.originY,
});

export const cameraShakeSchema = z.object({
  /** Peak offset in px at 1080 wide; 8 is a tap, 16 a hit, 28 an explosion. */
  amplitudePx: z.number().min(2).max(40).default(14),
  frames: z.number().int().min(3).max(30).default(9),
  frequency: z.number().min(0.05).max(0.8).default(0.35),
  rollDeg: z.number().min(0).max(3).default(0.6),
});
export type CameraShakeProps = z.infer<typeof cameraShakeSchema>;
const cameraShakeDefaults = cameraShakeSchema.parse({});
export const cameraShakeCues = (): Cue[] => [
  { frame: 0, kind: "hit", weight: "hero", sfx: "impact", label: "shake hit" },
];

/** Preview: a demo scene under the block's camera. */
const preview =
  <P,>(
    at: (frame: number, props: P, seed: string) => CameraState,
    mode: "portrait" | "apparatus" = "portrait",
  ): React.FC<P & Record<string, unknown>> =>
  (props) => {
    const frame = useCurrentFrame();
    const { width, height } = useVideoConfig();
    const state = combineCameras([at(frame, props as P, "preview")]);
    return (
      <AbsoluteFill style={{ overflow: "hidden", backgroundColor: "#0b0b0c" }}>
        <AbsoluteFill style={cameraCss(state, width, height)}>
          <ReelPreviewPlate mode={mode} />
        </AbsoluteFill>
      </AbsoluteFill>
    );
  };

const CamPunchPreview = preview<CamPunchProps>((frame, p) => camPunchAt(frame - 10, p));
const CamSlowPushPreview = preview<CamSlowPushProps>((frame, p) => camSlowPushAt(frame, p));
const SHAKE_LEAD = 10;
const CameraShakePreview = preview<CameraShakeProps>(
  (frame, p, seed) => shakeHitAt(frame - SHAKE_LEAD, { seed, ...p }),
  "apparatus",
);

const REEL_FX = "Reel FX (docs/reel-fx.md): reel camera grammar (claude-reel-effects family, idea only, no code)";

export const items: LibraryItem[] = [
  defineItem({
    id: "cam-punch",
    category: "camera",
    title: "Punch-in on a word",
    description:
      "The picture zooms in on the speaker's face in a few frames, overshoots once, holds and eases back. Reels' basic emphasis: put it on the charged word (align hero-cue), 1.15–1.25 at intensity 3, never two at once.",
    tags: ["punch in", "zoom", "emphasis", "reel", "jump cut", "face", "footage"],
    component: CamPunchPreview,
    previewLead: 10,
    schema: camPunchSchema,
    defaultProps: camPunchDefaults,
    durationInFrames: punchFrames(camPunchDefaults) + 20,
    durationForProps: (p) => punchFrames(p),
    formats: ["vertical", "square", "landscape"],
    inspiredBy: [REEL_FX, "src/motion/library/camera/SnapZoom snapScale (log zoom, blur from speed)"],
    importPath: "src/motion/library/camera/ReelCamera",
    usage: "Timeline overlay on layer camera; anchor face. In scene code: camPunchAt(frame, props) with cameraCss",
    cues: camPunchCues,
    overlay: {
      family: "camera",
      beats: ["claim", "punchline", "number", "question", "emotion"],
      intensity: [2, 5],
      showcase: { props: { scale: 1.18 }, atSec: 2.0, durationSec: 1.2, anchor: "face" },
      layers: ["camera"],
      class: "camera",
      anchorProps: { x: "originX", y: "originY", unit: "share" },
    },
    cameraAt: (frame, p) => camPunchAt(frame, p),
  }),
  defineItem({
    id: "cam-slow-push",
    category: "camera",
    title: "Slow push under an explanation",
    description:
      "A barely visible push from 1.0 to about 1.1 over several seconds, so a long explanation never sits dead. Use under explanation beats instead of stacking effects; nothing on top fights it.",
    tags: ["slow push", "dolly", "drift", "explanation", "breathing", "footage"],
    component: CamSlowPushPreview,
    schema: camSlowPushSchema,
    defaultProps: camSlowPushDefaults,
    durationInFrames: camSlowPushDefaults.durationFrames,
    durationForProps: (p) => p.durationFrames,
    formats: ["vertical", "square", "landscape"],
    inspiredBy: [REEL_FX],
    importPath: "src/motion/library/camera/ReelCamera",
    usage: "Timeline overlay on layer camera; anchor face",
    cues: () => [],
    overlay: {
      family: "camera",
      beats: ["emotion", "explanation"],
      intensity: [3, 5],
      showcase: { atSec: 4.0, durationSec: 3.0, anchor: "face" },
      layers: ["camera"],
      class: "camera",
      anchorProps: { x: "originX", y: "originY", unit: "share" },
    },
    cameraAt: (frame, p) => camSlowPushAt(frame, p),
  }),
  defineItem({
    id: "camera-shake",
    category: "camera",
    title: "Camera kick on a hit",
    description:
      "A seeded handheld kick that decays in a third of a second, with just enough zoom to hide the frame's edges. Pair it with a stamp or impact word at intensity 4–5; it carries an impact sound.",
    tags: ["shake", "kick", "impact", "hit", "hype", "footage"],
    component: CameraShakePreview,
    previewLead: SHAKE_LEAD,
    schema: cameraShakeSchema,
    defaultProps: cameraShakeDefaults,
    durationInFrames: 40,
    durationForProps: (p) => p.frames,
    formats: ["vertical", "square", "landscape"],
    inspiredBy: [REEL_FX, "src/motion/camera-math shake, src/motion/kinetic-math hitDecay"],
    importPath: "src/motion/library/camera/ReelCamera",
    usage: "Timeline overlay on layer camera",
    cues: cameraShakeCues,
    overlay: {
      family: "camera",
      beats: ["punchline", "hook", "reveal"],
      intensity: [4, 5],
      showcase: { atSec: 2.0, durationSec: 0.5 },
      layers: ["camera"],
      class: "camera",
    },
    cameraAt: (frame, p, context) => shakeHitAt(frame, { seed: context.seed, ...p }),
  }),
];
