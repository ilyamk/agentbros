import test from "node:test";
import assert from "node:assert/strict";
import type { Cue } from "../src/motion/library/types";
import { FxPlanSchema } from "../src/types/fx-plan";
import type { TimelineIR, TimelineOverlay } from "../src/types/timeline";
import { applyEdit } from "../src/lib/timeline-ir/commands";
import type { PackSound } from "../src/lib/audio/cue-sounds";
import { INTENSITY_SOUND, packLanes, placedBlocksFromTimeline, planFxSound } from "../src/lib/fx/sound";

const f = (num: number, den = 1) => ({ num, den });
const clip = (id: string, start: number, src: number) => ({
  id,
  assetId: "talk.mp4",
  start: f(start),
  source: { start: f(src), end: f(src + 300), timebase: f(30) },
  rate: f(1),
  transition: { kind: "cut" as const },
  captions: [],
});
const pack: PackSound[] = [
  { kind: "pop", file: "pop-1.wav", alignSec: 0.01, durationSec: 0.4 },
  { kind: "tick", file: "tick-1.wav", alignSec: 0, durationSec: 0.1 },
  { kind: "hit", file: "hit-1.wav", alignSec: 0.02, durationSec: 1.2 },
  { kind: "whoosh", file: "whoosh-1.wav", alignSec: 0.3, durationSec: 0.8 },
];
const cues: Record<string, Cue[]> = {
  stamp: [
    { frame: 6, kind: "hit", sfx: "impact", weight: "hero" },
    { frame: 20, kind: "exit", sfx: "pop" },
  ],
  checklist: [
    { frame: 0, kind: "reveal", sfx: "pop", weight: "hero" },
    { frame: 10, kind: "click", sfx: "tick" },
  ],
};
const cuesFor = (block: string) => cues[block] ?? [];
const overlay = (id: string, block: string, start: number): TimelineOverlay => ({
  id: `fx-${id}`,
  block,
  props: {},
  start: f(start),
  end: f(start + 30),
  layer: "above-captions",
  fx: { planHash: "d".repeat(64), effectId: id },
});
const timeline = (overlays: TimelineOverlay[], cut = "whip-pan"): TimelineIR => {
  let ir: TimelineIR = {
    version: 1,
    projectId: "fx-sound",
    timebase: f(30),
    tracks: [{ id: "picture", kind: "visual", clips: [clip("K1", 0, 0), clip("K2", 300, 600)] }],
    overlays,
  };
  ir = applyEdit(ir, {
    type: "transition",
    trackId: "picture",
    clipId: "K1",
    transition: { kind: "presentation", block: cut, duration: f(6) },
  });
  return ir;
};
const plan = (intensity: number, effects: { id: string; block: string; sfx?: string }[]) =>
  FxPlanSchema.parse({
    version: 1,
    timelineRevision: 1,
    transcriptHash: `sha256:${"0".repeat(64)}`,
    intensity,
    subject: "present",
    effects: effects.map((effect) => ({
      at: { word: "w1" },
      layer: "above-captions",
      class: "accent",
      reason: "test",
      ...effect,
    })),
    transitions: [{ afterClip: "K1", block: "whip-pan" }],
  });
const options = { planHash: "d".repeat(64), cuesFor, pack, assetIdFor: (file: string) => `sfx:${file}` };

test("sounds land on their cue frame and lanes never overlap", () => {
  const ir = timeline([overlay("e1", "stamp", 30), overlay("e2", "checklist", 31), overlay("e3", "stamp", 400)]);
  const result = planFxSound(
    ir,
    plan(4, [
      { id: "e1", block: "stamp" },
      { id: "e2", block: "checklist" },
      { id: "e3", block: "stamp" },
    ]),
    options,
  );
  assert.ok(result.events.length >= 3);
  for (const event of result.events) {
    const sound = pack.find((item) => event.file.endsWith(`/${item.file}`))!;
    assert.ok(Math.abs(event.startFrame + Math.round(sound.alignSec * 30) - event.cueFrame) <= 1, event.id);
  }
  for (const lane of result.lanes)
    for (let index = 1; index < lane.length; index += 1)
      assert.ok(lane[index]!.startFrame >= lane[index - 1]!.startFrame + lane[index - 1]!.durationInFrames);
  const applied = result.commands.reduce((ir2, command) => applyEdit(ir2, command), ir);
  assert.ok(applied.tracks.some((track) => track.id === "fx-sfx-1"));
  const again = planFxSound(
    applied,
    plan(4, [
      { id: "e1", block: "stamp" },
      { id: "e2", block: "checklist" },
      { id: "e3", block: "stamp" },
    ]),
    options,
  );
  const twice = again.commands.reduce((ir2, command) => applyEdit(ir2, command), applied);
  assert.deepEqual(twice.tracks, applied.tracks, "applying twice gives the same sound tracks");
});

