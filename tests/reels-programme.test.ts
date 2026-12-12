import { test } from "node:test";
import assert from "node:assert/strict";
import { loadLibrary } from "../src/lib/library/load";
import { CUT_PRESENTATIONS } from "../src/lib/fx/cut-transitions";
import { cutWindow, programme } from "../scripts/reels/programme";
import { directions, frames, fps, words } from "../scripts/reels/direction";

test("the interview covers every overlay, caption and timeline cut with a visible poster", async () => {
  const { items } = await loadLibrary();
  const shots = programme(items);
  assert.equal(new Set(shots.map((s) => s.id)).size, shots.length);
  const ids = (family: string) =>
    shots
      .filter((s) => s.family === family)
      .map((s) => s.id)
      .sort();
  assert.deepEqual(ids("cut"), Object.keys(CUT_PRESENTATIONS).sort());
  assert.deepEqual(
    ids("caption"),
    items
      .filter((i) => i.category === "captions")
      .map((i) => i.id)
      .sort(),
  );
  const expected = items
    .filter((i) => i.overlay)
    .map((i) => i.id)
    .sort();
  assert.deepEqual(Object.keys(directions).sort(), expected);
  assert.deepEqual([...new Set(shots.flatMap((s) => s.overlays.map((o) => o.block)))].sort(), expected);
  for (const shot of shots) {
    assert.ok(shot.poster >= 0 && shot.poster < frames);
    if (shot.family === "cut") {
      const cut = cutWindow(shot.id);
      assert.ok(cut.from > 0 && cut.from + cut.frames < frames);
      assert.ok(shot.poster >= cut.from && shot.poster < cut.from + cut.frames);
    }
    for (const o of shot.overlays) {
      const item = items.find((i) => i.id === o.block)!;
      assert.ok(o.start.num <= shot.poster && shot.poster < o.end.num && o.end.num <= frames, o.block);
      const parsed = item.schema.parse({ ...item.defaultProps, ...o.props });
      for (const k of Object.keys(o.props)) assert.ok(k in parsed, `${o.block}.${k} is ignored`);
    }
  }
  for (const [index, word] of words.entries()) {
    assert.ok(word.start >= (words[index - 1]?.end ?? 0) && word.end > word.start && word.end <= frames / fps);
  }
});
