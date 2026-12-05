import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CliErrorObject, emitProgress, parseArgs, requireProject, runScript } from "../src/lib/cli/index.js";
import { timecode } from "../src/lib/fx/context.js";
import { densestWindow, previewFx } from "../src/lib/fx/preview.js";
import { timelineFps } from "../src/lib/fx/words.js";
import { planProjectRender } from "../src/lib/render-plan.js";
import { renderWithWatchdog } from "../src/lib/render-run.js";

/**
 * `pnpm fx:excerpt --project <id>`: the densest few seconds of the plan (effect starts and sound events), applied in
 * memory and rendered vertical with sound to `out/qa/<id>/fx-excerpt.mp4`, for the user to listen to. Agents cannot
 * hear: the excerpt is the user's to judge.
 */
runScript(async () => {
  const args = parseArgs([
    { name: "project", required: true, description: "Project with pipeline/fx-plan.json and a timeline journal" },
    { name: "seconds", type: "number", default: 6, description: "Excerpt length, 3–10 s" },
    { name: "start", type: "number", description: "Start second instead of the densest window" },
  ] as const);
  const id = String(args.project);
  requireProject(id);
  const seconds = Number(args.seconds);
  if (!(seconds >= 3 && seconds <= 10))
    throw new CliErrorObject({ code: "INVALID_INPUT", message: "--seconds must be from 3 to 10" });
  let preview: Awaited<ReturnType<typeof previewFx>>;
  try {
    preview = await previewFx(id);
  } catch (error) {
    throw new CliErrorObject({ code: "VALIDATION", message: error instanceof Error ? error.message : String(error) });
  }
  const fps = timelineFps(preview.timeline);
  const job = planProjectRender(id, "vertical", process.cwd(), { timeline: true, previewTimeline: preview.timeline })
    .jobs[0]!;
  const events = [
    ...preview.effects.map((effect) => effect.hero),
    ...(preview.plan.sound?.events ?? []).map((event) => event.startFrame),
    ...preview.cuts.map((cut) => cut.frame),
  ];
  const length = Math.round(seconds * fps);
  const window =
    args.start !== undefined
      ? {
          start: Math.max(0, Math.min(job.durationInFrames - length, Math.round(Number(args.start) * fps))),
          end: 0,
        }
      : densestWindow(events, job.durationInFrames, fps, seconds);
  const start = window.start;
  const end = Math.min(job.durationInFrames, start + length) - 1;
  const qa = path.join("out", "qa", id);
  mkdirSync(qa, { recursive: true });
  const propsFile = path.join(qa, "fx-excerpt.props.json");
  writeFileSync(propsFile, JSON.stringify(job.props));
  const output = path.join(qa, "fx-excerpt.mp4");
  emitProgress(`Rendering ${timecode(start, fps)}–${timecode(end + 1, fps)} with sound`);
  await renderWithWatchdog({
    command: "pnpm",
    args: ["exec", "remotion", "render", job.compositionId, output, "--props", propsFile, `--frames=${start}-${end}`],
    env: process.env,
    stallMs: 5 * 60_000,
    label: "fx-excerpt",
    notify: emitProgress,
  });
  const inside = preview.effects
    .filter((effect) => effect.hero >= start && effect.hero <= end)
    .map((effect) => effect.id);
  return {
    outputs: [output],
    metadata: {
      planHash: preview.project.planHash,
      from: timecode(start, fps),
      to: timecode(end + 1, fps),
      effects: inside,
      ask: `Listen to ${output}: keep it, make it quieter, or remove which effect ids (${inside.join(", ") || "none"})? Agents cannot hear; this is your judgement.`,
    },
  };
});
