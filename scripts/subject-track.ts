/**
 * `pnpm subject:track --project <recut>`: the speaker's face on every frame of the picture a recut plays (its 30 fps
 * master), smoothed without lag, in `pipeline/subject-track.json`; with `--windows-from` also person mattes of the
 * source windows behind-subject effects need, one `matte` run per window of at most 600 frames.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { CliErrorObject, emitProgress, parseArgs, requireFile, requireProject, runScript } from "../src/lib/cli";
import { NativeUnavailable } from "../src/lib/apple/runtime";
import { readAssetRegistry } from "../src/lib/assets/registry";
import { DEFAULT_TEMPORAL } from "../src/lib/matte/temporal";
import { detectFaces, type DetectorEngine } from "../src/lib/multicam/detect";
import { probe, sha256File } from "../src/lib/multicam/media";
import { shotRanges } from "../src/lib/multicam/reframe";
import {
  behindSourceSpans,
  interpolateSamples,
  matteWindows,
  primarySubject,
  smoothFace,
  type FrameSpan,
} from "../src/lib/subject/track";
import { compileTimelineIR } from "../src/lib/timeline-ir/compiler";
import { add, fraction, mul } from "../src/lib/timeline-ir/rational";
import { parseTimelineEditDocument } from "../src/lib/timeline-ir/store";
import { MatteReceiptSchema } from "../src/types/matte";
import { SubjectTrackSchema, type SubjectMatteWindow, type SubjectTrack } from "../src/types/subject-track";
import type { Rational } from "../src/types/timeline";

const MAX_MATTE_FRAMES = 600;
const FPS = 30;

const SPECS = [
  { name: "project", required: true, description: "Recut project (pipeline/timeline-edit.json from recording-edit)" },
  {
    name: "engine",
    choices: ["auto", "vision", "yunet"],
    default: "auto",
    description:
      "Face detector: Apple Vision (macOS), OpenCV YuNet (every OS), or auto (Vision when it runs, else YuNet)",
  },
  { name: "sample-fps", type: "number", default: 10, description: "Detector samples per second (at most 30)" },
  { name: "tau", type: "number", default: 0.18, description: "Zero-phase smoothing time constant, seconds" },
  {
    name: "shots",
    description:
      "Shots of the picture asset ({shots:[{startFrame,endFrame}]}, end-exclusive 30 fps master frames): smoothing restarts at each",
  },
  {
    name: "windows-from",
    choices: ["fx-plan", "timeline"],
    description:
      "Also matte the source windows of behind-subject effects: from the timeline's overlays, or from pipeline/fx-plan.json effects",
  },
  {
    name: "dry-run",
    type: "boolean",
    default: false,
    description: "Resolve the picture and the matte windows, write nothing",
  },
  {
    name: "force",
    type: "boolean",
    default: false,
    description: "Detect again and re-matte windows that already have a receipt",
  },
] as const;

const readJson = (file: string): unknown => {
  requireFile(file);
  return JSON.parse(readFileSync(file, "utf8")) as unknown;
};
const sha256Text = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");

/**
 * Loose read of the fields of a `pipeline/fx-plan.json` behind-subject effect this command needs (the plan's own schema
 * is FxPlanSchema); other effects are not parsed, so their shape cannot fail this command.
 */
const BehindEffectSchema = z
  .object({
    id: z.string(),
    layer: z.literal("behind-subject"),
    at: z.object({ word: z.string(), offsetMs: z.number().optional() }).passthrough(),
    until: z.object({ word: z.string(), padMs: z.number().optional() }).passthrough().optional(),
    durationMs: z.number().positive().optional(),
  })
  .passthrough();
const FxPlanEffectsSchema = z.object({ effects: z.array(z.unknown()) }).passthrough();

type Snapshot = ReturnType<typeof compileTimelineIR>;

/** Output spans of the plan's behind-subject effects, from the words' places in the compiled timeline. */
function fxPlanOverlays(raw: unknown, snapshot: Snapshot) {
  const effects = FxPlanEffectsSchema.parse(raw)
    .effects.filter((effect) => (effect as { layer?: unknown } | null)?.layer === "behind-subject")
    .map((effect) => BehindEffectSchema.parse(effect));
  const words = new Map<string, { start: Rational; end: Rational }>();
  for (const track of snapshot.tracks)
    for (const clip of track.clips) for (const word of clip.captions) words.set(word.id, word);
  const ms = (value: number) =>
    mul(fraction(Math.round(value)), fraction(snapshot.timebase.num, snapshot.timebase.den * 1000));
  const overlays: { id: string; start: Rational; end: Rational; layer: string }[] = [];
  const orphans: string[] = [];
  for (const effect of effects) {
    const at = words.get(effect.at.word);
    const until = effect.until ? words.get(effect.until.word) : at;
    if (!at || !until) {
      orphans.push(effect.id);
      continue;
    }
    const start = add(at.start, ms(effect.at.offsetMs ?? 0));
    const end = effect.until
      ? add(until.end, ms(effect.until.padMs ?? 0))
      : effect.durationMs
        ? add(start, ms(effect.durationMs))
        : at.end;
    overlays.push({ id: effect.id, start, end, layer: "behind-subject" });
  }
  return { overlays, orphans };
}

