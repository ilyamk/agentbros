import { USER_GRANT } from "./helpers/ceiling-grant";
import "./helpers/fal-no-network";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHiggsfieldClient } from "../src/lib/providers/higgsfield/client";
import { createHiggsfieldJobProvider } from "../src/lib/jobs/higgsfield-provider";
import { OperationStore } from "../src/lib/jobs/store";
import { runGenerationStep } from "../src/lib/jobs/runner";
import { isPreBillingRefusal, attemptIdempotencyKey } from "../src/lib/jobs/refusals";
import { jobNextAction, reconcileInstruction } from "../src/lib/jobs/next-action";
import type { GenerationJob } from "../src/lib/jobs/types";

const recorded = JSON.parse(
  readFileSync(path.join(import.meta.dirname, "fixtures/higgsfield/status-credit-refusal.json"), "utf8"),
) as { response: Record<string, unknown> & { error: string } };
const endpoint = "bytedance/seedance-2.5/reference-to-video";
const key = "offline-id:offline-secret";
const url = (id: string, kind: "status" | "cancel") => `https://api.higgsfield.ai/requests/${id}/${kind}`;
const quote = {
  currency: "USD" as const,
  lowUsd: 0,
  expectedUsd: 2,
  highUsd: 2,
  bounded: true as const,
  confidence: "user-bound" as const,
  source: "offline bound",
  asOf: "2026-12-10",
};
const operation = (operationId = "hf:1", assetId = operationId) => ({
  operationId,
  provider: "higgsfield",
  endpoint,
  assetId,
  quote,
});
const input = { prompt: "a quiet shoreline", duration: 5 };

function fixture(ceilingUsd = 10) {
  const directory = mkdtempSync(path.join(tmpdir(), "hf-refusal-"));
  const store = new OperationStore("hf-refusal", { directory });
  store.configure({ ceilingUsd, maxJobUsd: 5, repairReserveFraction: 0, maxPaidAttemptsPerAsset: 1 }, USER_GRANT);
  return {
    directory,
    store,
    ledger: () =>
      readFileSync(path.join(directory, "cost-ledger.jsonl"), "utf8")
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line) as Record<string, unknown>),
    cleanup: () => rmSync(directory, { recursive: true, force: true }),
  };
}

/** A fake Higgsfield: the first submit's request is refused for credit; later submits get new request IDs. */
function fakeHiggsfield(statusFor: (requestId: string) => Record<string, unknown>) {
  const submits: { key: string | null; body: string }[] = [];
  const client = createHiggsfieldClient({
    credentials: key,
    fetch: async (target, init) => {
      if (init?.method === "POST") {
        const id = `req-${submits.length + 1}`;
        submits.push({ key: new Headers(init.headers).get("Idempotency-Key"), body: String(init.body) });
        return Response.json({ request_id: id, status_url: url(id, "status"), cancel_url: url(id, "cancel") });
      }
      const id = /requests\/([^/]+)\/status/.exec(String(target))![1]!;
      return Response.json(statusFor(id));
    },
  });
  return { submits, provider: createHiggsfieldJobProvider(client) };
}

test("the recorded credit refusal classifies as a retryable pre-billing refusal; moderation does not", () => {
  assert.equal(isPreBillingRefusal(recorded.response.error), true);
  assert.equal(isPreBillingRefusal("Insufficient credits for this request"), true);
  for (const message of ["rejected by content moderation (nsfw)", "failed", "canceled", "Internal error", undefined])
    assert.equal(isPreBillingRefusal(message), false, String(message));
});

