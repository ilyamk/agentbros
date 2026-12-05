/**
 * Pure maths of the subject track (`pipeline/subject-track.json`): dense face positions from sparse detector samples,
 * zero-phase smoothing, the primary speaker, derived head points, and the source windows a matte must cover.
 * Everything here is a function of its inputs; `scripts/subject-track.ts` does the I/O.
 */
import type { Rational } from "../../types/timeline";
import type { SubjectTrack } from "../../types/subject-track";
import { linkTracks, type Detections } from "../multicam/reframe";
import { outputToSource } from "../timeline-ir/compiler";
import { compare, numeric } from "../timeline-ir/rational";

export type FaceValue = { cx: number; cy: number; w: number; conf: number };
export type FaceSample = { frame: number; face: FaceValue | null };
export type DenseFace = { cx: number[]; cy: number[]; w: number[]; conf: number[] };
export type FrameSpan = { startFrame: number; endFrame: number };

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const round4 = (value: number) => Math.round(value * 1e4) / 1e4;

/**
 * Dense per-frame face values from detector samples. Between two found samples at most `maxGapSec` apart the values
 * are linear; across a longer gap (missing detections) frames keep the nearest found position with `conf` 0. Before
 * the first and after the last found sample the value is held for `holdSec`, then `conf` drops to 0.
 */
export function interpolateSamples(
  samples: readonly FaceSample[],
  frameCount: number,
  fps: number,
  options: { maxGapSec?: number; holdSec?: number } = {},
): DenseFace {
  const maxGap = Math.round((options.maxGapSec ?? 1) * fps);
  const hold = Math.round((options.holdSec ?? 0.2) * fps);
  const found = samples
    .filter((sample): sample is { frame: number; face: FaceValue } => sample.face !== null)
    .filter((sample) => sample.frame >= 0 && sample.frame < frameCount)
    .sort((a, b) => a.frame - b.frame);
  const out: DenseFace = { cx: [], cy: [], w: [], conf: [] };
  const push = (face: FaceValue) => {
    out.cx.push(round4(clamp01(face.cx)));
    out.cy.push(round4(clamp01(face.cy)));
    out.w.push(round4(clamp01(face.w)));
    out.conf.push(round4(clamp01(face.conf)));
  };
  let next = 0;
  for (let frame = 0; frame < frameCount; frame++) {
    while (next < found.length && found[next]!.frame < frame) next++;
    const after = found[next];
    const before = after?.frame === frame ? after : found[next - 1];
    if (!before && !after) {
      push({ cx: 0.5, cy: 0.5, w: 0, conf: 0 });
      continue;
    }
    if (before && before.frame === frame) {
      push(before.face);
      continue;
    }
    if (before && after) {
      const span = after.frame - before.frame;
      if (span <= maxGap) {
        const t = (frame - before.frame) / span;
        const mix = (key: keyof FaceValue) => before.face[key] + (after.face[key] - before.face[key]) * t;
        push({ cx: mix("cx"), cy: mix("cy"), w: mix("w"), conf: mix("conf") });
      } else {
        const nearest = frame - before.frame <= after.frame - frame ? before : after;
        push({ ...nearest.face, conf: 0 });
      }
      continue;
    }
    const edge = (before ?? after)!;
    push({ ...edge.face, conf: Math.abs(frame - edge.frame) <= hold ? edge.face.conf : 0 });
  }
  return out;
}

/**
 * Zero-phase exponential smoothing: a causal EMA forward, then the same backward over its output, so the lag of one
 * pass cancels the lead of the other (an impulse peaks where it was, a ramp is not delayed). `alpha = 1 - e^(-1/(τ·fps))`.
 */
export function zeroPhaseEma(values: readonly number[], tauSec = 0.18, fps = 30): number[] {
  if (values.length === 0 || tauSec <= 0) return [...values];
  const alpha = 1 - Math.exp(-1 / (tauSec * fps));
  const forward = [...values];
  for (let i = 1; i < forward.length; i++) forward[i] = forward[i - 1]! + alpha * (values[i]! - forward[i - 1]!);
  const backward = [...forward];
  for (let i = backward.length - 2; i >= 0; i--)
    backward[i] = backward[i + 1]! + alpha * (forward[i]! - backward[i + 1]!);
  return backward;
}

/**
 * Smooths position and width with {@link zeroPhaseEma} inside each shot, one contiguous run of `conf > 0` frames at a
 * time, so values never bleed across a source cut or into frames without a face. `conf` is kept as it is.
 */
