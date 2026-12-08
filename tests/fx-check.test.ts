import test from "node:test";
import assert from "node:assert/strict";
import type { LibraryOverlay } from "../src/motion/library/types";
import { FxPlanSchema } from "../src/types/fx-plan";
import type { TimelineIR } from "../src/types/timeline";
import { compileFxPlan, type FxBlockInfo } from "../src/lib/fx/compile";
import { boxMeetsFace, checkFx, coversFace, faceThroughCamera, type FxCheckContext } from "../src/lib/fx/check";
import { combineCameras } from "../src/motion/fx-camera";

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
    box: { x: 0.15, y: 0.505, w: 0.3, h: 0.09 },
    anchorProps: { x: "x", y: "y" },
  },
  edge: { layers: ["above-captions"], class: "accent", box: { x: 0, y: 0.02, w: 0.4, h: 0.05 } },
  punch: { layers: ["camera"], class: "camera" },
  behind: { layers: ["behind-subject"], class: "major", needsSubject: true },
  brackets: { layers: ["above-captions"], class: "accent", box: { x: 0.2, y: 0.18, w: 0.6, h: 0.4 }, boxKind: "ring" },
  tiles: { layers: ["above-captions"], class: "major", box: { x: 0, y: 0, w: 1, h: 1 }, boxKind: "picture" },
  split: { layers: ["camera"], class: "camera" },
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
  const findings = run(punch, { cameraPeak }, { intensity: 2 }, punched);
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

test("FX_CAPTION_COLLISION: a front card on the caption band that keeps the captions", () => {
  meta.low = { layers: ["above-captions"], class: "major", box: { x: 0.2, y: 0.65, w: 0.6, h: 0.1 } };
  assert.ok(codes(run([effect("e1", "low", "w2")])).includes("FX_CAPTION_COLLISION"));
  assert.ok(!codes(run([effect("e1", "low", "w2", { yieldCaptions: "hide" })])).includes("FX_CAPTION_COLLISION"));
  assert.ok(!codes(run([effect("e1", "card", "w2")])).includes("FX_CAPTION_COLLISION"));
  delete meta.low;
});

test("FX_DEAD_VISUAL: nothing new on screen for longer than the level allows", () => {
  const picture = timeline();
  picture.tracks.push({
    id: "picture",
    kind: "visual",
    clips: [
      {
        id: "V1",
        assetId: "talk.mp4",
        start: f(0),
        source: { start: f(0), end: f(900), timebase: f(30) },
        rate: f(1),
        transition: { kind: "cut" },
        captions: [],
      },
    ],
  } as TimelineIR["tracks"][number]);
  const sparse = run([effect("e1", "punch", "w1")], {}, { intensity: 4 }, picture);
  assert.ok(codes(sparse).includes("FX_DEAD_VISUAL"));
  const dense = run(
    ["w1", "w4", "w8", "w12", "w16", "w20", "w24", "w28"].map((word, i) => effect(`e${i}`, "punch", word)),
    {},
    { intensity: 4 },
    picture,
  );
  assert.ok(!codes(dense).includes("FX_DEAD_VISUAL"));
  assert.ok(!codes(run([effect("e1", "punch", "w1")], {}, { intensity: 2 }, picture)).includes("FX_DEAD_VISUAL"));
});

test("FX_SFX_REPEAT and FX_SFX_OFF_PEAK from the placed sounds", () => {
  const sound = (blockId: string, file: string, cueFrame: number, startFrame: number) => ({
    blockId,
    file,
    cueFrame,
    startFrame,
    durationInFrames: 12,
  });
  const found = codes(
    run([effect("e1", "punch", "w2")], {
      soundEvents: [
        sound("a", "whoosh.wav", 60, 58),
        sound("b", "whoosh.wav", 120, 118),
        sound("c", "hit.wav", 200, 230),
      ],
    }),
  );
  assert.ok(found.includes("FX_SFX_REPEAT"));
  assert.ok(found.includes("FX_SFX_OFF_PEAK"));
  const quiet = codes(
    run([effect("e1", "punch", "w2")], {
      soundEvents: [sound("a", "whoosh.wav", 60, 58), sound("b", "hit.wav", 120, 118)],
    }),
  );
  assert.ok(!quiet.includes("FX_SFX_REPEAT") && !quiet.includes("FX_SFX_OFF_PEAK"));
});