test("a credit-refused Higgsfield job resubmits the same body under a new attempt key after a top-up", async () => {
  const f = fixture();
  let toppedUp = false;
  const fake = fakeHiggsfield((id) =>
    id === "req-1" || !toppedUp
      ? { ...recorded.response, request_id: id, status_url: url(id, "status"), cancel_url: url(id, "cancel") }
      : { request_id: id, status: "in_progress" },
  );
  const options = { store: f.store, operation: operation(), input, provider: fake.provider };
  try {
    const refused = await runGenerationStep(options);
    assert.equal(refused.state, "failed");
    assert.equal(refused.retryableRefusal, true);
    assert.equal(refused.release?.reason, "confirmed-no-charge");
    assert.equal(f.store.summary().reservedUsd, 0);
    assert.equal(jobNextAction(refused), "resume-same-operation");
    assert.equal(fake.submits.length, 1);
    assert.equal(fake.submits[0]!.key, "hf:1");

    toppedUp = true;
    const resumed = await runGenerationStep(options);
    assert.equal(resumed.state, "running");
    assert.equal(fake.submits.length, 2);
    // Same frozen bytes, a new idempotency key: a reused key would replay the refused request.
    assert.equal(fake.submits[1]!.body, fake.submits[0]!.body);
    assert.equal(fake.submits[1]!.key, "hf:1.r1");
    assert.equal(resumed.providerRequestId, "req-2");
    assert.equal(resumed.paidAttempts, 1);
    assert.equal(resumed.release, undefined);
    assert.equal(resumed.error, undefined);
    assert.equal(resumed.refusedAttempts?.length, 1);
    assert.deepEqual(
      { ...resumed.refusedAttempts![0]!, reopenedAt: "x" },
      {
        idempotencyKey: "hf:1",
        providerRequestId: "req-1",
        providerUrls: { status: url("req-1", "status"), cancel: url("req-1", "cancel") },
        error: recorded.response.error,
        release: {
          confirmationId: "higgsfield:req-1:no-charge",
          reason: "confirmed-no-charge",
          source: `higgsfield status: ${recorded.response.error}`,
        },
        reopenedAt: "x",
      },
    );
    assert.equal(attemptIdempotencyKey(resumed), "hf:1.r1");
    // The budget is reserved again for the new attempt.
    assert.equal(f.store.summary().reservedUsd, 2);
    assert.equal(f.store.summary().inFlightUsd, 2);
    assert.equal(f.store.summary().awaitingReceiptUsd, 0);
    // The ledger keeps the refused attempt's $0 row; the new attempt has not finished yet.
    assert.deepEqual(
      f.ledger().map((row) => row.actualUsd),
      [0],
    );
  } finally {
    f.cleanup();
  }
});

test("a resubmitted attempt that completes records its own estimate row beside the refused $0 row", async () => {
  const f = fixture();
  let round = 0;
  const fake = fakeHiggsfield((id) =>
    id === "req-1"
      ? { ...recorded.response, request_id: id }
      : { request_id: id, status: "completed", video: { url: "https://cdn.higgsfield.ai/out.mp4" } },
  );
  const options = {
    store: f.store,
    operation: operation(),
    input,
    provider: fake.provider,
    publish: async () => ({ outputs: [`out-${++round}.mp4`], hashes: [], assetIds: [] }),
  };
  try {
    assert.equal((await runGenerationStep(options)).state, "failed");
    const published = await runGenerationStep(options);
    assert.equal(published.state, "published");
    assert.equal(published.providerRequestId, "req-2");
    const rows = f.ledger();
    assert.equal(rows.length, 2);
    assert.equal(rows[0]!.actualUsd, 0);
    assert.equal(rows[1]!.providerRequestId, "req-2");
    assert.equal(rows[1]!.estimatedUsd, 2);
    assert.equal(rows[1]!.actualUsd, null);
    // Published without a receipt: it awaits one, by estimate, and the next action says so with the command.
    const summary = f.store.summary();
    assert.equal(summary.awaitingReceiptUsd, 2);
    assert.equal(summary.inFlightUsd, 0);
    assert.equal(summary.settledUsd, 0);
    assert.deepEqual(summary.unreconciled, ["hf:1"]);
    assert.equal(jobNextAction(published), "reconcile-billing");
    assert.equal(
      reconcileInstruction("hf-refusal", published).command,
      "pnpm budget --project hf-refusal --operation-id hf:1 --receipt <receipt.json>",
    );
    // Resuming the published job neither submits nor writes another row.
    await runGenerationStep(options);
    assert.equal(fake.submits.length, 2);
    assert.equal(f.ledger().length, 2);
    // A receipt settles it: settled replaces reserved, nothing else changes.
    const settled = f.store.reconcileBilling("hf:1", {
      receiptId: "invoice-1",
      actualUsd: 1.5,
      source: "provider billing page",
      confirmedAt: "2026-12-10T12:00:00.000Z",
    });
    assert.equal(jobNextAction(settled), "none");
    assert.equal(f.store.summary().settledUsd, 1.5);
    assert.equal(f.store.summary().awaitingReceiptUsd, 0);
  } finally {
    f.cleanup();
  }
});

test("moderation and generic refunded failures still replay the stored failure without resubmitting", async () => {
  for (const status of ["nsfw", "failed", "canceled"]) {
    const f = fixture();
    const fake = fakeHiggsfield((id) => ({ request_id: id, status }));
    const options = { store: f.store, operation: operation(), input, provider: fake.provider };
    try {
      const failed = await runGenerationStep(options);
      assert.equal(failed.state, "failed");
      assert.equal(failed.retryableRefusal, undefined);
      assert.equal(jobNextAction(failed), "new-operation");
      const again = await runGenerationStep(options);
      assert.equal(again.state, "failed");
      assert.equal(fake.submits.length, 1, status);
      assert.equal(f.ledger().length, 1);
    } finally {
      f.cleanup();
    }
  }
});