export function smoothFace(
  face: DenseFace,
  shots: readonly FrameSpan[],
  tauSec: number,
  fps: number,
  startFrame = 0,
): DenseFace {
  const out: DenseFace = { cx: [...face.cx], cy: [...face.cy], w: [...face.w], conf: [...face.conf] };
  const length = face.cx.length;
  const bounds = shots.length ? shots : [{ startFrame, endFrame: startFrame + length }];
  for (const shot of bounds) {
    const from = Math.max(0, shot.startFrame - startFrame);
    const to = Math.min(length, shot.endFrame - startFrame);
    let run = from;
    while (run < to) {
      if (face.conf[run]! <= 0) {
        run++;
        continue;
      }
      let end = run;
      while (end < to && face.conf[end]! > 0) end++;
      for (const key of ["cx", "cy", "w"] as const) {
        const smooth = zeroPhaseEma(face[key].slice(run, end), tauSec, fps);
        smooth.forEach((value, index) => (out[key][run + index] = round4(clamp01(value))));
      }
      run = end;
    }
  }
  return out;
}

/**
 * The speaker's face per detector sample: within each shot the faces are linked into tracks (`linkTracks`, shared
 * with `reframe:track`) and the heaviest persistent track wins; samples where it is absent give `face: null`.
 */
export function primarySubject(samples: Detections["samples"], shots: readonly FrameSpan[] = []): FaceSample[] {
  const ordered = [...samples].sort((a, b) => a.frame - b.frame);
  const ranges = shots.length ? shots : [{ startFrame: -Infinity, endFrame: Infinity }];
  const out: FaceSample[] = [];
  for (const shot of ranges) {
    const inShot = ordered.filter((sample) => sample.frame >= shot.startFrame && sample.frame < shot.endFrame);
    if (!inShot.length) continue;
    const tracks = linkTracks(inShot.map((sample) => ({ frame: sample.frame, boxes: sample.faces })));
    const persistent = tracks.filter((track) => track.coverage >= 0.3);
    const pool = persistent.length ? persistent : tracks;
    const main = pool.length ? pool.reduce((best, track) => (track.weight > best.weight ? track : best)) : null;
    for (const sample of inShot) {
      const box = main?.boxes.get(sample.frame);
      out.push({
        frame: sample.frame,
        face: box ? { cx: box.x + box.w / 2, cy: box.y + box.h / 2, w: box.w, conf: clamp01(box.score) } : null,
      });
    }
  }
  return out;
}

/**
 * Head geometry from a face box, in units of the box (pixels, not normalised): detectors box the face from the brows to
 * the chin, about 1.2 times as tall as wide. The skull top sits 0.3 face heights above the box (`HEAD_TOP_ABOVE_BOX`
 * per engine), "above the head" half a face height higher; shoulders lie half a face height below the chin and 1.5 face
 * widths either side of the centre.
 */
export const FACE_GEOMETRY = {
  aspect: 1.2,
  headTopAboveBox: 0.3,
  aboveHead: 0.5,
  shoulderBelowChin: 0.5,
  shoulderSide: 1.5,
} as const;

/**
 * Skull top above the face box, in face heights, by face engine. Apple Vision boxes the forehead too: on a stock
 * close-up its matte's head top sat 0.085–0.12 face heights above the box over the whole clip (7 frames measured,
 * 2026-12-05), where the brows-to-chin model's 0.3 put head-top anchors about 90 source px into the background.
 */
export const HEAD_TOP_ABOVE_BOX: Record<SubjectTrack["engine"], number> = {
  vision: 0.1,
  yunet: FACE_GEOMETRY.headTopAboveBox,
};

export type FacePointKind = "face" | "chin" | "head-top" | "above-head" | "shoulder-left" | "shoulder-right";
export type FaceAt = {
  frame: number;
  cx: number;
  cy: number;
  /** Face width, a fraction of the frame width. */
  w: number;
  /** Face height, a fraction of the frame height (`w`·width/height·aspect). */
  h: number;
  conf: number;
  /** Normalised source points; `shoulder-left` is the one on the image's left. Values may leave 0..1 near edges. */
  points: Record<FacePointKind, { x: number; y: number }>;
};

