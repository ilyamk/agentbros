import path from "node:path";
import { CliErrorObject, ensureFfmpeg, parseArgs, requireProject, runScript } from "../src/lib/cli/index.js";
import { timecode } from "../src/lib/fx/context.js";
import { previewFx } from "../src/lib/fx/preview.js";
import { renderProjectSheet, type StillRequest } from "../src/lib/fx/stills.js";
import { timelineFps } from "../src/lib/fx/words.js";

/**
 * `pnpm fx:stills --project <id>`: the plan applied in memory (never written) and rendered at the first frame, the
 * middle of every effect, the hit frame of every major, the frame after every cut transition and the last frame, as
 * `out/qa/<id>/fx-stills.jpg`. The reel-editor checks it before the approval gate; the user sees it at the gate.
 */
runScript(async () => {
  const args = parseArgs([
    { name: "project", required: true, description: "Project with pipeline/fx-plan.json and a timeline journal" },
  ] as const);
  const id = String(args.project);
  requireProject(id);
  ensureFfmpeg();
  let preview: Awaited<ReturnType<typeof previewFx>>;
  try {
    preview = await previewFx(id, { sound: false });
  } catch (error) {
    throw new CliErrorObject({ code: "VALIDATION", message: error instanceof Error ? error.message : String(error) });
  }
  const fps = timelineFps(preview.timeline);
  const requests: StillRequest[] = [{ frame: 0, label: `FIRST ${timecode(0, fps)}` }];
  for (const effect of preview.effects) {
    const middle = Math.floor((effect.start + effect.end) / 2);
    requests.push({ frame: middle, label: `${effect.id} MID ${timecode(middle, fps)}`, caption: effect.block });
    if (effect.class === "major" && effect.hero !== middle)
      requests.push({
        frame: effect.hero,
        label: `${effect.id} HIT ${timecode(effect.hero, fps)}`,
        caption: effect.block,
      });
  }
  for (const cut of preview.cuts)
    requests.push({ frame: cut.frame, label: `CUT ${cut.clipId} ${timecode(cut.frame, fps)}`, caption: cut.block });
  // The renderer clamps to the composition's last frame, so a very large frame is the last one.
  requests.push({ frame: Number.MAX_SAFE_INTEGER, label: "LAST" });
  const qa = path.join("out", "qa", id);
  const result = await renderProjectSheet(
    id,
    requests,
    path.join(qa, "fx-stills"),
    path.join(qa, "fx-stills.jpg"),
    `${id} FX PLAN ${preview.project.planHash.slice(0, 12)}`,
    { previewTimeline: preview.timeline },
  );
  return {
    outputs: [result.sheet],
    metadata: {
      planHash: preview.project.planHash,
      tiles: requests.length,
      effects: preview.effects.length,
      excluded: preview.plan.excluded,
      warnings: preview.plan.warnings,
    },
  };
});
