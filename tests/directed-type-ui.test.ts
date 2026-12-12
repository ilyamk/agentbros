import assert from "node:assert/strict";
import test from "node:test";
import { pageAt } from "../src/lib/captions/pages";
import { phrasePages } from "../src/motion/library/captions/layout";
import {
  semanticWordDefaults,
  semanticWordDuration,
  semanticWordPreviewCues,
} from "../src/motion/library/typography/SemanticWord";
import {
  collisionGlyphs,
  collisionOffset,
  impactLandingOffset,
  resolveWordIntent,
  wordPose,
} from "../src/motion/library/typography/semantic-word-plan";
import {
  interfaceDiveCues,
  interfaceDiveDefaults,
  interfaceDiveDuration,
  interfaceDiveSchema,
} from "../src/motion/library/ui/interface-motion-plan";
import {
  centreOf,
  interfacePlaneAt,
  localAssetSchema,
  pointerAt,
  regionOutside,
  spreadAt,
} from "../src/motion/library/ui/interface-motion-plan";

test("word intent is explicit or exact, across Cyrillic and Latin, with a still fallback", () => {
  assert.equal(resolveWordIntent("«РОСТ!»", "auto"), "grow");
  assert.equal(resolveWordIntent("Together.", "auto"), "gather");
  assert.equal(resolveWordIntent("Точность и скорость", "auto"), "still");
  assert.equal(resolveWordIntent("Точность", "auto"), "align");
  assert.equal(resolveWordIntent("Pressure", "gather"), "gather");
  assert.deepEqual(collisionGlyphs("УДАР"), ["У", "Д", "А", "Р"]);
  for (const text of ["COДE👩‍💻", "office", "Мно́го", "واجهة", "Где мы?"]) assert.equal(collisionGlyphs(text), undefined);
  assert.equal(wordPose(3, 4, 24, "grow").opacity, 0);
  assert.ok(wordPose(4, 4, 24, "grow").scaleY < 1);
  assert.equal(wordPose(28, 4, 24, "grow").scaleY, 1);
  assert.ok(wordPose(4, 4, 24, "gather").tracking > wordPose(27, 4, 24, "gather").tracking);
  assert.ok(wordPose(4, 4, 24, "align").width > wordPose(27, 4, 24, "align").width);
  assert.deepEqual(wordPose(28, 4, 24, "grow"), wordPose(220, 4, 24, "grow"));
});

test("deterministic per-glyph impact contacts and hold line up with the catalogue cue", () => {
  const cues = semanticWordPreviewCues(semanticWordDefaults);
  assert.ok(cues.every((cue) => cue.frame >= 0 && cue.frame < semanticWordDuration(semanticWordDefaults)));
  const hit = cues.find((cue) => cue.kind === "hit")!;
  const lead = cues.filter((cue) => cue.kind === "reveal").at(-1)!.frame;
  const offset = hit.frame - lead;
  const frames = semanticWordDefaults.motionFrames;
  assert.equal(offset, impactLandingOffset(0, frames));
  assert.ok(collisionOffset(offset - 1, offset, frames, 0) < 0);
  assert.equal(collisionOffset(offset, offset, frames, 0), -0);
  assert.ok(collisionOffset(offset + 1, offset, frames, 0) < 0);
  assert.equal(collisionOffset(frames, offset, frames, 0), 0);
  const overlay = { ...semanticWordDefaults, ground: "transparent" };
  assert.equal(semanticWordPreviewCues(overlay).filter((cue) => cue.kind === "reveal").length, 1);
  assert.ok(semanticWordDuration(overlay) < semanticWordDuration(semanticWordDefaults));
});

test("authored phrase boundaries and silence survive page merging without retiming words", () => {
  const words = [
    { text: "Мы", start: 0.2, end: 0.42, speaker: "a" },
    { text: "растём", start: 0.43, end: 0.6, speaker: "a", emphasis: true },
    { text: "с", start: 0.62, end: 0.72, speaker: "a" },
    { text: "командой.", start: 0.82, end: 1, speaker: "a" },
    { text: "[pause]", start: 1, end: 1.9, kind: "event" as const },
    { text: "Yes.", start: 1.9, end: 2.1, speaker: "b" },
  ];
  const pages = phrasePages(words, { maxWords: 6, minPageSec: 0.8 }, { breakAt: [0.61], pauseMs: 400, tailSec: 0.19 });
  assert.deepEqual(
    pages.map((page) => page.words.length),
    [2, 2, 1],
  );
  assert.deepEqual(
    pages.flatMap((page) => page.words),
    words.filter((word) => word.kind !== "event"),
  );
  assert.equal(pages[0]!.end, 0.62);
  assert.equal(pages[1]!.end, 1.19);
  assert.equal(pageAt(pages, 1.5), null);
  assert.equal(pageAt(pages, 1.9)?.page.words[0]?.speaker, "b");
});

test("pointer decelerates to the target and the region remains in the same affine capture plane", () => {
  const { timing, control, result, pointerStart } = interfaceDiveDefaults;
  const at = pointerAt(timing.clickFrame, timing, pointerStart, control, 0.1);
  assert.deepEqual({ x: at.x, y: at.y }, centreOf(control));
  assert.equal(at.press, 1);
  assert.equal(pointerAt(timing.clickFrame - 1, timing, pointerStart, control, 0.1).press, 0);
  assert.equal(interfaceDiveCues(interfaceDiveDefaults)[0]!.frame, timing.clickFrame);
  assert.ok(interfaceDiveCues(interfaceDiveDefaults).at(-1)!.frame < interfaceDiveDuration(interfaceDiveDefaults));
  for (const viewport of [
    { width: 1920, height: 1080 },
    { width: 1080, height: 1920 },
  ]) {
    const capture = { width: 1120, height: 720 };
    const end = interfacePlaneAt(timing.holdUntil + timing.diveFrames, viewport, capture, result, timing);
    const centre = centreOf(result);
    assert.ok(Math.abs(end.left + centre.x * capture.width * end.scale - viewport.width / 2) < 1e-6);
    assert.ok(Math.abs(end.top + centre.y * capture.height * end.scale - viewport.height / 2) < 1e-6);
    assert.ok(result.width * capture.width * end.scale >= viewport.width - 1e-6);
    assert.ok(result.height * capture.height * end.scale >= viewport.height - 1e-6);
  }
  const outside = regionOutside(result).reduce((area, box) => area + box.width * box.height, 0);
  assert.ok(Math.abs(outside + result.width * result.height - 1) < 1e-8);
});

test("separable layers register again and prepared capture props disallow missing source space", () => {
  const start = 24,
    full = 60,
    close = 103,
    settle = 139;
  for (const index of [0, 2, 4]) {
    assert.equal(spreadAt(start, start, full, close, settle, index), 0);
    assert.equal(spreadAt(full, start, full, close, settle, index), 1);
    assert.equal(spreadAt(close, start, full, close, settle, index), 1);
    assert.equal(spreadAt(settle, start, full, close, settle, index), 0);
  }
  assert.ok(interfaceDiveSchema.safeParse(interfaceDiveDefaults).success);
  assert.equal(
    interfaceDiveSchema.safeParse({ ...interfaceDiveDefaults, control: { x: 0.9, y: 0.9, width: 0.2, height: 0.2 } })
      .success,
    false,
  );
  assert.equal(localAssetSchema.safeParse("projects/proof/../../capture.mp4").success, false);
  assert.equal(localAssetSchema.safeParse("projects/proof/assets/capture.mp4").success, true);
});
