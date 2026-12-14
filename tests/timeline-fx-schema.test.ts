import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { EditCommandSchema, TimelineIRSchema, TimelineOverlaySchema, type TimelineIR } from "../src/types/timeline";
import { applyEdit } from "../src/lib/timeline-ir/commands";
import { compileTimelineIR } from "../src/lib/timeline-ir/compiler";
import { clearFxCommands } from "../src/lib/fx/apply";
import { assertOverlayBlocks, rebaseOverlays } from "../src/lib/timeline-ir/overlays";

const f = (num: number, den = 1) => ({ num, den });
const clip = (id: string, start: number, sourceStart: number) => ({
  id,
  assetId: "talk.mp4",
  start: f(start),
  source: { start: f(sourceStart), end: f(sourceStart + 150), timebase: f(30) },
  rate: f(1),
  transition: { kind: "cut" as const },
  captions: [],
});
const base = (): TimelineIR => ({
  version: 1,
  projectId: "fx-demo",
  timebase: f(30),
  tracks: [
    { id: "visual", kind: "visual", clips: [clip("a", 0, 0), clip("b", 150, 300)] },
    { id: "voice", kind: "voiceover", clips: [clip("speech", 0, 0)] },
  ],
});
const sha = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

test("Studio can place adjacent presentations without changing speech, captions or the exact output interval", () => {
  const original = base();
  original.tracks[0]!.clips.push(clip("c", 300, 500));
  original.tracks[0]!.clips[0]!.captions = [{ id: "w", text: "Keep this line", start: f(5), end: f(16) }];
  const first = { type: "transition", trackId: "visual", clipId: "a" };
  const second = { ...first, clipId: "b" };
  const transitioning = applyEdit(original, {
    type: "batch",
    commands: [
      { ...first, transition: { kind: "presentation", block: "noise-matte-wipe", duration: f(11), source: "editor" } },
      {
        ...second,
        transition: {
          kind: "presentation",
          block: "pixel-resolve",
          duration: f(20),
          source: "editor",
          props: { cell: 0.065 },
        },
      },
    ],
  });
  const before = compileTimelineIR(original);
  const after = compileTimelineIR(transitioning);
  assert.equal(after.durationInFrames, before.durationInFrames);
  assert.deepEqual(after.tracks[1], before.tracks[1]);
  assert.deepEqual(
    after.tracks[0]!.clips.map(({ transition: _transition, ...c }) => c),
    before.tracks[0]!.clips.map(({ transition: _transition, ...c }) => c),
  );
  assert.deepEqual(clearFxCommands(transitioning), []);
  const short = base();
  short.tracks[0]!.clips[1]!.source.end = f(301);
  assert.throws(
    () =>
      applyEdit(short, {
        ...first,
        transition: { kind: "presentation", block: "noise-matte-wipe", duration: f(10), source: "editor" },
      }),
    /Invalid transition/,
  );
  for (const [block, duration, props, pattern] of [
    ["glyph-to-shape", f(12), {}, /Unsupported timeline transition/],
    ["cut-flash", f(9), {}, /Invalid transition duration/],
    ["zoom-through", f(12), { depth: 7 }, /Invalid transition properties/],
  ] as const)
    assert.throws(
      () =>
        applyEdit(original, {
          ...first,
          transition: { kind: "presentation", block, duration, props, source: "editor" },
        }),
      pattern,
    );
});
const whip = { kind: "presentation" as const, block: "whip-pan", duration: f(8) };

test("old timelines parse unchanged: the new optional fields add nothing", () => {
  const old = applyEdit(base(), {
    type: "add-overlay",
    overlay: {
      id: "hook",
      block: "type-hero-word",
      props: { text: "Stop" },
      start: f(0),
      end: f(60),
      layer: "above-captions",
    },
  });
  const parsed = TimelineIRSchema.parse(JSON.parse(JSON.stringify(old)));
  assert.equal(sha(parsed), sha(old));
  assert.equal("anchor" in parsed.overlays![0]!, false);
  assert.equal("yieldCaptions" in parsed.overlays![0]!, false);
  assert.equal("fx" in parsed.overlays![0]!, false);
});

test("anchor, yieldCaptions and fx origin round-trip and are bounded", () => {
  const overlay = {
    id: "pop",
    block: "behind-pop-word",
    props: {},
    start: f(30),
    end: f(60),
    layer: "behind-subject" as const,
    anchor: { kind: "above-head" as const, dy: -0.2, follow: true },
    yieldCaptions: "below-card" as const,
    fx: { planHash: "a".repeat(64), effectId: "e1" },
  };
  assert.deepEqual(TimelineOverlaySchema.parse(overlay), overlay);
  assert.throws(() => TimelineOverlaySchema.parse({ ...overlay, anchor: { kind: "nose" } }));
  assert.throws(() => TimelineOverlaySchema.parse({ ...overlay, anchor: { kind: "face", dx: 4 } }));
  assert.throws(() => TimelineOverlaySchema.parse({ ...overlay, fx: { planHash: "x", effectId: "e1" } }));
  const withPop = applyEdit(base(), { type: "add-overlay", overlay });
  const moved = applyEdit(withPop, {
    type: "update-overlay",
    overlayId: "pop",
    anchor: { kind: "chin" },
    yieldCaptions: "hide",
  });
  assert.deepEqual(moved.overlays![0]!.anchor, { kind: "chin" });
  assert.equal(moved.overlays![0]!.yieldCaptions, "hide");
  assert.deepEqual(moved.overlays![0]!.fx, overlay.fx);
});

