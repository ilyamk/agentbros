import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import {
  modes,
  profiles,
  referenceWindow,
  sequenceWindow,
  studyDefaults,
  studySchema,
  studyCues,
  imageAt,
  sourceFrame,
  needsMask,
} from "../src/motion/library/effects/reel-studies/plan";
import { transitions } from "../src/motion/library/effects/reel-studies/transitions";
import {
  Stage,
  type Brush,
  type Picture,
  portraitCrop,
  pictureSize,
} from "../src/motion/library/effects/reel-studies/stage";
import { previewFrames } from "../src/lib/library/preview-frames";

test("two source clocks include the unnumbered comment and exclude the social slate", () => {
  assert.equal(modes.length, 38);
  assert.equal(new Set(modes.map((m) => profiles[m].source)).size, 38);
  for (const series of ["A", "B"] as const) {
    let at = 0;
    for (const mode of modes.filter((m) => profiles[m].source.startsWith(series))) {
      const cue = referenceWindow(mode);
      assert.equal(cue.from, at, mode);
      const lengthFrames = cue.until - cue.from;
      const p = studySchema.parse({ ...studyDefaults(mode), lengthFrames });
      for (const cue of studyCues(p)) assert.ok(cue.frame >= 0 && cue.frame < lengthFrames);
      at = cue.until;
    }
    assert.equal(at, series === "A" ? 488 : 780);
  }
  assert.deepEqual(referenceWindow("comment-drop"), { series: "B", from: 261, until: 383 });
  assert.equal(profiles["layer-explode"].source, "B09");
  assert.equal(profiles["blow-away"].source, "B20");
});
test("source frames follow input rate and hold at both ends, including clone offsets", () => {
  const p = { ...studyDefaults("clone-row"), sourceStart: 30, sourceFrames: 6, sourceFps: 24 };
  assert.deepEqual(
    [-10, 0, 1, 2, 4, 5, 7, 9].map((f) => sourceFrame(p, f, 30)),
    [30, 30, 30, 31, 33, 34, 35, 35],
  );
  assert.equal(imageAt("plate/frame-%05d.jpg", 35), "plate/frame-00035.jpg");
  assert.equal(imageAt("face.png", 35), "face.png");
  assert.equal(imageAt("take/%d.png", 353), "take/353.png");
});
test("every study validates its defaults and source requirements and has ordered preview frames", () => {
  assert.doesNotThrow(() => z.toJSONSchema(studySchema, { unrepresentable: "any" }));
  for (const mode of modes) {
    const d = studyDefaults(mode);
    assert.deepEqual(studySchema.parse(d), d);
    const p = { ...d, plate: "source/%03d.jpg" };
    assert.equal(studySchema.safeParse(p).success, !needsMask(mode), mode);
    assert.equal(studySchema.safeParse({ ...p, matte: "matte/frame-%05d.png" }).success, true);
    const [a, b, c] = previewFrames({
      id: "reel-" + mode,
      defaultProps: d,
      durationInFrames: d.lengthFrames,
      cues: () => studyCues(d),
    });
    assert.ok(a! >= 0 && a! < b! && b! < c! && c! < d.lengthFrames);
  }
  const base = studyDefaults("layer-explode");
  for (const invalid of [
    { plate: "../take.jpg", matte: "a.png" },
    { clean: "https://example.org/bg.png" },
    { samples: [-1, 0, 1, 2] },
    { lengthFrames: 0 },
    { mode: "clone-row", matte: "mask/%03d.png" },
    { lines: ["only one"] },
    { images: [""] },
  ])
    assert.equal(studySchema.safeParse({ ...base, ...invalid }).success, false);
});
test("24 fps edits preserve the 30 fps source phase over a non-integral boundary", () => {
  const a = sequenceWindow("digital-zoom", 24),
    b = sequenceWindow("phone-mockup", 24);
  assert.equal(a.start + a.lengthFrames, b.start);
  const source = { ...studyDefaults("digital-zoom"), sourceFrames: 488 };
  assert.deepEqual(
    [b.start - 1, b.start].map((f) => sourceFrame(source, f, 24)),
    [131, 132],
  );
});

test("portrait plates and masks of different resolutions crop to the same field of view", () => {
  assert.deepEqual(portraitCrop(1080, 1920), { x: 0, y: 0, w: 1080, h: 1920 });
  assert.deepEqual(portraitCrop(1920, 1080), { x: 656.25, y: 0, w: 607.5, h: 1080 });
  assert.deepEqual(portraitCrop(960, 540), { x: 328.125, y: 0, w: 303.75, h: 540 });
  assert.deepEqual(portraitCrop(540, 1200), { x: 0, y: 120, w: 540, h: 960 });
});

test("hidden image sources use decoded dimensions while canvases use their backing store", () => {
  const portrait = { width: 540, height: 960 };
  assert.deepEqual(pictureSize({ width: 1, height: 2, naturalWidth: 540, naturalHeight: 960 }), portrait);
  assert.deepEqual(pictureSize(portrait), portrait);
});

test("blow away opens on the full plate and ends on the moving destination when supplied", () => {
  const props = studyDefaults("blow-away");
  const [plate, subject, room, next] = [{}, {}, {}, {}] as [Picture, Picture, Picture, Picture];
  const visible = (frame: number, destination: string) => {
    const stage = new Stage({} as Brush, { ...props, next: destination }, frame, plate, subject, room, next, []);
    let result: Picture | undefined;
    stage.image = (source, _scale, _dx, _dy, _blur, opacity = 1) => {
      if (opacity === 1) result = source;
    };
    transitions["blow-away"](stage);
    return result;
  };
  assert.equal(visible(0, "reverse/%03d.jpg"), plate);
  assert.equal(visible(props.lengthFrames - 1, "reverse/%03d.jpg"), next);
  assert.equal(visible(props.lengthFrames - 1, ""), room);
});
