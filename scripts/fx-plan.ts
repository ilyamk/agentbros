import { writeFileSync } from "node:fs";
import path from "node:path";
import { CliErrorObject, parseArgs, requireProject, runScript } from "../src/lib/cli/index.js";
import { markBeats, sentencesOf, transcriptHashOf } from "../src/lib/fx/beats.js";
import { fxContextMarkdown, timecode, type ContextCut, type SentenceRoom } from "../src/lib/fx/context.js";
import { FX_OUTPUT } from "../src/lib/fx/compile.js";
import { anchorResolver, FX_PLAN_FILE, readTimelineJournal, subjectSummary } from "../src/lib/fx/project-io.js";
import { renderProjectSheet } from "../src/lib/fx/stills.js";
import { timelineFps, wordClockFromTimeline } from "../src/lib/fx/words.js";
import { compileTimelineIR } from "../src/lib/timeline-ir/compiler.js";
import { numeric } from "../src/lib/timeline-ir/rational.js";

export const FX_CONTEXT_FILE = "pipeline/fx-context.md";
export const FX_BEATS_FILE = "pipeline/fx-beats.json";

/**
 * `pnpm fx:plan --project <id>`: the context a reel-editor plans from. Writes `pipeline/fx-context.md` (word ids by
 * sentence, auto-beats, the subject and the cuts), `pipeline/fx-beats.json` and the contact sheet
 * `out/qa/<id>/fx-timeline.jpg` (one frame per sentence), then hands the plan to the reel-editor agent. It never
 * writes `fx-plan.json`.
 */
runScript(async () => {
  const args = parseArgs([
    { name: "project", required: true, description: "Project with a timeline journal and caption words" },
    { name: "intensity", type: "number", default: 3, description: "1 lecture … 3 expert talking head … 5 hype reel" },
    { name: "platform", default: "reels", choices: ["reels", "tiktok", "shorts"], description: "Target platform" },
    { name: "placement", default: "organic", choices: ["organic", "ad"], description: "Organic post or paid ad" },
    { name: "no-sheet", type: "boolean", description: "Skip rendering the fx-timeline contact sheet" },
  ] as const);
  const id = String(args.project);
  requireProject(id);
  const intensity = Number(args.intensity);
  if (!Number.isInteger(intensity) || intensity < 1 || intensity > 5)
    throw new CliErrorObject({ code: "INVALID_INPUT", message: "--intensity must be an integer from 1 to 5" });

  let journal: ReturnType<typeof readTimelineJournal>;
  try {
    journal = readTimelineJournal(id);
  } catch (error) {
    throw new CliErrorObject({ code: "VALIDATION", message: error instanceof Error ? error.message : String(error) });
  }
  const { dir, revision, timeline } = journal;
  const fps = timelineFps(timeline);
  const words = [...wordClockFromTimeline(timeline).values()].sort((a, b) => a.start - b.start);
  if (!words.length)
    throw new CliErrorObject({
      code: "VALIDATION",
      message: `${id} has no caption words on its timeline; place captions first (captions:place or footage:next)`,
    });
  const snapshot = compileTimelineIR(timeline);
  const visual = snapshot.tracks.filter((track) => track.kind === "visual");
  const durationFrames = Math.max(
    words[words.length - 1]!.end,
    ...visual.flatMap((track) => track.clips.map((clip) => Math.round(numeric(clip.end)))),
  );

  const sentences = sentencesOf(words, fps);
  const beats = markBeats(words, fps);
  const transcriptHash = transcriptHashOf(words);
  const cuts: ContextCut[] = visual.flatMap((track) =>
    track.clips.slice(0, -1).flatMap((clip, index) => {
      const next = track.clips[index + 1]!;
      if (numeric(next.start) !== numeric(clip.end)) return [];
      return [{ afterClip: clip.id, frame: Math.round(numeric(clip.end)), sameAsset: next.assetId === clip.assetId }];
    }),
  );
  const subject = subjectSummary(dir, timeline, durationFrames);
  const resolve = anchorResolver(dir, timeline);
  const rooms: SentenceRoom[] = sentences.map((sentence) => {
    if (!subject) return { aboveHead: null, faceX: null };
    const window = { startFrame: sentence[0]!.start, endFrame: Math.max(sentence[0]!.start + 1, sentence.at(-1)!.end) };
    const top = resolve({ kind: "head-top" }, window);
    const face = resolve({ kind: "face" }, window);
    return {
      aboveHead: top ? Math.max(0, top.y / FX_OUTPUT.height) : null,
      faceX: face ? face.x / FX_OUTPUT.width : null,
    };
  });

  const contextFile = path.join(dir, FX_CONTEXT_FILE);
  writeFileSync(
    contextFile,
    fxContextMarkdown({
      project: id,
      revision,
      fps,
      durationFrames,
      transcriptHash,
      intensity,
      platform: String(args.platform),
      placement: String(args.placement),
      sentences,
      beats,
      cuts,
      subject,
      rooms,
    }),
  );
  const beatsFile = path.join(dir, FX_BEATS_FILE);
  writeFileSync(
    beatsFile,
    `${JSON.stringify(
      {
        version: 1,
        timelineRevision: revision,
        transcriptHash,
        beats: beats.map(({ startFrame: _s, text: _t, ...beat }) => beat),
      },
      null,
      2,
    )}\n`,
  );

  const outputs = [path.relative(process.cwd(), contextFile), path.relative(process.cwd(), beatsFile)];
  let sheet: string | undefined;
  if (!args["no-sheet"]) {
    const qa = path.join("out", "qa", id);
    const result = await renderProjectSheet(
      id,
      sentences.map((sentence, index) => ({
        frame: sentence[0]!.start + 3,
        label: `S${index + 1} ${timecode(sentence[0]!.start, fps)} ${sentence[0]!.id}`,
        caption: sentence
          .slice(0, 6)
          .map((word) => word.text)
          .join(" "),
      })),
      path.join(qa, "fx-timeline"),
      path.join(qa, "fx-timeline.jpg"),
      `${id} FX TIMELINE: ONE FRAME PER SENTENCE`,
    );
    sheet = result.sheet;
    outputs.push(sheet);
  }

  const planFile = path.join(dir, FX_PLAN_FILE);
  return {
    outputs,
    metadata: {
      revision,
      transcriptHash,
      words: words.length,
      sentences: sentences.length,
      beats: beats.length,
      cuts: cuts.length,
      subject: subject ? { faceShare: Number(subject.faceShare.toFixed(3)) } : null,
      next: {
        action: "agent-task",
        agent: "reel-editor",
        task: [
          `Read ${path.relative(process.cwd(), contextFile)}${sheet ? ` and look at ${sheet}` : ""}.`,
          `Write ${path.relative(process.cwd(), planFile)} and pipeline/fx-plan.md by the reel-editing skill at intensity ${intensity}, starting from the plan header in the context file.`,
          `Then pnpm fx:check --project ${id} (at most 3 rounds) and pnpm fx:stills --project ${id}; stop with the plan hash for the user's approval.`,
        ].join("\n"),
        show: outputs,
      },
    },
  };
});
