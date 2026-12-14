import type { TimelineIR } from "../../types/timeline";
import { readAssetRegistry } from "../assets/registry";
import { cutSplit } from "../fx/cut-transitions";
import { compileTimelineIR } from "./compiler";
import { handleTiming, renderBoundary } from "./render";

export function assertMovingHandles(
  formatSnapshots: ReturnType<typeof compileTimelineIR>[],
  timelineAssets: Record<string, { kind: string; durationSec?: number }>,
) {
  for (const { tracks, timebase } of formatSnapshots)
    for (const track of tracks) {
      const boundary = (t: typeof timebase) => renderBoundary(t, timebase, 30);
      for (const [index, clip] of track.clips.entries()) {
        const transition = clip.transition;
        if (transition.kind !== "presentation" || transition.handles !== "source") continue;
        const next = track.clips[index + 1];
        if (!next) throw new Error("Missing incoming clip");
        const { lead, rest } = cutSplit(transition.block, boundary(transition.duration));
        handleTiming(clip, timelineAssets[clip.assetId], 30, boundary(clip.end) - boundary(clip.start), 0, rest);
        handleTiming(next, timelineAssets[next.assetId], 30, boundary(next.end) - boundary(next.start), lead, 0);
      }
    }
}

export function assertProjectHandles(timeline: TimelineIR, id: string, root = process.cwd()) {
  if (
    !timeline.tracks.some((t) =>
      t.clips.some((c) => c.transition.kind === "presentation" && c.transition.handles === "source"),
    )
  )
    return;
  const assets = readAssetRegistry(id, root).assets.map((a) => [
    a.id,
    { kind: a.kind, durationSec: a.media.durationSec },
  ]);
  assertMovingHandles([compileTimelineIR(timeline)], Object.fromEntries(assets));
}
