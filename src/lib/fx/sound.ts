import type { Cue, SfxKind } from "../../motion/library/types";
import type { FxPlan } from "../../types/fx-plan";
import type { EditCommand, TimelineClip, TimelineIR } from "../../types/timeline";
import {
  planCueSounds,
  type DroppedCue,
  type LibrarySound,
  type PackSound,
  type PlacedBlock,
  type PlannedCue,
  type SilentCue,
  type SoundEvent,
} from "../audio/cue-sounds";
import { compileTimelineIR } from "../timeline-ir/compiler";
import { fraction, numeric } from "../timeline-ir/rational";
import { renderBoundary } from "../timeline-ir/render";
import { FX_OVERLAY_PREFIX } from "./compile";
import { CUT_PRESENTATIONS, isCutPresentation } from "./cut-transitions";
import { timelineFps } from "./words";

/** Sound tracks `fx:apply` owns and replaces as a whole (`remove-track` accepts only these). */
/** The sound `auto` puts on a presentation cut. */
const autoCutSfx = (block: string): SfxKind => (isCutPresentation(block) ? CUT_PRESENTATIONS[block].sfx : "whoosh");

export const FX_SOUND_TRACK_PREFIX = "fx-sfx-";

/** How much sound an intensity level allows (references/sound.md of the reel-editing skill). */
export type IntensitySound = {
  /** Which cues sound: transitions only, quiet UI ticks, or every effect. */
  scope: "transitions" | "ticks" | "effects";
  minGapFrames: number;
  /** One riser and one impact per this many seconds. */
  budgetWindowSec: number;
  trim: { hero: number; support: number };
  /**
   * A sound on a presentation cut the plan leaves on `auto` (its `sfx` in CUT_PRESENTATIONS: a whoosh on a move, an
   * impact on a flash). A hard cut is never placed, so
   * "no whoosh on plain cuts" holds at every level.
   */
  cutWhoosh: boolean;
  /** Support cues sound too; otherwise only each block's hero cue. */
  support: boolean;
};

export const INTENSITY_SOUND: Record<1 | 2 | 3 | 4 | 5, IntensitySound> = {
  1: {
    scope: "transitions",
    minGapFrames: 15,
    budgetWindowSec: 30,
    trim: { hero: 0.6, support: 0.4 },
    cutWhoosh: true,
    support: false,
  },
  2: {
    scope: "ticks",
    minGapFrames: 8,
    budgetWindowSec: 20,
    trim: { hero: 0.7, support: 0.5 },
    cutWhoosh: true,
    support: false,
  },
  3: {
    scope: "effects",
    minGapFrames: 4,
    budgetWindowSec: 15,
    trim: { hero: 0.85, support: 0.6 },
    cutWhoosh: true,
    support: false,
  },
  4: {
    scope: "effects",
    minGapFrames: 3,
    budgetWindowSec: 10,
    trim: { hero: 0.95, support: 0.75 },
    cutWhoosh: true,
    support: true,
  },
  5: {
    scope: "effects",
    minGapFrames: 2,
    budgetWindowSec: 6,
    trim: { hero: 1, support: 0.85 },
    cutWhoosh: true,
    support: true,
  },
};

const QUIET: readonly SfxKind[] = ["click", "tick", "pop"];

/** Deterministic 31-bit seed from the plan hash. */
export const soundSeed = (planHash: string) => Number.parseInt(planHash.slice(0, 7), 16) || 1;

/**
 * The fx overlays and presentation cuts of a timeline as placed blocks for `planCueSounds`, with each effect's sound
 * choice from the plan applied: `none` silences the block's cues; a named kind decides its hero cue; `auto` keeps the
 * block's own. Cues outside the intensity's scope are left out.
 */
export function placedBlocksFromTimeline(
  timeline: TimelineIR,
  plan: FxPlan,
  cuesFor: (block: string, props: Record<string, unknown>) => Cue[],
): PlacedBlock[] {
  const level = INTENSITY_SOUND[plan.intensity as 1 | 2 | 3 | 4 | 5];
  const effects = new Map(plan.effects.map((effect) => [effect.id, effect]));
  const snapshot = compileTimelineIR(timeline);
  const placed: PlacedBlock[] = [];
  for (const overlay of snapshot.overlays ?? []) {
    if (!overlay.id.startsWith(FX_OVERLAY_PREFIX) || !overlay.fx) continue;
    const effect = effects.get(overlay.fx.effectId);
    const choice = effect?.sfx ?? "auto";
    const startFrame = Math.round(numeric(overlay.start));
    const cues = cuesFor(overlay.block, overlay.props)
      .filter((cue) => level.support || cue.weight === "hero" || cue.kind === "click" || cue.kind === "type")
      .map((cue): PlannedCue => {
        if (choice === "none")
          return { ...cue, silent: { reason: effect?.sfxReason ?? `effect ${overlay.fx!.effectId} is silent` } };
        if (choice !== "auto" && cue.weight === "hero") return { ...cue, sfx: choice, decided: true };
        return cue;
      })
      .filter((cue) => {
        if (level.scope === "transitions") return false;
        if (level.scope === "ticks") return cue.silent !== undefined || QUIET.includes(cue.sfx ?? "none");
        return true;
      });
    if (cues.length) placed.push({ blockId: overlay.id, startFrame, cues });
  }
  for (const track of snapshot.tracks) {
    if (track.kind !== "visual") continue;
    for (const clip of track.clips) {
      if (clip.transition.kind !== "presentation" || clip.transition.source === "editor") continue;
      const transition = plan.transitions.find((item) => item.afterClip === clip.id);
      const choice = transition?.sfx ?? "auto";
      if (choice === "none") continue;
      if (choice === "auto" && !level.cutWhoosh) continue;
      const cut = renderBoundary(clip.end, snapshot.timebase, timelineFps(timeline));
      placed.push({
        blockId: `cut:${clip.id}`,
        startFrame: cut,
        cues: [
          {
            frame: 0,
            kind: "cut",
            sfx: choice === "auto" ? autoCutSfx(clip.transition.block) : choice,
            weight: "hero",
            ...(choice !== "auto" ? { decided: true } : {}),
          },
        ],
      });
    }
  }
  return placed.sort((a, b) => a.startFrame - b.startFrame || a.blockId.localeCompare(b.blockId));
}

