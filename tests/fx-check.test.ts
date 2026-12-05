import test from "node:test";
import assert from "node:assert/strict";
import type { LibraryOverlay } from "../src/motion/library/types";
import { FxPlanSchema } from "../src/types/fx-plan";
import type { TimelineIR } from "../src/types/timeline";
import { compileFxPlan, type FxBlockInfo } from "../src/lib/fx/compile";
import { boxMeetsFace, checkFx, type FxCheckContext } from "../src/lib/fx/check";

const f = (num: number) => ({ num, den: 1 });
const ids = Array.from({ length: 30 }, (_, i) => `w${i}`);
const timeline = (): TimelineIR => ({
  version: 1,
  projectId: "fx-check",
  timebase: f(30),
  tracks: [
    {
      id: "captions",
      kind: "captions",
      clips: [
        {
          id: "K1",
          assetId: "caption:inline",
          start: f(0),
          source: { start: f(0), end: f(900), timebase: f(30) },
          rate: f(1),
          transition: { kind: "cut" },
          captions: ids.map((id, i) => ({ id, text: id, start: f(i * 30), end: f(i * 30 + 10) })),
        },
      ],
    },
  ],
});
const meta: Record<string, LibraryOverlay> = {
  card: { layers: ["above-captions"], class: "major", box: { x: 0.35, y: 0.3, w: 0.3, h: 0.2 } },
  "side-card": {
    layers: ["above-captions"],
    class: "major",
    box: { x: 0.15, y: 0.55, w: 0.3, h: 0.15 },
    anchorProps: { x: "x", y: "y" },
  },
  edge: { layers: ["above-captions"], class: "accent", box: { x: 0, y: 0.02, w: 0.4, h: 0.05 } },
  punch: { layers: ["camera"], class: "camera" },
  behind: { layers: ["behind-subject"], class: "major", needsSubject: true },
};
const info = (id: string): FxBlockInfo | undefined =>
  meta[id] ? { cues: () => [], durationFor: () => 45, overlay: meta[id] } : undefined;
const effect = (id: string, block: string, word: string, over: Record<string, unknown> = {}) => ({
  id,
  block,
  at: { word },
  layer: meta[block]?.layers[0] ?? "above-captions",
  class: meta[block]?.class ?? "accent",
  reason: "test",
  ...over,
});
const run = (
  effects: unknown[],
  extra: Partial<FxCheckContext> = {},
  planExtra: Record<string, unknown> = {},
  ir: TimelineIR = timeline(),
) => {
  const plan = FxPlanSchema.parse({
    version: 1,
    timelineRevision: 0,
    transcriptHash: `sha256:${"0".repeat(64)}`,
    intensity: 3,
    subject: "present",
    effects,
    ...planExtra,
  });
  const compiled = compileFxPlan(plan, ir, {
    block: info,
    planHash: "e".repeat(64),
    orphans: { transcriptIds: new Set(["gone"]) },
  });
  return checkFx(plan, ir, compiled, { overlayOf: (id) => meta[id], ...extra });
};
const codes = (findings: { code: string }[]) => findings.map((finding) => finding.code);

test("a clean plan passes", () => {
  assert.deepEqual(run([effect("e1", "side-card", "w1")]), []);
});

test("FX_ORPHANED_WORD and FX_EXCLUDED", () => {
  const findings = run([effect("e1", "card", "gone"), effect("e2", "nope", "w1")]);
  assert.deepEqual(codes(findings).sort(), ["FX_EXCLUDED", "FX_HOOK_LATE", "FX_ORPHANED_WORD"]);
  assert.match(findings.find((x) => x.code === "FX_ORPHANED_WORD")!.message, /cut-by-recut/);
});

test("FX_OVERLAP_MAJOR and FX_DENSITY", () => {
  assert.ok(codes(run([effect("e1", "card", "w1"), effect("e2", "side-card", "w2")])).includes("FX_OVERLAP_MAJOR"));
  const dense = run([effect("e1", "card", "w1"), effect("e2", "card", "w3"), effect("e3", "card", "w5")]);
  assert.deepEqual(codes(dense), ["FX_DENSITY"]);
});

