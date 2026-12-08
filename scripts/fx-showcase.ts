import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderMedia, selectComposition } from "@remotion/renderer";
import { enableTailwind } from "@remotion/tailwind-v4";
import { CliErrorObject, emitProgress, parseArgs, runScript } from "../src/lib/cli/index.js";
import { transcriptHashOf } from "../src/lib/fx/beats.js";
import { CUT_PRESENTATIONS } from "../src/lib/fx/cut-transitions.js";
import { catalogueReelBlocks } from "../src/lib/fx/grammar.js";
import { previewFx } from "../src/lib/fx/preview.js";
import { FX_PLAN_FILE, readTimelineJournal } from "../src/lib/fx/project-io.js";
import {
  SHOWCASE_OUT,
  SHOWCASE_PROJECT,
  showcaseCutPlan,
  showcasePlan,
  showcasePartner,
  isDrawingHalf,
  showcaseTimeline,
  type ShowcaseBlock,
} from "../src/lib/fx/showcase.js";
import { timelineFps, wordClockFromTimeline } from "../src/lib/fx/words.js";
import { planProjectRender } from "../src/lib/render-plan.js";
import { compileTimelineIR } from "../src/lib/timeline-ir/compiler.js";

const PROJECTS = path.join("public", "projects");
const SHOWCASE_DIR = path.join(PROJECTS, SHOWCASE_PROJECT);
/** Seconds shown before a block starts and after it ends. */
const LEAD = 0.5;
const TAIL = 0.8;

const run = (command: string, args: string[], label: string) => {
  const result = spawnSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  if (result.status !== 0)
    throw new CliErrorObject({
      code: "INTERNAL",
      message: `${label} failed (exit ${result.status}): ${(result.stderr || result.stdout).slice(-800)}`,
    });
  return result.stdout;
};

/**
 * Copies a vertical recut project to `fx-showcase` and mattes its whole clip once (windows of at most 600 frames), so
 * every behind-subject block can be shown anywhere on it and several agents can render at once without re-matting.
 */
function setup(source: string) {
  const from = path.join(PROJECTS, source);
  if (!existsSync(path.join(from, "pipeline", "timeline-edit.json")))
    throw new CliErrorObject({ code: "PROJECT_NOT_FOUND", message: `${source} has no recut timeline to show on` });
  emitProgress(`Copying ${source} to ${SHOWCASE_PROJECT}`);
  cpSync(from, SHOWCASE_DIR, {
    recursive: true,
    // The copy is a plain timeline project: the recut's render contract and review stay with the user's project.
    filter: (file) =>
      !/[/\\]pipeline[/\\](subject|fx-[^/\\]*|subject-track\.json$|workflow-render\.json$|recording-edit\.json$)/.test(
        file,
      ),
  });
  for (const file of [
    path.join(SHOWCASE_DIR, "project.json"),
    ...readdirSync(path.join(SHOWCASE_DIR, "pipeline"))
      .filter((name) => name.endsWith(".json"))
      .map((name) => path.join(SHOWCASE_DIR, "pipeline", name)),
  ])
    writeFileSync(
      file,
      readFileSync(file, "utf8")
        .split(`projects/${source}/`)
        .join(`projects/${SHOWCASE_PROJECT}/`)
        .split(`"${source}"`)
        .join(`"${SHOWCASE_PROJECT}"`),
    );

  // One behind-subject effect per stretch of at most 15 s covers the whole clip: subject:track mattes its windows.
  const { timeline, revision } = readTimelineJournal(SHOWCASE_PROJECT);
  const words = [...wordClockFromTimeline(timeline).values()].sort((a, b) => a.start - b.start);
  const fps = timelineFps(timeline);
  const effects = [];
  let first = 0;
  while (first < words.length) {
    let last = first;
    while (last + 1 < words.length && words[last + 1]!.end - words[first]!.start < 14 * fps) last++;
    effects.push({
      id: `m${effects.length + 1}`,
      block: "behind-pop-word",
      at: { word: words[first]!.id, offsetMs: first === 0 ? -1000 : 0 },
      until: { word: words[last]!.id, padMs: last === words.length - 1 ? 1500 : 0 },
      layer: "behind-subject",
      class: "major",
      reason: "Showcase matte window",
    });
    first = last + 1;
  }
  writeFileSync(
    path.join(SHOWCASE_DIR, FX_PLAN_FILE),
    JSON.stringify({
      version: 1,
      timelineRevision: revision,
      transcriptHash: transcriptHashOf(words),
      intensity: 3,
      subject: "present",
      effects,
    }),
  );
  emitProgress("Tracking the face and matting the whole clip (about 10 minutes)");
  run("pnpm", ["-s", "subject:track", "--project", SHOWCASE_PROJECT, "--windows-from", "fx-plan"], "subject:track");
  return { outputs: [SHOWCASE_DIR], metadata: { source, windows: effects.length } };
}