test("a job stored before the refusal flag reopens from its no-charge release and error text", async () => {
  const f = fixture();
  let toppedUp = false;
  const fake = fakeHiggsfield((id) =>
    toppedUp && id !== "req-1" ? { request_id: id, status: "queued" } : { ...recorded.response, request_id: id },
  );
  const options = { store: f.store, operation: operation(), input, provider: fake.provider };
  try {
    await runGenerationStep(options);
    const file = path.join(f.directory, "operations.json");
    const database = JSON.parse(readFileSync(file, "utf8"));
    delete database.jobs["hf:1"].retryableRefusal;
    writeFileSync(file, JSON.stringify(database));
    toppedUp = true;
    const resumed = await runGenerationStep(options);
    assert.equal(resumed.state, "queued");
    assert.equal(fake.submits[1]!.key, "hf:1.r1");
  } finally {
    f.cleanup();
  }
});

test("reopening a refused attempt is refused, and changes nothing, when the budget no longer fits it", async () => {
  const f = fixture(3);
  const fake = fakeHiggsfield((id) =>
    id === "req-1" ? { ...recorded.response, request_id: id } : { request_id: id, status: "queued" },
  );
  try {
    assert.equal(
      (await runGenerationStep({ store: f.store, operation: operation(), input, provider: fake.provider })).state,
      "failed",
    );
    // Another job takes the headroom meanwhile.
    await runGenerationStep({
      store: f.store,
      operation: operation("hf:2"),
      input: { prompt: "other" },
      provider: fake.provider,
    });
    await assert.rejects(
      runGenerationStep({ store: f.store, operation: operation(), input, provider: fake.provider }),
      (error: unknown) => (error as { code?: string }).code === "BUDGET_EXCEEDED",
    );
    const job = f.store.snapshot().jobs["hf:1"]!;
    assert.equal(job.state, "failed");
    assert.equal(job.reservedMicros, 0);
    assert.equal(job.refusedAttempts, undefined);
    assert.equal(fake.submits.length, 2);
  } finally {
    f.cleanup();
  }
});

test("a provider that answers a new attempt with the refused request stops with liability retained", async () => {
  const f = fixture();
  const submits: (string | null)[] = [];
  const client = createHiggsfieldClient({
    credentials: key,
    fetch: async (_target, init) => {
      if (init?.method === "POST") {
        submits.push(new Headers(init.headers).get("Idempotency-Key"));
        return Response.json({ request_id: "req-1" });
      }
      return Response.json({ ...recorded.response, request_id: "req-1" });
    },
  });
  const options = { store: f.store, operation: operation(), input, provider: createHiggsfieldJobProvider(client) };
  try {
    await runGenerationStep(options);
    const stopped = await runGenerationStep(options);
    assert.equal(stopped.state, "failed");
    assert.match(stopped.error ?? "", /already refused request req-1/);
    assert.equal(stopped.reservedMicros, 2_000_000);
    assert.equal(jobNextAction(stopped), "reconcile-billing");
    await runGenerationStep(options);
    assert.deepEqual(submits, ["hf:1", "hf:1.r1"]);
  } finally {
    f.cleanup();
  }
});

