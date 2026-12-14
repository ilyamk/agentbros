import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FxPlanSchema, fxPlanApproved, fxPlanHash, type FxPlanInput } from "../src/types/fx-plan";
import type { TimelineIR } from "../src/types/timeline";
import { applyEdit } from "../src/lib/timeline-ir/commands";
import { compileFxPlan, heroCueFrame, TEXT_LEAD_FRAMES, type FxBlockInfo } from "../src/lib/fx/compile";
import { explainOrphan, wordClockFromTimeline } from "../src/lib/fx/words";

const f = (num: number, den = 1) => ({ num, den });
const words = [
  { id: "w1", text: "three", start: f(30), end: f(40) },
  { id: "w2", text: "doubled", start: f(320), end: f(330) },
  { id: "w3", text: "um", start: f(200), end: f(210) },
  { id: "w4", text: "first", start: f(340), end: f(350) },
  { id: "w5", text: "second", start: f(380), end: f(390) },
  { id: "w6", text: "edge", start: f(145), end: f(160) },
];
const clip = (id: string, start: number, src: number, captions = false) => ({
  id,
  assetId: "talk.mp4",
  start: f(start),
  source: { start: f(src), end: f(src + 150), timebase: f(30) },
  rate: f(1),
  transition: { kind: "cut" as const },
  captions: captions ? words.filter((w) => w.end.num > src && w.start.num < src + 150) : [],
});
const timeline = (): TimelineIR => ({
  version: 1,
  projectId: "fx-demo",
  timebase: f(30),
  tracks: [
    { id: "recording-picture", kind: "visual", clips: [clip("K1", 0, 0), clip("K2", 150, 300)] },
    { id: "recording-captions", kind: "captions", clips: [clip("K1", 0, 0, true), clip("K2", 150, 300, true)] },
  ],
});
const blocks: Record<string, FxBlockInfo> = {
  stamp: {
    cues: (props) => [{ frame: Number(props.hitAt ?? 6), kind: "hit", weight: "hero" }],
    durationFor: () => 27,
  },
  "cam-punch": {
    cues: () => [
      { frame: 4, kind: "peak" },
      { frame: 5, kind: "hit" },
    ],
    durationFor: () => 21,
    overlay: { layers: ["camera"], class: "camera", anchorProps: { x: "originX", y: "originY", unit: "share" } },
  },
  "fx-checklist": {
    cues: () => [],
    durationFor: () => 90,
    overlay: { layers: ["below-captions"], class: "major", yieldCaptions: "below-card", ticks: "tickFrames" },
  },
};
blocks["behind-fan"] = {
  cues: () => [],
  durationFor: () => 45,
  overlay: {
    layers: ["behind-subject"],
    class: "major",
    anchorProps: { x: "anchorX", y: "anchorY", scale: "faceWidth", headRise: "headRise" },
  },
};
const context = { block: (id: string) => blocks[id], planHash: "c".repeat(64) };
const plan = (effects: FxPlanInput["effects"], transitions: FxPlanInput["transitions"] = []) =>
  FxPlanSchema.parse({
    version: 1,
    timelineRevision: 0,
    transcriptHash: `sha256:${"0".repeat(64)}`,
    intensity: 3,
    subject: "present",
    effects,
    transitions,
  });
const effect = (over: Record<string, unknown>) => ({
  id: "e1",
  block: "stamp",
  at: { word: "w2" },
  layer: "above-captions" as const,
  class: "accent" as const,
  reason: 'Negation lands on "doubled"',
  ...over,
});

test("the word clock maps caption words through clips, prefers the captions track and marks clipped words", () => {
  const clock = wordClockFromTimeline(timeline());
  assert.deepEqual([clock.get("w1")!.start, clock.get("w1")!.end], [30, 40]);
  assert.deepEqual(
    [clock.get("w2")!.start, clock.get("w2")!.clipId, clock.get("w2")!.trackId],
    [170, "K2", "recording-captions"],
  );
  assert.equal(clock.has("w3"), false);
  assert.deepEqual([clock.get("w6")!.end, clock.get("w6")!.clipped], [150, true]);
});

test("a word in the third clip lands on its output frame; hero-cue puts the block's hit on the onset", () => {
  const onset = compileFxPlan(plan([effect({ align: "onset" })]), timeline(), context);
  assert.equal(onset.overlays[0]!.start.num, 170 - TEXT_LEAD_FRAMES);
  assert.equal(onset.overlays[0]!.end.num, 170 - TEXT_LEAD_FRAMES + 27);
  const hero = compileFxPlan(plan([effect({ align: "hero-cue", props: { hitAt: 9 } })]), timeline(), context);
  assert.equal(hero.overlays[0]!.start.num, 170 - 9);
  const camera = compileFxPlan(
    plan([effect({ block: "cam-punch", layer: "camera", class: "camera", align: "onset" })]),
    timeline(),
    context,
  );
  assert.equal(camera.overlays[0]!.start.num, 170, "camera moves carry no text lead");
  assert.equal(
    heroCueFrame([
      { frame: 4, kind: "peak" },
      { frame: 5, kind: "hit" },
    ]),
    5,
  );
});

