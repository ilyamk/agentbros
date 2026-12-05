import { before, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { loadOverlayRegistry } from "../src/lib/library/load";
import type { LibraryItem } from "../src/motion/library/types";
import { readCatalogue } from "../src/lib/library/catalogue";
import { OVERLAY_CATEGORIES } from "../src/lib/timeline-ir/overlays";

let overlayBlocks: readonly LibraryItem[] = [];
before(
  async () => {
    overlayBlocks = await loadOverlayRegistry();
  },
  { timeout: 120000 },
);

test("the overlay registry holds exactly the catalogue's overlay-capable blocks", () => {
  const catalogue = readCatalogue();
  assert.ok(catalogue, "docs/library/catalogue.json exists");
  const expected = catalogue.items
    .filter((item) => (OVERLAY_CATEGORIES as readonly string[]).includes(item.category) || item.overlay?.layers.length)
    .map((item) => item.id)
    .sort();
  assert.deepEqual(overlayBlocks.map((item) => item.id).sort(), expected);
});

test("camera-layer blocks move the camera; behind-subject blocks need the subject", () => {
  for (const item of overlayBlocks) {
    if (item.overlay?.layers.includes("camera"))
      assert.ok(item.cameraAt, `${item.id} is on the camera layer without cameraAt`);
    if (item.cameraAt)
      assert.ok(item.overlay?.layers.includes("camera"), `${item.id} has cameraAt off the camera layer`);
    if (item.overlay?.layers.includes("behind-subject"))
      assert.equal(item.overlay.needsSubject, true, `${item.id} is behind the subject without needsSubject`);
  }
});

const imports = (file: string) =>
  [...readFileSync(file, "utf8").matchAll(/^\s*(?:import|export)[^'"]*?from\s+["']([^"']+)["']/gm)].map((m) => m[1]!);
const resolve = (from: string, spec: string) => {
  const base = path.resolve(path.dirname(from), spec);
  return [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")].find(
    (candidate) => existsSync(candidate) && candidate.match(/\.tsx?$/),
  );
};

// The four OVERLAY_CATEGORIES indexes already reach three.js (data → viz); the Reel FX blocks must not add more.
const CATEGORY_INDEXES = ["./data", "./kinetic", "./typography", "./ui", "./types"];

test("the Reel FX blocks' import graph stays free of three.js", () => {
  const registry = path.resolve("src/motion/library/overlay-registry.ts");
  const seen = new Set<string>();
  const queue = imports(registry)
    .filter((spec) => spec.startsWith(".") && !CATEGORY_INDEXES.includes(spec))
    .flatMap((spec) => resolve(registry, spec) ?? []);
  while (queue.length) {
    const file = queue.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    for (const spec of imports(file)) {
      assert.ok(
        !/^(three|@react-three\/|@remotion\/three)/.test(spec),
        `${path.relative(process.cwd(), file)} imports ${spec}`,
      );
      if (spec.startsWith(".")) {
        const next = resolve(file, spec);
        if (next) queue.push(next);
      }
    }
  }
});
