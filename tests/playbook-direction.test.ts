import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { withPlaybook } from "../src/lib/pipeline/route";
import { directionFile, runDirection } from "../src/lib/playbooks/direction";
import { loadPlaybooks } from "../src/lib/playbooks/match";
import { loadPlaybook, writeProjectPlaybook } from "../src/lib/playbooks/project";
import { starterFor, profileFormats, formatProblems } from "../src/lib/playbooks/starter";
import { knownNames } from "../src/lib/playbooks/validate";

test("every shipped format resolves a supported starter and a specific direction", () => {
  const available = knownNames().formats;
  const questions = new Set<string>();
  for (const book of loadPlaybooks()) {
    assert.ok(book.direction);
    assert.ok(!questions.has(book.direction.viewerTest));
    questions.add(book.direction.viewerTest);
    assert.ok(profileFormats(book).length);
    for (const format of profileFormats(book)) {
      const starter = starterFor(book, format);
      assert.ok(starter?.blocks.length, book.id);
      for (const block of starter.blocks) assert.ok(available.get(block)?.includes(format), book.id + " " + block);
    }
  }
  const promo = loadPlaybook("product-promo");
  assert.deepEqual(starterFor(promo, "square")?.blocks, [
    "ui-punch-reframe",
    "shared-element-carry",
    "match-cut",
    "hero-stat-odometer",
    "scene-end-card",
  ]);
  assert.deepEqual(starterFor(promo, "vertical")?.blocks, promo.starter?.blocks);
  assert.equal(formatProblems({ ...promo, adaptations: {} }, available).length, 3);
  assert.ok(
    formatProblems({ ...promo, adaptations: { square: { "ui-camera-read": "does-not-exist" } } }, available).includes(
      "unknown adaptation: does-not-exist",
    ),
  );
  assert.ok(!starterFor(loadPlaybook("case-study"), "square")?.blocks.includes("type-lower-third"));
});