test("FX_FAKE_UI: an interface replica needs a dated reference, and a fresh one", () => {
  meta.chat = { layers: ["above-captions"], class: "major", ui: "dated-replica" };
  const missing = run([effect("e1", "chat", "w2")]);
  assert.equal(missing.find((x) => x.code === "FX_FAKE_UI")?.severity, "error");
  const source = {
    kind: "dated-replica",
    referencePath: "design-reference/screenshots/reel-ui/x.png",
    referenceDate: "2026-01-02",
  };
  const old = run([effect("e1", "chat", "w2", { source })], { today: "2026-12-05" });
  assert.equal(old.find((x) => x.code === "FX_FAKE_UI")?.severity, "warn");
  const fresh = run([effect("e1", "chat", "w2", { source: { ...source, referenceDate: "2026-12-01" } })], {
    today: "2026-12-05",
  });
  assert.ok(!codes(fresh).includes("FX_FAKE_UI"));
  delete meta.chat;
});

test("FX_UNSOURCED_NUMBER: a number beat's effect without a source fails", () => {
  const beats = [{ id: "b1", kind: "number", words: ["w2", "w3"] }];
  const bare = run([effect("e1", "card", "w2", { beat: "b1" })], {}, { beats });
  assert.equal(bare.find((x) => x.code === "FX_UNSOURCED_NUMBER")?.severity, "error");
  const spoken = run(
    [effect("e1", "card", "w2", { beat: "b1", source: { kind: "spoken", words: ["w2", "w3"] } })],
    {},
    { beats },
  );
  assert.ok(!codes(spoken).includes("FX_UNSOURCED_NUMBER"));
  assert.ok(!codes(run([effect("e1", "punch", "w2", { beat: "b1" })], {}, { beats })).includes("FX_UNSOURCED_NUMBER"));
});

test("FX_TRADEMARK: a brand's mark only where it is spoken, never in an ad", () => {
  meta["acc-logo-link"] = { layers: ["above-captions"], class: "accent" };
  const spoken = { kind: "spoken", words: ["w2", "w2"] };
  const wordFrame = (word: string) => Number(word.slice(1)) * 30;
  assert.equal(run([effect("e1", "acc-logo-link", "w2")]).find((x) => x.code === "FX_TRADEMARK")?.severity, "error");
  assert.ok(
    !codes(run([effect("e1", "acc-logo-link", "w2", { source: spoken })], { wordFrame })).includes("FX_TRADEMARK"),
  );
  const far = run([effect("e1", "acc-logo-link", "w9", { source: spoken })], { wordFrame });
  assert.equal(far.find((x) => x.code === "FX_TRADEMARK")?.severity, "warn");
  const ad = run([effect("e1", "acc-logo-link", "w2", { source: spoken })], { wordFrame }, { placement: "ad" });
  assert.equal(ad.find((x) => x.code === "FX_TRADEMARK")?.severity, "error");
  delete meta["acc-logo-link"];
});

test("FX_OVER_FACE reads a ring by its band and skips a picture layout; the face moves with the plan's camera", () => {
  const face = () => ({ cx: 0.5, cy: 0.4, w: 0.3, h: 0.2 });
  assert.deepEqual(run([effect("e1", "brackets", "w1")], { faceAt: face }), []);
  assert.equal(coversFace({ x: 0.2, y: 0.2, w: 0.6, h: 0.4 }, { cx: 0.3, cy: 0.4, w: 0.3, h: 0.2 }, "ring"), true);
  assert.deepEqual(codes(run([effect("e1", "tiles", "w1", { yieldCaptions: "hide" })], { faceAt: face })), []);
  // A split camera moves the face into the top half: a card on the bottom half no longer covers it.
  const low = { layers: ["above-captions"], class: "major", box: { x: 0.2, y: 0.55, w: 0.6, h: 0.2 } } as const;
  meta.low = { ...low, layers: [...low.layers] };
  const faceLow = () => ({ cx: 0.5, cy: 0.6, w: 0.3, h: 0.2 });
  assert.deepEqual(codes(run([effect("e1", "low", "w1", { yieldCaptions: "hide" })], { faceAt: faceLow })), [
    "FX_OVER_FACE",
  ]);
  const moved = run([effect("e1", "low", "w1", { yieldCaptions: "hide" }), effect("e2", "split", "w1")], {
    faceAt: faceLow,
    cameraOf: () => ({ scale: 1, x: 0, y: -0.3 }),
  });
  assert.deepEqual(codes(moved), []);
  // Through an inset card the face shrinks with it, and a point outside the card is off screen.
  const card = combineCameras([{ scale: 1, x: 0, y: 0, inset: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 } }]);
  const shown = faceThroughCamera(face(), card)!;
  assert.ok(Math.abs(shown.w - 0.15) < 1e-9 && Math.abs(shown.cx - 0.35) < 1e-9);
  assert.equal(faceThroughCamera({ cx: 1.2, cy: 0.4, w: 0.1, h: 0.1 }, card), undefined);
  delete meta.low;
});

