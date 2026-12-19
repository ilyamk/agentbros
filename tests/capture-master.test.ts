import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { masterEncodeArgs, masterRecord, mp4EncodeArgs, MASTER_FILE } from "../src/lib/capture-app/encode";
import { packageChapters } from "../src/lib/walkthrough/package-run";
import { walkthroughPaths } from "../src/lib/walkthrough/project";
import { mergeSegmentCaptures } from "../src/lib/walkthrough/segments";
import { compileChapter, type Take } from "../src/lib/walkthrough/time";
import { captureMasterFor, segmentSource, walkthroughSchema, walkthroughSourceSchema } from "../src/types/walkthrough";

const fixtures = path.resolve("tests/fixtures/walkthrough");
const base = JSON.parse(readFileSync(path.join(fixtures, "walkthrough.json"), "utf8"));
const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;

const flag = (args: string[], name: string) => args[args.indexOf(name) + 1];

test("the master is ProRes 4444 from the same frames, at the same rate and padding as the mp4", () => {
  const frames = "/frames/f%05d.png";
  const master = masterEncodeArgs("prores4444", 60, frames, "/out/capture.master.mov");
  const mp4 = mp4EncodeArgs(60, frames, "/out/capture.mp4");
  assert.equal(flag(master, "-c:v"), "prores_ks");
  assert.equal(flag(master, "-profile:v"), "4");
  assert.equal(flag(master, "-pix_fmt"), "yuv444p10le");
  assert.equal(flag(masterEncodeArgs("prores4444", 60, frames, "m.mov", { alpha: true }), "-pix_fmt"), "yuva444p10le");
  for (const name of ["-framerate", "-i", "-vf"]) assert.equal(flag(master, name), flag(mp4, name));
  assert.equal(flag(master, "-framerate"), "60");
  assert.equal(master.at(-1), "/out/capture.master.mov");
  // The working mp4 is unchanged.
  assert.equal(flag(mp4, "-c:v"), "libx264");
  assert.equal(flag(mp4, "-pix_fmt"), "yuv420p");
  assert.equal(flag(mp4, "-crf"), "16");
  assert.throws(() => masterEncodeArgs("ffv1" as never, 30, frames, "x.mov"), /unknown capture master/);
});

test("source.master: prores4444 or none, unset follows the profile", () => {
  const source = (master?: unknown) =>
    walkthroughSourceSchema.safeParse({ ...base.source, ...(master === undefined ? {} : { master }) });
  assert.ok(source("prores4444").success);
  assert.ok(source("none").success);
  assert.equal(source("ffv1").success, false);
  const unset = walkthroughSchema.parse(base);
  assert.equal(unset.source.master, undefined);
  assert.equal(captureMasterFor(unset.source, "master-4k60"), "prores4444");
  assert.equal(captureMasterFor(unset.source, "standard"), undefined);
  assert.equal(captureMasterFor(unset.source, "master-4k"), undefined);
  assert.equal(captureMasterFor({ master: "none" }, "master-4k60"), undefined);
  assert.equal(captureMasterFor({ master: "prores4444" }, "draft"), "prores4444");
});

test("a segment keeps the project's master, also in another app, unless it sets its own", () => {
  const project = walkthroughSourceSchema.parse({ ...base.source, master: "none" });
  assert.equal(segmentSource(project, { viewport: [800, 600] }).master, "none");
  assert.equal(segmentSource(project, { adapter: "replica", app: "finder" }).master, "none");
  assert.equal(
    segmentSource(project, { adapter: "replica", app: "finder", master: "prores4444" }).master,
    "prores4444",
  );
  const unset = walkthroughSourceSchema.parse(base.source);
  assert.equal(segmentSource(unset, { adapter: "replica", app: "finder" }).master, undefined);
});

test("merged segment captures list each segment's master beside its mp4", () => {
  const manifest = { url: "x", fps: 60, frames: 10, width: 100, height: 100, scale: 1, events: [] };
  const merged = mergeSegmentCaptures([
    { id: "a", from: 0, to: 10, file: "p/a/capture.mp4", master: "p/a/capture.master.mov", manifest },
    { id: "b", from: 10, to: 20, file: "p/b/capture.mp4", manifest },
  ]);
  assert.equal(merged.segments[0]!.master, "p/a/capture.master.mov");
  assert.equal(merged.segments[0]!.file, "p/a/capture.mp4");
  assert.equal("master" in merged.segments[1]!, false);
});