test("FX_OVER_FACE: a front block on the face, past the grace frames; behind layers are exempt", () => {
  const face = () => ({ cx: 0.5, cy: 0.4, w: 0.3, h: 0.2 });
  assert.deepEqual(codes(run([effect("e1", "card", "w1")], { faceAt: face })), ["FX_OVER_FACE"]);
  assert.deepEqual(run([effect("e1", "side-card", "w1")], { faceAt: face }), []);
  assert.equal(boxMeetsFace({ x: 0.1, y: 0.1, w: 0.1, h: 0.1 }, face()), false);
});

test("FX_IN_UI_ZONE warns organically and FX_IN_AD_ZONE fails a paid placement", () => {
  assert.deepEqual(codes(run([effect("e1", "edge", "w1")])), ["FX_IN_UI_ZONE"]);
  const ad = run([effect("e1", "edge", "w1")], { zone: "ad" });
  assert.deepEqual(
    ad.map((x) => [x.code, x.severity]),
    [["FX_IN_AD_ZONE", "error"]],
  );
});

test("FX_ZOOM_OVER_2X multiplies overlapping camera moves", () => {
  const cameraPeak = (_block: string, props: Record<string, unknown>) => Number(props.scale);
  const two = [
    effect("e1", "punch", "w1", { props: { scale: 1.5 } }),
    effect("e2", "punch", "w2", { props: { scale: 1.5 } }),
  ];
  assert.deepEqual(codes(run(two, { cameraPeak })), ["FX_ZOOM_OVER_2X"]);
  assert.deepEqual(run([two[0]], { cameraPeak }), []);
});

test("FX_ZOOM_OVER_2X counts the recut's punch-in under a camera move, and a zoom-through's depth", () => {
  const cameraPeak = (_block: string, props: Record<string, unknown>) => Number(props.scale);
  const punched = timeline();
  punched.tracks.push({
    id: "picture",
    kind: "visual",
    clips: [
      {
        id: "C1",
        assetId: "sha256:" + "a".repeat(64),
        start: f(0),
        source: { start: f(0), end: f(900), timebase: f(30) },
        rate: f(1),
        transition: { kind: "cut" },
        captions: [],
        payload: { transform: { scale: 1.4 } },
      },
    ],
  });
  const punch = [effect("e1", "punch", "w1", { props: { scale: 1.5 } })];
  assert.deepEqual(run(punch, { cameraPeak }), []);
  const findings = run(punch, { cameraPeak }, {}, punched);
  assert.deepEqual(codes(findings), ["FX_ZOOM_OVER_2X"]);
  assert.match(findings[0]!.message, /1\.4× punch-in/);
  const dive = (depth?: number) =>
    codes(
      run(
        [],
        {},
        {
          transitions: [{ afterClip: "K1", block: "zoom-through", ...(depth ? { props: { depth } } : {}) }],
        },
      ),
    ).filter((code) => code === "FX_ZOOM_OVER_2X");
  assert.deepEqual(dive(), [], "the default depth stays under 2");
  assert.deepEqual(dive(7), ["FX_ZOOM_OVER_2X"]);
});

test("a block's own box from its props wins over the catalogue box", () => {
  const face = () => ({ cx: 0.5, cy: 0.4, w: 0.3, h: 0.2 });
  assert.deepEqual(run([effect("e1", "side-card", "w1")], { faceAt: face }), []);
  const onFace = { x: 0.4, y: 0.35, w: 0.2, h: 0.1 };
  assert.deepEqual(codes(run([effect("e1", "side-card", "w1")], { faceAt: face, boxOf: () => onFace })), [
    "FX_OVER_FACE",
  ]);
});

test("FX_NO_MATTE for behind-subject without a matted window", () => {
  assert.deepEqual(codes(run([effect("e1", "behind", "w1")])), ["FX_NO_MATTE"]);
  assert.deepEqual(run([effect("e1", "behind", "w1")], { matteCovers: () => true }), []);
});

test("FX_HOOK_LATE and FX_CTA_SHORT", () => {
  assert.deepEqual(codes(run([effect("e1", "side-card", "w5")])), ["FX_HOOK_LATE"]);
  const cta = run(
    [effect("e0", "side-card", "w1"), effect("e1", "side-card", "w20", { beat: "b1", durationMs: 1000 })],
    {},
    {
      beats: [{ id: "b1", kind: "cta", words: ["w20", "w22"] }],
    },
  );
  assert.deepEqual(codes(cta), ["FX_CTA_SHORT"]);
});
