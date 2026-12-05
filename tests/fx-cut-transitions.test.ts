import test from "node:test";
import assert from "node:assert/strict";
import { CUT_PRESENTATIONS, cutSplit, isCutPresentation } from "../src/lib/fx/cut-transitions";

test("a cut presentation's swap lands on the cut: lead frames before it, rest after", () => {
  assert.deepEqual(cutSplit("whip-pan", 8), { lead: 4, rest: 4 });
  assert.deepEqual(cutSplit("zoom-through", 18), { lead: 11, rest: 7 });
  for (const frames of [6, 9, 15]) {
    const { lead, rest } = cutSplit("whip-pan", frames);
    assert.equal(lead + rest, frames);
  }
});

test("only the presentations the timeline draws are cut transitions", () => {
  assert.ok(isCutPresentation("whip-pan"));
  assert.ok(isCutPresentation("zoom-through"));
  assert.equal(isCutPresentation("light-burn"), false);
  for (const limits of Object.values(CUT_PRESENTATIONS)) assert.ok(limits.minFrames < limits.maxFrames);
});
