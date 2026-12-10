/**
 * Beat check of an episode (RFC 0006 §8.2): a frame every --every seconds laid against the beat sheet, as one contact
 * sheet and beats-check.json (each beat's frames, status unreviewed). --verdicts merges a reviewer's present, partial
 * or missing per beat; a missing turn or cliffhanger fails with VALIDATION. Logic: src/lib/series/beats.ts.
 */
import { CliErrorObject, emitProgress, ensureFfmpeg, ensureFfprobe, parseArgs, runScript } from "../src/lib/cli";
import { runBeatsCheck } from "../src/lib/series/beats";

const SPECS = [
  { name: "project", required: true, description: "Project ID; output goes to its pipeline/beats-check/<name>/" },
  { name: "video", required: true, description: "The episode video to check" },
  {
    name: "beats",
    required: true,
    description:
      "JSON: {beats:[{id, description, kind?, expectedStartSec, expectedEndSec}]} or a bare array; kind is hook, bridge, escalation, turn, cliffhanger or beat",
  },
  { name: "every", type: "number", default: 1.5, description: "Seconds between sampled frames (RFC 0006: 1 to 1.5)" },
  {
    name: "verdicts",
    description:
      'JSON: {reviewer?, verdicts:[{beatId, status: "present"|"partial"|"missing", note?, frames?}]}, the reviewer\'s judgement after looking at the sheet',
  },
  { name: "name", description: "Output folder name (default: the video's file name)" },
] as const;

void runScript(async () => {
  const args = parseArgs(SPECS);
  ensureFfmpeg();
  ensureFfprobe();
  emitProgress(`Sampling ${args.video} every ${args.every}s against ${args.beats}`);
  const { report, outputs } = runBeatsCheck({
    projectId: args.project!,
    video: args.video!,
    beats: args.beats!,
    everySec: args.every,
    ...(args.verdicts ? { verdicts: args.verdicts } : {}),
    ...(args.name ? { name: args.name } : {}),
  });
  const metadata = {
    summary: report.summary,
    failures: report.failures,
    warnings: report.warnings,
    frames: report.frames.length,
    beats: report.beats.map(({ id, kind, status, frames }) => ({
      id,
      kind,
      status,
      frames: frames.map((f) => f.frame),
    })),
    video: report.video,
  };
  if (report.failures.length)
    throw new CliErrorObject({
      code: "VALIDATION",
      message: `Missing ${report.failures.map((failure) => `${failure.kind} beat ${failure.beatId}`).join(", ")}: regenerate or insert it before delivery.`,
      details: { outputs, ...metadata },
    });
  return { outputs, metadata };
});
