import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CUT_PRESENTATIONS } from "../src/lib/fx/cut-transitions";
import { BeatKindSchema } from "../src/types/fx-plan";
import {
  catalogueReelBlocks,
  EFFECTS_DOC,
  effectsCatalogueMarkdown,
  GRAMMAR,
  GRAMMAR_DOC,
  grammarBlocks,
  grammarMarkdown,
  PLANNED_BLOCKS,
} from "../src/lib/fx/grammar";

const catalogueIds = new Set(
  (JSON.parse(readFileSync("docs/library/catalogue.json", "utf8")) as { items: { id: string }[] }).items.map(
    (item) => item.id,
  ),
);

test("every beat kind has exactly one grammar row", () => {
  const covered = GRAMMAR.flatMap((row) => row.beats);
  assert.deepEqual([...covered].sort(), [...BeatKindSchema.options].sort());
});

test("every block the grammar names exists, is a cut presentation or is planned, and nothing planned exists", () => {
  const unknown = grammarBlocks().filter(
    (id) => !catalogueIds.has(id) && !(id in CUT_PRESENTATIONS) && !PLANNED_BLOCKS.has(id),
  );
  assert.deepEqual(unknown, []);
  assert.deepEqual(
    [...PLANNED_BLOCKS].filter((id) => catalogueIds.has(id)),
    [],
    "a block that landed leaves PLANNED_BLOCKS",
  );
});

test("the skill's grammar and effects catalogue are generated from the data (pnpm fx:grammar --write-doc)", () => {
  assert.equal(readFileSync(GRAMMAR_DOC, "utf8"), grammarMarkdown());
  assert.equal(readFileSync(EFFECTS_DOC, "utf8"), effectsCatalogueMarkdown(catalogueReelBlocks(), CUT_PRESENTATIONS));
});

test("every Reel FX block in the catalogue carries a family, beats it serves and its levels", () => {
  for (const block of catalogueReelBlocks()) {
    assert.ok(block.overlay.family, `${block.id}: overlay.family`);
    assert.ok(block.overlay.beats?.length, `${block.id}: overlay.beats`);
    for (const beat of block.overlay.beats ?? []) assert.ok(BeatKindSchema.options.includes(beat as never), beat);
    const [low, high] = block.overlay.intensity ?? [0, 0];
    assert.ok(low >= 1 && high <= 5 && low <= high, `${block.id}: overlay.intensity`);
  }
});
