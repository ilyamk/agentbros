import assert from "node:assert/strict";
import test from "node:test";
import { prepareReplay } from "../src/lib/console/replay";
import { replayCursors } from "../examples/field-atlas/replay-cursors";

function event(i: number, body: object) {
  return {
    v: 1,
    id: "01KAAAAAAAAAAAAAAAAAAAAAA" + i,
    at: `2026-01-01T00:00:0${i}Z`,
    ...body,
  };
}
const start = event(1, { kind: "cli.start", alias: "film:render", runId: "run-1", argv: ["<private inputs>"] });
const end = event(3, {
  kind: "cli.end",
  alias: "film:render",
  runId: "run-1",
  ok: false,
  elapsedMs: 2000,
  error: "TIMEOUT",
  outputs: ["private/receipt.json"],
});
const uncertain = event(2, {
  kind: "job.state",
  data: { jobId: "job-2", state: "unknown", stage: "build", endpoint: "sensitive-provider-endpoint" },
});
const interrupted = event(4, {
  kind: "agent.end",
  step: "critic",
  data: { agentId: "/root/visual-worker", outcome: "interrupted" },
});
const journal = (...events: object[]) => events.map((item) => JSON.stringify(item)).join("\n");

test("replay uses recorded Console times, preserves outcomes and exports only selected fields", () => {
  const replay = prepareReplay(journal(end, uncertain, start, start, interrupted));
  assert.deepEqual(
    replay.events.map((e) => e.state),
    ["started", "unknown", "failed", "interrupted"],
  );
  assert.deepEqual(
    replay.events.map((e) => e.id),
    [start.id, uncertain.id, end.id, interrupted.id],
  );
  assert.equal(replay.events[3]!.actor, "/root/visual-worker");
  assert.doesNotMatch(JSON.stringify(replay), /private|sensitive-provider/);
  assert.throws(() => prepareReplay(journal(start, { ...start, alias: "film:brief" })), /Conflicting event ID/);
  assert.throws(() => prepareReplay(journal(start) + "\n{"), /line 2/);
});

test("the same replay supplies Remotion frames and source IDs under different layouts", () => {
  const replay = prepareReplay(journal(start, end, uncertain));
  const layout = {
    actors: [{ id: "run-1", name: "Renderer", colour: "#ABCDEF" }],
    targets: { "film:render": [0.2, 0.7] as [number, number] },
    fps: 30,
  };
  const plan = replayCursors(replay, layout);
  assert.deepEqual(
    plan.evidence.map((e) => [e.frame, e.journalEvent]),
    [
      [0, start.id],
      [60, end.id],
    ],
  );
  assert.deepEqual(
    plan.props.actors[0]!.actions.map(({ kind }) => kind),
    ["run", "check"],
  );
  assert.equal(plan.props.actors[0]!.actions[1]!.outcome, "error");
  const other = replayCursors(replay, { ...layout, targets: { "film:render": [0.51, 0.2] } });
  assert.deepEqual(other.evidence, plan.evidence);
  assert.equal(other.props.actors[0]!.actions[1]!.x, 0.51);
  assert.throws(() => replayCursors(replay, { ...layout, fps: 30, targets: {} }));
  const sameFrame = prepareReplay(journal(start, { ...end, at: start.at }));
  assert.throws(() => replayCursors(sameFrame, layout), /overlap/);
});
