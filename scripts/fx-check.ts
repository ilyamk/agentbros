import { writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs, runScript, requireProject, CliErrorObject } from "../src/lib/cli/index.js";
import { checkFx } from "../src/lib/fx/check.js";
import { compileFxPlan } from "../src/lib/fx/compile.js";
import { planFxApply } from "../src/lib/fx/apply.js";
import { wordClockFromTimeline } from "../src/lib/fx/words.js";
import { readCatalogue } from "../src/lib/library/catalogue.js";
import {
  anchorResolver,
  appliedFromBase,
  faceOnOutput,
  FX_CHECK_FILE,
  fxBlocks,
  matteCoverage,
  orphanContext,
  readFxProject,
  soundSources,
} from "../src/lib/fx/project-io.js";

runScript(async () => {
  const args = parseArgs([
    { description: "Project with pipeline/fx-plan.json and a timeline journal", name: "project", required: true },
    {
      description: "Interface to check against: organic (default) or ad, ad-tiktok, ad-reels, ad-shorts",
      name: "zone",
    },
  ]);
  const id = String(args.project);
  requireProject(id);
  const zone = (args.zone ?? "organic") as "organic" | "ad" | "ad-tiktok" | "ad-reels" | "ad-shorts";
  if (!["organic", "ad", "ad-tiktok", "ad-reels", "ad-shorts"].includes(zone))
    throw new CliErrorObject({ code: "INVALID_INPUT", message: `Unknown --zone ${zone}` });
  try {
    const project = readFxProject(id);
    const blocks = await fxBlocks();
    const compiled = compileFxPlan(project.plan, project.timeline, {
      block: blocks.block,
      planHash: project.planHash,
      orphans: orphanContext(project.dir),
      resolveAnchor: anchorResolver(project.dir, project.timeline),
    });
    // The sounds fx:apply would place, for the repeat and peak checks; a plan that cannot be placed yet has none.
    const soundEvents = (() => {
      const catalogue = readCatalogue();
      if (!catalogue || compiled.excluded.length) return undefined;
      try {
        const sound = soundSources();
        return planFxApply(project.plan, project.timeline, {
          planHash: project.planHash,
          block: blocks.block,
          cuesFor: blocks.cuesFor,
          orphans: orphanContext(project.dir),
          catalogue: catalogue.items,
          subjectTrack: project.hasSubjectTrack,
          sound: { pack: sound.pack, library: sound.library, packBase: sound.packBase },
          project: id,
        }).sound?.events;
      } catch {
        return undefined;
      }
    })();
    const clock = wordClockFromTimeline(project.timeline);
    const findings = checkFx(project.plan, project.timeline, compiled, {
      overlayOf: blocks.overlayOf,
      faceAt: faceOnOutput(project.dir, project.timeline),
      matteCovers: matteCoverage(project.dir, project.timeline),
      cameraPeak: blocks.cameraPeak,
      boxOf: blocks.boxOf,
      cameraOf: blocks.cameraOf,
      zone: project.plan.placement === "ad" && zone === "organic" ? "ad" : zone,
      soundEvents,
      wordFrame: (word) => clock.get(word)?.start,
      today: new Date().toISOString().slice(0, 10),
    });
    const stale = project.plan.timelineRevision !== project.revision && !appliedFromBase(project);
    const report = {
      version: 1,
      planHash: project.planHash,
      timelineRevision: project.revision,
      stale,
      errors: findings.filter((finding) => finding.severity === "error").length,
      warnings: findings.filter((finding) => finding.severity === "warn").length + compiled.warnings.length,
      findings,
      compileWarnings: compiled.warnings,
    };
    const file = path.join(project.dir, FX_CHECK_FILE);
    writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`);
    return {
      outputs: [path.relative(process.cwd(), file)],
      metadata: { planHash: report.planHash, stale, errors: report.errors, warnings: report.warnings, findings },
    };
  } catch (error) {
    if (error instanceof CliErrorObject) throw error;
    throw new CliErrorObject({ code: "VALIDATION", message: error instanceof Error ? error.message : String(error) });
  }
});
