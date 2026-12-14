import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { OperationStore } from "../src/lib/jobs/store";
import { USER_GRANT } from "./helpers/ceiling-grant";

const repo = path.resolve(import.meta.dirname, "..");
function report(cwd: string, project: string) {
  const child = spawnSync(
    process.execPath,
    [
      "--import",
      createRequire(import.meta.url).resolve("tsx"),
      path.join(repo, "scripts/cost-report.ts"),
      "--project",
      project,
    ],
    {
      cwd,
      encoding: "utf8",
      env: {
        PATH: process.env.PATH,
        AGENTBROS_NO_DOTENV: "1",
        AGENTBROS_MEMORY_ROOT: process.env.AGENTBROS_MEMORY_ROOT,
      },
    },
  );
  assert.equal(child.status, 0, child.stderr);
  const lines = child.stdout.trim().split("\n");
  assert.equal(lines.length, 1, child.stdout);
  return JSON.parse(lines[0]!) as { ok: boolean; metadata: Record<string, unknown> };
}

test("cost:report names a published fal job without a receipt as reserved and unreconciled, never as a charge", (t) => {
  const cwd = mkdtempSync(path.join(tmpdir(), "cost-report-pending-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const directory = path.join(cwd, "public/projects/pending/pipeline");
  mkdirSync(directory, { recursive: true });
  mkdirSync(path.join(cwd, "public/projects/empty/pipeline"), { recursive: true });
  const store = new OperationStore("pending", { directory });
  store.configure({ ceilingUsd: 1, maxJobUsd: 1, repairReserveFraction: 0.15, maxPaidAttemptsPerAsset: 2 }, USER_GRANT);
  const id = "fal:keyframe";
  store.reserveOperation({
    operationId: id,
    provider: "fal.ai",
    endpoint: "fal-ai/flux/schnell",
    inputHash: "hash-keyframe",
    assetId: "keyframe",
    repair: false,
    quote: {
      currency: "USD",
      lowUsd: 0.2,
      expectedUsd: 0.2,
      highUsd: 0.2,
      bounded: true,
      source: "offline quote",
      asOf: "2026-11-17",
      confidence: "published-rate",
    },
  });
  store.transitionJob(id, "submitting");
  store.transitionJob(id, "queued", { providerRequestId: "request-1" });
  store.transitionJob(id, "result-ready", { result: { images: [] } });
  store.transitionJob(id, "downloading");
  store.transitionJob(id, "validated");
  store.transitionJob(id, "published");
  assert.equal(store.snapshot().jobs[id]!.receipt, undefined);

  const { ok, metadata } = report(cwd, "pending");
  assert.equal(ok, true);
  // The ledger holds no row, so nothing is invented as a charge.
  assert.equal(metadata.totalUsd, 0);
  assert.equal(metadata.reservedUnreconciledUsd, 0.2);
  assert.deepEqual(metadata.pendingReconciliation, [
    { operationId: id, endpoint: "fal-ai/flux/schnell", reservedUsd: 0.2 },
  ]);
  const markdown = readFileSync(path.join(directory, "cost-report.md"), "utf8");
  assert.match(markdown, /\$0\.2 reserved/);
  assert.doesNotMatch(markdown, /No paid API calls recorded/);
  assert.ok(markdown.includes(`pnpm budget --project pending --operation-id ${id} --receipt <receipt.json>`), markdown);

  const empty = report(cwd, "empty").metadata;
  assert.equal(empty.reservedUnreconciledUsd, 0);
  assert.deepEqual(empty.pendingReconciliation, []);
});

test("cost:report counts a Higgsfield estimate row once: inside totalUsd, not again as reserved outside it", (t) => {
  const cwd = mkdtempSync(path.join(tmpdir(), "cost-report-hf-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const directory = path.join(cwd, "public/projects/hf/pipeline");
  mkdirSync(directory, { recursive: true });
  const store = new OperationStore("hf", { directory });
  store.configure({ ceilingUsd: 1, maxJobUsd: 1, repairReserveFraction: 0, maxPaidAttemptsPerAsset: 2 }, USER_GRANT);
  const id = "higgsfield:episode";
  store.reserveOperation({
    operationId: id,
    provider: "higgsfield",
    endpoint: "bytedance/seedance-2.5/reference-to-video",
    inputHash: "hash-episode",
    assetId: "episode",
    repair: false,
    quote: {
      currency: "USD",
      lowUsd: 0,
      expectedUsd: 0.5,
      highUsd: 0.5,
      bounded: true,
      source: "offline bound",
      asOf: "2026-12-10",
      confidence: "user-bound",
    },
  });
  store.transitionJob(id, "submitting");
  store.transitionJob(id, "queued", { providerRequestId: "request-1" });
  store.transitionJob(id, "result-ready", { result: { video: { url: "https://cdn.higgsfield.ai/out.mp4" } } });
  store.recordProviderCost(id);
  store.transitionJob(id, "downloading");
  store.transitionJob(id, "validated");
  store.transitionJob(id, "published");

  const { metadata } = report(cwd, "hf");
  assert.equal(metadata.totalUsd, 0.5);
  assert.equal(metadata.reservedUnreconciledUsd, 0);
  assert.deepEqual(metadata.pendingReconciliation, [
    {
      operationId: id,
      endpoint: "bytedance/seedance-2.5/reference-to-video",
      reservedUsd: 0.5,
      estimateInTotalUsd: 0.5,
    },
  ]);
  const markdown = readFileSync(path.join(directory, "cost-report.md"), "utf8");
  assert.match(
    markdown,
    /\$0 reserved and unreconciled; not counted in the total above\. Jobs marked _estimate in total_/,
  );
  assert.ok(markdown.includes(`pnpm budget --project hf --operation-id ${id} --receipt <receipt.json>`), markdown);
  // The store still holds the estimate against the ceiling, as spent by estimate awaiting a receipt.
  assert.equal(store.summary().awaitingReceiptUsd, 0.5);
});

test("cost:report retains readable charges without treating partial records as a complete total", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "cost-report-partial-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, "public/projects/partial/pipeline");
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "cost-ledger.jsonl");
  const ledger = JSON.stringify({ ts: "2026-12-01T18:00:00Z", service: "voice", actualUsd: 0.004 }) + "\n{";
  writeFileSync(file, ledger);
  const partial = report(root, "partial").metadata;
  assert.equal(partial.incomplete, true);
  assert.equal(partial.confirmedUsd, 0.004);
  assert.equal(partial.knownSubtotalUsd, 0.004);
  assert.equal(partial.totalUsd, null);
  assert.deepEqual(partial.pendingReconciliation, []);
  writeFileSync(path.join(dir, "operations.json"), "{");
  const broken = report(root, "partial").metadata;
  assert.equal(broken.confirmedUsd, 0.004);
  assert.equal(broken.reservedUsd, null);
  assert.equal(broken.pendingReconciliation, null);
  assert.equal(broken.reservedUnreconciledUsd, null);
  assert.equal(broken.incomplete, true);
  assert.match(readFileSync(path.join(dir, "cost-report.md"), "utf8"), /Totals may be incomplete/);
  assert.doesNotMatch(readFileSync(path.join(dir, "cost-report.md"), "utf8"), /undefined/);
  assert.equal(readFileSync(file, "utf8"), ledger);
  assert.equal(readFileSync(path.join(dir, "operations.json"), "utf8"), "{");
});
