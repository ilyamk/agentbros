// Read decisions as data. Only this pinned checker and its adjacent source manifest run in the trusted checkout.
import { readFileSync } from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const bundle = process.argv[2];
const read = (file) => JSON.parse(readFileSync(path.join(bundle, file), "utf8"));
const task = read("protocol/task.json");
const cut = read("bench-result.json");
const cases = JSON.parse(readFileSync(new URL("./direction-sources.json", import.meta.url), "utf8"));
assert(Object.hasOwn(cases, task.id));
const spec = cases[task.id];
assert.equal(cut.playbook, task.id);
assert.equal(cut.format, spec.format);
assert.equal(cut.sound, spec.sound);
assert.equal(cut.approval, "pending");
assert.equal(cut.beats.length, spec.order.length);
let cursor = 0;
for (const [i, expected] of spec.order.entries()) {
  const { source, start, end, focus } = cut.beats[i];
  assert.equal(source, expected);
  assert.equal(start, cursor);
  assert(Number.isInteger(end) && end - start >= spec.minimumFrames[i]);
  assert.equal(typeof focus, "string");
  assert(focus.trim().length >= 8);
  cursor = end;
}
assert.equal(cursor, spec.frames);
assert.equal(cut.beats[0].end <= spec.openBy, true);
assert.equal(cut.hold, spec.hold);
assert.equal(cut.beats.at(-1).end - cut.beats.at(-1).start >= cut.hold, true);
