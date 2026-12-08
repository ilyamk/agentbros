import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs, runScript, requireProject, CliErrorObject } from "../src/lib/cli/index.js";
import { fxPlanApproved } from "../src/types/fx-plan.js";
import { planFxApply } from "../src/lib/fx/apply.js";
import {
  anchorResolver,
  FX_APPLY_FILE,
  fxBlocks,
  orphanContext,
  readFxProject,
  soundSources,
} from "../src/lib/fx/project-io.js";
import { readCatalogue, CATALOGUE_PATH } from "../src/lib/library/catalogue.js";

runScript(async () => {
  const args = parseArgs([
    { description: "Project with an approved pipeline/fx-plan.json", name: "project", required: true },
    { description: "Apply the commands to the timeline journal (default: dry run)", name: "write", type: "boolean" },
    { description: "Leave sound out (no fx-sfx tracks)", name: "no-sound", type: "boolean" },
  ]);
  const id = String(args.project);
  requireProject(id);
  try {
    const project = readFxProject(id);
    if (!fxPlanApproved(project.plan))
      throw new CliErrorObject({
        code: "VALIDATION",
        message: `fx-plan.json is not approved: the user adds "review": {"reviewer", "reviewedAt", "approvedFxHash": "${project.planHash}"} after reading fx-plan.md; an agent never writes it`,
        details: { planHash: project.planHash },
      });
    const applyFile = path.join(project.dir, FX_APPLY_FILE);
    const previous = existsSync(applyFile)
      ? (JSON.parse(readFileSync(applyFile, "utf8")) as { baseRevision: number; appliedRevision: number })
      : undefined;
    const reapply = previous !== undefined && previous.appliedRevision === project.revision;
    if (
      project.plan.timelineRevision !== project.revision &&
      !(reapply && project.plan.timelineRevision === previous.baseRevision)
    )
      throw new CliErrorObject({
        code: "VALIDATION",
        message: `fx-plan.json was written for timeline revision ${project.plan.timelineRevision}, the timeline is at ${project.revision}; rerun pnpm fx:plan and have the user approve the new hash`,
      });
    const catalogue = readCatalogue();
    if (!catalogue) throw new Error(`${CATALOGUE_PATH} is missing; run pnpm library:catalogue`);
    const blocks = await fxBlocks();
    const sound = args["no-sound"] ? undefined : soundSources();
    const planned = planFxApply(project.plan, project.timeline, {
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
    if (planned.excluded.length)
      throw new CliErrorObject({
        code: "VALIDATION",
        message: `${planned.excluded.length} effect(s) cannot be placed; run pnpm fx:check --project ${id} and fix them`,
        details: { excluded: planned.excluded },
      });
    const summary = {
      planHash: project.planHash,
      baseRevision: reapply ? previous!.baseRevision : project.revision,
      overlays: planned.overlayCount,
      transitions: planned.transitionCount,
      soundEvents: planned.sound?.events.length ?? 0,
      soundDropped: planned.sound?.dropped ?? [],
      chunks: planned.chunks.length,
      warnings: planned.warnings,
    };
    if (!args.write) return { outputs: [], metadata: { dryRun: true, ...summary, commands: planned.chunks } };
    let revision = project.revision;
    for (const chunk of planned.chunks) revision = project.store.apply(chunk, revision).revision;
    const record = { version: 1, ...summary, appliedRevision: revision, appliedAt: new Date().toISOString() };
    writeFileSync(applyFile, `${JSON.stringify(record, null, 2)}\n`);
    return { outputs: [path.relative(process.cwd(), applyFile)], metadata: record };
  } catch (error) {
    if (error instanceof CliErrorObject) throw error;
    throw new CliErrorObject({ code: "VALIDATION", message: error instanceof Error ? error.message : String(error) });
  }
});
