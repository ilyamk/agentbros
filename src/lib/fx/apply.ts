import type { Cue } from "../../motion/library/types";
import type { FxPlan } from "../../types/fx-plan";
import type { EditCommand, TimelineIR } from "../../types/timeline";
import type { LibrarySound, PackSound } from "../audio/cue-sounds";
import { applyEdit } from "../timeline-ir/commands";
import { assertOverlayBlocks } from "../timeline-ir/overlays";
import {
  compileFxPlan,
  FX_OVERLAY_PREFIX,
  type AnchorResolver,
  type FxBlockInfo,
  type FxExclusion,
  type FxWarning,
} from "./compile";
import { FX_SOUND_TRACK_PREFIX, planFxSound, type FxSoundPlan } from "./sound";
import type { explainOrphan } from "./words";

/** Most commands one journal entry carries (`batch` allows 100). */
export const CHUNK_SIZE = 100;

export type FxApplyPlan = {
  /** Batches to apply in order, each one journal revision. */
  chunks: EditCommand[];
  /** The timeline after every chunk, already validated. */
  result: TimelineIR;
  overlayCount: number;
  transitionCount: number;
  sound?: FxSoundPlan;
  excluded: FxExclusion[];
  warnings: FxWarning[];
};

/**
 * Commands that take a timeline back to no fx: remove every `fx-` overlay and `fx-sfx-` track, and turn presentation
 * transitions back into cuts. Applying a plan always starts here, so applying twice gives the same timeline.
 */
export function clearFxCommands(timeline: TimelineIR): EditCommand[] {
  return [
    ...(timeline.overlays ?? [])
      .filter((overlay) => overlay.id.startsWith(FX_OVERLAY_PREFIX))
      .map((overlay): EditCommand => ({ type: "remove-overlay", overlayId: overlay.id })),
    ...timeline.tracks.flatMap((track) =>
      track.clips
        .filter((clip) => clip.transition.kind === "presentation" && clip.transition.source !== "editor")
        .map((clip): EditCommand => ({
          type: "transition",
          trackId: track.id,
          clipId: clip.id,
          transition: { kind: "cut" },
        })),
    ),
    ...timeline.tracks
      .filter((track) => track.id.startsWith(FX_SOUND_TRACK_PREFIX))
      .map((track): EditCommand => ({ type: "remove-track", trackId: track.id })),
  ];
}

const chunked = (commands: EditCommand[]): EditCommand[] => {
  const chunks: EditCommand[] = [];
  for (let index = 0; index < commands.length; index += CHUNK_SIZE)
    chunks.push({ type: "batch", commands: commands.slice(index, index + CHUNK_SIZE) });
  return chunks;
};

/**
 * Plans `fx:apply`: clear the previous fx, compile the plan on the cleared timeline, add its sound, and validate the
 * whole sequence in memory (every command, the overlay catalogue check) before anything reaches the journal.
 */
export function planFxApply(
  plan: FxPlan,
  timeline: TimelineIR,
  options: {
    planHash: string;
    block: (id: string) => FxBlockInfo | undefined;
    cuesFor: (block: string, props: Record<string, unknown>) => Cue[];
    orphans?: Parameters<typeof explainOrphan>[1];
    resolveAnchor?: AnchorResolver;
    catalogue: Parameters<typeof assertOverlayBlocks>[1];
    subjectTrack: boolean;
    sound?: { pack: PackSound[]; library?: LibrarySound[]; packBase?: string };
    project?: string;
  },
): FxApplyPlan {
  const clear = clearFxCommands(timeline);
  const cleared = clear.reduce((ir, command) => applyEdit(ir, command), timeline);
  const compiled = compileFxPlan(plan, cleared, {
    block: options.block,
    planHash: options.planHash,
    orphans: options.orphans,
    ...(options.resolveAnchor ? { resolveAnchor: options.resolveAnchor } : {}),
  });
  const placed = compiled.commands.reduce((ir, command) => applyEdit(ir, command), cleared);
  assertOverlayBlocks(
    placed,
    options.catalogue,
    compiled.overlays.map((overlay) => overlay.id),
    { subjectTrack: options.subjectTrack },
  );
  const sound = options.sound
    ? planFxSound(placed, plan, {
        planHash: options.planHash,
        cuesFor: options.cuesFor,
        pack: options.sound.pack,
        library: options.sound.library,
        ...(options.sound.packBase ? { packBase: options.sound.packBase } : {}),
        assetIdFor: (file) => file,
        project: options.project,
      })
    : undefined;
  const result = (sound?.commands ?? []).reduce((ir, command) => applyEdit(ir, command), placed);
  return {
    chunks: chunked([...clear, ...compiled.commands, ...(sound?.commands ?? [])]),
    result,
    overlayCount: compiled.overlays.length,
    transitionCount: compiled.transitions.length,
    ...(sound ? { sound } : {}),
    excluded: compiled.excluded,
    warnings: compiled.warnings,
  };
}
