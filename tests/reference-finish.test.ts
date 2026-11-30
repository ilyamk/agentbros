import test from "node:test";
import assert from "node:assert/strict";
import {
  compareFinish,
  finishRecipes,
  frameTone,
  framesFlicker,
  pairChroma,
  pairNoise,
  type Frame,
} from "../src/lib/reference/finish";
import type { ReferenceFinish } from "../src/types/reference";

// A seeded generator so the synthetic frames are the same on every run.
function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}
const gaussian = (next: () => number) => Math.sqrt(-2 * Math.log(next() || 1e-9)) * Math.cos(2 * Math.PI * next());

function frame(width: number, height: number, pixel: (x: number, y: number) => [number, number, number]): Frame {
  const data = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixel(x, y);
      const at = (y * width + x) * 3;
      data[at] = Math.max(0, Math.min(255, Math.round(r)));
      data[at + 1] = Math.max(0, Math.min(255, Math.round(g)));
      data[at + 2] = Math.max(0, Math.min(255, Math.round(b)));
    }
  return { width, height, data };
}
const grey = (value: number): [number, number, number] => [value, value, value];

test("finish tone reads contrast, crushed blacks and a vignette from the pixels", () => {
  const flat = frameTone(frame(160, 90, () => grey(128)));
  assert.equal(flat.contrast, 0);
  assert.equal(flat.crushedShare, 0);
  const halves = frameTone(frame(160, 90, (x) => grey(x < 80 ? 0 : 255)));
  assert.ok(halves.contrast > 200, `contrast ${halves.contrast}`);
  assert.ok(halves.crushedShare > 0.4 && halves.clippedShare > 0.4);
  const vignette = frameTone(
    frame(160, 90, (x, y) => grey(200 * (1 - 0.6 * Math.hypot((x - 80) / 80, (y - 45) / 45) ** 2))),
  );
  assert.ok(vignette.cornerToCentre < 0.85, `corner to centre ${vignette.cornerToCentre}`);
});

test("finish noise tells live grain from a static paper texture and a clean frame", () => {
  const width = 256;
  const height = 144;
  const paper = (() => {
    const next = seeded(7);
    return Array.from({ length: width * height }, () => 6 * gaussian(next));
  })();
  const grain = (seed: number) => {
    const next = seeded(seed);
    return frame(width, height, () => grey(128 + 6 * gaussian(next)));
  };
  const textured = frame(width, height, (x, y) => grey(128 + paper[y * width + x]!));
  const clean = frame(width, height, () => grey(128));

  const live = pairNoise(grain(1), grain(2));
  assert.equal(live?.kind, "animated grain");
  const still = pairNoise(textured, textured);
  assert.equal(still?.kind, "static texture");
  assert.ok(still!.spatial > 3, `spatial ${still!.spatial}`);
  assert.equal(pairNoise(clean, clean)?.kind, "clean");
});

test("finish chroma finds a red fringe shifted two pixels and no fringe on aligned channels", () => {
  const width = 200;
  const height = 120;
  // Soft edges, as a lens gives: a hard one-pixel step makes two shifts tie on every other column.
  const bars = (x: number) => 130 + 90 * Math.sin((2 * Math.PI * x) / 24);
  const aligned = frame(width, height, (x) => grey(bars(x)));
  const shifted = frame(width, height, (x) => [bars(x - 2), bars(x), bars(x)]);
  const none = pairChroma(aligned, aligned);
  assert.ok(none && none.offsetPx < 0.3, `aligned offset ${none?.offsetPx}`);
  const fringe = pairChroma(shifted, shifted);
  assert.ok(fringe && Math.abs(Math.abs(fringe.red.x) - 2) < 0.4, `red x ${fringe?.red.x}`);
  assert.ok(fringe!.offsetPx >= 1.6 && fringe!.jitterPx < 0.2);
});

test("finish flicker counts alternating exposure jumps and ignores held frames and a slow drift", () => {
  const level = (value: number, tint = 0) => frame(32, 18, () => [value + tint, value, value]);
  const flicker = framesFlicker([level(100), level(110), level(100, 6), level(110), level(100)]);
  assert.ok(flicker && flicker.luma >= 5 && flicker.alternating === 1, JSON.stringify(flicker));
  const drift = framesFlicker([level(100), level(101), level(102), level(103)]);
  assert.ok(drift && drift.luma < 3 && drift.alternating === 0);
  assert.equal(framesFlicker([level(100), level(100), level(100)]), undefined);
});

const film = (overrides: Partial<ReferenceFinish["film"]> = {}): ReferenceFinish["film"] =>
  ({
    tone: {
      lumaPercentiles: [10, 40, 90, 150, 200],
      contrast: 160,
      crushedShare: 0.01,
      clippedShare: 0.01,
      saturation: 0.3,
      cornerToCentre: 0.95,
      sharpness: 10,
    },
    noise: { spatial: 0.5, temporal: 0.4, kind: "clean", flatBlocks: 40 },
    noiseKinds: { clean: 1 },
    flickerShare: 0,
    flicker: { luma: 5, colour: 3, alternating: 0.6, steps: 10 },
    perShotSpread: { medianLuma: 20 },
    ...overrides,
  }) as ReferenceFinish["film"];

test("finish recipes name the blocks for paper texture and flicker, and missing ones honestly", () => {
  const recipes = finishRecipes(
    film({ noiseKinds: { clean: 0.5, "static texture": 0.42 }, staticTextureSpatial: 11, flickerShare: 0.2 }),
    1920,
  );
  const uses = recipes.map((recipe) => recipe.use);
  assert.ok(
    uses.some((use) => use.includes("texture-overlay")),
    uses.join(", "),
  );
  assert.ok(
    uses.some((use) => use.includes("film-damage") || use.includes("colour-flicker")),
    uses.join(", "),
  );
});

test("finish comparison reports what reads differently and stays quiet on a match", () => {
  const reference = {
    film: film({ noiseKinds: { clean: 0.5, "static texture": 0.42 }, flickerShare: 0.2 }),
    sourceWidth: 1920,
  };
  const same = compareFinish(reference, reference);
  assert.equal(same.findings.length, 0);
  const render = { film: film(), sourceWidth: 1920 };
  const off = compareFinish(reference, render);
  const texts = off.findings.map((finding) => finding.text).join("\n");
  assert.match(texts, /static texture/);
  assert.match(texts, /flicker/);
  assert.ok(off.findings.every((finding) => finding.severity === "major" || finding.severity === "minor"));
});