test("rebaseOverlays keeps anchor, yieldCaptions and fx origin", () => {
  const overlay = {
    id: "stamp",
    block: "stamp",
    props: {},
    start: f(200),
    end: f(240),
    layer: "above-captions" as const,
    anchor: { kind: "shoulder-left" as const },
    yieldCaptions: "hide" as const,
    fx: { planHash: "b".repeat(64), effectId: "e7" },
  };
  const [rebased] = rebaseOverlays([overlay], [{ start: f(150), end: f(300), at: f(0) }]) ?? [];
  assert.ok(rebased);
  assert.deepEqual(rebased.anchor, overlay.anchor);
  assert.equal(rebased.yieldCaptions, "hide");
  assert.deepEqual(rebased.fx, overlay.fx);
});

test("presentation transitions are validated like fades: next clip, butt joint, length, visual track", () => {
  const ok = applyEdit(base(), { type: "transition", trackId: "visual", clipId: "a", transition: whip });
  assert.deepEqual(ok.tracks[0]!.clips[0]!.transition, whip);
  assert.equal(compileTimelineIR(ok).durationInFrames, 300);
  assert.throws(
    () => applyEdit(base(), { type: "transition", trackId: "visual", clipId: "b", transition: whip }),
    /transition/i,
  );
  assert.throws(
    () => applyEdit(base(), { type: "transition", trackId: "voice", clipId: "speech", transition: whip }),
    /visual tracks|transition/i,
  );
  assert.throws(
    () =>
      applyEdit(base(), {
        type: "transition",
        trackId: "visual",
        clipId: "a",
        transition: { ...whip, duration: f(200) },
      }),
    /transition/i,
  );
  assert.throws(
    () => applyEdit(ok, { type: "trim", trackId: "visual", clipId: "a", start: f(0), end: f(5) }),
    /Invalid transition/,
  );
  assert.throws(() =>
    EditCommandSchema.parse({
      type: "transition",
      trackId: "visual",
      clipId: "a",
      transition: { ...whip, block: "Whip Pan" },
    }),
  );
});

test("remove-track removes only generated fx- sound tracks", () => {
  const withFx = applyEdit(base(), {
    type: "add-track",
    track: { id: "fx-sfx-1", kind: "sfx", clips: [] },
  });
  const removed = applyEdit(withFx, { type: "remove-track", trackId: "fx-sfx-1" });
  assert.deepEqual(
    removed.tracks.map((track) => track.id),
    ["visual", "voice"],
  );
  assert.throws(() => applyEdit(base(), { type: "remove-track", trackId: "voice" }), /Only generated fx- sound/);
  assert.throws(() => applyEdit(base(), { type: "remove-track", trackId: "fx-none" }), /Track not found/);
  const fxVisual = applyEdit(base(), { type: "add-track", track: { id: "fx-plate", kind: "visual", clips: [] } });
  assert.throws(() => applyEdit(fxVisual, { type: "remove-track", trackId: "fx-plate" }), /Only generated fx- sound/);
  assert.throws(() => EditCommandSchema.parse({ type: "remove-track", trackId: "fx-sfx-1", extra: 1 }));
});

test("fx layers need the block to declare them; behind-subject and anchors need a subject track", () => {
  const items = [
    {
      id: "cam-punch",
      category: "camera",
      propsSchema: { type: "object", properties: {} },
      overlay: { layers: ["camera"] },
    },
    {
      id: "behind-pop-word",
      category: "typography",
      propsSchema: { type: "object", properties: {} },
      overlay: { layers: ["behind-subject", "above-captions"] },
    },
    { id: "type-hero-word", category: "typography", propsSchema: { type: "object", properties: {} } },
  ];
  const timeline = (overlay: Record<string, unknown>): TimelineIR => ({
    ...base(),
    overlays: [{ id: "o", props: {}, start: f(0), end: f(30), ...overlay } as never],
  });
  assertOverlayBlocks(timeline({ block: "cam-punch", layer: "camera" }), items);
  assert.throws(
    () => assertOverlayBlocks(timeline({ block: "type-hero-word", layer: "camera" }), items),
    /does not declare the camera layer/,
  );
  assert.throws(
    () => assertOverlayBlocks(timeline({ block: "cam-punch", layer: "above-captions" }), items),
    /cannot stand over a picture/,
  );
  assert.throws(
    () => assertOverlayBlocks(timeline({ block: "behind-pop-word", layer: "behind-subject" }), items),
    /needs the subject track/,
  );
  assertOverlayBlocks(timeline({ block: "behind-pop-word", layer: "behind-subject" }), items, undefined, {
    subjectTrack: true,
  });
  assert.throws(
    () =>
      assertOverlayBlocks(
        timeline({ block: "type-hero-word", layer: "above-captions", anchor: { kind: "face" } }),
        items,
      ),
    /anchor face needs the subject track/,
  );
});

test("moving presentations validate both source handles after a trim or a speed change", async () => {
  const { assertMovingHandles } = await import("../src/lib/timeline-ir/handles");
  const timeline = applyEdit(base(), {
    type: "transition",
    trackId: "visual",
    clipId: "a",
    transition: {
      kind: "presentation",
      block: "noise-matte-wipe",
      duration: f(11),
      source: "editor",
      handles: "source",
    },
  });
  const verify = (durationSec: number) =>
    assertMovingHandles([compileTimelineIR(timeline)], { "talk.mp4": { kind: "video", durationSec } });
  verify(20);
  assert.throws(() => verify(5), /frame-exact/);
  timeline.tracks[0]!.clips[1]!.source = { start: f(0), end: f(150), timebase: f(30) };
  assert.throws(() => verify(20), /frame-exact/);
});
