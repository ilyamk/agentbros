import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import {
  compareScreens,
  DRIFT,
  frameDhash,
  textAt,
  tileDistances,
  type ScreenBeat,
} from "../src/lib/walkthrough/screens";

const flat = "0".repeat(256);
const beat = (over: Partial<ScreenBeat> = {}): ScreenBeat => ({
  beat: "a",
  startSec: 0,
  endSec: 4,
  line: "",
  keyframe: 60,
  dhash: flat,
  text: "t1",
  targets: [],
  events: [{ action: "click", frame: 40, box: [10, 10, 100, 20] }],
  ...over,
});

test("same screens are same; a moved box, changed text or changed tile are reported", () => {
  assert.equal(compareScreens([beat()], [beat()])[0]!.status, "same");
  const moved = compareScreens(
    [beat()],
    [beat({ events: [{ action: "click", frame: 40, box: [10, 54, 100, 20] }] })],
  )[0]!;
  assert.equal(moved.status, "moved");
  assert.match(moved.reasons[0]!, /moved 44 px/);
  assert.equal(compareScreens([beat()], [beat({ text: "t2" })])[0]!.status, "changed");
  const oneTile = `${"f".repeat(4)}${"0".repeat(252)}`; // 16 bits in the first tile
  const changed = compareScreens([beat()], [beat({ dhash: oneTile })])[0]!;
  assert.equal(changed.status, "changed");
  assert.match(changed.reasons[0]!, /1 of 16 screen tiles/);
  const noise = `${"3".repeat(1)}${"0".repeat(255)}`; // 2 bits: re-encoding noise
  assert.equal(compareScreens([beat()], [beat({ dhash: noise })])[0]!.status, "same");
  assert.ok(DRIFT.bits >= 8);
});

test("a control that is gone breaks its beat and those after; earlier beats are still compared", () => {
  const before = [beat({ beat: "a", keyframe: 20, events: [] }), beat({ beat: "b", keyframe: 90 })];
  const result = compareScreens(before, before, { frame: 50, message: "[row] is missing at frame 50" });
  assert.deepEqual(
    result.map((r) => r.status),
    ["same", "broken"],
  );
  assert.equal(compareScreens(before, undefined, { message: "chapter gone" })[0]!.status, "broken");
});

test("text runs and tile distances", () => {
  const runs = [
    { from: 0, hash: "x" },
    { from: 30, hash: "y" },
  ];
  assert.equal(textAt(runs, 29), "x");
  assert.equal(textAt(runs, 30), "y");
  assert.equal(textAt(undefined, 3), undefined);
  assert.deepEqual(tileDistances(flat, `${"0".repeat(16)}${"1".repeat(16)}${"0".repeat(224)}`).slice(0, 3), [0, 16, 0]);
});

test("the tiled hash survives re-encoding but sees a changed corner", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "drift-hash-"));
  const make = (name: string, extra: string) => {
    const file = path.join(dir, name);
    const run = spawnSync("ffmpeg", [
      "-v",
      "error",
      "-y",
      "-f",
      "lavfi",
      "-i",
      "testsrc2=size=1280x720:rate=1:duration=1",
      "-vf",
      `drawbox=x=40:y=40:w=400:h=80:color=white:t=fill${extra}`,
      "-frames:v",
      "1",
      file,
    ]);
    assert.equal(run.status, 0, String(run.stderr));
    return file;
  };
  const png = make("a.png", "");
  const jpg = make("a.jpg", "");
  // A card with four light columns: a block with content, well above the threshold on any ffmpeg version.
  const columns = [920, 990, 1060, 1130].map((x) => `,drawbox=x=${x}:y=560:w=35:h=150:color=white:t=fill`).join("");
  const other = make("b.png", `,drawbox=x=900:y=550:w=300:h=165:color=black:t=fill${columns}`);
  const base = frameDhash(png, 0);
  assert.equal(base.length, 256);
  assert.ok(Math.max(...tileDistances(base, frameDhash(jpg, 0))) <= DRIFT.bits, "re-encoding is not a change");
  assert.ok(Math.max(...tileDistances(base, frameDhash(other, 0))) > DRIFT.bits, "a new card in a corner is");
});
