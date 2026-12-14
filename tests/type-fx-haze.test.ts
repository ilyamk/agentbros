import assert from "node:assert/strict";
import { test } from "node:test";
import {
  condenseCues,
  condenseFrames,
  condenseSlots,
  glyphHaze,
  plumeAt,
  type CondenseTiming,
} from "../src/motion/library/typography/fx/condense-plan";
import { humDepth, neonCues, neonLevel, neonPlan, neonTicks } from "../src/motion/library/typography/fx/neon-plan";
import {
  layoutTokens,
  lightAt,
  parseMarked,
  settleAt,
  sweepCues,
  sweepFrames,
  trailSamples,
  type SweepGeometry,
  type SweepTiming,
} from "../src/motion/library/typography/fx/sweep-plan";

const glyphs = (...rows: string[]) => rows.map((row) => [...row]);

test("condense slots follow each order and skip spaces", () => {
  const rows = glyphs("ab cd");
  assert.deepEqual(condenseSlots(rows, "left", "s"), [[0, 1, -1, 2, 3]]);
  assert.deepEqual(condenseSlots(rows, "right", "s"), [[3, 2, -1, 1, 0]]);
  assert.deepEqual(condenseSlots(rows, "centre-out", "s"), [[1, 0, -1, 0, 1]]);
  assert.deepEqual(condenseSlots(rows, "edges-in", "s"), [[0, 1, -1, 1, 0]]);
  const seeded = condenseSlots(glyphs("haze words"), "seeded", "k");
  assert.deepEqual(seeded, condenseSlots(glyphs("haze words"), "seeded", "k"));
  assert.deepEqual(
    seeded[0]!.filter((s) => s >= 0).sort((a, b) => a - b),
    [0, 1, 2, 3, 4, 5, 6, 7, 8],
  );
  assert.notDeepEqual(seeded, condenseSlots(glyphs("haze words"), "left", "k"));
});

test("condense centre-out runs every line from its own centre at once", () => {
  const slots = condenseSlots(glyphs("abc", "abcde"), "centre-out", "s");
  assert.equal(slots[0]![1], 0);
  assert.equal(slots[1]![2], 0);
  assert.equal(slots[1]![0], 2);
});

const timing: CondenseTiming = {
  startFrame: 6,
  stagger: 3,
  glyphFrames: 16,
  plumeFrames: 12,
  holdFrames: 30,
  exit: "none",
};

test("condense frames: reveal when the last slot settles, then a clean hold of at least 20 frames", () => {
  const f = condenseFrames(5, timing);
  assert.equal(f.reveal, 6 + 4 * 3 + 16);
  assert.equal(f.still, f.reveal + 12);
  assert.equal(f.end, f.still + 30);
  assert.ok(f.end - f.still >= 20);
  const cues = condenseCues(f, timing);
  assert.deepEqual(
    cues.map((c) => [c.kind, c.frame, c.sfx]),
    [
      ["peak", 6, "whoosh"],
      ["reveal", f.reveal, "none"],
    ],
  );
  assert.equal(cues.find((c) => c.kind === "reveal")!.weight, "hero");
  const out = condenseFrames(5, { ...timing, exit: "evaporate" });
  assert.ok(out.end > out.exitAt);
  assert.ok(
    condenseCues(out, { ...timing, exit: "evaporate" }).some((c) => c.kind === "exit" && c.frame === out.exitAt),
  );
});

test("a glyph rises from haze to plain ink with no overshoot, and the plume is gone by the hold", () => {
  const f = condenseFrames(3, timing);
  assert.equal(glyphHaze(5, 0, timing, f).opacity, 0);
  let lastRise = Infinity;
  for (let frame = 6; frame <= 22; frame++) {
    const s = glyphHaze(frame, 0, timing, f);
    assert.ok(s.rise >= 0 && s.rise <= lastRise + 1e-9, "rises monotonically, never past its place");
    assert.ok(s.ink >= 0 && s.ink <= 1);
    lastRise = s.rise;
  }
  assert.deepEqual(glyphHaze(22, 0, timing, f), { ink: 1, haze: 0, rise: 0, opacity: 1 });
  for (let frame = f.still; frame < f.end; frame++) assert.equal(plumeAt(frame, 1, timing, f).strength, 0);
  assert.ok(plumeAt(f.reveal + 2, 1, timing, f).strength > 0);
  const evaporating = { ...timing, exit: "evaporate" as const };
  const g = condenseFrames(3, evaporating);
  const lifted = glyphHaze(g.exitAt + 10, 0, evaporating, g);
  assert.ok(lifted.rise < 0 && lifted.haze > 0 && lifted.opacity < 1);
});

const neonTiming = { startFrame: 6, igniteFrames: 48, holdFrames: 40, seed: "neon", stutter: true };

test("neon: seeded, deterministic strike-on schedules inside their windows", () => {
  const a = neonPlan(8, neonTiming);
  assert.deepEqual(a, neonPlan(8, neonTiming));
  assert.notDeepEqual(a, neonPlan(8, { ...neonTiming, seed: "other" }));
  const spread = 48 * 0.6;
  for (const l of a.letters) {
    assert.ok(l.start >= 6 && l.start <= 6 + spread + 0.5);
    assert.ok(l.flickers.length >= 2 && l.flickers.length <= 4);
    assert.ok(l.litFrom - l.start >= 10 && l.litFrom - l.start <= 18, `window ${l.litFrom - l.start}`);
    for (const f of l.flickers) assert.ok(f.to - f.from >= 1 && f.to - f.from <= 3);
  }
  assert.equal(a.reveal, Math.max(...a.letters.map((l) => l.litFrom)));
  assert.equal(a.end, a.reveal + 40);
  for (let i = 0; i < 8; i++) {
    assert.equal(neonLevel(a, i, a.letters[i]!.start - 1), 0);
    assert.ok(neonLevel(a, i, a.letters[i]!.start) > 0);
    assert.equal(neonLevel(a, i, a.end - 1), 1);
  }
});

