import { sourceToOutput, validateTimeline } from "../timeline-ir/compiler";
import { compare, numeric } from "../timeline-ir/rational";
import type { TimelineIR } from "../../types/timeline";

/** One transcript word on the output clock, in timeline frames (the timeline's integer timebase). */
export type ClockWord = {
  id: string;
  text: string;
  start: number;
  end: number;
  trackId: string;
  clipId: string;
  /** A clip edge cuts into the word, so `start` or `end` is the edge, not where it is spoken. */
  clipped: boolean;
};

/** Frames per second of the timeline's timebase; fx planning needs a whole-frame clock. */
export function timelineFps(timeline: Pick<TimelineIR, "timebase">): number {
  const fps = numeric(timeline.timebase);
  if (!Number.isInteger(fps) || fps <= 0) throw new Error(`Reel FX needs an integer timebase, got ${fps}`);
  return fps;
}

/**
 * Every caption word of the timeline by id, on the output clock: the `captions` tracks first (a recut's), then any
 * other track's clip captions; the first appearance of an id wins. Trims, rates and later edits apply, as in
 * `compileTimelineIR`; a word a clip edge cuts into is clamped to the edge and marked `clipped`.
 */
export function wordClockFromTimeline(input: TimelineIR): Map<string, ClockWord> {
  const timeline = validateTimeline(input);
  const clock = new Map<string, ClockWord>();
  const tracks = [
    ...timeline.tracks.filter((track) => track.kind === "captions"),
    ...timeline.tracks.filter((track) => track.kind !== "captions"),
  ];
  for (const track of tracks)
    for (const clip of [...track.clips].sort((a, b) => compare(a.start, b.start)))
      for (const word of clip.captions) {
        if (clock.has(word.id)) continue;
        if (compare(word.end, clip.source.start) <= 0 || compare(word.start, clip.source.end) >= 0) continue;
        const headCut = compare(word.start, clip.source.start) < 0;
        const tailCut = compare(word.end, clip.source.end) > 0;
        clock.set(word.id, {
          id: word.id,
          text: word.text,
          start: numeric(sourceToOutput(clip, headCut ? clip.source.start : word.start, timeline.timebase)),
          end: numeric(sourceToOutput(clip, tailCut ? clip.source.end : word.end, timeline.timebase)),
          trackId: track.id,
          clipId: clip.id,
          clipped: headCut || tailCut,
        });
      }
  return clock;
}

export type OrphanReason = "trimmed-after-recut" | "cut-by-recut" | "unknown";

/**
 * Why a plan's word is not on the timeline: present in the recut's mapping (`recording-edit.json` `mapping[].words`)
 * but gone from the timeline means a later edit trimmed it; known to the transcript but in no mapping means the recut
 * cut it; anything else is unknown (a typo or another transcript's id).
 */
export function explainOrphan(
  wordId: string,
  context: { mapping?: readonly { words?: readonly { id: string }[] }[]; transcriptIds?: ReadonlySet<string> },
): OrphanReason {
  if (context.mapping?.some((span) => span.words?.some((word) => word.id === wordId))) return "trimmed-after-recut";
  if (context.transcriptIds?.has(wordId)) return "cut-by-recut";
  return "unknown";
}