test("the master encodes from real frames and is recorded with its size and hash", { skip: !hasFfmpeg }, async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "capture-master-"));
  try {
    const frames = path.join(dir, "f%05d.png");
    const make = spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc=s=65x41:r=30:d=0.2", frames]);
    assert.equal(make.status, 0, String(make.stderr));
    const file = path.join(dir, MASTER_FILE);
    const run = spawnSync("ffmpeg", masterEncodeArgs("prores4444", 30, frames, file));
    assert.equal(run.status, 0, String(run.stderr));
    const probe = spawnSync(
      "ffprobe",
      ["-v", "error", "-show_entries", "stream=codec_name,profile,width,height,nb_frames", "-of", "json", file],
      { encoding: "utf8" },
    );
    const stream = JSON.parse(probe.stdout).streams[0];
    assert.equal(stream.codec_name, "prores");
    assert.equal(stream.profile, "4444");
    assert.deepEqual([stream.width, stream.height, Number(stream.nb_frames)], [66, 42, 6]);
    const record = await masterRecord("prores4444", file);
    assert.ok(record.bytes > 0);
    assert.match(record.sha256, /^[0-9a-f]{64}$/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("walkthrough:package never ships the capture master", { skip: !hasFfmpeg }, () => {
  const root = mkdtempSync(path.join(tmpdir(), "walkthrough-package-"));
  try {
    const raw = JSON.parse(readFileSync(path.join(fixtures, "takes-en.json"), "utf8")) as Record<
      string,
      Omit<Take, "file">
    >;
    const takes = Object.fromEntries(
      Object.entries(raw).map(([beat, take]) => [beat, { ...take, file: `${beat}.mp3` }]),
    );
    const script = walkthroughSchema.parse(base);
    const chapter = script.chapters[0]!.id;
    const { timeline } = compileChapter(script, chapter, "en", takes);
    const paths = walkthroughPaths(root, "demo");
    const captureDir = paths.captureDir(chapter, "en");
    mkdirSync(captureDir, { recursive: true });
    writeFileSync(paths.timeline(chapter, "en"), JSON.stringify(timeline));
    writeFileSync(path.join(captureDir, "capture.json"), JSON.stringify({ frames: 1, events: [] }));
    writeFileSync(path.join(captureDir, MASTER_FILE), "not a real master");
    const seconds = String(Math.ceil(timeline.durationInFrames / timeline.fps) + 1);
    const video = (output: string, audio: boolean) => {
      const args = ["-v", "error", "-y", "-f", "lavfi", "-i", `color=c=gray:s=64x36:r=${timeline.fps}:d=${seconds}`];
      if (audio) args.push("-f", "lavfi", "-i", `sine=f=440:d=${seconds}`, "-c:a", "aac");
      const run = spawnSync("ffmpeg", [...args, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-shortest", output]);
      assert.equal(run.status, 0, String(run.stderr));
    };
    video(path.join(captureDir, "capture.mp4"), false);
    mkdirSync(path.join(root, "out", "demo"), { recursive: true });
    video(path.join(root, "out", "demo", `walkthrough-${chapter}-en-landscape.mp4`), true);
    const { outputs } = packageChapters({
      root,
      projectId: "demo",
      script,
      scriptHash: "0".repeat(64),
      locale: "en",
      chapters: [chapter],
      formats: ["landscape"],
      outDir: path.join(root, "package"),
      date: "2026-12-19",
    });
    assert.ok(outputs.some((file) => file.endsWith(".mp4")));
    assert.equal(outputs.filter((file) => /master|\.mov$/.test(path.basename(file))).length, 0);
    const shipped = spawnSync("find", [path.join(root, "package"), "-name", "*.mov"], { encoding: "utf8" }).stdout;
    assert.equal(shipped.trim(), "");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