test("intensity sets scope: 1 transitions only, 2 quiet ticks, 3 hero cues without cut whooshes", () => {
  const ir = timeline([overlay("e1", "stamp", 30), overlay("e2", "checklist", 200)]);
  const effects = [
    { id: "e1", block: "stamp" },
    { id: "e2", block: "checklist" },
  ];
  const ids = (level: number) =>
    placedBlocksFromTimeline(ir, plan(level, effects), cuesFor).map((block) => block.blockId);
  assert.deepEqual(ids(1), ["cut:K1"]);
  const two = placedBlocksFromTimeline(ir, plan(2, effects), cuesFor);
  assert.ok(
    two
      .filter((block) => block.blockId.startsWith("fx-"))
      .every((block) => block.cues.every((cue) => ["pop", "tick", "click", undefined].includes(cue.sfx))),
  );
  assert.ok(
    two.some((block) => block.blockId === "cut:K1"),
    "level 2 keeps the cut whoosh",
  );
  assert.deepEqual(ids(3), ["fx-e1", "fx-e2", "cut:K1"]);
  const three = placedBlocksFromTimeline(ir, plan(3, effects), cuesFor);
  assert.ok(three.every((block) => block.cues.every((cue) => cue.weight === "hero" || cue.kind === "click")));
  assert.ok(ids(4).includes("cut:K1"));
  // A whip-pan or zoom-through moves the picture, so it sounds from level 1; hard cuts are never placed.
  assert.ok(Object.values(INTENSITY_SOUND).every((level) => level.cutWhoosh));
});

test("sfx none silences an effect with its reason; a named kind decides the hero cue", () => {
  const ir = timeline([overlay("e1", "stamp", 30), overlay("e2", "stamp", 200)]);
  const placed = placedBlocksFromTimeline(
    ir,
    plan(4, [
      { id: "e1", block: "stamp", sfx: "none" },
      { id: "e2", block: "stamp", sfx: "glass" },
    ]),
    cuesFor,
  );
  assert.ok(placed.find((block) => block.blockId === "fx-e1")!.cues.every((cue) => cue.silent));
  const hero = placed.find((block) => block.blockId === "fx-e2")!.cues.find((cue) => cue.weight === "hero")!;
  assert.deepEqual([hero.sfx, hero.decided], ["glass", true]);
});

test("the budget keeps one impact per window and planning is deterministic", () => {
  const ir = timeline([overlay("e1", "stamp", 30), overlay("e2", "stamp", 90)]);
  const effects = [
    { id: "e1", block: "stamp" },
    { id: "e2", block: "stamp" },
  ];
  const a = planFxSound(ir, plan(3, effects), options);
  assert.equal(a.events.filter((event) => event.sfx === "hit").length, 1);
  assert.ok(a.dropped.some((cue) => /budget/.test(cue.reason)));
  assert.deepEqual(planFxSound(ir, plan(3, effects), options), a);
  assert.deepEqual(packLanes([]), []);
});

test("auto sound follows the presentation: a cut flash hits, a whip-pan whooshes", () => {
  const sfxOf = (cut: string) =>
    placedBlocksFromTimeline(
      timeline([overlay("e1", "stamp", 30)], cut),
      plan(3, [{ id: "e1", block: "stamp" }]),
      cuesFor,
    ).find((block) => block.blockId === "cut:K1")?.cues[0]?.sfx;
  assert.equal(sfxOf("whip-pan"), "whoosh");
  assert.equal(sfxOf("cut-flash"), "impact");
});

test("a Studio presentation is a picture edit and does not request automatic sound", () => {
  const ir = applyEdit(timeline([overlay("e1", "stamp", 30)]), {
    type: "transition",
    trackId: "picture",
    clipId: "K1",
    transition: { kind: "presentation", block: "whip-pan", duration: f(9), source: "editor" },
  });
  assert.deepEqual(placedBlocksFromTimeline(ir, plan(1, []), cuesFor), []);
});