const beat = {
  id: "proof",
  source: "proof.txt",
  start: 0,
  end: 20,
  hold: 5,
  focus: "Keep the selected card centred",
  claim: "Only the saved card remains",
  sound: "Quiet click",
  fallback: "Cut directly",
  block: "match-cut",
};
const brief = {
  objective: "Identify the saved card",
  platform: "linkedin",
  format: "square",
  motif: "One amber mark",
  variant: "b2b-launch",
  exclusions: ["No unverified claim"],
  beats: [beat, { ...beat, id: "close", start: 20, end: 30, source: "close.txt" }],
};
function project(t: test.TestContext, id = "product-promo") {
  const dir = mkdtempSync(path.join(os.tmpdir(), "direction-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const book = loadPlaybook(id);
  writeProjectPlaybook(dir, id, "user");
  for (const b of brief.beats) writeFileSync(path.join(dir, b.source), b.claim);
  const run = (action: string, input?: unknown) => runDirection(dir, book, book.route.kind, action, input);
  return { dir, run, book };
}

test("legacy film and footage bindings stay compact and each primary route can resume a plan", (t) => {
  for (const [id, platform] of [
    ["product-promo", "linkedin"],
    ["shorts-from-long", "linkedin"],
    ["content-series", "website"],
  ] as const) {
    const { dir, run, book } = project(t, id);
    if (book.route.kind !== "campaign") assert.equal(withPlaybook(dir, [], "music").direction, undefined);
    assert.ok(!existsSync(directionFile(dir)));
    run("plan", { ...brief, platform, variant: undefined });
    assert.equal(withPlaybook(dir, [], "music").direction?.cue, book.direction!.sound);
    const state = withPlaybook(dir, [], "review").direction;
    assert.equal(state?.cue, book.direction!.viewerTest);
    assert.equal(state?.objective, brief.objective);
    assert.equal(state?.pending?.status, "planned");
    assert.equal(run("show").plan.route, book.route.kind);
    writeFileSync(directionFile(dir), "{");
    assert.match(withPlaybook(dir).direction?.warning ?? "", /Cannot read/);
    assert.throws(() => run("plan", brief));
    assert.equal(readFileSync(directionFile(dir), "utf8"), "{");
  }
});

test("invalid sources, incompatible profiles, unsupported blocks and overlapping ranges cannot replace the plan", (t) => {
  const { dir, run } = project(t);
  run("plan", brief);
  const before = readFileSync(directionFile(dir));
  symlinkSync(path.resolve("package.json"), path.join(dir, "outside"));
  for (const changes of [
    { variant: "other" },
    { platform: "youtube" },
    { beats: [beat, beat] },
    { beats: [{ ...beat, hold: 21 }] },
    { beats: [{ ...beat, sourceSeconds: [1, 0] }] },
    { beats: [{ ...beat, source: "../outside" }] },
    { beats: [{ ...beat, source: "outside" }] },
    { beats: [{ ...beat, block: "ui-camera-read" }] },
  ])
    assert.throws(() => run("plan", { ...brief, ...changes }));
  assert.deepEqual(readFileSync(directionFile(dir)), before);
});

test("a blinded comparison is scoped to its current sources, cut bytes, beat, route and revision", (t) => {
  const { dir, run } = project(t);
  run("plan", brief);
  for (const colour of ["red", "blue", "green"])
    execFileSync("ffmpeg", [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "color=c=" + colour + ":s=64x64:r=30:d=1",
      "-c:v",
      "libx264",
      path.join(dir, colour + ".mp4"),
    ]);
  const cuts = ["red.mp4", "blue.mp4"];
  const pair = { beat: "proof", cuts, variable: "Time before the switch" };
  assert.throws(() => run("compare", { ...pair, cuts: [cuts[0], cuts[0]] }), /distinct/);
  const compare = () => run("compare", pair).plan.comparisons.at(-1)!;
  const previous = compare();
  const current = compare();
  const review = {
    key: current.key,
    frame: 12,
    reviewer: "Fixture reader",
    choice: "A",
    faithful: true,
    recall: "The card stayed",
    focus: "One accent",
    rhythm: "Short pause",
    sound: "Silent test",
    character: "Consistent grid",
    reason: "The result holds longer",
  };
  assert.throws(() => run("review", { ...review, key: previous.key }), /current/);
  assert.throws(() => run("review", { ...review, faithful: false }), /distorted/);
  assert.throws(() => run("review", { ...review, frame: 20 }), /outside/);
  run("review", review);
  assert.throws(() => run("review", review), /current/);
  assert.equal(run("show").states[0]?.status, "A");
  writeFileSync(path.join(dir, "close.txt"), "change supporting copy");
  assert.deepEqual(
    run("show").states.map((s) => s.status),
    ["A", "stale"],
  );
  run("plan", brief);
  assert.deepEqual(
    run("show").states.map((s) => s.status),
    ["A", "planned"],
  );
  writeFileSync(path.join(dir, "proof.txt"), "replacement");
  assert.throws(compare, /source/);
  run("plan", brief);
  assert.equal(run("show").states[0]?.status, "stale");
  const last = compare();
  writeFileSync(path.join(dir, "red.mp4"), readFileSync(path.join(dir, "green.mp4")));
  assert.throws(() => run("review", { ...review, key: last.key }), /current/);
  assert.equal(withPlaybook(dir).direction?.pending?.status, "stale");
  assert.equal(run("show").plan.comparisons[1]?.review?.reason, review.reason);
  writeProjectPlaybook(dir, "explainer", "user", undefined, { force: true });
  assert.match(withPlaybook(dir).direction?.warning ?? "", /scope/);
  assert.throws(() => run("plan", brief), /binding changed/);
});

test("the CLI plans a bound project and compares its own output renders without copying them", (t) => {
  const cwd = mkdtempSync(path.join(os.tmpdir(), "direction-cli-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const dir = path.join(cwd, "public/projects/cut");
  const out = path.join(cwd, "out/cut");
  mkdirSync(out, { recursive: true });
  writeProjectPlaybook(dir, "product-promo", "user");
  for (const b of brief.beats) writeFileSync(path.join(dir, b.source), b.claim);
  const call = (action: string, data: unknown) => {
    writeFileSync(path.join(cwd, "input.json"), JSON.stringify(data));
    const raw = execFileSync(
      process.execPath,
      [
        "--import",
        path.resolve("node_modules/tsx/dist/loader.mjs"),
        path.resolve("scripts/playbook.ts"),
        "--direction",
        action,
        "--project",
        "cut",
        "--input",
        "input.json",
      ],
      { cwd, encoding: "utf8" },
    );
    return JSON.parse(raw).metadata;
  };
  assert.equal(call("plan", brief).plan.playbook, "product-promo");
  for (const colour of ["red", "blue"])
    execFileSync("ffmpeg", [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "color=c=" + colour + ":s=64x64:r=30:d=1",
      "-c:v",
      "libx264",
      path.join(out, colour + ".mp4"),
    ]);
  const pair = { beat: "proof", cuts: ["out/cut/red.mp4", "out/cut/blue.mp4"], variable: "Opening colour" };
  assert.equal(call("compare", pair).states[0].status, "compare");
  assert.throws(
    () =>
      runDirection(dir, loadPlaybook("product-promo"), "film", "compare", {
        ...pair,
        cuts: ["out/neighbour/red.mp4", pair.cuts[1]],
      }),
    /output directory/,
  );
});
