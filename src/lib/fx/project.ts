/**
 * Where a point of the speaker's face lands in the rendered frame. Mirrors `ClipVisual` in TimelineComposition.tsx
 * step for step: visual clip at the output frame → `clipSourceFrame` → the subject track's face → CSS cover with the
 * clip's `visualObjectPosition` → the clip's `payload.transform` punch → an optional FX camera. Pure functions.
 */
import type { Rational } from "../../types/timeline";
import type { SubjectTrack } from "../../types/subject-track";
import { faceAt, type FacePointKind } from "../subject/track";
import { clipSourceFrame, visualObjectPosition } from "../timeline-ir/reframe";
import { renderBoundary } from "../timeline-ir/render";

export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
/** A frame size plus the composition rate the clips are rendered at. */
export type OutputFrame = Size & { fps: number };
/** CSS `translate(x px, y px) scale(scale) rotate(rotation deg)` about an origin, as `ClipVisual` applies it. */
export type CssTransform = { x?: number; y?: number; scale?: number; rotation?: number };
/**
 * The FX camera at one output frame (the contract `cameraStateAt` in P0.5 renders): about the origin
 * (`originX`, `originY`, fractions of the output frame) the picture is scaled by `e^logScale`, rotated by `roll`
 * degrees (clockwise on screen) and moved by `x`, `y` output pixels — CSS `translate() scale() rotate()` with that
 * `transform-origin`. It wraps the clip's own punch.
 */
export type CameraState = { logScale: number; x: number; y: number; roll: number; originX: number; originY: number };
export const IDENTITY_CAMERA: CameraState = { logScale: 0, x: 0, y: 0, roll: 0, originX: 0.5, originY: 0.5 };

/** CSS `object-fit: cover` of a source into the output; `position` is the object-position as fractions. */
export type CoverMap = { scale: number; offsetX: number; offsetY: number; source: Size };
export function coverMap(source: Size, out: Size, position: Point = { x: 0.5, y: 0.5 }): CoverMap {
  const scale = Math.max(out.width / source.width, out.height / source.height);
  return {
    scale,
    offsetX: (out.width - source.width * scale) * position.x,
    offsetY: (out.height - source.height * scale) * position.y,
    source,
  };
}
/** Normalised source point → output pixels under a cover map. */
export const coverApply = (map: CoverMap, point: Point): Point => ({
  x: map.offsetX + point.x * map.source.width * map.scale,
  y: map.offsetY + point.y * map.source.height * map.scale,
});
/** Output pixels → normalised source point under a cover map. */
export const coverInvert = (map: CoverMap, point: Point): Point => ({
  x: (point.x - map.offsetX) / (map.source.width * map.scale),
  y: (point.y - map.offsetY) / (map.source.height * map.scale),
});

/** `p' = origin + t + s·R(θ)·(p − origin)`: CSS transform order with the translation unscaled. */
export function applyCss(point: Point, transform: CssTransform | undefined, origin: Point): Point {
  const scale = transform?.scale ?? 1,
    angle = ((transform?.rotation ?? 0) * Math.PI) / 180;
  const dx = point.x - origin.x,
    dy = point.y - origin.y;
  return {
    x: origin.x + (transform?.x ?? 0) + scale * (dx * Math.cos(angle) - dy * Math.sin(angle)),
    y: origin.y + (transform?.y ?? 0) + scale * (dx * Math.sin(angle) + dy * Math.cos(angle)),
  };
}
/** The inverse of {@link applyCss}. */
export function invertCss(point: Point, transform: CssTransform | undefined, origin: Point): Point {
  const scale = transform?.scale ?? 1,
    angle = ((transform?.rotation ?? 0) * Math.PI) / 180;
  const dx = (point.x - origin.x - (transform?.x ?? 0)) / scale,
    dy = (point.y - origin.y - (transform?.y ?? 0)) / scale;
  return {
    x: origin.x + dx * Math.cos(angle) + dy * Math.sin(angle),
    y: origin.y - dx * Math.sin(angle) + dy * Math.cos(angle),
  };
}

