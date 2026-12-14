import assert from "node:assert/strict";
import test from "node:test";
import { mkdirSync, readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { writeGallery } from "../src/lib/library/gallery";
import type { LibraryItem } from "../src/motion/library/types";
import { checkBrowserLog, editions } from "../src/lib/library/editions";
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

test("the film review set has three independent masters and distinct comparison paths", () => {
  const masters = editions.filter(([, id]) => id === "master");
  assert.deepEqual(
    masters.map(([name, , , scale]) => [name, scale]),
    [
      ["one-red-dot-L", 1],
      ["one-sentence-V", 1],
      ["surface-to-object-L", 1],
    ],
  );
  assert.equal(new Set(editions.map(([name, id]) => name + "-" + id)).size, 17);
});
test("a browser shader compilation failure invalidates an otherwise playable film", () => {
  assert.equal(checkBrowserLog("Program Info Log: Fragment shader is not compiled."), true);
  assert.equal(checkBrowserLog("THREE.WebGLProgram: Shader Error 0 - VALIDATE_STATUS false"), true);
  assert.equal(checkBrowserLog("THREE.WebGLRenderer initialised"), false);
});

test("the offline player honours the role and audio of each local take", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "edition-review-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const child of ["motion", "editions"]) mkdirSync(join(dir, child));
  writeFileSync(
    join(dir, "motion", "test-L.json"),
    JSON.stringify({ role: "experiment", audio: true, hero: 2, frames: 10 }),
  );
  writeFileSync(join(dir, "editions", "test-L-en.mp4"), "");
  writeFileSync(join(dir, "editions", "test-L-en.json"), JSON.stringify({ audio: false }));
  const page = writeGallery([{ id: "test", formats: ["landscape"], title: "</script>" } as LibraryItem], dir);
  const line = readFileSync(page, "utf8").split("const items = ")[1]!.split(";\n")[0]!;
  assert.ok(!line.includes("</script>"));
  const [clip] = JSON.parse(line)[0].clips;
  assert.equal(clip.role, "experiment");
  assert.equal(clip.audio, true);
  assert.equal(clip.variants.length, 1);
  assert.equal(clip.variants[0].audio, false);
  assert.equal(clip.master, undefined);
});

test(
  "the offline gallery releases each local comparison on replacement or close",
  {
    skip: process.env.RUN_GALLERY_E2E !== "1",
    timeout: 90000,
  },
  async (t) => {
    const { chromium } = await import("@playwright/test");
    const { pathToFileURL } = await import("node:url");
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const page = await browser.newPage({ reducedMotion: "reduce" });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(pathToFileURL("out/library/index.html").href);
    await page.locator("#hero button").first().click();
    const comparison = page.locator("video#b");
    const load = async () => {
      await page.locator("#local").setInputFiles("out/library/motion/one-red-dot-L.mp4");
      await page.waitForFunction(() => {
        const video = document.querySelector<HTMLVideoElement>("video#b");
        return video?.src.startsWith("blob:") && video.readyState >= 2;
      });
      assert.ok(await page.locator("#sync").isVisible());
      return comparison.evaluate((video) => (video as HTMLVideoElement).src);
    };
    const released = (url: string) =>
      page.evaluate(async (src) => {
        try {
          await fetch(src);
          return false;
        } catch {
          return true;
        }
      }, url);
    const first = await load();
    await page.locator("#compare").selectOption({ index: 1 });
    await page.waitForFunction(() => {
      const video = document.querySelector<HTMLVideoElement>("video#b");
      return video?.src.startsWith("file:") && video.readyState >= 2;
    });
    assert.ok(await released(first));
    const next = await load();
    await page.locator("#close").click();
    await page.waitForFunction(() => !document.querySelector("video#a")?.hasAttribute("src"));
    assert.ok(await released(next));
    assert.deepEqual(errors, []);
  },
);
