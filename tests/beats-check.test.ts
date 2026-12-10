import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { CliErrorObject } from "../src/lib/cli";
import { applyVerdicts, checkName, planBeatFrames, runBeatsCheck } from "../src/lib/series/beats";
import { BeatsCheckSchema, BeatsFileSchema } from "../src/types/beats-check";

const repo = path.resolve(import.meta.dirname, "..");
const hasFfmpeg =
  spawnSync("ffmpeg", ["-version"], { encoding: "utf8" }).status === 0 &&
  spawnSync("ffprobe", ["-version"], { encoding: "utf8" }).status === 0;
const media = { skip: hasFfmpeg ? false : "needs ffmpeg and ffprobe", timeout: 120000 } as const;

const BEATS = BeatsFileSchema.parse({
  beats: [
    { id: "hook", description: "Mara mid-spray, torchlight", kind: "hook", expectedStartSec: 0, expectedEndSec: 2 },
    { id: "bridge", description: "Title: the yard is sold", kind: "bridge", expectedStartSec: 2, expectedEndSec: 5 },
    { id: "deed", description: "She finds the deed", kind: "turn", expectedStartSec: 5, expectedEndSec: 5.4 },
    { id: "dawn", description: "Dawn light arrives", expectedStartSec: 5.4, expectedEndSec: 8 },
    { id: "freeze", description: "Hold on her face", kind: "cliffhanger", expectedStartSec: 8, expectedEndSec: 10 },
  ],
});

test("beats file: bare array or {beats}, default kind, unique ids, ordered windows", () => {
  assert.equal(BEATS[3]!.kind, "beat");
  assert.equal(
    BeatsFileSchema.parse([{ id: "a", description: "x", expectedStartSec: 0, expectedEndSec: 1 }]).length,
    1,
  );
  assert.throws(() => BeatsFileSchema.parse([]));
  assert.throws(() =>
    BeatsFileSchema.parse([
      { id: "a", description: "x", expectedStartSec: 0, expectedEndSec: 1 },
      { id: "a", description: "y", expectedStartSec: 1, expectedEndSec: 2 },
    ]),
  );
  assert.throws(() => BeatsFileSchema.parse([{ id: "a", description: "x", expectedStartSec: 2, expectedEndSec: 1 }]));
  assert.throws(() =>
    BeatsFileSchema.parse([{ id: "a", description: "x", kind: "twist", expectedStartSec: 0, expectedEndSec: 1 }]),
  );
});

test("window mapping: every interval, the last frame, a short beat gets its middle frame", () => {
  const info = { fps: 30, frameCount: 300, durationSec: 10 };
  const plan = planBeatFrames(info, BEATS, 1.5);
  // 0, 1.5, 3, 4.5, 6, 7.5, 9 s, plus the last frame (299) and the short turn's middle (5.2 s -> frame 156).
  assert.deepEqual(
    plan.frames.map((frame) => frame.frame),
    [0, 45, 90, 135, 156, 180, 225, 270, 299],
  );
  const byBeat = Object.fromEntries(plan.beats.map((beat) => [beat.id, beat.frames.map((frame) => frame.frame)]));
  assert.deepEqual(byBeat, {
    hook: [0, 45],
    bridge: [90, 135],
    deed: [156],
    dawn: [180, 225],
    freeze: [270, 299],
  });
  // End-exclusive windows: frame 60 (2.0 s) is the bridge's, not the hook's.
  const at2 = planBeatFrames(info, BEATS, 2);
  assert.deepEqual(at2.frames.find((frame) => frame.frame === 60)?.beats, ["bridge"]);
  assert.ok(plan.beats.every((beat) => beat.status === "unreviewed"));
  assert.deepEqual(plan.warnings, []);
  // Deterministic: the same inputs give the same plan.
  assert.deepEqual(planBeatFrames(info, BEATS, 1.5), plan);
});

test("window mapping warns on beats past the end and refuses intervals below a frame or above the tile limit", () => {
  const info = { fps: 24, frameCount: 168, durationSec: 7 };
  const plan = planBeatFrames(info, BEATS, 1);
  assert.ok(plan.warnings.some((warning) => /freeze starts at 8s/.test(warning)));
  assert.ok(plan.warnings.some((warning) => /dawn ends at 8s/.test(warning)));
  assert.deepEqual(plan.beats.find((beat) => beat.id === "freeze")?.frames, []);
  const code = (fn: () => unknown) => {
    try {
      fn();
    } catch (error) {
      return error instanceof CliErrorObject ? error.code : String(error);
    }
    return "none";
  };
  assert.equal(
    code(() => planBeatFrames(info, BEATS, 0.01)),
    "INVALID_INPUT",
  );
  assert.equal(
    code(() => planBeatFrames(info, BEATS, 0)),
    "INVALID_INPUT",
  );
  assert.equal(
    code(() => planBeatFrames({ fps: 30, frameCount: 30 * 600, durationSec: 600 }, BEATS, 1)),
    "INVALID_INPUT",
  );
});

