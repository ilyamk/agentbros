import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import {
  SOUND_PACKS,
  WALKTHROUGH_PRESETS,
  listTopicStyles,
  mergeStyle,
  resolveSounds,
  resolveStyle,
  writeTopicStyle,
} from "../src/lib/walkthrough/styles";
import { walkthroughStyleSchema } from "../src/types/walkthrough-style";

test("every preset parses, and none names a third-party brand", () => {
  for (const [id, preset] of Object.entries(WALKTHROUGH_PRESETS)) {
    const style = walkthroughStyleSchema.parse(preset.style);
    assert.ok(style.padding >= 0, id);
    assert.doesNotMatch(`${id} ${preset.description}`, /raycast|screen studio|apple|safari|iphone|macos/i);
  }
  assert.equal(resolveStyle(undefined).use, "studio");
});

test("overrides merge deeply, a background replaces the whole background, and the hash follows the content", () => {
  const base = resolveStyle({ use: "daylight" });
  const tuned = resolveStyle({
    use: "daylight",
    camera: { style: "spring" },
    background: { kind: "color", color: "#fff" },
  });
  assert.equal(tuned.style.camera.style, "spring");
  assert.equal(tuned.style.camera.vignette, base.style.camera.vignette, "siblings survive");
  assert.deepEqual(tuned.style.background, { kind: "color", color: "#fff" });
  assert.notEqual(tuned.hash, base.hash);
  assert.equal(resolveStyle({ use: "daylight" }).hash, base.hash);
  assert.deepEqual(mergeStyle({ a: { b: 1, c: 2 } }, { a: { b: 3 } }), { a: { b: 3, c: 2 } });
  assert.throws(() => resolveStyle({ use: "nope" }), /neither a preset/);
  assert.throws(() => walkthroughStyleSchema.parse({ frame: { kind: "safari" } }), "no named platform frame");
});

test("a topic style saved once renders every later video on that topic the same", () => {
  const root = mkdtempSync(path.join(tmpdir(), "walkthrough-style-"));
  const tuned = resolveStyle({ use: "midnight", padding: 0.05 }, root);
  writeTopicStyle(root, "billing-series", "demo:midnight", tuned.style, "2026-12-14T00:00:00.000Z");
  assert.deepEqual(listTopicStyles(root), ["billing-series"]);
  const reused = resolveStyle({ use: "billing-series" }, root);
  assert.equal(reused.source, "topic");
  assert.equal(reused.hash, tuned.hash);
  assert.equal(resolveStyle({ use: "billing-series", radius: 4 }, root).style.radius, 4);
  assert.throws(() => writeTopicStyle(root, "Bad Name", "x", tuned.style, "t"), /lowercase/);
});

test("sounds: packs name every event, off is silent, missing files are dropped with a warning", () => {
  for (const pack of Object.values(SOUND_PACKS))
    assert.deepEqual(Object.keys(pack).sort(), ["click", "error", "key", "open", "success", "type", "zoom"]);
  const root = mkdtempSync(path.join(tmpdir(), "walkthrough-sounds-"));
  const silent = resolveSounds(resolveStyle({ use: "minimal" }).style, root);
  assert.ok(Object.values(silent.sounds).every((v) => v === null));
  assert.equal(silent.warnings.length, 0);
  const missing = resolveSounds(resolveStyle({ use: "studio" }).style, root);
  assert.equal(missing.sounds.click, null);
  assert.equal(missing.warnings.length, 7);
});
