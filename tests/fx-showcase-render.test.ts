import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

// Renders one Reel FX block per layer on the git-ignored showcase project (pnpm fx:showcase --setup) and checks that
// each one changes the picture as its layer should. Slow (about two minutes a block): RUN_RENDER_TESTS=1 only.
const SHOWCASE = path.join("public", "projects", "fx-showcase", "pipeline", "subject-track.json");
const skip = process.env.RUN_RENDER_TESTS !== "1" || !existsSync(SHOWCASE);
const W = 108;
const H = 192;

/** One RGB frame of a video or image at 108×192: the first frame of a clip, or a still's middle third. */
function pixels(file: string, filter = ""): Buffer {
  return execFileSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-i",
      file,
      "-vf",
      `${filter}scale=${W}:${H}`,
      "-frames:v",
      "1",
      "-f",
      "rawvideo",
      "-pix_fmt",
      "rgb24",
      "-",
    ],
    { maxBuffer: 1 << 24 },
  );
}

const meanDiff = (a: Buffer, b: Buffer) => {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += Math.abs(a[i]! - b[i]!);
  return sum / a.length;
};
const luma = (a: Buffer) => {
  let sum = 0;
  for (let i = 0; i < a.length; i += 3) sum += 0.2126 * a[i]! + 0.7152 * a[i + 1]! + 0.0722 * a[i + 2]!;
  return sum / (a.length / 3);
};

/** Renders a block's showcase and returns its frame before the effect and its middle still. */
function show(id: string) {
  const line = execFileSync("pnpm", ["-s", "fx:showcase", "--block", id], { encoding: "utf8", maxBuffer: 1 << 26 })
    .trim()
    .split("\n")
    .pop()!;
  const result = JSON.parse(line) as { ok: boolean; outputs: string[] };
  assert.ok(result.ok, `${id}: ${line}`);
  const [video, sheet] = result.outputs;
  // The sheet is three 540-wide stills side by side: the middle one is the effect at its middle.
  return { before: pixels(video!), middle: pixels(sheet!, "crop=540:ih:540:0,") };
}

test(
  "one block per layer changes the rendered picture: camera, behind, front, reframe, grade and a cut",
  { skip, timeout: 30 * 60_000 },
  () => {
    for (const id of ["cam-punch", "behind-huge-strike", "stamp", "re-broll-split", "fx-mood-grade"]) {
      const { before, middle } = show(id);
      assert.ok(meanDiff(before, middle) > 3, `${id} leaves the picture as it was (${meanDiff(before, middle)})`);
    }
    // The cut flash lands on the cut: the middle of its clip is brighter than the shot before it.
    const flash = show("cut-flash");
    assert.ok(luma(flash.middle) > luma(flash.before) + 8, `cut-flash: ${luma(flash.middle)} vs ${luma(flash.before)}`);
  },
);
