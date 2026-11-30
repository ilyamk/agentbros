import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { CliErrorObject } from "../src/lib/cli";
import { progressEvery } from "../src/lib/sensors/motion-check";
import { overallLimitMs, pidAlive, SETUP_TIMEOUT_MS, Watchdog } from "../src/lib/sensors/watchdog";
import { SPAWN_TIMEOUT_MS } from "./helpers/timeouts";

const never = () => new Promise<never>(() => undefined);
const quiet = { log: () => undefined };

test("a step that makes no progress ends the run with TIMEOUT naming the stage and the call", async () => {
  const watchdog = new Watchdog(quiet);
  watchdog.arm("frame 3 (4/7)", 20);
  watchdog.note("capture");
  await assert.rejects(watchdog.run(never()), (error: unknown) => {
    assert.ok(error instanceof CliErrorObject);
    assert.equal(error.code, "TIMEOUT");
    assert.match(error.message, /frame 3 \(4\/7\) \(capture\) made no progress/);
    assert.equal(error.details?.stage, "frame 3 (4/7)");
    assert.equal(error.details?.detail, "capture");
    return true;
  });
});

test("arming the next step ends the previous step's deadline", async () => {
  const watchdog = new Watchdog(quiet);
  watchdog.arm("frame 0", 40);
  const work = (async () => {
    for (let frame = 1; frame <= 4; frame++) {
      await new Promise((resolve) => setTimeout(resolve, 25));
      watchdog.arm(`frame ${frame}`, 40);
    }
    return "done";
  })();
  assert.equal(await watchdog.run(work), "done");
});

test("the overall limit fires even while every step progresses", async () => {
  const watchdog = new Watchdog(quiet);
  watchdog.limitTotal(30);
  let stopped = false;
  const work = (async () => {
    for (let frame = 0; !stopped; frame++) {
      watchdog.arm(`frame ${frame}`, 1000);
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
  })().catch(() => undefined);
  await assert.rejects(watchdog.run(work.then(never)), /overall limit/);
  stopped = true;
});

test("a timeout runs the cleanups newest first, and the abandoned work stops at its next step", async () => {
  const watchdog = new Watchdog(quiet);
  const order: string[] = [];
  watchdog.onTimeout(() => {
    order.push("bundle");
  });
  watchdog.onTimeout(async () => {
    order.push("browser");
  });
  // A cleanup that never settles is bounded, not awaited forever: it is registered and then removed here.
  const forget = watchdog.onTimeout(never);
  forget();
  watchdog.arm("frame 1", 10);
  await assert.rejects(watchdog.run(never()), /TIMEOUT|made no progress/);
  assert.deepEqual(order, ["browser", "bundle"]);
  assert.throws(() => watchdog.arm("frame 2", 10), /made no progress/);
  assert.throws(() => watchdog.note("seek"), /made no progress/);
});

test("a run that finishes first is not a timeout, and its errors pass through unchanged", async () => {
  const ok = new Watchdog(quiet);
  ok.arm("frame 0", 20);
  assert.equal(await ok.run(Promise.resolve(7)), 7);
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(ok.timedOut, undefined);
  const failing = new Watchdog(quiet);
  await assert.rejects(failing.run(Promise.reject(new Error("bad input"))), /bad input/);
});

test("the heartbeat says where a run without progress is", async () => {
  const lines: string[] = [];
  const watchdog = new Watchdog({ log: (line) => lines.push(line), heartbeatMs: 10 });
  watchdog.arm("bundle", 1000);
  watchdog.note("webpack");
  await new Promise((resolve) => setTimeout(resolve, 45));
  watchdog.dispose();
  assert.ok(
    lines.some((line) => /^Still at bundle \(webpack\): \d+ s without progress$/.test(line)),
    lines.join("\n"),
  );
});

test("the default overall limit grows with the frames to open; progress lines stay near a hundred", () => {
  assert.ok(overallLimitMs(1) >= 3 * SETUP_TIMEOUT_MS);
  assert.ok(overallLimitMs(1484) - overallLimitMs(300) >= 1184 * 10_000);
  assert.equal(progressEvery(7), 1);
  assert.equal(progressEvery(1472), 15);
  assert.ok(pidAlive(process.pid));
});

const repo = path.resolve(import.meta.dirname, "..");
const tsx = path.join(repo, "node_modules/tsx/dist/cli.mjs");

test("a refused or invalid run leaves the kept --output file as it was", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "motion-check-output-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const id = "kept-result";
  const session = path.join(root, "public", "projects", id, "pipeline", "session");
  mkdirSync(session, { recursive: true });
  const kept = path.join(root, "public", "projects", id, "pipeline", "motion-check.json");
  const before = `${JSON.stringify({ ok: true, outputs: [], metadata: { frames: 9 }, elapsedMs: 1 })}\n`;
  writeFileSync(kept, before);
  const run = (...flags: string[]) =>
    spawnSync(
      process.execPath,
      [tsx, path.join(repo, "scripts/motion-check.ts"), "--composition", "Clean", "--output", kept, ...flags],
      {
        cwd: root,
        encoding: "utf8",
        timeout: SPAWN_TIMEOUT_MS,
        env: { AGENTBROS_NO_DOTENV: "1", PATH: process.env.PATH, HOME: process.env.HOME },
      },
    );

  writeFileSync(
    path.join(session, "control.json"),
    JSON.stringify({ v: 1, state: "paused", at: "2026-11-27T00:00:00.000Z" }),
  );
  const paused = run("--project", id);
  assert.equal(paused.status, 1, paused.stderr);
  assert.equal(JSON.parse(paused.stdout).error, "PAUSED");
  assert.equal(readFileSync(kept, "utf8"), before);

  rmSync(path.join(session, "control.json"));
  const invalid = run("--frame-timeout-ms", "0");
  assert.equal(invalid.status, 1, invalid.stderr);
  assert.equal(JSON.parse(invalid.stdout).error, "INVALID_INPUT");
  assert.equal(readFileSync(kept, "utf8"), before);
});
