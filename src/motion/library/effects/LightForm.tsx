import React, { useLayoutEffect, useRef } from "react";
import { random, useCurrentFrame, useVideoConfig } from "remotion";
import {
  lightPose,
  projection,
  tau,
  lightFormFrames,
  type LightFormProps,
  type Point,
  type Pose,
} from "./light-form-plan";

const { sin, cos, pow, abs } = Math;
type Brush = CanvasRenderingContext2D;
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function ramp(p: LightFormProps) {
  const stops = [rgb(p.ground), rgb(p.ink), rgb(p.glint)];
  const tones = Array.from({ length: 257 }, (_, i) => {
    const k = i > 128 ? 1 : 0,
      w = (i - k * 128) / 128;
    return "rgb(" + stops[k]!.map((v, c) => Math.round(v * (1 - w) + stops[k + 1]![c]! * w)).join(",") + ")";
  });
  return (value: number) => tones[Math.max(0, Math.min(256, Math.round(256 * value)))]!;
}
function stroke(ctx: Brush, points: Point[], paint: string | CanvasGradient, width: number, fill = false) {
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  if (fill) {
    ctx.closePath();
    ctx.fillStyle = paint;
    ctx.fill();
  } else {
    ctx.lineWidth = width;
    ctx.strokeStyle = paint;
    ctx.stroke();
  }
}

/** Each vane has a leading bevel, a brushed face and a separate trailing edge. */
function instrument(ctx: Brush, pose: Pose, p: LightFormProps) {
  const project = projection(pose),
    tone = ramp(p),
    { t, scale } = pose;
  const step = tau / 156;
  const vanes = Array.from({ length: 156 }, (_, i) => {
    const angle = i * step + t * 0.5;
    const wave = sin(3 * angle - t);
    const ring = (a: number, r: number, z: number) => project(r * cos(a), r * sin(a), z);
    const root = 0.61 + 0.1 * cos(t);
    const outer = 1.02 + 0.06 * wave;
    const twist = 0.22 + 0.12 * wave;
    const tip = 0.13 + 0.2 * wave;
    const points = [
      ring(angle, root, -0.12),
      ring(angle + twist, outer, tip),
      ring(angle + twist + step * 0.78, outer, tip),
      ring(angle + step * 0.78, root, -0.12),
    ];
    return { points, angle, wave, z: points.reduce((sum, q) => sum + q[2], 0) / 4 };
  }).sort((a, b) => a.z - b.z);
  for (const { points, angle, wave, z } of vanes) {
    const [a, b, c, d] = points as [Point, Point, Point, Point];
    const spec = pow(Math.max(0, cos(2 * angle + t + 0.75 * wave)), 8);
    const key = 0.35 + 0.25 * cos(angle + 1.7) + 0.23 * spec;
    const light = ctx.createLinearGradient(a[0], a[1], b[0], b[1]);
    for (const [u, l] of [
      [0, 0.14],
      [0.08, 0.45],
      [0.11, 0.24],
      [0.48, key],
      [0.84, key + 0.19],
      [0.92, 0.2],
      [0.973, 0.7],
      [1, 0.28],
    ] as const)
      light.addColorStop(u, tone(l + spec * 0.32 + z * 0.12));
    stroke(ctx, points, light, 0, true);
    stroke(ctx, [a, b, c], tone(0.53 + spec * 0.44 + z * 0.14), scale * 0.0026);
    stroke(ctx, [c, d], tone(0.12), scale * 0.002);
  }
  for (const radius of [0.44, 0.465, 0.478]) {
    stroke(
      ctx,
      Array.from({ length: 257 }, (_, i) =>
        project(radius * cos((i * tau) / 256), radius * sin((i * tau) / 256), -0.19),
      ),
      tone(radius === 0.465 ? 0.85 : 0.4),
      scale * 0.0025,
    );
  }
  for (let i = 0; i < 60; i++) {
    const a = (i * tau) / 60 + t;
    const edge = (r: number) => project(r * cos(a), r * sin(a), -0.19);
    stroke(ctx, [edge(0.44), edge(i % 5 ? 0.424 : 0.388)], tone(i % 5 ? 0.42 : 0.95), scale * (i % 5 ? 0.002 : 0.006));
  }
}

