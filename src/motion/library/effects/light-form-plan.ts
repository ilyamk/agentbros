import { z } from "zod";
import type { Cue } from "../types";

export const lightFormKinds = ["iris", "silk", "relief", "prism", "resonance", "tide"] as const;
export type LightFormKind = (typeof lightFormKinds)[number];
export const lightFormSchema = z
  .object({
    form: z.enum(lightFormKinds),
    ground: z.string().regex(/^#[a-fA-F0-9]{6}$/),
    ink: z.string().regex(/^#[a-fA-F0-9]{6}$/),
    glint: z.string().regex(/^#[a-fA-F0-9]{6}$/),
    scale: z.number().min(0.4).max(2).default(1),
    aperture: z.number().min(0).max(1).default(0.42),
    turns: z.number().int().min(-3).max(3).default(1),
    seed: z.number().int().min(0).max(9999).default(17),
    align: z.enum(["centre", "start", "end"]).default("centre"),
  })
  .strict();
export type LightFormProps = z.infer<typeof lightFormSchema>;
const stock: Record<LightFormKind, [string, string, string]> = {
  iris: ["#100e0e", "#ca8152", "#fff0c8"],
  silk: ["#100e25", "#7972ff", "#fbf9ff"],
  relief: ["#eae5d7", "#193934", "#be381c"],
  prism: ["#01191f", "#1dabb3", "#e3ffcb"],
  resonance: ["#10120e", "#e34a23", "#fff2bb"],
  tide: ["#190c16", "#e85343", "#ffdb93"],
};
export function lightFormStock(form: LightFormKind) {
  const [ground, ink, glint] = stock[form];
  return lightFormSchema.parse({ form, ground, ink, glint });
}
export const lightFormFrames = 120;
export function lightFormCues(p: LightFormProps): Cue[] {
  return [
    {
      frame: 60,
      kind: "peak",
      weight: "hero",
      sfx: p.form === "iris" ? "tick" : p.form === "prism" ? "glass" : "none",
      foley: {
        material: p.form === "iris" ? "brushed-metal" : p.form === "prism" ? "glass" : "paper",
        position: p.align === "centre" ? "centre" : p.align === "end" ? "right" : "left",
        speed: "slow",
        treatment: p.form === "iris" || p.form === "prism" ? "contact" : "silence",
      },
    },
  ];
}

export const tau = 2 * Math.PI;
export function lightPose(p: LightFormProps, frame: number, duration: number, width: number, height: number) {
  const u = frame / Math.max(1, duration);
  const t = tau * p.turns * (u - (0.75 * Math.sin(tau * u)) / tau);
  const horizontal = width > height;
  const offset = p.align === "centre" ? 0 : p.align === "start" ? -0.215 : 0.215;
  return {
    t,
    x: width * (0.5 + (horizontal ? offset : 0)),
    y: height * (0.5 + (horizontal ? 0 : offset)),
    scale: Math.min(width, height) * p.scale * (p.align === "centre" ? 0.367 : 0.255),
    yaw: 0.53 * Math.cos(t),
    pitch: 0.54 + 0.27 * Math.sin(t),
    focus: 0.32 * Math.cos(t),
    lens: 4.2 + 0.35 * Math.sin(t),
  };
}
export type Pose = ReturnType<typeof lightPose>;
export type Point = [number, number, number];
export function projection(camera: Pose) {
  const c = Math.cos(camera.yaw),
    s = Math.sin(camera.yaw),
    d = Math.cos(camera.pitch),
    e = Math.sin(camera.pitch);
  return (x: number, y: number, z: number): Point => {
    const xx = x * c + z * s,
      zz = z * c - x * s,
      depth = zz * d + y * e;
    const k = (camera.scale * camera.lens) / (camera.lens - depth);
    return [camera.x + k * xx, camera.y + k * (y * d - zz * e), depth];
  };
}