/** Packs sound events into the fewest lanes where no two clips overlap; the compiler forbids overlap on one track. */
export function packLanes(events: readonly SoundEvent[]): SoundEvent[][] {
  const lanes: { end: number; events: SoundEvent[] }[] = [];
  for (const event of [...events].sort((a, b) => a.startFrame - b.startFrame || a.id.localeCompare(b.id))) {
    const lane = lanes.find((candidate) => candidate.end <= event.startFrame);
    if (lane) {
      lane.events.push(event);
      lane.end = event.startFrame + event.durationInFrames;
    } else lanes.push({ end: event.startFrame + event.durationInFrames, events: [event] });
  }
  return lanes.map((lane) => lane.events);
}

export type FxSoundPlan = {
  events: SoundEvent[];
  dropped: DroppedCue[];
  silences: SilentCue[];
  lanes: SoundEvent[][];
  commands: EditCommand[];
};

/**
 * Plans the sound of an applied fx plan: cues through `planCueSounds` with the intensity's budget, packed into
 * `fx-sfx-N` tracks. The commands first remove every existing `fx-sfx-*` track, so applying twice gives the same
 * timeline. `assetIdFor` names the project asset of each sound file (`fx:apply` registers them).
 */
export function planFxSound(
  timeline: TimelineIR,
  plan: FxPlan,
  options: {
    planHash: string;
    cuesFor: (block: string, props: Record<string, unknown>) => Cue[];
    pack: PackSound[];
    library?: LibrarySound[];
    assetIdFor: (file: string) => string;
    project?: string;
    /** Pack folder under `public/`; default shared/sfx/synth. */
    packBase?: string;
  },
): FxSoundPlan {
  const fps = timelineFps(timeline);
  const level = INTENSITY_SOUND[plan.intensity as 1 | 2 | 3 | 4 | 5];
  const snapshot = compileTimelineIR(timeline);
  const { events, dropped, silences } = planCueSounds(placedBlocksFromTimeline(timeline, plan, options.cuesFor), {
    fps,
    durationInFrames: snapshot.durationInFrames,
    pack: options.pack,
    library: options.library,
    budgetWindowSec: level.budgetWindowSec,
    minGapFrames: level.minGapFrames,
    trim: level.trim,
    seed: soundSeed(options.planHash),
    project: options.project,
    ...(options.packBase ? { packBase: options.packBase } : {}),
  });
  const fitting = events.map((event) => ({
    ...event,
    durationInFrames: Math.min(event.durationInFrames, snapshot.durationInFrames - event.startFrame),
  }));
  const lanes = packLanes(fitting.filter((event) => event.startFrame >= 0 && event.durationInFrames > 0));
  const commands: EditCommand[] = [
    ...timeline.tracks
      .filter((track) => track.id.startsWith(FX_SOUND_TRACK_PREFIX))
      .map((track): EditCommand => ({ type: "remove-track", trackId: track.id })),
    ...lanes.map((lane, index): EditCommand => ({
      type: "add-track",
      track: {
        id: `${FX_SOUND_TRACK_PREFIX}${index + 1}`,
        kind: "sfx",
        clips: lane.map((event): TimelineClip => ({
          id: `sfx-${event.id.replace(/[^A-Za-z0-9_-]+/g, "-")}`.slice(0, 200),
          assetId: options.assetIdFor(event.file),
          start: fraction(event.startFrame),
          source: { start: fraction(0), end: fraction(event.durationInFrames), timebase: timeline.timebase },
          rate: fraction(1),
          transition: { kind: "cut" },
          captions: [],
          payload: { volume: event.gain, cueEvent: event.blockId, cueFrame: event.cueFrame, sfx: event.sfx },
        })),
      },
    })),
  ];
  return { events: fitting, dropped, silences, lanes, commands };
}