test("a trim after the plan moves the effect with its word", () => {
  const trimmed = applyEdit(timeline(), {
    type: "batch",
    commands: [
      { type: "trim", trackId: "recording-picture", clipId: "K2", start: f(310), end: f(450) },
      { type: "trim", trackId: "recording-captions", clipId: "K2", start: f(310), end: f(450) },
    ],
  });
  const result = compileFxPlan(plan([effect({ align: "onset" })]), trimmed, context);
  assert.equal(result.overlays[0]!.start.num, 160 - TEXT_LEAD_FRAMES);
});

test("an effect on a cut word is excluded with its reason, never moved", () => {
  const result = compileFxPlan(plan([effect({ at: { word: "w3" } }), effect({ id: "e2" })]), timeline(), {
    ...context,
    orphans: { transcriptIds: new Set(["w3"]), mapping: [{ words: [{ id: "w1" }] }] },
  });
  assert.deepEqual(
    result.overlays.map((o) => o.id),
    ["fx-e2"],
  );
  assert.deepEqual(result.excluded, [
    { id: "e1", reason: "word w3 is not on the timeline", orphan: { word: "w3", why: "cut-by-recut" } },
  ]);
  assert.equal(explainOrphan("w1", { mapping: [{ words: [{ id: "w1" }] }] }), "trimmed-after-recut");
  assert.equal(explainOrphan("zz", {}), "unknown");
});

test("until, durationMs, ticks, yieldCaptions, anchors and the fx origin compile into the overlay", () => {
  const result = compileFxPlan(
    plan([
      effect({
        block: "fx-checklist",
        class: "major",
        layer: "below-captions",
        at: { word: "w2" },
        until: { word: "w5", padMs: 200 },
        ticks: [{ word: "w4" }, { word: "w5" }],
        anchor: { kind: "shoulder-right" },
      }),
      effect({
        id: "e2",
        block: "cam-punch",
        layer: "camera",
        class: "camera",
        durationMs: 700,
        anchor: { kind: "face" },
      }),
    ]),
    timeline(),
    { ...context, resolveAnchor: (_anchor, window) => ({ x: 540, y: window.startFrame * 4 }) },
  );
  const [list, punch] = result.overlays;
  assert.equal(list!.start.num, 168);
  assert.equal(list!.end.num, 240 + 6);
  // Ticks go to the prop the block names, never as a stray `ticks` key its schema would refuse.
  assert.deepEqual(list!.props.tickFrames, [190 - 168, 230 - 168]);
  assert.equal(list!.props.ticks, undefined);
  assert.equal(list!.yieldCaptions, "below-card");
  assert.deepEqual(list!.anchor, { kind: "shoulder-right" });
  assert.deepEqual(list!.fx, { planHash: "c".repeat(64), effectId: "e1" });
  assert.equal(punch!.end.num - punch!.start.num, 21);
  // A camera's origin is a share of the frame: the median face point over the punch's own frames.
  assert.deepEqual(
    [punch!.props.originX, punch!.props.originY],
    [0.5, Number(((punch!.start.num * 4) / 1920).toFixed(4))],
  );
  assert.deepEqual(
    result.commands.map((c) => c.type),
    ["add-overlay", "add-overlay"],
  );
});

test("an anchor with no face in its window keeps the block's own position and warns", () => {
  const result = compileFxPlan(
    plan([effect({ block: "cam-punch", layer: "camera", class: "camera", durationMs: 700, anchor: { kind: "face" } })]),
    timeline(),
    { ...context, resolveAnchor: () => undefined },
  );
  assert.equal(result.overlays[0]!.props.originX, undefined);
  assert.match(result.warnings[0]!.message, /found no face/);
});

test("a transition the timeline cannot draw is excluded, and durations keep to the block's range", () => {
  const result = compileFxPlan(
    plan(
      [],
      [
        { afterClip: "K1", block: "frame-to-object", durationMs: 267 },
        { afterClip: "K1", block: "whip-pan", durationMs: 900 },
      ],
    ),
    timeline(),
    context,
  );
  assert.match(result.excluded[0]!.reason, /not a cut transition the timeline draws/);
  assert.equal(result.transitions[0]!.durationFrames, 16);
});

