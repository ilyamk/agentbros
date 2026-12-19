import type { CaptureEvent, TrackRun } from "../capture-app";

/**
 * A chapter of several apps is captured one segment at a time (each its own page, viewport and clock), then merged
 * here onto the chapter's frames: capture/capture.json keeps the shape one capture has (events, tracks, texts, frames)
 * so the camera, marks, package and drift read it as before, and adds `segments` with each one's file and range.
 * Coordinates stay in each segment's own CSS pixels, tagged with the segment: the composition places them on the
 * desktop, where each app's window is.
 */

export type SegmentPart = {
  id: string;
  from: number;
  to: number;
  /** public/-relative capture.mp4 of the segment. */
  file: string;
  /** Repository-relative capture.master.mov of the segment (under out/), when it kept one; never rendered or packaged. */
  master?: string;
  manifest: {
    url: string;
    fps: number;
    frames: number;
    width: number;
    height: number;
    scale: number;
    events: CaptureEvent[];
    tracks?: Record<string, TrackRun[]>;
    texts?: { from: number; hash: string }[];
  };
};

export type MergedSegment = {
  id: string;
  from: number;
  to: number;
  file: string;
  /** The segment's ProRes master for later editing (repository-relative, under out/), when it kept one. */
  master?: string;
  url: string;
  viewport: [number, number];
  scale: number;
  frames: number;
};

export type MergedCapture = {
  fps: number;
  frames: number;
  events: (CaptureEvent & { segment: string })[];
  tracks: Record<string, TrackRun[]>;
  /** The segment each tracked name was recorded in. */
  trackSegments: Record<string, string>;
  texts: { from: number; hash: string; segment: string }[];
  segments: MergedSegment[];
};

/** Merges segment captures in timeline order; a tracked box ends (null) where its segment ends. */
export const mergeSegmentCaptures = (parts: readonly SegmentPart[]): MergedCapture => {
  const tracks: Record<string, TrackRun[]> = {};
  const trackSegments: Record<string, string> = {};
  for (const part of parts)
    for (const [name, runs] of Object.entries(part.manifest.tracks ?? {})) {
      trackSegments[name] = part.id;
      const shifted = runs
        .filter((run) => run.from < part.to - part.from)
        .map((run) => ({ from: run.from + part.from, box: run.box }));
      tracks[name] = [...(tracks[name] ?? []), ...shifted, { from: part.to, box: null }];
    }
  return {
    fps: parts[0]?.manifest.fps ?? 30,
    frames: parts.at(-1)?.to ?? 0,
    events: parts.flatMap((part) =>
      part.manifest.events.map((event) => ({
        ...event,
        frame: event.frame + part.from,
        ...(event.until === undefined ? {} : { until: event.until + part.from }),
        segment: part.id,
      })),
    ),
    tracks,
    trackSegments,
    texts: parts.flatMap((part) =>
      (part.manifest.texts ?? []).map((text) => ({ ...text, from: text.from + part.from, segment: part.id })),
    ),
    segments: parts.map((part) => ({
      id: part.id,
      from: part.from,
      to: part.to,
      file: part.file,
      ...(part.master ? { master: part.master } : {}),
      url: part.manifest.url,
      viewport: [part.manifest.width, part.manifest.height],
      scale: part.manifest.scale,
      frames: part.manifest.frames,
    })),
  };
};

/** The segment playing at a chapter frame, and the frame inside its own capture. */
export const segmentAt = <S extends { from: number; to: number }>(segments: readonly S[], frame: number) => {
  const at = segments.findIndex((s) => frame >= s.from && frame < s.to);
  const index = at >= 0 ? at : frame < (segments[0]?.from ?? 0) ? 0 : segments.length - 1;
  const found = segments[index]!;
  return { segment: found, index, local: Math.max(0, Math.min(frame, found.to - 1) - found.from) };
};
