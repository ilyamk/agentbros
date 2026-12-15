import assert from "node:assert/strict";
import test from "node:test";
import type { FaceId } from "../src/motion/library/captions/faces";
import {
  CONDENSE_FRAMES,
  entryAt,
  GHOST_INK_FRAMES,
  IGNITE_FRAMES,
  igniteDropout,
  inkProgress,
  planCaptionFrame,
  presetLayout,
  type Measure,
} from "../src/motion/library/captions/plan";
import { SAMPLE_EN, SAMPLE_RU } from "../src/motion/library/captions/sample";
import { CAPTION_PRESETS, captionStyleSchema, type CaptionStyleProps } from "../src/motion/library/captions/style";

const fakeMeasure: Measure = {
  width: (text: string, face: FaceId) => text.length * (face === "extra-condensed" ? 0.4 : 0.6),
  ascent: () => 0.95,
  descent: () => 0.25,
};

const NEW = ["haze-soft", "neon-sign", "ghost-ink"] as const;
const props = (id: (typeof NEW)[number], words = SAMPLE_EN): CaptionStyleProps =>
  captionStyleSchema.parse({ ...CAPTION_PRESETS[id], words });
const frameOf = (seconds: number) => Math.round(seconds * 30);

test("the three new entries stay on the voice: at most 8 frames each", () => {
  assert.ok(CONDENSE_FRAMES <= 8 && IGNITE_FRAMES <= 8 && GHOST_INK_FRAMES <= 8);
  for (const entry of ["condense", "ignite"] as const) {
    const settled = entryAt(entry, 10 + 8, 10, 30);
    assert.deepEqual([settled.opacity, settled.scale, settled.riseEm, settled.blurEm], [1, 1, 0, 0], entry);
  }
  assert.equal(inkProgress(9, 10), 0);
  assert.equal(inkProgress(10 + GHOST_INK_FRAMES, 10), 1);
});

test("condense: blur to sharp, a small rise and a tint, all falling monotonically", () => {
  const steps = Array.from({ length: CONDENSE_FRAMES + 1 }, (_, f) => entryAt("condense", 20 + f, 20, 30));
  assert.ok(steps[0]!.blurEm > 0.05 && steps[0]!.riseEm > 0.2 && steps[0]!.tint === 1);
  for (let i = 1; i < steps.length; i++) {
    assert.ok(steps[i]!.blurEm <= steps[i - 1]!.blurEm && steps[i]!.riseEm <= steps[i - 1]!.riseEm);
    assert.ok(steps[i]!.tint! <= steps[i - 1]!.tint! && steps[i]!.opacity >= steps[i - 1]!.opacity);
  }
  assert.equal(steps.at(-1)!.tint, 0);
});

test("ignite: exactly one seeded dropout frame inside the strike, the same every time", () => {
  for (const at of [0, 7, 13, 42, 99]) {
    const d = igniteDropout(at);
    assert.ok(d >= 1 && d <= 3);
    assert.equal(igniteDropout(at), d);
    const opacities = Array.from({ length: IGNITE_FRAMES }, (_, f) => entryAt("ignite", at + f, at, 30).opacity);
    assert.equal(opacities.filter((o) => o < 0.3).length, 1, `${at}: ${opacities.join(",")}`);
    assert.ok(opacities[0]! > 0 && opacities[0]! < 1);
  }
});

test("neon-sign: only the last spoken word glows, in the accent", () => {
  const p = props("neon-sign");
  const layout = presetLayout(p, 1080, 1920);
  for (const page of layout.pages)
    for (const [index, word] of page.words.entries()) {
      // Settled: the strike is over and the previous word's glow has faded.
      const frame = frameOf(word.start) + IGNITE_FRAMES + 1;
      if (frame >= frameOf(page.words[index + 1]?.start ?? page.end)) continue;
      const plan = planCaptionFrame(p, layout, fakeMeasure, frame, 30, 1920)!;
      const glowing = plan.words.flatMap((w, i) => (w.glow && w.glow.strength > 0.05 ? [i] : []));
      assert.deepEqual(glowing, [index], `${word.text}`);
      assert.equal(plan.words[index]!.glow!.colour, "#FF3EA5");
    }
});

test("ghost-ink: the whole page stands dim from its first frame and each word inks over 4 frames", () => {
  const p = props("ghost-ink");
  const layout = presetLayout(p, 1080, 1920);
  const page = layout.pages[0]!;
  const first = planCaptionFrame(p, layout, fakeMeasure, Math.ceil(page.start * 30), 30, 1920)!;
  assert.equal(first.page.opacity, 1);
  assert.equal(first.words.length, page.words.length);
  for (const w of first.words) {
    assert.equal(w.opacity, 1);
    assert.equal(w.ink?.ghostOpacity, 0.35);
  }
  const at = frameOf(page.words[1]!.start);
  const mid = planCaptionFrame(p, layout, fakeMeasure, at + 2, 30, 1920)!;
  assert.ok(mid.words[1]!.ink!.progress > 0 && mid.words[1]!.ink!.progress < 1);
  assert.equal(mid.words[0]!.ink!.progress, 1);
  assert.equal(mid.words[2]!.ink!.progress, 0);
});

test("no reflow: every word slot of the new presets is fixed for the whole page, in English and Russian", () => {
  for (const id of NEW)
    for (const words of [SAMPLE_EN, SAMPLE_RU]) {
      const p = props(id, words);
      const layout = presetLayout(p, 1080, 1920);
      for (const page of layout.pages) {
        const slots = new Map<string, string>();
        for (let frame = Math.ceil(page.start * 30); frame < Math.floor(page.end * 30); frame++) {
          const plan = planCaptionFrame(p, layout, fakeMeasure, frame, 30, 1920);
          if (!plan) continue;
          for (const w of plan.words) {
            const slot = JSON.stringify([w.left, w.top, w.width, w.height, w.fontSize]);
            assert.equal(slots.get(w.key) ?? slot, slot, `${id} ${w.text} frame ${frame}`);
            slots.set(w.key, slot);
          }
        }
      }
    }
});

test("ghost-ink: each word's wipe steps on its first spoken frame, whichever way its start rounds", () => {
  const p = props("ghost-ink");
  const layout = presetLayout(p, 1080, 1920);
  let roundedUp = 0;
  for (const page of layout.pages)
    for (const [index, word] of page.words.entries()) {
      // The first frame the planner counts the word as spoken: frame / 30 + offset >= start.
      let f = Math.ceil((word.start - p.startOffsetSec) * 30);
      while (f / 30 + p.startOffsetSec < word.start) f++;
      while ((f - 1) / 30 + p.startOffsetSec >= word.start) f--;
      if (Math.round((word.start - p.startOffsetSec) * 30) === f) roundedUp++;
      const at = (frame: number) => {
        const time = frame / 30 + p.startOffsetSec;
        if (time < page.start || time >= page.end) return undefined;
        return planCaptionFrame(p, layout, fakeMeasure, frame, 30, 1920)?.words[index]?.ink?.progress;
      };
      const first = at(f);
      if (first === undefined) continue;
      assert.ok(first > 0, `${word.text}: inked on its first spoken frame (${first})`);
      const before = at(f - 1);
      if (before !== undefined) assert.equal(before, 0, `${word.text}: not inked before it is spoken`);
      const done = at(f + GHOST_INK_FRAMES - 1);
      if (done !== undefined) assert.equal(done, 1, `${word.text}: fully inked after ${GHOST_INK_FRAMES} frames`);
    }
  assert.ok(roundedUp > 0, "the sample has words whose start rounds up to their first spoken frame");
});