test("neon: ticks collapse to one per three frames; stutter falls before the reveal; hum still at the end", () => {
  const plan = neonPlan(12, neonTiming);
  const ticks = neonTicks(plan);
  for (let i = 1; i < ticks.length; i++) assert.ok(ticks[i]! - ticks[i - 1]! >= 3);
  assert.equal(ticks[0], Math.min(...plan.letters.map((l) => l.start)));
  const cues = neonCues(plan);
  assert.equal(cues.filter((c) => c.kind === "reveal").length, 1);
  assert.equal(cues.at(-1)!.frame, plan.reveal);
  assert.ok(plan.stutter);
  assert.ok(plan.stutter.to <= plan.reveal);
  assert.ok(plan.stutter.from >= plan.letters[plan.stutter.letter]!.litFrom);
  assert.ok(neonLevel(plan, plan.stutter.letter, plan.stutter.from) < 0.2);
  assert.equal(neonPlan(12, { ...neonTiming, stutter: false }).stutter, null);
  for (let f = plan.end - 20; f < plan.end; f++) assert.equal(humDepth(plan, f), 0);
  assert.equal(humDepth(plan, plan.reveal), 1);
});

test("sweep: *marks* parse into words and spaces without the asterisks", () => {
  assert.deepEqual(parseMarked("the *light* finds"), [
    { text: "the", marked: false, space: false },
    { text: " ", marked: false, space: true },
    { text: "light", marked: true, space: false },
    { text: " ", marked: false, space: true },
    { text: "finds", marked: false, space: false },
  ]);
  assert.deepEqual(
    parseMarked("*two words*")
      .filter((t) => t.marked)
      .map((t) => t.text),
    ["two", " ", "words"],
  );
  const lines = [parseMarked("ab cd"), parseMarked("e")];
  const { boxes, height } = layoutTokens(lines, (t) => t.text.length * 10, 20, 50);
  assert.equal(height, 40);
  assert.equal(boxes[0]!.x, 0);
  assert.equal(boxes.at(-1)!.x, 20);
  assert.equal(boxes.at(-1)!.y, 20);
});

const geometry: SweepGeometry = {
  width: 1000,
  height: 200,
  radius: 140,
  lineHeight: 100,
  lineCount: 2,
  marks: [
    { x: 300, y: 50 },
    { x: 700, y: 150 },
  ],
};
const sweep: SweepTiming = {
  startFrame: 6,
  sweepFrames: 60,
  dwellFrames: 8,
  settleFrames: 10,
  holdFrames: 30,
  trail: "keep",
};

test("sweep: the light crosses the whole box and its frames end in a still hold", () => {
  const start = lightAt(6, "left-right", geometry, sweep);
  const end = lightAt(66, "left-right", geometry, sweep);
  assert.ok(start.x < 0 && end.x > geometry.width);
  assert.equal(start.strength, 0);
  assert.ok(lightAt(36, "left-right", geometry, sweep).strength > 0.9);
  const diag = [lightAt(6, "diagonal", geometry, sweep), lightAt(66, "diagonal", geometry, sweep)];
  assert.ok(diag[0]!.y < 0 && diag[1]!.y > geometry.height);
  const f = sweepFrames(sweep);
  assert.equal(f.reveal, 6 + 60 + 10);
  assert.equal(f.duration, f.reveal + 30);
  assert.equal(settleAt(f.reveal, sweep), 1);
  assert.equal(settleAt(f.reveal, { ...sweep, trail: "fade" }), 0);
  assert.deepEqual(
    sweepCues(sweep).map((c) => [c.kind, c.frame]),
    [
      ["peak", 6],
      ["reveal", f.reveal],
    ],
  );
});

test("sweep: follow-words rests on each marked word in order", () => {
  const visits: number[] = [];
  for (let frame = 6; frame <= 66; frame++) {
    const at = lightAt(frame, "follow-words", geometry, sweep);
    geometry.marks.forEach((m, i) => {
      if (at.x === m.x && at.y === m.y && !visits.includes(i)) visits.push(i);
    });
  }
  assert.deepEqual(visits, [0, 1]);
  assert.deepEqual(lightAt(40, "follow-words", geometry, sweep), lightAt(40, "follow-words", geometry, sweep));
});

test("sweep: keep remembers every past position, fade only the last 14 frames", () => {
  const keep = trailSamples(50, "follow-words", geometry, sweep, "keep");
  assert.equal(keep.length, 45);
  assert.ok(keep.every((s) => s.weight === 1));
  const fade = trailSamples(50, "follow-words", geometry, sweep, "fade");
  assert.equal(fade.length, 14);
  assert.ok(fade.at(-1)!.weight === 1 && fade[0]!.weight < 0.05);
});

test("neon counts letters after the face's case transform, so the last rendered letter lights", async () => {
  const { neonIgniteDefaults, neonIgniteDuration, neonIgniteCues } =
    await import("../src/motion/library/typography/fx/NeonIgnite");
  const props = { ...neonIgniteDefaults, face: "condensed" as const, lines: ["Straße"], verticalLines: ["Straße"] };
  const upper = { ...props, lines: ["STRASSE"], verticalLines: ["STRASSE"] };
  assert.equal(neonIgniteDuration(props), neonIgniteDuration(upper));
  assert.deepEqual(neonIgniteCues(props), neonIgniteCues(upper));
});