/** The track's face at a source frame (clamped to the track), with derived head and shoulder points. */
export function faceAt(
  track: Pick<SubjectTrack, "width" | "height" | "face"> & Partial<Pick<SubjectTrack, "engine">>,
  frame: number,
): FaceAt | null {
  const length = track.face.cx.length;
  if (!length) return null;
  const index = Math.min(length - 1, Math.max(0, Math.round(frame) - track.face.startFrame));
  const { width, height } = track;
  const cx = track.face.cx[index]!,
    cy = track.face.cy[index]!,
    w = track.face.w[index]!;
  const widthPx = w * width,
    heightPx = widthPx * FACE_GEOMETRY.aspect;
  const x = cx * width,
    y = cy * height;
  const chin = y + heightPx / 2;
  const above = track.engine ? HEAD_TOP_ABOVE_BOX[track.engine] : FACE_GEOMETRY.headTopAboveBox;
  const headTop = y - heightPx * (0.5 + above);
  const shoulderY = chin + heightPx * FACE_GEOMETRY.shoulderBelowChin;
  const point = (px: number, py: number) => ({ x: px / width, y: py / height });
  return {
    frame: track.face.startFrame + index,
    cx,
    cy,
    w,
    h: heightPx / height,
    conf: track.face.conf[index]!,
    points: {
      face: { x: cx, y: cy },
      chin: point(x, chin),
      "head-top": point(x, headTop),
      "above-head": point(x, headTop - heightPx * FACE_GEOMETRY.aboveHead),
      "shoulder-left": point(x - widthPx * FACE_GEOMETRY.shoulderSide, shoulderY),
      "shoulder-right": point(x + widthPx * FACE_GEOMETRY.shoulderSide, shoulderY),
    },
  };
}

/**
 * Source windows to matte: each span padded by `pad` frames and clamped to the asset, spans at most `mergeGap` frames
 * apart merged, then any window longer than `max` split into equal parts, so no window exceeds the `matte`
 * `--max-frames` guard (600) however long the reel is. End-exclusive frames.
 */
export function matteWindows(
  spans: readonly FrameSpan[],
  options: { pad?: number; mergeGap?: number; max?: number; frameCount?: number } = {},
): FrameSpan[] {
  const pad = options.pad ?? 15,
    mergeGap = options.mergeGap ?? 30,
    max = options.max ?? 600,
    limit = options.frameCount ?? Infinity;
  if (!(max >= 1)) throw new Error("matteWindows: max must be at least one frame");
  const padded = spans
    .map((span) => ({
      startFrame: Math.max(0, Math.floor(span.startFrame) - pad),
      endFrame: Math.min(limit, Math.ceil(span.endFrame) + pad),
    }))
    .filter((span) => span.endFrame > span.startFrame)
    .sort((a, b) => a.startFrame - b.startFrame || a.endFrame - b.endFrame);
  const merged: FrameSpan[] = [];
  for (const span of padded) {
    const last = merged.at(-1);
    if (last && span.startFrame - last.endFrame <= mergeGap) last.endFrame = Math.max(last.endFrame, span.endFrame);
    else merged.push({ ...span });
  }
  return merged.flatMap((span) => {
    const length = span.endFrame - span.startFrame;
    const parts = Math.ceil(length / max);
    return Array.from({ length: parts }, (_, index) => ({
      startFrame: span.startFrame + Math.floor((length * index) / parts),
      endFrame: span.startFrame + Math.floor((length * (index + 1)) / parts),
    }));
  });
}

type SpanClip = {
  id: string;
  assetId: string;
  start: Rational;
  end: Rational;
  rate: Rational;
  source: { start: Rational; end: Rational; timebase: Rational };
};
type SpanSnapshot = {
  timebase: Rational;
  tracks: readonly { kind: string; clips: readonly SpanClip[] }[];
  overlays?: readonly { id: string; start: Rational; end: Rational; layer: string }[];
};
export type BehindSpan = FrameSpan & { overlayId: string; clipId: string; assetId: string };

/**
 * Source frames of the picture behind each `behind-subject` overlay: the overlay's output span is intersected with
 * every visual clip and mapped back with `outputToSource`, so an overlay across a cut yields one span per clip.
 * Start floors, end ceils; frames are the clip source's (30 fps master for a recut).
 */
export function behindSourceSpans(
  snapshot: SpanSnapshot,
  overlays: SpanSnapshot["overlays"] = snapshot.overlays,
  options: { assetId?: string } = {},
): BehindSpan[] {
  const out: BehindSpan[] = [];
  for (const overlay of overlays ?? []) {
    if (overlay.layer !== "behind-subject") continue;
    for (const track of snapshot.tracks) {
      if (track.kind !== "visual") continue;
      for (const clip of track.clips) {
        if (options.assetId && clip.assetId !== options.assetId) continue;
        const start = compare(overlay.start, clip.start) > 0 ? overlay.start : clip.start;
        const end = compare(overlay.end, clip.end) < 0 ? overlay.end : clip.end;
        if (compare(start, end) >= 0) continue;
        // outputToSource reads only start, rate and source of the clip.
        const timing = clip as unknown as Parameters<typeof outputToSource>[0];
        const from = numeric(outputToSource(timing, start, snapshot.timebase));
        const to = numeric(outputToSource(timing, end, snapshot.timebase));
        out.push({
          overlayId: overlay.id,
          clipId: clip.id,
          assetId: clip.assetId,
          startFrame: Math.floor(from + 1e-9),
          endFrame: Math.ceil(to - 1e-9),
        });
      }
    }
  }
  return out;
}
