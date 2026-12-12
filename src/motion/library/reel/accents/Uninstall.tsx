import React from "react";
import { AbsoluteFill, random, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { cameraCss, combineCameras } from "../../../fx-camera";
import type { CameraState, Cue } from "../../types";
import { LightPortrait } from "../light/LightPortrait";
import { ReelPreviewPlate } from "../preview-plate";
import { rgba } from "./shared";

/**
 * "Uninstall": a short signal glitch on a negation, as if the idea were being deleted. Two halves that run together:
 * `acc-uninstall` (camera layer) jolts the whole picture sideways on twos with a small hue slip, and
 * `acc-uninstall-slices` (front layer, over the picture) tears horizontal bands with red and cyan fringes that jump on
 * twos. Seeded, no more than 8 frames, and brightness stays level so it never strobes.
 */

/** Hard cap on heavy distortion, frames (photosensitivity: one short burst, no repeating flashes). */
export const UNINSTALL_MAX_FRAMES = 8;

export const uninstallSchema = z.object({
  glitchFrames: z.number().int().min(2).max(UNINSTALL_MAX_FRAMES).default(6),
  /** Largest sideways jolt, px at 1080 wide. */
  amplitudePx: z.number().min(4).max(60).default(44),
  /** Largest hue slip, degrees (kept small: skin never turns green). */
  hueDeg: z.number().min(0).max(30).default(6),
  seed: z.string().default("uninstall"),
});
export type UninstallProps = z.infer<typeof uninstallSchema>;
export const uninstallDefaults = uninstallSchema.parse({});
export const uninstallFrames = (p: UninstallProps) => p.glitchFrames;

/** The glitch's strength at `frame` (1 through the burst, the last step at half) and its step on twos. */
export const glitchStep = (frame: number, glitchFrames: number): { on: boolean; step: number; strength: number } => {
  if (frame < 0 || frame >= glitchFrames) return { on: false, step: -1, strength: 0 };
  const step = Math.floor(frame / 2);
  const lastStep = Math.floor((glitchFrames - 1) / 2);
  return { on: true, step, strength: step === lastStep && glitchFrames > 2 ? 0.5 : 1 };
};

/** The picture's jolt at `frame`: sideways on twos, scaled up just enough to keep the frame's edge out of view. Pure. */
export const uninstallAt = (frame: number, p: UninstallProps, seed = p.seed): CameraState => {
  const g = glitchStep(frame, p.glitchFrames);
  if (!g.on) return { scale: 1, x: 0, y: 0 };
  const r = (k: string) => random(`${seed}-${k}-${g.step}`) * 2 - 1;
  const dx = r("x") * p.amplitudePx * g.strength;
  return {
    scale: 1 + (2.2 * p.amplitudePx) / 1080,
    x: dx / 1080,
    y: (r("y") * p.amplitudePx * 0.12 * g.strength) / 1920,
    filter: `hue-rotate(${(r("hue") * p.hueDeg * g.strength).toFixed(2)}deg) saturate(${(1 + 0.3 * g.strength).toFixed(3)}) contrast(${(1 + 0.08 * g.strength).toFixed(3)})`,
  };
};

export const uninstallCues = (): Cue[] => [{ frame: 0, kind: "hit", weight: "hero", sfx: "glass", label: "glitch" }];

export const UNINSTALL_PREVIEW_LEAD = 10;
const UninstallPlate: React.FC<{ camera: UninstallProps; slices?: UninstallSlicesProps }> = ({ camera, slices }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const state = combineCameras([uninstallAt(frame - UNINSTALL_PREVIEW_LEAD, camera)]);
  return (
    <AbsoluteFill style={{ overflow: "hidden", backgroundColor: "#0b0b0c" }}>
      <AbsoluteFill style={cameraCss(state, width, height)}>
        <ReelPreviewPlate mode="apparatus" subjectFrame={frame} />
      </AbsoluteFill>
      {slices ? (
        <Sequence from={UNINSTALL_PREVIEW_LEAD} layout="none">
          <UninstallSlices {...slices} ground="transparent" />
        </Sequence>
      ) : null}
    </AbsoluteFill>
  );
};

export const UninstallPreview: React.FC<UninstallProps> = (p) => <UninstallPlate camera={p} />;

export const uninstallSlicesSchema = z.object({
  glitchFrames: z.number().int().min(2).max(UNINSTALL_MAX_FRAMES).default(6),
  /** Bands torn per step. */
  bands: z.number().int().min(2).max(14).default(7),
  /** Largest sideways tear of a band, px at 1080 wide. */
  shiftPx: z.number().min(8).max(160).default(70),
  red: z.string().default("#FF2D55"),
  cyan: z.string().default("#1FE3FF"),
  seed: z.string().default("uninstall"),
  /** Paints the preview portrait under the slices; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("portrait"),
});
export type UninstallSlicesProps = z.infer<typeof uninstallSlicesSchema>;
export const uninstallSlicesDefaults = uninstallSlicesSchema.parse({});
export const uninstallSlicesFrames = (p: UninstallSlicesProps) => p.glitchFrames;

export type GlitchBand = { y: number; h: number; shift: number; hue: number; fringe: number };

/** The torn bands at `frame` (px on 1080×1920), new on every second frame, none outside the burst. Pure. */
export const uninstallBands = (frame: number, p: UninstallSlicesProps): GlitchBand[] => {
  const g = glitchStep(frame, p.glitchFrames);
  if (!g.on) return [];
  const count = Math.max(1, Math.round(p.bands * g.strength));
  return Array.from({ length: count }, (_, i) => {
    const r = (k: string) => random(`${p.seed}-band-${k}-${g.step}-${i}`);
    // Thin tears: the fringes and the dark torn edge carry the effect, not a recoloured slab across the face.
    const h = 6 + 46 * r("h") ** 2;
    return {
      y: 120 + r("y") * (1920 - 240 - h),
      h,
      shift: (r("s") * 2 - 1) * p.shiftPx * g.strength,
      hue: (r("hue") > 0.5 ? 1 : -1) * (6 + 8 * r("deg")),
      fringe: Math.min(3 + 9 * r("f"), Math.max(2, h / 2)),
    };
  });
};

export const uninstallSlicesCues = (): Cue[] => [
  { frame: 0, kind: "hit", weight: "hero", sfx: "glass", label: "glitch bands" },
];

export const UninstallSlices: React.FC<UninstallSlicesProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const bands = uninstallBands(frame, p);
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {p.ground === "portrait" ? (
        <LightPortrait />
      ) : p.ground !== "transparent" ? (
        <AbsoluteFill style={{ backgroundColor: p.ground }} />
      ) : null}
      {bands.map((band, i) => {
        // The band's picture slips in hue (hue-rotate keeps luminance, so nothing flashes); its displaced edge and the
        // red and cyan fringes either side of it read as the picture torn sideways.
        const filter = `hue-rotate(${band.hue.toFixed(1)}deg) saturate(1.1) contrast(1.12)`;
        const left = band.shift > 0 ? band.shift : 0;
        const right = band.shift < 0 ? -band.shift : 0;
        return (
          <React.Fragment key={i}>
            <div
              style={{
                position: "absolute",
                left: left * unit,
                right: right * unit,
                top: band.y * unit,
                height: band.h * unit,
                backdropFilter: filter,
                WebkitBackdropFilter: filter,
              }}
            />
            <div
              style={{
                position: "absolute",
                left: (left + band.shift * 0.4) * unit,
                right: (right - band.shift * 0.4) * unit,
                top: band.y * unit,
                height: band.fringe * unit,
                backgroundColor: rgba(p.red, 0.55),
                mixBlendMode: "screen",
              }}
            />
            <div
              style={{
                position: "absolute",
                left: (left - band.shift * 0.4) * unit,
                right: (right + band.shift * 0.4) * unit,
                top: (band.y + band.h - band.fringe) * unit,
                height: band.fringe * unit,
                backgroundColor: rgba(p.cyan, 0.5),
                mixBlendMode: "screen",
              }}
            />
            {/* The torn edge: a dark sliver where the band left the picture. */}
            <div
              style={{
                position: "absolute",
                left: (band.shift > 0 ? 0 : width / unit + band.shift) * unit,
                width: Math.abs(band.shift) * unit,
                top: band.y * unit,
                height: band.h * unit,
                backgroundColor: "rgba(8,8,10,0.55)",
              }}
            />
          </React.Fragment>
        );
      })}
    </AbsoluteFill>
  );
};

export const UninstallSlicesOnPlate: React.FC<UninstallSlicesProps> = (p) => (
  <UninstallPlate camera={{ ...uninstallDefaults, glitchFrames: p.glitchFrames, seed: p.seed }} slices={p} />
);