test("verdicts: a missing turn or cliffhanger fails, a missing plain beat does not", () => {
  const { beats } = planBeatFrames({ fps: 30, frameCount: 300, durationSec: 10 }, BEATS, 1.5);
  const ok = applyVerdicts(beats, {
    reviewer: "creative-critic",
    verdicts: [
      { beatId: "hook", status: "present" },
      { beatId: "deed", status: "partial", note: "Deed visible but not read", frames: [156] },
      { beatId: "dawn", status: "missing", note: "Light never changes" },
      { beatId: "freeze", status: "present" },
    ],
  });
  assert.deepEqual(ok.failures, []);
  assert.deepEqual(ok.summary, { unreviewed: 1, present: 2, partial: 1, missing: 1 });
  assert.deepEqual(ok.warnings, ["Beat bridge (bridge) has no verdict."]);
  assert.deepEqual(ok.beats.find((beat) => beat.id === "deed")?.evidenceFrames, [156]);

  const failed = applyVerdicts(beats, {
    verdicts: [
      { beatId: "deed", status: "missing" },
      { beatId: "freeze", status: "missing" },
      { beatId: "hook", status: "missing" },
    ],
  });
  assert.deepEqual(
    failed.failures.map((failure) => [failure.beatId, failure.kind]),
    [
      ["deed", "turn"],
      ["freeze", "cliffhanger"],
    ],
  );
  assert.throws(() => applyVerdicts(beats, { verdicts: [{ beatId: "nope", status: "present" }] }), /unknown beat/);
  assert.throws(
    () =>
      applyVerdicts(beats, {
        verdicts: [
          { beatId: "hook", status: "present" },
          { beatId: "hook", status: "missing" },
        ],
      }),
    /Two verdicts/,
  );
  assert.equal(applyVerdicts(beats, undefined).summary.unreviewed, 5);
});

test("output name comes from the video file name", () => {
  assert.equal(checkName("/x/Episode 01 (final).mp4"), "episode-01-final");
  assert.equal(checkName("___.mp4"), "episode");
});

function fixture(t: { after: (fn: () => void) => void }) {
  const rootDir = mkdtempSync(path.join(tmpdir(), "beats-check-"));
  t.after(() => rmSync(rootDir, { recursive: true, force: true }));
  mkdirSync(path.join(rootDir, "public/projects/season/pipeline"), { recursive: true });
  const video = path.join(rootDir, "ep1.mp4");
  const made = spawnSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-y",
      "-f",
      "lavfi",
      "-i",
      "testsrc2=s=96x170:r=10:d=10",
      "-pix_fmt",
      "yuv420p",
      "-c:v",
      "libx264",
      "-g",
      "10",
      video,
    ],
    { encoding: "utf8" },
  );
  assert.equal(made.status, 0, made.stderr);
  writeFileSync(path.join(rootDir, "beats.json"), JSON.stringify({ beats: BEATS }));
  return { rootDir, video };
}

test("runBeatsCheck writes a contact sheet and a deterministic report", media, (t) => {
  const { rootDir, video } = fixture(t);
  const first = runBeatsCheck({ projectId: "season", video, beats: "beats.json", everySec: 1.5, rootDir });
  assert.deepEqual(first.outputs, [
    "public/projects/season/pipeline/beats-check/ep1/contact-sheet.png",
    "public/projects/season/pipeline/beats-check/ep1/beats-check.json",
  ]);
  for (const output of first.outputs) assert.ok(existsSync(path.join(rootDir, output)));
  const reportFile = path.join(rootDir, first.outputs[1]!);
  const bytes = readFileSync(reportFile);
  const report = BeatsCheckSchema.parse(JSON.parse(bytes.toString("utf8")));
  assert.equal(report.video.path, "ep1.mp4");
  assert.equal(report.video.frameCount, 100);
  assert.deepEqual(
    report.frames.map((frame) => frame.frame),
    [0, 15, 30, 45, 52, 60, 75, 90, 99],
  );
  assert.deepEqual(report.beats.find((beat) => beat.id === "deed")?.frames, [{ frame: 52, timeSec: 5.2 }]);
  assert.ok(report.beats.every((beat) => beat.status === "unreviewed"));
  runBeatsCheck({ projectId: "season", video, beats: "beats.json", everySec: 1.5, rootDir });
  assert.deepEqual(readFileSync(reportFile), bytes, "same inputs, same report bytes");
});

test("CLI fails with VALIDATION when the reviewer marks the cliffhanger missing", media, (t) => {
  const { rootDir, video } = fixture(t);
  writeFileSync(
    path.join(rootDir, "verdicts.json"),
    JSON.stringify({ reviewer: "creative-critic", verdicts: [{ beatId: "freeze", status: "missing" }] }),
  );
  const result = spawnSync(
    process.execPath,
    [
      path.join(repo, "node_modules/tsx/dist/cli.mjs"),
      path.join(repo, "scripts/beats-check.ts"),
      "--project",
      "season",
      "--video",
      video,
      "--beats",
      "beats.json",
      "--verdicts",
      "verdicts.json",
    ],
    {
      cwd: rootDir,
      encoding: "utf8",
      env: { PATH: process.env.PATH, HOME: process.env.HOME, AGENTBROS_NO_DOTENV: "1", AGENTBROS_EVENTS: "off" },
    },
  );
  const lines = result.stdout.trim().split("\n");
  assert.equal(lines.length, 1, result.stdout + result.stderr);
  const json = JSON.parse(lines[0]!);
  assert.equal(result.status, 1);
  assert.equal(json.error, "VALIDATION");
  assert.match(json.message, /cliffhanger beat freeze/);
  assert.deepEqual(
    json.details.failures.map((failure: { beatId: string }) => failure.beatId),
    ["freeze"],
  );
  const report = BeatsCheckSchema.parse(
    JSON.parse(
      readFileSync(path.join(rootDir, "public/projects/season/pipeline/beats-check/ep1/beats-check.json"), "utf8"),
    ),
  );
  assert.equal(report.verdicts?.reviewer, "creative-critic");
  assert.equal(report.summary.missing, 1);
});