test("nextAction is truthful in every terminal and pending state", () => {
  const base = {
    operationId: "op",
    provider: "higgsfield",
    endpoint,
    inputHash: "h",
    assetId: "a",
    quote,
    repair: false,
    createdAt: "2026-12-10T00:00:00.000Z",
    updatedAt: "2026-12-10T00:00:00.000Z",
    reservedMicros: 0,
    paidAttempts: 1,
    refunds: [],
    history: [],
  } as unknown as GenerationJob;
  const job = (patch: Partial<GenerationJob>) => ({ ...base, ...patch }) as GenerationJob;
  const receipt = { receiptId: "r", actualUsd: 1, source: "s", confirmedAt: "2026-12-10T00:00:00.000Z" };
  const noCharge = { confirmationId: "c", reason: "confirmed-no-charge" as const, source: "s" };
  const cases: [string, GenerationJob, string, boolean?][] = [
    ["published, no receipt", job({ state: "published", reservedMicros: 1 }), "reconcile-billing"],
    ["published, settled", job({ state: "published", receipt }), "none"],
    ["cancelled, no charge", job({ state: "cancelled", release: noCharge }), "none"],
    ["cancelled, maybe charged", job({ state: "cancelled" }), "reconcile-billing"],
    [
      "failed, credit refusal",
      job({ state: "failed", requestBody: "{}", refundedFailure: true, retryableRefusal: true, release: noCharge }),
      "resume-same-operation",
    ],
    [
      "failed, credit refusal on a non-idempotent provider",
      job({ state: "failed", requestBody: "{}", refundedFailure: true, retryableRefusal: true, release: noCharge }),
      "new-operation",
      false,
    ],
    [
      "failed, moderation",
      job({ state: "failed", requestBody: "{}", refundedFailure: true, release: noCharge, error: "nsfw" }),
      "new-operation",
    ],
    ["failed, result retained", job({ state: "failed", result: { video: {} } }), "resume-same-operation"],
    [
      "failed, idempotency mismatch",
      job({ state: "failed", error: "Higgsfield Idempotency-Key body mismatch; a new key must NOT be generated." }),
      "reconcile-provider-request",
    ],
    ["failed, unrefunded", job({ state: "failed", error: "training failed" }), "reconcile-billing"],
    ["unknown, saved body", job({ state: "unknown", requestBody: "{}" }), "resume-same-operation"],
    ["unknown, no body", job({ state: "unknown" }), "reconcile-provider-request"],
    ["unknown, non-idempotent", job({ state: "unknown", requestBody: "{}" }), "reconcile-provider-request", false],
    ["unknown, request ID", job({ state: "unknown", providerRequestId: "r" }), "resume-same-operation"],
    ["running", job({ state: "running", providerRequestId: "r" }), "resume-same-operation"],
    ["reserved", job({ state: "reserved", paidAttempts: 0 }), "resume-same-operation"],
  ];
  for (const [name, value, expected, idempotentSubmit] of cases)
    assert.equal(jobNextAction(value, idempotentSubmit === undefined ? {} : { idempotentSubmit }), expected, name);
});

test("a full ceiling names the estimates awaiting a receipt, which stay committed", () => {
  const f = fixture(2);
  try {
    f.store.reserveOperation({ ...operation("hf:ep1"), inputHash: "ep1" });
    f.store.transitionJob("hf:ep1", "submitting");
    f.store.transitionJob("hf:ep1", "queued", { providerRequestId: "req-ep1" });
    f.store.transitionJob("hf:ep1", "result-ready", { result: { video: {} } });
    f.store.transitionJob("hf:ep1", "downloading");
    f.store.transitionJob("hf:ep1", "validated");
    f.store.transitionJob("hf:ep1", "published");
    assert.throws(
      () => f.store.reserveOperation({ ...operation("hf:ep2"), inputHash: "ep2" }),
      (error: unknown) => {
        const refusal = error as { code?: string; message: string; details?: Record<string, unknown> };
        assert.equal(refusal.code, "BUDGET_EXCEEDED");
        assert.match(
          refusal.message,
          /\$2\.00 of the committed amount is the estimate of 1 finished job awaiting a billing receipt/,
        );
        assert.match(refusal.message, /pnpm budget --project hf-refusal/);
        assert.equal(refusal.details?.awaitingReceiptUsd, 2);
        assert.deepEqual(refusal.details?.awaitingReceipt, ["hf:ep1"]);
        return true;
      },
    );
  } finally {
    f.cleanup();
  }
});

test("a refused attempt is not reopened while another job for the same asset is unresolved (review, 2026-12-10)", async () => {
  const directory = mkdtempSync(path.join(tmpdir(), "hf-refusal-peer-"));
  const store = new OperationStore("hf-refusal", { directory });
  store.configure({ ceilingUsd: 20, maxJobUsd: 5, repairReserveFraction: 0, maxPaidAttemptsPerAsset: 3 }, USER_GRANT);
  const fake = fakeHiggsfield((id) =>
    id === "req-1" ? { ...recorded.response, request_id: id } : { request_id: id, status: "queued" },
  );
  try {
    assert.equal(
      (await runGenerationStep({ store, operation: operation("hf:1", "shot"), input, provider: fake.provider })).state,
      "failed",
    );
    // A second attempt for the same asset whose submit outcome is unknown.
    store.reserveOperation({ ...operation("hf:2", "shot"), inputHash: "b".repeat(64) });
    store.admitSubmission("hf:2");
    store.transitionJob("hf:2", "submitting");
    store.transitionJob("hf:2", "unknown");
    await assert.rejects(
      runGenerationStep({ store, operation: operation("hf:1", "shot"), input, provider: fake.provider }),
      (error: unknown) => (error as { code?: string }).code === "CONFLICT",
    );
    const job = store.snapshot().jobs["hf:1"]!;
    assert.equal(job.state, "failed");
    assert.equal(job.refusedAttempts, undefined);
    assert.equal(fake.submits.length, 1);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
