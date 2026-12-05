import test from "node:test";
import assert from "node:assert/strict";
import { densestWindow } from "../src/lib/fx/preview";

test("the excerpt window holds the most events and stays inside the timeline", () => {
  const events = [30, 400, 410, 420, 430, 900];
  const window = densestWindow(events, 1200, 30, 6);
  assert.equal(window.end - window.start, 180);
  assert.ok(window.start <= 400 && window.end > 430, JSON.stringify(window));
  const late = densestWindow([1190], 1200, 30, 6);
  assert.deepEqual(late, { start: 1020, end: 1200 });
  assert.deepEqual(densestWindow([], 90, 30, 6), { start: 0, end: 90 });
});