function chooseEngine(requested: string): DetectorEngine[] {
  if (requested === "vision") return ["vision"];
  if (requested === "yunet") return ["opencv"];
  return process.platform === "darwin" ? ["vision", "opencv"] : ["opencv"];
}

void runScript(async () => {
  const args = parseArgs(SPECS);
  const projectId = args.project!;
  requireProject(projectId);
  if (!(args["sample-fps"]! > 0 && args["sample-fps"]! <= 30))
    throw new CliErrorObject({ code: "INVALID_INPUT", message: "--sample-fps must be in (0, 30]" });
  if (!(args.tau! >= 0 && args.tau! <= 2))
    throw new CliErrorObject({ code: "INVALID_INPUT", message: "--tau must be between 0 and 2 seconds" });
  const projectDir = path.join("public", "projects", projectId);
  const pipeline = path.join(projectDir, "pipeline");
  const timelineFile = path.join(pipeline, "timeline-edit.json");
  const snapshot = compileTimelineIR(parseTimelineEditDocument(readJson(timelineFile)).timeline);

  // The picture the recut clips play: one normalised (or already 30 fps) asset on the visual tracks.
  const pictureIds = new Set(
    snapshot.tracks
      .filter((track) => track.kind === "visual")
      .flatMap((track) => track.clips)
      .filter((clip) => typeof clip.payload?.sourceHash === "string" && typeof clip.payload?.editHash === "string")
      .map((clip) => clip.assetId),
  );
  if (pictureIds.size !== 1)
    throw new CliErrorObject({
      code: "INVALID_INPUT",
      message: pictureIds.size
        ? `The recut's picture clips play ${pictureIds.size} assets; subject:track tracks one`
        : "No recut picture clips on a visual track: run recording-edit first",
    });
  const assetId = [...pictureIds][0]!;
  const asset = readAssetRegistry(projectId).assets.find((row) => row.id === assetId);
  if (!asset || asset.kind !== "video")
    throw new CliErrorObject({ code: "INVALID_INPUT", message: `Picture asset ${assetId} is not a registered video` });
  const pictureFile = path.join("public", asset.files.original);
  requireFile(pictureFile);
  const media = probe(pictureFile);
  if (!media.video || media.video.fps.num !== FPS * media.video.fps.den)
    throw new CliErrorObject({
      code: "VALIDATION",
      message: `${asset.files.original} is not a 30 fps picture; matte and face frames would not be clip source frames`,
    });
  const frameCount = media.video.frameCount ?? Math.round(media.durationSec * FPS);
  const shots: FrameSpan[] = args.shots ? shotRanges(readJson(args.shots), FPS) : [];

  // Windows behind-subject effects need, in master frames.
  let spans: FrameSpan[] = [];
  const notes: string[] = [];
  if (args["windows-from"] === "timeline") spans = behindSourceSpans(snapshot, undefined, { assetId });
  else if (args["windows-from"] === "fx-plan") {
    const { overlays, orphans } = fxPlanOverlays(readJson(path.join(pipeline, "fx-plan.json")), snapshot);
    if (orphans.length) notes.push(`Effects whose words are not in the timeline, not matted: ${orphans.join(", ")}`);
    spans = behindSourceSpans(snapshot, overlays, { assetId });
  }
  const windows = matteWindows(spans, { pad: 15, mergeGap: 30, max: MAX_MATTE_FRAMES, frameCount });
  const windowDir = (window: FrameSpan) =>
    path.join(pipeline, "subject", "matte", `w${window.startFrame}-${window.endFrame}`);
  const output = path.join(pipeline, "subject-track.json");
  const matteFrames = windows.reduce((sum, window) => sum + window.endFrame - window.startFrame, 0);

  if (args["dry-run"])
    return {
      outputs: [],
      metadata: {
        dryRun: true,
        assetId,
        picture: asset.files.original,
        frameCount,
        windows,
        matteFrames,
        wouldWrite: [output, ...windows.map(windowDir)],
        notes,
        apiCalls: 0,
      },
    };

  const assetSha256 = sha256File(pictureFile);
  if (`sha256:${assetSha256}` !== assetId || assetSha256 !== asset.hash)
    throw new CliErrorObject({ code: "VALIDATION", message: `${asset.files.original} does not match ${assetId}` });

  // Faces: reuse a track of the same picture and settings, else detect.
  const previous = existsSync(output) ? SubjectTrackSchema.safeParse(readJson(output)) : null;
  const sampleFps = args["sample-fps"]!;
  const reusable =
    !args.force &&
    previous?.success &&
    previous.data.assetSha256 === assetSha256 &&
    previous.data.sampleFps === sampleFps &&
    previous.data.tauSec === args.tau &&
    JSON.stringify(previous.data.shots) === JSON.stringify(shots) &&
    (args.engine === "auto" || previous.data.engine === (args.engine === "yunet" ? "yunet" : "vision"))
      ? previous.data
      : null;
  let face: SubjectTrack["face"];
  let engine: SubjectTrack["engine"];
  let width: number, height: number;
  if (reusable) {
    ({ face, engine, width, height } = reusable);
    notes.push("Faces reused from the existing subject-track.json (same picture and settings).");
  } else {
    let detected: Awaited<ReturnType<typeof detectFaces>> | null = null;
    const candidates = chooseEngine(args.engine!);
    for (const candidate of candidates) {
      try {
        detected = await detectFaces(pictureFile, { engine: candidate, sampleFps });
        break;
      } catch (error) {
        // Only a missing or unprepared Vision worker falls back; a source or integrity failure stops the run.
        if (candidate === candidates.at(-1) || !(error instanceof NativeUnavailable)) throw error;
        notes.push(`Apple Vision unavailable (${error.message}); used YuNet instead.`);
      }
    }
    const { detections } = detected!;
    if (Math.abs(detections.fps - FPS) > 0.01)
      throw new CliErrorObject({ code: "VALIDATION", message: `Detector read ${detections.fps} fps, expected 30` });
    engine = detected!.engine === "vision" ? "vision" : "yunet";
    ({ width, height } = detections);
    const dense = interpolateSamples(primarySubject(detections.samples, shots), detections.frameCount, FPS);
    face = { startFrame: 0, ...smoothFace(dense, shots, args.tau!, FPS) };
  }
  const withFace = face.conf.filter((value) => value >= 0.5).length;

  // Mattes, one run per window; a window that already has a receipt for this picture and range is kept.
  const mattes: SubjectMatteWindow[] = [];
  const outputs = [output];
  if (windows.length) {
    const { runMatte } = await import("../src/lib/matte");
    for (const window of windows) {
      const dir = windowDir(window);
      const receiptFile = path.join(dir, "matte.json");
      const frames = window.endFrame - window.startFrame;
      const existing = existsSync(receiptFile) ? MatteReceiptSchema.safeParse(readJson(receiptFile)) : null;
      const kept =
        !args.force &&
        existing?.success &&
        existing.data.input.sha256 === assetSha256 &&
        existing.data.input.startFrame === window.startFrame &&
        existing.data.input.frames === frames
          ? existing.data
          : null;
      let receipt = kept;
      if (!receipt) {
        emitProgress(`Matting source frames ${window.startFrame}..${window.endFrame}`);
        receipt = (
          await runMatte({
            input: pictureFile,
            out: dir,
            kind: "person",
            engine: "auto",
            quality: "accurate",
            startFrame: window.startFrame,
            endFrame: window.endFrame,
            maxFrames: MAX_MATTE_FRAMES,
            temporal: "ema",
            strength: DEFAULT_TEMPORAL.strength,
            refine: false,
            prores: false,
            force: args.force!,
          })
        ).receipt;
      }
      const flicker = receipt.temporal.flickerAfter ?? receipt.temporal.flickerBefore;
      mattes.push({
        startFrame: window.startFrame,
        endFrame: window.endFrame,
        pattern: `projects/${projectId}/pipeline/subject/matte/w${window.startFrame}-${window.endFrame}/alpha/frame-%05d.png`,
        receiptSha256: sha256Text(receiptFile),
        flickerStableEdge: flicker ? flicker.stableEdge : null,
      });
      outputs.push(receiptFile);
    }
  }

  const track = SubjectTrackSchema.parse({
    version: 1,
    projectId,
    assetId,
    assetSha256,
    fps: FPS,
    width,
    height,
    frameCount: face.cx.length,
    engine,
    sampleFps,
    tauSec: args.tau,
    face,
    shots,
    mattes,
  });
  writeFileSync(output, `${JSON.stringify(track)}\n`);
  return {
    outputs,
    metadata: {
      assetId,
      engine,
      frameCount: track.frameCount,
      faceFrames: withFace,
      faceCoverage: track.frameCount ? Number((withFace / track.frameCount).toFixed(3)) : 0,
      windows: mattes.map(({ startFrame, endFrame, flickerStableEdge }) => ({
        startFrame,
        endFrame,
        flickerStableEdge,
      })),
      matteFrames,
      notes,
      apiCalls: 0,
    },
  };
});