test("the FX compiler accepts bounded two-clip presentations and refuses a second effect on the same seam", () => {
  const placements = [
    { afterClip: "K1", block: "slice-panels", durationMs: 533, props: { count: 3, direction: "down" } },
    { afterClip: "K1", block: "noise-matte-wipe" },
  ];
  const result = compileFxPlan(plan([], placements), timeline(), context);
  assert.deepEqual(
    result.transitions.map((row) => row.block),
    ["slice-panels"],
  );
  assert.match(result.excluded[0]!.reason, /more than one/);
  const invalid = compileFxPlan(
    plan([], [{ afterClip: "K1", block: "pixel-resolve", props: { cell: 0.01 } }]),
    timeline(),
    context,
  );
  assert.equal(invalid.commands.length, 0);
  assert.match(invalid.excluded[0]!.reason, /properties: cell/);
});

test("transitions go on the cut after a picture clip, and only where both clips can hold them", () => {
  const result = compileFxPlan(
    plan(
      [],
      [
        { afterClip: "K1", block: "whip-pan", durationMs: 267 },
        { afterClip: "K2", block: "whip-pan" },
        { afterClip: "K9", block: "whip-pan" },
      ],
    ),
    timeline(),
    context,
  );
  assert.deepEqual(result.commands, [
    {
      type: "transition",
      trackId: "recording-picture",
      clipId: "K1",
      transition: { kind: "presentation", block: "whip-pan", duration: f(8) },
    },
  ]);
  assert.deepEqual(
    result.excluded.map((e) => e.id),
    ["t2", "t3"],
  );
  assert.ok(applyEdit(timeline(), result.commands[0]!));
});

test("the plan hash ignores review and key order; approval matches exactly", () => {
  const raw = plan([effect({})]);
  const hash = fxPlanHash(raw);
  const reordered = Object.fromEntries(Object.entries(raw).reverse()) as typeof raw;
  assert.equal(fxPlanHash(reordered), hash);
  const approved = FxPlanSchema.parse({
    ...raw,
    review: { reviewer: "user", reviewedAt: "2026-12-04T10:00:00Z", approvedFxHash: hash },
  });
  assert.equal(fxPlanHash(approved), hash);
  assert.equal(fxPlanApproved(approved), true);
  assert.equal(fxPlanApproved(FxPlanSchema.parse({ ...approved, intensity: 4 })), false);
  assert.throws(
    () => FxPlanSchema.parse({ ...raw, subject: "none", effects: [effect({ anchor: { kind: "face" } })] }),
    /no subject/,
  );
  assert.throws(() => FxPlanSchema.parse({ ...raw, effects: [effect({}), effect({})] }), /Duplicate effect/);
});

test("the reel-editing skill's example plan parses", () => {
  const example = JSON.parse(
    readFileSync(
      new URL("../.agents/skills/reel-editing/references/templates/fx-plan.example.json", import.meta.url),
      "utf8",
    ),
  );
  const parsed = FxPlanSchema.safeParse(example);
  assert.ok(parsed.success, parsed.success ? "" : JSON.stringify(parsed.error.issues.slice(0, 3)));
});

test("a match cut meets the two shots on the face: origin before the cut, target after it, unless the plan sets them", () => {
  const seen: { kind: string; startFrame: number }[] = [];
  // The first call asks for the outgoing face (the window ending on the cut), the second for the incoming one.
  const resolveAnchor = (anchor: { kind: string }, window: { startFrame: number; endFrame: number }) => {
    seen.push({ kind: anchor.kind, startFrame: window.startFrame });
    return seen.length % 2 ? { x: 540, y: 768 } : { x: 324, y: 960 };
  };
  const props = (transition: Record<string, unknown>) =>
    compileFxPlan(plan([], [{ afterClip: "K1", block: "match-cut", ...transition }]), timeline(), {
      ...context,
      resolveAnchor,
    }).transitions[0]?.props;
  assert.deepEqual(props({}), { originX: 0.5, originY: 0.4, toX: 0.3, toY: 0.5 });
  assert.ok(seen.every((call) => call.kind === "face"));
  assert.ok(seen[0]!.startFrame < seen[1]!.startFrame);
  assert.deepEqual(props({ props: { originX: 0.2, originY: 0.3 } }), {
    originX: 0.2,
    originY: 0.3,
    toX: 0.3,
    toY: 0.5,
  });
});

test("a block sized to the head receives the face's width and its rise to the skull top", () => {
  const result = compileFxPlan(
    plan([effect({ block: "behind-fan", layer: "behind-subject", class: "major", anchor: { kind: "face" } })]),
    timeline(),
    { ...context, resolveAnchor: () => ({ x: 540, y: 700, scale: 420, headRise: 310 }) },
  );
  const props = result.overlays[0]!.props;
  assert.deepEqual([props.anchorX, props.anchorY, props.faceWidth, props.headRise], [540, 700, 420, 310]);
  const without = compileFxPlan(
    plan([effect({ block: "behind-fan", layer: "behind-subject", class: "major", anchor: { kind: "face" } })]),
    timeline(),
    { ...context, resolveAnchor: () => ({ x: 540, y: 700, scale: 420 }) },
  );
  assert.equal(without.overlays[0]!.props.headRise, undefined);
});