test("FX_DEAD_VISUAL checks every stretch: a long one under a held effect no longer hides a shorter bare one", () => {
  const picture = timeline();
  picture.tracks.push({
    id: "picture",
    kind: "visual",
    clips: [
      {
        id: "V1",
        assetId: "talk.mp4",
        start: f(0),
        source: { start: f(0), end: f(900), timebase: f(30) },
        rate: f(1),
        transition: { kind: "cut" },
        captions: [],
      },
    ],
  } as TimelineIR["tracks"][number]);
  const findings = run(
    [
      effect("e0", "punch", "w0", { durationMs: 12_000 }),
      ...["w12", "w17", "w20", "w24", "w28"].map((word, i) => effect(`e${i + 1}`, "punch", word)),
    ],
    {},
    { intensity: 4 },
    picture,
  );
  const dead = findings.filter((finding) => finding.code === "FX_DEAD_VISUAL");
  assert.deepEqual(
    dead.map((finding) => finding.frame),
    [360],
  );
});

test("FX_IN_UI_ZONE: a word behind the subject whose top is under the platform's bar or past the frame", () => {
  meta.word = {
    layers: ["behind-subject"],
    class: "major",
    needsSubject: true,
    box: { x: 0.1, y: 0.3, w: 0.8, h: 0.1 },
  };
  const covered = { matteCovers: () => true };
  assert.deepEqual(run([effect("e1", "word", "w1")], covered), []);
  const high = run([effect("e1", "word", "w1")], { ...covered, boxOf: () => ({ x: 0.1, y: -0.02, w: 0.8, h: 0.1 }) });
  assert.deepEqual(codes(high), ["FX_IN_UI_ZONE"]);
  assert.match(high[0]!.message, /past the frame's edge/);
  const under = run([effect("e1", "word", "w1")], { ...covered, boxOf: () => ({ x: 0, y: 0.05, w: 1, h: 0.1 }) });
  assert.match(under[0]!.message, /top bar/);
  delete meta.word;
});

test("FX_CARD_OVERLAP: two front cards on the same pixels at once", () => {
  meta.chip = { layers: ["above-captions"], class: "accent", box: { x: 0.2, y: 0.42, w: 0.3, h: 0.05 } };
  const both = [effect("e1", "chip", "w1"), effect("e2", "chip", "w2")];
  const overlap = run(both);
  assert.deepEqual(codes(overlap), ["FX_CARD_OVERLAP"]);
  assert.equal(overlap[0]!.effectId, "e2");
  const sides = {
    boxOf: (_: string, props: Record<string, unknown>) => ({ x: props.right ? 0.55 : 0.15, y: 0.42, w: 0.25, h: 0.05 }),
  };
  const placedApart = [effect("e1", "chip", "w1"), effect("e2", "chip", "w2", { props: { right: true } })];
  assert.deepEqual(run(placedApart, sides), []);
  assert.deepEqual(run([effect("e1", "chip", "w1"), effect("e2", "chip", "w5")]), []);
  delete meta.chip;
});

test("FX_SFX_DROPPED and FX_SFX_UNCHECKED: lost sounds and a sound plan that did not build are reported", () => {
  const dropped = run([effect("e1", "card", "w1")], {
    droppedCues: [{ blockId: "stamp", cueFrame: 40, reason: "one impact per 6 s" }],
  });
  assert.deepEqual(codes(dropped), ["FX_SFX_DROPPED"]);
  assert.match(dropped[0]!.message, /stamp loses its sound at frame 40: one impact per 6 s/);
  assert.deepEqual(codes(run([effect("e1", "card", "w1")], { soundUnchecked: "no pack" })), ["FX_SFX_UNCHECKED"]);
});
