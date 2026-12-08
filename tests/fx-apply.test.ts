import test from "node:test";
import assert from "node:assert/strict";
import { FxPlanSchema, fxPlanHash } from "../src/types/fx-plan";
import type { TimelineIR } from "../src/types/timeline";
import { applyEdit } from "../src/lib/timeline-ir/commands";
import { CHUNK_SIZE, clearFxCommands, planFxApply } from "../src/lib/fx/apply";
import type { FxBlockInfo } from "../src/lib/fx/compile";

const f = (num: number) => ({ num, den: 1 });
const words = Array.from({ length: 120 }, (_, i) => ({
  id: `w${i}`,
  text: `w${i}`,
  start: f(i * 5),
  end: f(i * 5 + 4),
}));
const clip = (id: string, start: number, src: number, captions = false) => ({
  id,
  assetId: "talk.mp4",
  start: f(start),
  source: { start: f(src), end: f(src + 300), timebase: f(30) },
  rate: f(1),
  transition: { kind: "cut" as const },
  captions: captions ? words.filter((w) => w.start.num >= src && w.end.num <= src + 300) : [],
});
const timeline = (): TimelineIR => ({
  version: 1,
  projectId: "fx-apply",
  timebase: f(30),
  tracks: [
    { id: "picture", kind: "visual", clips: [clip("K1", 0, 0), clip("K2", 300, 300)] },
    { id: "captions", kind: "captions", clips: [clip("K1", 0, 0, true), clip("K2", 300, 300, true)] },
  ],
});
const schema = { type: "object", properties: { text: { type: "string" } } };
const catalogue = [{ id: "stamp", category: "typography", propsSchema: schema }];
const blocks: Record<string, FxBlockInfo> = {
  stamp: { cues: () => [{ frame: 3, kind: "hit", sfx: "pop", weight: "hero" }], durationFor: () => 4 },
};
const plan = (count: number) =>
  FxPlanSchema.parse({
    version: 1,
    timelineRevision: 0,
    transcriptHash: `sha256:${"0".repeat(64)}`,
    intensity: 3,
    subject: "none",
    effects: Array.from({ length: count }, (_, i) => ({
      id: `e${i}`,
      block: "stamp",
      at: { word: `w${i * 2}` },
      layer: "above-captions",
      class: "accent",
      props: { text: "NO" },
      reason: "test",
    })),
    transitions: [{ afterClip: "K1", block: "whip-pan" }],
  });
const options = (p: ReturnType<typeof plan>) => ({
  planHash: fxPlanHash(p),
  block: (id: string) => blocks[id],
  cuesFor: (id: string) => blocks[id]?.cues({}) ?? [],
  catalogue,
  subjectTrack: false,
  sound: { pack: [{ kind: "pop" as const, file: "pop-1.wav", alignSec: 0, durationSec: 0.2 }] },
});
const run = (ir: TimelineIR, chunks: ReturnType<typeof planFxApply>["chunks"]) =>
  chunks.reduce((current, chunk) => applyEdit(current, chunk), ir);

test("applying a plan twice gives the same timeline", () => {
  const p = plan(5);
  const first = planFxApply(p, timeline(), options(p));
  const once = run(timeline(), first.chunks);
  assert.deepEqual(once, first.result);
  assert.equal(first.overlayCount, 5);
  assert.equal(first.transitionCount, 1);
  assert.ok(once.tracks.some((track) => track.id === "fx-sfx-1"));
  const second = planFxApply(p, once, options(p));
  assert.deepEqual(run(once, second.chunks), once);
});

test("clearing removes fx overlays, presentation cuts and fx sound tracks only", () => {
  const p = plan(3);
  const applied = run(timeline(), planFxApply(p, timeline(), options(p)).chunks);
  const withOwn = applyEdit(applied, {
    type: "add-overlay",
    overlay: { id: "hook", block: "stamp", props: {}, start: f(0), end: f(10), layer: "above-captions" },
  });
  const cleared = clearFxCommands(withOwn).reduce((ir, command) => applyEdit(ir, command), withOwn);
  assert.deepEqual(
    cleared.overlays?.map((overlay) => overlay.id),
    ["hook"],
  );
  assert.deepEqual(
    cleared.tracks.map((track) => track.id),
    ["picture", "captions"],
  );
  assert.equal(cleared.tracks[0]!.clips[0]!.transition.kind, "cut");
});

test("long plans go through the journal in batches of at most 100 commands", () => {
  const p = plan(60);
  const planned = planFxApply(p, timeline(), options(p));
  assert.ok(planned.chunks.length >= 1);
  for (const chunk of planned.chunks) assert.ok(chunk.type === "batch" && chunk.commands.length <= CHUNK_SIZE);
  assert.deepEqual(run(timeline(), planned.chunks), planned.result);
});

test("an overlay the catalogue refuses stops the whole apply before the journal", () => {
  const p = plan(1);
  assert.throws(() => planFxApply(p, timeline(), { ...options(p), catalogue: [] }), /unknown library block stamp/);
});