const cameraCss = (camera: CameraState, out: Size) => ({
  transform: { x: camera.x, y: camera.y, scale: Math.exp(camera.logScale), rotation: camera.roll },
  origin: { x: camera.originX * out.width, y: camera.originY * out.height },
});

/** `"40% 25%"` (what `visualObjectPosition` returns) as fractions; none is the CSS default centre. */
export function parseObjectPosition(position: string | undefined): Point {
  if (!position) return { x: 0.5, y: 0.5 };
  const match = /^(-?[\d.]+(?:e-?\d+)?)% (-?[\d.]+(?:e-?\d+)?)%$/.exec(position.trim());
  if (!match) throw new Error(`Unsupported object-position: ${position}`);
  return { x: Number(match[1]) / 100, y: Number(match[2]) / 100 };
}

export const formatOf = (out: Size): "vertical" | "square" | "landscape" =>
  out.height > out.width ? "vertical" : out.height === out.width ? "square" : "landscape";

type ProjectClip = {
  id: string;
  assetId: string;
  start: Rational;
  end: Rational;
  rate: Rational;
  source: { start: Rational; end: Rational; timebase: Rational };
  payload?: Record<string, unknown>;
};
type ProjectSnapshot = { timebase: Rational; tracks: readonly { kind: string; clips: readonly ProjectClip[] }[] };
type Track = Pick<SubjectTrack, "assetId" | "width" | "height" | "face">;

/**
 * The picture clip showing the track's asset at an output frame: the topmost visual clip there (later visual tracks
 * draw above), or null when none is on screen or the top one is another picture (b-roll covers the speaker).
 */
export function pictureAt(snapshot: ProjectSnapshot, outputFrame: number, fps: number, assetId: string) {
  let top: { clip: ProjectClip; localFrame: number; ownedFrames: number } | null = null;
  for (const track of snapshot.tracks) {
    if (track.kind !== "visual") continue;
    for (const clip of track.clips) {
      const start = renderBoundary(clip.start, snapshot.timebase, fps),
        end = renderBoundary(clip.end, snapshot.timebase, fps);
      if (outputFrame >= start && outputFrame < end)
        top = { clip, localFrame: outputFrame - start, ownedFrames: end - start };
    }
  }
  return top && top.clip.assetId === assetId ? top : null;
}

type Placement = { cover: CoverMap; punch: CssTransform | undefined; camera: CameraState | undefined; out: Size };
function placement(clip: ProjectClip, track: Track, sourceFrame: number, out: Size, camera?: CameraState): Placement {
  const position = parseObjectPosition(visualObjectPosition(clip.payload, formatOf(out), sourceFrame));
  return {
    cover: coverMap({ width: track.width, height: track.height }, out, position),
    punch: clip.payload?.transform as CssTransform | undefined,
    camera,
    out,
  };
}
const centreOf = (out: Size): Point => ({ x: out.width / 2, y: out.height / 2 });
function place(at: Placement, point: Point): Point {
  let p = applyCss(coverApply(at.cover, point), at.punch, centreOf(at.out));
  if (at.camera) {
    const css = cameraCss(at.camera, at.out);
    p = applyCss(p, css.transform, css.origin);
  }
  return p;
}
function unplace(at: Placement, point: Point): Point {
  let p = point;
  if (at.camera) {
    const css = cameraCss(at.camera, at.out);
    p = invertCss(p, css.transform, css.origin);
  }
  return coverInvert(at.cover, invertCss(p, at.punch, centreOf(at.out)));
}

export type ProjectedPoint = Point & {
  conf: number;
  /** The face's width in output pixels after cover, punch and camera. */
  faceWidthPx: number;
  sourceFrame: number;
  clipId: string;
};

/**
 * A face point of the subject track in output pixels at an output frame, or null when the track's picture is not
 * the top visual there. Follows `ClipVisual`: format from the output size, crop path read at `clipSourceFrame`.
 */
