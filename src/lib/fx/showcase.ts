import type { FxEffect, FxPlan } from "../../types/fx-plan";
import type { TimelineIR } from "../../types/timeline";
import type { CatalogueReelBlock } from "./grammar";
import type { ClockWord } from "./words";
import { BACKGROUND_PROPS } from "../timeline-ir/overlays";

/** The project `fx:showcase` renders on: a copy of a vertical recut whose whole clip is matted once. */
export const SHOWCASE_PROJECT = "fx-showcase";
export const SHOWCASE_OUT = "out/showcase";

/** How a block is shown when its catalogue entry gives no `overlay.showcase`. */
const DEFAULT_SHOWCASE = { atSec: 1.5, durationSec: 2.5 };

export type ShowcaseBlock = CatalogueReelBlock & {
  propsSchema?: { properties?: Record<string, unknown> };
  overlay: CatalogueReelBlock["overlay"] & {
    anchorProps?: { x: string; y: string };
    showcase?: { props?: Record<string, unknown>; atSec?: number; durationSec?: number; anchor?: string };
  };
};

/** The word a moment of the clip falls in or after, and the offset from its start (within the plan's ±2 s). */
export function wordAt(words: readonly ClockWord[], frame: number, fps: number): { word: string; offsetMs: number } {
  const sorted = [...words].sort((a, b) => a.start - b.start);
  const before = sorted.filter((word) => word.start <= frame);
  const word = before[before.length - 1] ?? sorted[0];
  if (!word) throw new Error("The showcase clip has no caption words to anchor to");
  const offsetMs = Math.max(-2000, Math.min(2000, Math.round(((frame - word.start) / fps) * 1000)));
  return { word: word.id, offsetMs };
}

/** Layer a block shows on: behind the subject when it can, else under the captions, else its first layer. */
export function showcaseLayer(block: ShowcaseBlock): FxEffect["layer"] {
  const layers = block.overlay.layers as FxEffect["layer"][];
  for (const preferred of ["camera", "behind-subject", "below-captions", "above-captions"] as const)
    if (layers.includes(preferred)) return preferred;
  return layers[0]!;
}

/**
 * A one-effect plan that shows `block` on the showcase clip: its showcase props over the defaults, at its showcase
 * second, for its showcase duration, anchored as the showcase says (or as the block's anchor props suggest).
 */
export function showcasePlan(
  block: ShowcaseBlock,
  context: { words: readonly ClockWord[]; fps: number; timelineRevision: number; transcriptHash: string },
): FxPlan {
  const show = { ...DEFAULT_SHOWCASE, ...block.overlay.showcase };
  const at = wordAt(context.words, Math.round(show.atSec * context.fps), context.fps);
  const anchor = show.anchor ?? (block.overlay.anchorProps && block.overlay.needsSubject ? "head-top" : undefined);
  const layer = showcaseLayer(block);
  const effect = {
    id: "s1",
    block: block.id,
    at: at.offsetMs ? at : { word: at.word },
    durationMs: Math.max(100, Math.min(15000, Math.round(show.durationSec * 1000))),
    align: "onset",
    layer,
    ...(anchor ? { anchor: { kind: anchor } } : {}),
    yieldCaptions: "hide",
    // The footage shows through: every background the block paints is cleared unless the showcase sets it.
    props: {
      ...Object.fromEntries(
        BACKGROUND_PROPS.filter((prop) => prop in (block.propsSchema?.properties ?? {})).map((prop) => [
          prop,
          prop === "backdrop" ? "none" : "transparent",
        ]),
      ),
      ...show.props,
    },
    class: block.overlay.class,
    sfx: "auto",
    reason: `Showcase of ${block.id}`,
  } as FxEffect;
  return {
    version: 1,
    timelineRevision: context.timelineRevision,
    transcriptHash: context.transcriptHash,
    intensity: 5,
    platform: "reels",
    placement: "organic",
    subject: "present",
    beats: [],
    effects: [effect],
    transitions: [],
  } as FxPlan;
}

/** A plan that puts a cut presentation on the first cut of the clip. */
export function showcaseCutPlan(
  block: string,
  afterClip: string,
  context: { timelineRevision: number; transcriptHash: string },
): FxPlan {
  return {
    version: 1,
    timelineRevision: context.timelineRevision,
    transcriptHash: context.transcriptHash,
    intensity: 5,
    platform: "reels",
    placement: "organic",
    subject: "present",
    beats: [],
    effects: [],
    transitions: [{ afterClip, block, durationMs: 400, sfx: "auto", reason: `Showcase of ${block}` }],
  } as FxPlan;
}

/**
 * The previewed timeline as the showcase shows it: no captions and no voice (the stock clip is a backdrop, its words
 * only anchor), the picture muted, the block's sound lanes kept.
 */
export function showcaseTimeline(timeline: TimelineIR): TimelineIR {
  return {
    ...timeline,
    tracks: timeline.tracks
      .filter((track) => track.kind !== "captions" && track.kind !== "voiceover")
      .map((track) =>
        track.kind === "visual"
          ? {
              ...track,
              clips: track.clips.map((clip) => ({
                ...clip,
                captions: [],
                payload: { ...(clip.payload as Record<string, unknown>), volume: 0 },
              })),
            }
          : track,
      ),
  } as TimelineIR;
}
