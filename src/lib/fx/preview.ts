import { fxPlanHash, type FxPlan } from "../../types/fx-plan";
import type { TimelineIR } from "../../types/timeline";
import { readCatalogue, CATALOGUE_PATH } from "../library/catalogue";
import { compileTimelineIR } from "../timeline-ir/compiler";
import { numeric } from "../timeline-ir/rational";
import { planFxApply, type FxApplyPlan } from "./apply";
import { heroCueFrame } from "./compile";
import { anchorResolver, fxBlocks, orphanContext, readFxProject, soundSources, type FxProject } from "./project-io";

export type FxPreview = {
  project: FxProject;
  plan: FxApplyPlan;
  /** The timeline as `fx:apply --write` would leave it; validated, never written. */
  timeline: TimelineIR;
  /** Each placed effect on the output clock, with the frame its hero cue lands on. */
  effects: { id: string; block: string; layer: string; class: string; start: number; end: number; hero: number }[];
  /** Cuts that carry a presentation, on the output clock. */
  cuts: { clipId: string; block: string; frame: number }[];
};

/**
 * The project's plan applied in memory, exactly as `fx:apply --write` would apply it (clear, compile with anchors,
 * sound), for stills and excerpts before the user approves anything. Does not look at approval or revision.
 */
export async function previewFx(id: string, options: { sound?: boolean; plan?: FxPlan } = {}): Promise<FxPreview> {
  const read = readFxProject(id, process.cwd(), { planFile: !options.plan });
  // A plan given in memory (fx:showcase) stands in for pipeline/fx-plan.json.
  const project = options.plan ? { ...read, plan: options.plan, planHash: fxPlanHash(options.plan) } : read;
  const catalogue = readCatalogue();
  if (!catalogue) throw new Error(`${CATALOGUE_PATH} is missing; run pnpm library:catalogue`);
  const blocks = await fxBlocks();
  const sound = options.sound === false ? undefined : soundSources();
  const plan = planFxApply(project.plan, project.timeline, {
    planHash: project.planHash,
    block: blocks.block,
    cuesFor: blocks.cuesFor,
    orphans: orphanContext(project.dir),
    resolveAnchor: anchorResolver(project.dir, project.timeline),
    catalogue: catalogue.items,
    subjectTrack: project.hasSubjectTrack,
    ...(sound ? { sound: { pack: sound.pack, library: sound.library, packBase: sound.packBase } } : {}),
    project: id,
  });
  const byId = new Map(project.plan.effects.map((effect) => [effect.id, effect]));
  const effects = (plan.result.overlays ?? [])
    .filter((overlay) => overlay.fx?.planHash === project.planHash)
    .map((overlay) => {
      const effect = byId.get(overlay.fx!.effectId)!;
      const start = Math.round(numeric(overlay.start));
      const hero = start + heroCueFrame(blocks.cuesFor(overlay.block, overlay.props));
      return {
        id: effect.id,
        block: overlay.block,
        layer: overlay.layer,
        class: effect.class,
        start,
        end: Math.round(numeric(overlay.end)),
        hero,
      };
    })
    .sort((a, b) => a.start - b.start);
  const cuts = compileTimelineIR(plan.result).tracks.flatMap((track) =>
    track.clips.flatMap((clip) =>
      clip.transition.kind === "presentation"
        ? [{ clipId: clip.id, block: clip.transition.block, frame: Math.round(numeric(clip.end)) }]
        : [],
    ),
  );
  return { project, plan, timeline: plan.result, effects, cuts };
}

/** The densest window of `seconds` for listening: the most effect starts and sound events, the earliest on a tie. */
export function densestWindow(
  events: readonly number[],
  durationFrames: number,
  fps: number,
  seconds = 6,
): { start: number; end: number } {
  const length = Math.min(durationFrames, Math.round(seconds * fps));
  const sorted = [...events].sort((a, b) => a - b);
  let best = { start: 0, count: -1 };
  for (const event of sorted) {
    const start = Math.max(0, Math.min(durationFrames - length, event - Math.round(fps / 2)));
    const count = sorted.filter((frame) => frame >= start && frame < start + length).length;
    if (count > best.count) best = { start, count };
  }
  return { start: Math.max(0, best.start), end: Math.max(0, best.start) + length };
}