export function projectSourcePoint(
  snapshot: ProjectSnapshot,
  track: Track,
  outputFrame: number,
  out: OutputFrame,
  camera?: CameraState,
  kind: FacePointKind = "face",
): ProjectedPoint | null {
  const picture = pictureAt(snapshot, outputFrame, out.fps, track.assetId);
  if (!picture) return null;
  const sourceFrame = clipSourceFrame(
    picture.clip.source,
    picture.clip.rate,
    picture.localFrame,
    out.fps,
    picture.ownedFrames,
  );
  const face = faceAt(track, sourceFrame);
  if (!face) return null;
  const at = placement(picture.clip, track, sourceFrame, out, camera);
  const point = place(at, face.points[kind]);
  const scale = at.cover.scale * (at.punch?.scale ?? 1) * (camera ? Math.exp(camera.logScale) : 1);
  return { ...point, conf: face.conf, faceWidthPx: face.w * track.width * scale, sourceFrame, clipId: picture.clip.id };
}

/** The inverse: an output pixel at an output frame → normalised source point of the track's picture, or null. */
export function unprojectOutputPoint(
  snapshot: ProjectSnapshot,
  track: Track,
  outputFrame: number,
  out: OutputFrame,
  point: Point,
  camera?: CameraState,
): (Point & { sourceFrame: number; clipId: string }) | null {
  const picture = pictureAt(snapshot, outputFrame, out.fps, track.assetId);
  if (!picture) return null;
  const sourceFrame = clipSourceFrame(
    picture.clip.source,
    picture.clip.rate,
    picture.localFrame,
    out.fps,
    picture.ownedFrames,
  );
  const at = placement(picture.clip, track, sourceFrame, out, camera);
  return { ...unplace(at, point), sourceFrame, clipId: picture.clip.id };
}

export type AnchorKind = FacePointKind | "lower-third" | "frame";
export type ResolvedAnchor = Point & { faceWidthPx: number | null; frames: number };
const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b),
    mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
};
/**
 * Frame anchors that need no face: the lower third (inside the platform's safe zone: on a vertical reel the bottom
 * interface starts at 1520 of 1920, so the lower third's 5/6 sat under it) and the frame's centre.
 */
export const FRAME_ANCHORS = { "lower-third": { x: 0.5, y: 0.75 }, frame: { x: 0.5, y: 0.5 } } as const;

/**
 * Where an overlay anchored to `anchor` sits over output frames [startFrame, endFrame): the median projected point of
 * frames whose face `conf` is at least `minConf` (0.5), shifted by `dx`/`dy` face widths. Null when no frame
 * qualifies. `lower-third` and `frame` are fixed points of the output and need no face.
 */
export function resolveAnchor(
  snapshot: ProjectSnapshot,
  track: Track,
  window: { startFrame: number; endFrame: number },
  anchor: { kind: AnchorKind; dx?: number; dy?: number },
  out: OutputFrame,
  options: { camera?: (outputFrame: number) => CameraState | undefined; minConf?: number } = {},
): ResolvedAnchor | null {
  if (anchor.kind === "lower-third" || anchor.kind === "frame") {
    const point = FRAME_ANCHORS[anchor.kind];
    return { x: point.x * out.width, y: point.y * out.height, faceWidthPx: null, frames: 0 };
  }
  const minConf = options.minConf ?? 0.5;
  const xs: number[] = [],
    ys: number[] = [],
    widths: number[] = [];
  for (let frame = window.startFrame; frame < window.endFrame; frame++) {
    const point = projectSourcePoint(snapshot, track, frame, out, options.camera?.(frame), anchor.kind);
    if (!point || point.conf < minConf) continue;
    xs.push(point.x);
    ys.push(point.y);
    widths.push(point.faceWidthPx);
  }
  if (!xs.length) return null;
  const faceWidthPx = median(widths);
  return {
    x: median(xs) + (anchor.dx ?? 0) * faceWidthPx,
    y: median(ys) + (anchor.dy ?? 0) * faceWidthPx,
    faceWidthPx,
    frames: xs.length,
  };
}