/**
 * One bundle and one browser for the whole run: bundling first (cache off, Node 26's webpack hash) took about a minute a
 * block. The public folder is linked, not copied.
 */
let session: Promise<{ serveUrl: string; browser: Awaited<ReturnType<typeof openBrowser>> }> | undefined;
const renderSession = () =>
  (session ??= (async () => {
    emitProgress("Bundling once for every block");
    const serveUrl = await bundle({
      entryPoint: path.resolve("src", "index.ts"),
      publicDir: path.resolve("public"),
      outDir: mkdtempSync(path.join(tmpdir(), "fx-showcase-bundle-")),
      symlinkPublicDir: true,
      enableCaching: false,
      webpackOverride: enableTailwind,
    });
    return { serveUrl, browser: await openBrowser("chrome", { logLevel: "error" }) };
  })());

/** Renders `frames` of the previewed timeline to `output` with sound. */
async function renderRange(timeline: ReturnType<typeof showcaseTimeline>, from: number, to: number, output: string) {
  const job = planProjectRender(SHOWCASE_PROJECT, "vertical", process.cwd(), {
    timeline: true,
    previewTimeline: timeline,
  }).jobs[0]!;
  const end = Math.min(job.durationInFrames - 1, to);
  writeFileSync(`${output}.props.json`, JSON.stringify(job.props));
  const { serveUrl, browser } = await renderSession();
  const inputProps = job.props as Record<string, unknown>;
  try {
    const composition = await selectComposition({
      serveUrl,
      id: job.compositionId,
      inputProps,
      puppeteerInstance: browser,
      logLevel: "error",
    });
    await renderMedia({
      serveUrl,
      composition,
      inputProps,
      codec: "h264",
      frameRange: [Math.max(0, from), end],
      outputLocation: path.resolve(output),
      overwrite: true,
      puppeteerInstance: browser,
      logLevel: "error",
    });
  } catch (error) {
    throw new CliErrorObject({
      code: "INTERNAL",
      message: `render of ${path.basename(output)} failed: ${(error instanceof Error ? error.message : String(error)).slice(0, 800)}`,
    });
  }
  return { from: Math.max(0, from), end };
}

/** Three frames of a clip (start of the effect, its middle, its end) side by side, for a quick look. */
function stills(video: string, seconds: number[], output: string) {
  const inputs = seconds.flatMap((second) => ["-ss", second.toFixed(2), "-i", video]);
  run(
    "ffmpeg",
    [
      "-nostdin",
      "-loglevel",
      "error",
      "-y",
      ...inputs,
      "-filter_complex",
      `${seconds.map((_, index) => `[${index}:v]scale=540:-1,trim=end_frame=1[s${index}]`).join(";")};${seconds.map((_, index) => `[s${index}]`).join("")}hstack=${seconds.length}`,
      "-frames:v",
      "1",
      output,
    ],
    "stills",
  );
}

