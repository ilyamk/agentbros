import type { CarryAnchor, CarryTrack, CarryVelocity } from "../../../types/visual-continuity";
import { clampUnit, hermite, lerp, smoothStep } from "./continuity-math";

type Stage = { width: number; height: number };

const ZERO = { x: 0, y: 0 };
const centre = { x: 0.5, y: 0.5 };

function anchoredPosition(anchor: CarryAnchor) {
  const pivot = anchor.pivot ?? centre;
  return {
    x: anchor.rect.x + anchor.rect.width * pivot.x,
    y: anchor.rect.y + anchor.rect.height * pivot.y,
  };
}

/** Tangents are in frame shares per second, independent of source time and render FPS. */
export function carryTrackPose(track: CarryTrack, frame: number, frames: number, fps: number, stage: Stage) {
  const rawT = clampUnit(frame / frames);
  const t = track.intent === "break" ? Number(rawT >= 0.5) : rawT;
  const duration = frames / fps;
  const from = anchoredPosition(track.from);
  const to = anchoredPosition(track.to);
  const fromVelocity = track.intent === "continue" || track.intent === "stop" ? (track.from.velocity ?? ZERO) : ZERO;
  const toVelocity = track.intent === "continue" ? (track.to.velocity ?? ZERO) : ZERO;
  const x = hermite(from.x, to.x, fromVelocity.x, toVelocity.x, duration, t);
  const y = hermite(from.y, to.y, fromVelocity.y, toVelocity.y, duration, t);
  const amount = smoothStep(t);
  const fromPivot = track.from.pivot ?? centre;
  const toPivot = track.to.pivot ?? centre;
  const pivot = { x: lerp(fromPivot.x, toPivot.x, amount), y: lerp(fromPivot.y, toPivot.y, amount) };
  const w = lerp(track.from.rect.width, track.to.rect.width, amount);
  const h = lerp(track.from.rect.height, track.to.rect.height, amount);
  const left = (x.value - w * pivot.x) * stage.width;
  const top = (y.value - h * pivot.y) * stage.height;
  const width = w * stage.width;
  const height = h * stage.height;
  const rotationStart = track.from.rotation ?? 0;
  const rotationEnd = track.to.rotation ?? 0;
  const arc = ((rotationEnd - rotationStart + 540) % 360) - 180;
  const active = frame >= 0 && frame <= frames;
  return {
    rect: { x: left, y: top, width, height },
    pivot,
    rotation: rotationStart + amount * arc,
    depth: (t < 0.5 ? track.from.depth : track.to.depth) ?? "front",
    matte: t < 0.5 ? track.from.matte : track.to.matte,
    velocity: active ? { x: (x.velocity * stage.width) / fps, y: (y.velocity * stage.height) / fps } : ZERO,
  };
}

export type ContinuityIssue = "low-confidence" | "speed-change" | "heading-change" | "off-frame";

export function carryIssues(track: CarryTrack, frames: number, fps: number, stage: Stage): ContinuityIssue[] {
  const issues: ContinuityIssue[] = [];
  if ([track.from, track.to].some(({ tracking }) => tracking && tracking.confidence < 0.7 && !tracking.manual)) {
    issues.push("low-confidence");
  }
  if (track.intent === "continue" && track.from.velocity && track.to.velocity) {
    const { x: ax, y: ay } = track.from.velocity;
    const { x: bx, y: by } = track.to.velocity;
    const a = { x: ax * stage.width, y: ay * stage.height };
    const b = { x: bx * stage.width, y: by * stage.height };
    const first = Math.hypot(a.x, a.y);
    const second = Math.hypot(b.x, b.y);
    const floor = Math.min(stage.width, stage.height) * 0.03;
    if (Math.max(first, second) > floor && Math.abs(first - second) / Math.max(first, second) > 0.1) {
      issues.push("speed-change");
    }
    if (Math.min(first, second) > floor) {
      const angle = Math.atan2(Math.abs(a.x * b.y - a.y * b.x), a.x * b.x + a.y * b.y) * (180 / Math.PI);
      if (angle > 5) issues.push("heading-change");
    }
  }
  for (let i = 1; i < 32; i++) {
    const { rect } = carryTrackPose(track, (frames * i) / 32, frames, fps, stage);
    if (
      rect.x < -0.001 ||
      rect.y < -0.001 ||
      rect.x + rect.width > stage.width + 0.001 ||
      rect.y + rect.height > stage.height + 0.001
    ) {
      issues.push("off-frame");
      break;
    }
  }
  return issues;
}

export function rankMotionMatches<
  T extends {
    id: string;
    velocity: CarryVelocity;
    area: number;
    silhouette: number;
    colour: readonly [number, number, number];
  },
>(outgoing: Omit<T, "id">, candidates: readonly T[]) {
  const outgoingSpeed = Math.hypot(outgoing.velocity.x, outgoing.velocity.y);
  return candidates
    .map((candidate) => {
      const speed = Math.hypot(candidate.velocity.x, candidate.velocity.y);
      const direction = Math.atan2(
        Math.abs(outgoing.velocity.x * candidate.velocity.y - outgoing.velocity.y * candidate.velocity.x),
        outgoing.velocity.x * candidate.velocity.x + outgoing.velocity.y * candidate.velocity.y,
      );
      const motion = Math.min(1, Math.abs(speed - outgoingSpeed) / Math.max(speed, outgoingSpeed, 0.001));
      const heading = Math.min(speed, outgoingSpeed) > 0.03 ? direction / Math.PI : 0;
      const area = Math.min(1, Math.abs(Math.log(Math.max(0.001, candidate.area) / Math.max(0.001, outgoing.area))));
      const silhouette = Math.abs(outgoing.silhouette - candidate.silhouette);
      const colour =
        Math.hypot(...candidate.colour.map((channel, i) => channel - outgoing.colour[i]!)) / (255 * Math.sqrt(3));
      const error = motion * 0.27 + heading * 0.33 + area * 0.13 + silhouette * 0.16 + colour * 0.11;
      return {
        id: candidate.id,
        confidence: clampUnit(1 - error),
        differences: { motion, heading, area, silhouette, colour },
      };
    })
    .sort((a, b) => b.confidence - a.confidence || a.id.localeCompare(b.id));
}
