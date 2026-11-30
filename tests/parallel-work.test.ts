import assert from "node:assert/strict";
import test from "node:test";
import { parallelWorkDefaults, parallelWorkPose, parallelWorkSchema } from "../src/motion/library/ui/ParallelWork";

test("cursor holds its target during work and can be sampled out of order", () => {
  const input = parallelWorkDefaults.actors[0]!;
  const pose = parallelWorkPose(input, 19)!;
  assert.equal(pose.work, 0.5);
  assert.equal(pose.x, input.actions[0]!.x);
  const travelling = parallelWorkPose(input, 47)!;
  assert.equal(travelling.working, false);
  assert.ok(travelling.x > pose.x && travelling.x < input.actions[1]!.x);
  assert.equal(parallelWorkPose(input, 60)!.step.kind, "link");
  assert.equal(parallelWorkPose(input, 162), null);
  assert.deepEqual(parallelWorkPose(input, 19), pose);
});

test("cursor schedule needs travel time between stops", () => {
  const input = structuredClone(parallelWorkDefaults);
  input.actors[0]!.actions[1]!.at = 25;
  assert.equal(parallelWorkSchema.safeParse(input).success, false);
  assert.ok(parallelWorkSchema.safeParse(parallelWorkDefaults).success);
});