function filaments(ctx: Brush, pose: Pose, p: LightFormProps) {
  const project = projection(pose),
    tone = ramp(p),
    { scale, t } = pose;
  const map = p.form === "relief";
  const glass = p.form === "prism";
  const tide = p.form === "tide";
  const lines = Array.from({ length: map ? 102 : 148 }, (_, i) => {
    const v = (i / (map ? 101 : 147)) * 2 - 1;
    const points = Array.from({ length: 161 }, (_, j) => {
      const u = j / 80 - 1;
      if (map) {
        const r = (u + 0.26 * sin(t)) ** 2 + (v + 0.15) ** 2;
        const h =
          0.67 * Math.exp(-4 * r) +
          0.33 * Math.exp(-9 * ((u - 0.51) ** 2 + (v - 0.28) ** 2)) +
          0.032 * sin(13 * u + 2 * cos(v * 4) + t) * cos(v * 9);
        return project(1.28 * u, v * 0.89 - h, h * 0.5);
      }
      if (glass) {
        const a = Math.PI * u + 0.57 * tau * v;
        const radius = 0.76 + 0.18 * sin(3 * a + t) + 0.12 * v;
        return project(radius * cos(a), radius * sin(a), 0.46 * sin(2 * a + t) + v * 0.34);
      }
      const angle = u * 3.4 + t + 0.45 * sin(2.3 * u - t);
      const bend = tide ? 0.27 * sin(4 * u + t + v * 2.3) : 0.36 * sin(3.6 * u - t);
      return project(u * 1.62, bend + v * 0.46 * cos(angle), 0.49 * v * sin(angle) + 0.24 * cos(2 * u + t));
    });
    return { points, v, i, z: points[80]![2] };
  }).sort((a, b) => (map ? a.i - b.i : a.z - b.z));
  for (const { points, v, i, z } of lines) {
    const key = 0.5 + 0.5 * cos(v * 5.8 - t);
    if (map) {
      const first = points[0]!,
        last = points[160]!;
      const edge = (q: Point): Point => [q[0], q[1] + 0.07 * scale, q[2]];
      stroke(ctx, [...points, edge(last), edge(first)], p.ground, 0, true);
      stroke(
        ctx,
        points,
        i % 20 === 11 ? p.glint : tone(i % 5 ? 0.31 : 0.54),
        scale * (i % 20 === 11 ? 0.006 : 0.0023),
      );
      continue;
    }
    const light = ctx.createLinearGradient(pose.x - scale, pose.y, pose.x + scale, pose.y + scale * 0.32);
    for (let j = 0; j <= 24; j++) {
      const q = j / 24;
      const spec = pow(0.5 + 0.5 * cos(q * 13 + t * 2 + v * 3.8), 7);
      light.addColorStop(q, tone(0.14 + 0.29 * key + spec * 0.54 + z * 0.21));
    }
    const focus = Math.abs(z - pose.focus) * p.aperture;
    ctx.globalAlpha = Math.max(0.14, 0.94 - focus);
    stroke(ctx, points, light, scale * (glass ? 0.004 : 0.0024) * (1 + focus * 1.7));
  }
  ctx.globalAlpha = 1;
}

function cloud(ctx: Brush, pose: Pose, p: LightFormProps) {
  const { t, scale } = pose,
    project = projection(pose),
    tone = ramp(p);
  const cloud = Array.from({ length: 3200 }, (_, i) => {
    const u = random(p.seed + i * 4) * 2 - 1,
      phase = tau * random(p.seed + i * 4 + 1);
    const radius = pow(random(p.seed + i * 4 + 2), 0.55) * (0.1 + 0.51 * pow(sin(4.1 * u - t), 2));
    const a = phase + t + 0.7 * sin(4 * u + t);
    return project(1.44 * u, 0.24 * cos(3 * u + t) + radius * cos(a), radius * sin(a));
  }).sort((a, b) => a[2] - b[2]);
  for (const [x, y, z] of cloud) {
    const blur = abs(z - pose.focus) * p.aperture;
    ctx.globalAlpha = 1 / (1 + blur * 6);
    ctx.beginPath();
    ctx.arc(x, y, scale * (0.004 + 0.018 * blur), 0, tau);
    ctx.fillStyle = tone(0.57 + 0.55 * z + 0.08 * sin((15 * x) / scale + t));
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawLightForm(ctx: Brush, p: LightFormProps, frame: number, duration: number) {
  const { width, height } = ctx.canvas;
  const pose = lightPose(p, frame, duration, width, height);
  ctx.save();
  ctx.fillStyle = p.ground;
  ctx.fillRect(0, 0, width, height);
  const pool = ctx.createRadialGradient(pose.x, pose.y, 0, pose.x, pose.y, pose.scale * 1.82);
  pool.addColorStop(0, p.ink + "34");
  pool.addColorStop(1, p.ink + "00");
  ctx.fillStyle = pool;
  ctx.fillRect(0, 0, width, height);
  ctx.lineJoin = "round";
  if (p.form === "iris") instrument(ctx, pose, p);
  else if (p.form === "resonance") cloud(ctx, pose, p);
  else filaments(ctx, pose, p);
  ctx.restore();
}
export const LightForm: React.FC<LightFormProps & { lengthFrames?: number }> = ({
  lengthFrames = lightFormFrames,
  ...props
}) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { width, height } = useVideoConfig(),
    frame = useCurrentFrame();
  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) throw new Error("LightForm requires a canvas");
    drawLightForm(ctx, props, frame, lengthFrames);
  }, [props, frame, lengthFrames, width, height]);
  return <canvas ref={canvas} width={width} height={height} style={{ width, height }} />;
};