async function showBlock(block: ShowcaseBlock | string, partner?: ShowcaseBlock) {
  const { timeline, revision } = readTimelineJournal(SHOWCASE_PROJECT);
  const fps = timelineFps(timeline);
  const words = [...wordClockFromTimeline(timeline).values()].sort((a, b) => a.start - b.start);
  const context = { words, fps, timelineRevision: revision, transcriptHash: transcriptHashOf(words) };
  const id = typeof block === "string" ? block : block.id;
  let plan;
  if (typeof block === "string") {
    const visual = compileTimelineIR(timeline).tracks.find((track) => track.kind === "visual")!;
    plan = showcaseCutPlan(block, visual.clips[0]!.id, context);
  } else plan = showcasePlan(block, context, partner);
  const preview = await previewFx(SHOWCASE_PROJECT, { plan });
  const excluded = preview.plan.excluded;
  if (excluded.length)
    throw new CliErrorObject({
      code: "VALIDATION",
      message: `${id} cannot be shown: ${excluded.map((item) => item.reason).join("; ")}`,
    });
  const span =
    typeof block === "string"
      ? { start: preview.cuts[0]!.frame - 30, end: preview.cuts[0]!.frame + 30 }
      : { start: preview.effects[0]!.start, end: preview.effects[0]!.end };
  mkdirSync(SHOWCASE_OUT, { recursive: true });
  const video = path.join(SHOWCASE_OUT, `${id}.mp4`);
  const range = await renderRange(
    showcaseTimeline(preview.timeline),
    span.start - Math.round(LEAD * fps),
    span.end + Math.round(TAIL * fps),
    video,
  );
  const local = (frame: number) => (frame - range.from) / fps;
  const sheet = path.join(SHOWCASE_OUT, `${id}.jpg`);
  stills(
    video,
    [local(span.start + 2), local(Math.round((span.start + span.end) / 2)), local(Math.max(span.start, span.end - 2))],
    sheet,
  );
  return { id, video, sheet, seconds: (range.end - range.from + 1) / fps };
}

