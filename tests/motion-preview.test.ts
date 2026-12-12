import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { sha256File } from "../src/lib/shared-assets";
import { pictureEvidence } from "../src/lib/library/verify-motion";
import { centredReelAnchor, FORMAT_SIZE, previewDuration } from "../src/motion/library/types";
import { isCurrentLoop } from "../src/lib/library/motion-preview";
import { previewFrames } from "../src/lib/library/preview-frames";
import { sentenceDefaults, sentenceFrame, sentenceCues } from "../src/motion/library/scenes/sentence-plan";
import { directCue, planCueSounds } from "../src/lib/audio/cue-sounds";

test("posters are anchored at a composed event and maintain an in and an out", () => {
  const base = { id: "match-cut", durationInFrames: 90, defaultProps: {} };
  assert.deepEqual(previewFrames(base), [47, 48, 59]);
  assert.deepEqual(previewFrames({ ...base, id: "frame-to-object", durationInFrames: 120 }), [22, 36, 108]);
  assert.equal(
    previewFrames({ ...base, id: "test", previewLead: 5, cues: () => [{ kind: "hit", frame: 30, weight: "hero" }] })[1],
    38,
  );
  for (let count = 3; count <= 360; count++) {
    const [a, b, c] = previewFrames({ ...base, id: "test", cues: () => [{ kind: "land", frame: count - 2 }] }, count);
    assert.ok(a! >= 0 && a! < b! && b! < c! && c! < count);
  }
});
test("an interrupted or stale render cannot validate a previous preview", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "review-cache-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const stem = join(dir, "preview");
  assert.equal(isCurrentLoop(stem, "a", "b"), false);
  writeFileSync(stem + ".mp4", "take");
  writeFileSync(stem + ".json", JSON.stringify({ key: "a", revision: "b", sha256: sha256File(stem + ".mp4") }));
  assert.equal(isCurrentLoop(stem, "a", "b"), true);
  assert.equal(isCurrentLoop(stem, "a", "c"), false);
  writeFileSync(stem + ".failed.json", "{}");
  assert.equal(isCurrentLoop(stem, "a", "b"), false);
  rmSync(stem + ".failed.json");
  writeFileSync(stem + ".mp4", "changed");
  assert.equal(isCurrentLoop(stem, "a", "b"), false);
});
test("each monthly print is counted once and all three edits return to the same line", () => {
  const plan = (f: number) => sentenceFrame(f, sentenceDefaults);
  assert.equal(plan(75).showWord, true);
  assert.equal(plan(162).showPrints, false);
  assert.equal(plan(163).showPrints, true);
  for (let f = 194; f < 270; f++) assert.equal(plan(f).count, Math.min(12, Math.floor((f - 192) / 3)));
  for (const language of ["ru", "en"] as const) {
    const cut = sentenceFrame(300, { language, edit: "captions" });
    assert.deepEqual(cut, sentenceFrame(300, { language, edit: "energetic" }));
    assert.equal(sentenceFrame(212, { language, edit: "captions" }).showPrints, false);
  }
  assert.equal(sentenceCues(sentenceDefaults).find((c) => c.weight === "hero")?.frame, 228);
});
test("material direction honours audition decisions, rest intervals and quiet takes", () => {
  const tick = { kind: "hit" as const, frame: 12, sfx: "tick" as const, foley: { material: "switch" as const } };
  assert.equal(directCue(tick).sfx, "click");
  assert.equal(directCue({ ...tick, decided: true }).sfx, "tick");
  const { events, dropped, silences } = planCueSounds(
    [
      {
        blockId: "test",
        startFrame: 10,
        cues: [
          { ...tick, quiet: { from: 15, until: 23, reason: "line" } },
          { ...tick, frame: 24, foley: { material: "paper", treatment: "silence" } },
          { ...tick, frame: 36 },
        ],
      },
    ],
    { fps: 30, durationInFrames: 80, pack: [{ file: "switch.wav", kind: "click", alignSec: 0, durationSec: 0.2 }] },
  );
  assert.equal(silences.length, 1);
  assert.match(dropped[0]!.reason, /line/);
  assert.equal(events.length, 1);
  assert.equal(events[0]!.startFrame, 46);
});

test("an empty mount fails verification, while a short flash may accompany a visible picture", () => {
  const take = new Uint8Array(48 * 32 * 3);
  assert.throws(() => pictureEvidence(take, 3, 1), /No visible subject/);
  assert.throws(() => pictureEvidence(take, 4, 1), /Expected 4/);
  take.fill(250, 48 * 32, 48 * 32 * 1.5);
  assert.deepEqual(pictureEvidence(take, 3, 1), { flatFrames: 2, heroContrast: 125 });
});
test("the same centred reel anchor lands inside the frame in every preview format", () => {
  for (const format of ["vertical", "landscape", "square"] as const) {
    const { width, height } = FORMAT_SIZE[format];
    assert.equal((centredReelAnchor(format).anchorY * width) / 1080, height / 2);
  }
  const op = { durationInFrames: 40, defaultProps: {}, durationForProps: () => 40 };
  assert.equal(previewDuration({ ...op, previewLead: 6, previewTail: 6 }), 52);
  assert.equal(previewDuration({ ...op, durationInFrames: 52, previewLead: 6, previewTail: 6 }), 52);
  assert.equal(previewDuration(op), 40);
});