/** Every clip in order with its id burned in the corner, joined into one reel, plus a contact sheet of the middles. */
function joinAll(clips: { id: string; video: string; sheet: string }[]) {
  const list = path.join(SHOWCASE_OUT, "reel-fx-all.txt");
  // Some ffmpeg builds lack drawtext (no freetype): the reel is then joined without the id labels.
  const canLabel = run("ffmpeg", ["-hide_banner", "-filters"], "ffmpeg filters").includes(" drawtext ");
  const labelled = clips.map((clip) => {
    const out = path.join(SHOWCASE_OUT, "labelled", `${clip.id}.mp4`);
    mkdirSync(path.dirname(out), { recursive: true });
    // Every clip gets one stereo track (silence where the block has no sound), so the copy-join keeps sync.
    const hasAudio = run(
      "ffprobe",
      ["-v", "error", "-select_streams", "a", "-show_entries", "stream=codec_type", "-of", "csv=p=0", clip.video],
      `probe ${clip.id}`,
    ).includes("audio");
    const label = `drawtext=fontfile=/System/Library/Fonts/SFNSMono.ttf:text='${clip.id}':x=36:y=h-96:fontsize=40:fontcolor=white:box=1:boxcolor=black@0.55:boxborderw=14,`;
    run(
      "ffmpeg",
      [
        "-nostdin",
        "-loglevel",
        "error",
        "-y",
        "-i",
        clip.video,
        ...(hasAudio ? [] : ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"]),
        "-vf",
        `${canLabel ? label : ""}fps=30,format=yuv420p`,
        ...(hasAudio ? [] : ["-map", "0:v", "-map", "1:a", "-shortest"]),
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "20",
        "-c:a",
        "aac",
        "-ar",
        "48000",
        "-ac",
        "2",
        out,
      ],
      `label ${clip.id}`,
    );
    return out;
  });
  writeFileSync(list, labelled.map((file) => `file '${path.resolve(file)}'`).join("\n"));
  const reel = path.join(SHOWCASE_OUT, "reel-fx-all.mp4");
  run(
    "ffmpeg",
    ["-nostdin", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", reel],
    "join",
  );
  const sheet = path.join(SHOWCASE_OUT, "reel-fx-sheet.jpg");
  const columns = 6;
  run(
    "ffmpeg",
    [
      "-nostdin",
      "-loglevel",
      "error",
      "-y",
      ...clips.flatMap((clip) => ["-i", clip.sheet]),
      "-filter_complex",
      clips.length === 1
        ? "[0:v]crop=iw/3:ih:iw/3:0,scale=270:-1"
        : `${clips.map((_, index) => `[${index}:v]crop=iw/3:ih:iw/3:0,scale=270:-1[t${index}]`).join(";")};${clips.map((_, index) => `[t${index}]`).join("")}xstack=inputs=${clips.length}:layout=${clips.map((_, index) => `${(index % columns) * 270}_${Math.floor(index / columns) * 480}`).join("|")}:fill=black`,
      "-frames:v",
      "1",
      sheet,
    ],
    "sheet",
  );
  return { reel, sheet };
}

/**
 * `pnpm fx:showcase`: shows Reel FX blocks on stock footage with no approvals and no captions or voice (only the
 * block's own sound). `--setup --source <recut>` makes the `fx-showcase` project once (copy and whole-clip matte);
 * `--block <id>` renders `out/showcase/<id>.mp4` and three frames in `<id>.jpg`, with the block's `overlay.showcase`
 * props (English text) at its showcase second; a cut presentation id puts it on the clip's first cut; `--all` renders
 * every Reel FX block and cut presentation and joins them into `reel-fx-all.mp4` with `reel-fx-sheet.jpg`.
 */
runScript(async () => {
  const args = parseArgs([
    { name: "setup", type: "boolean", description: "Make the fx-showcase project from --source (copy and matte)" },
    { name: "source", default: "reeldemo-recut", description: "Vertical recut project the showcase copies" },
    { name: "block", description: "Reel FX block id, or a cut presentation (whip-pan, zoom-through, light-burn)" },
    { name: "all", type: "boolean", description: "Every Reel FX block and cut presentation, joined into one reel" },
    { name: "family", description: "With --all: only this family" },
    {
      name: "reuse",
      type: "boolean",
      description:
        "With --all: keep a block's clip already in out/showcase, when it is newer than docs/library/catalogue.json, instead of rendering it again",
    },
  ] as const);
  if (args.setup) return setup(String(args.source));
  if (!existsSync(path.join(SHOWCASE_DIR, "pipeline", "subject-track.json")))
    throw new CliErrorObject({
      code: "VALIDATION",
      message: `No ${SHOWCASE_PROJECT} project yet; run pnpm fx:showcase --setup --source <vertical recut>`,
    });
  const blocks = catalogueReelBlocks() as ShowcaseBlock[];
  const cuts = Object.keys(CUT_PRESENTATIONS);
  if (args.block) {
    const id = String(args.block);
    const block = blocks.find((item) => item.id === id);
    if (!block && !cuts.includes(id))
      throw new CliErrorObject({
        code: "INVALID_INPUT",
        message: `${id} is neither a Reel FX block in docs/library/catalogue.json nor a cut presentation (run pnpm library:catalogue after adding a block)`,
      });
    const shown = await showBlock(block ?? id, block ? showcasePartner(block, blocks) : undefined).finally(async () => {
      if (session) await (await session).browser.close({ silent: true });
    });
    return { outputs: [shown.video, shown.sheet], metadata: { seconds: shown.seconds } };
  }
  if (args.all) {
    // A drawing half shows inside its camera half's clip.
    const chosen = blocks.filter(
      (block) => (!args.family || block.overlay.family === args.family) && !isDrawingHalf(block, blocks),
    );
    const order = [
      ...chosen.sort((a, b) => (a.overlay.family ?? "").localeCompare(b.overlay.family ?? "")),
      ...(args.family ? [] : cuts),
    ];
    // A clip older than the catalogue may show a block as it was before its last change.
    const libraryAt = statSync(path.join("docs", "library", "catalogue.json")).mtimeMs;
    const freshClip = (file: string) => existsSync(file) && statSync(file).mtimeMs > libraryAt;
    const clips = [];
    const failed: { id: string; message: string }[] = [];
    for (const block of order) {
      const id = typeof block === "string" ? block : block.id;
      emitProgress(`Showing ${id} (${clips.length + failed.length + 1}/${order.length})`);
      const kept = { id, video: path.join(SHOWCASE_OUT, `${id}.mp4`), sheet: path.join(SHOWCASE_OUT, `${id}.jpg`) };
      if (args.reuse && freshClip(kept.video) && existsSync(kept.sheet)) {
        clips.push({ ...kept, seconds: 0 });
        continue;
      }
      try {
        clips.push(await showBlock(block, typeof block === "string" ? undefined : showcasePartner(block, blocks)));
      } catch (error) {
        failed.push({ id, message: error instanceof Error ? error.message : String(error) });
        emitProgress(`${id} failed: ${failed[failed.length - 1]!.message.slice(0, 300)}`);
      }
    }
    if (!clips.length)
      throw new CliErrorObject({ code: "VALIDATION", message: "Nothing could be shown", details: { failed } });
    if (session) await (await session).browser.close({ silent: true });
    const joined = joinAll(clips);
    return {
      outputs: [joined.reel, joined.sheet],
      metadata: {
        shown: clips.map((clip) => clip.id),
        failed,
        seconds: clips.reduce((sum, clip) => sum + clip.seconds, 0),
      },
    };
  }
  throw new CliErrorObject({ code: "INVALID_INPUT", message: "Give --setup, --block <id> or --all" });
});
