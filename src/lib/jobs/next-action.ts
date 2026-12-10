import { reopenableRefusal } from "./refusals";
import type { GenerationJob } from "./types";

/**
 * What a paid job's caller should do next (2026-12-10). Every value says what actually happens:
 * - `resume-same-operation`: running the same command again makes progress (polls, publishes, resubmits a refused
 *   attempt, or submits a reserved job).
 * - `reconcile-billing`: the job may have been charged and holds its reservation until a billing receipt
 *   (`pnpm budget --receipt`) or a no-charge confirmation (`--release`); resuming changes nothing.
 * - `reconcile-provider-request`: the submit is ambiguous; find the provider request before any new attempt.
 * - `new-operation`: the provider refused this input with no charge (moderation, a generic failure, a cancel);
 *   resuming replays the stored failure, so change the input or use a new operation ID.
 * - `none`: nothing left to do (published and settled, or cancelled with nothing owed).
 */
export type JobNextAction =
  "resume-same-operation" | "reconcile-billing" | "reconcile-provider-request" | "new-operation" | "none";

/** True while a paid attempt holds liability that only a receipt or a no-charge confirmation can settle. */
export const awaitsBillingReceipt = (job: GenerationJob): boolean =>
  job.paidAttempts > 0 && !job.receipt && !job.release;

export function jobNextAction(job: GenerationJob, options: { idempotentSubmit?: boolean } = {}): JobNextAction {
  const idempotent = options.idempotentSubmit ?? job.provider === "higgsfield";
  switch (job.state) {
    case "published":
      return awaitsBillingReceipt(job) ? "reconcile-billing" : "none";
    case "cancelled":
      return awaitsBillingReceipt(job) ? "reconcile-billing" : "none";
    case "failed":
      if (job.error?.includes("Idempotency-Key body mismatch")) return "reconcile-provider-request";
      if (job.result) return "resume-same-operation"; // publication retry without another submit
      if (idempotent && reopenableRefusal(job)) return "resume-same-operation";
      if (job.release?.reason === "confirmed-no-charge" || job.refundedFailure) return "new-operation";
      return awaitsBillingReceipt(job) ? "reconcile-billing" : "new-operation";
    case "unknown":
      if (job.providerRequestId) return "resume-same-operation";
      return idempotent && job.requestBody !== undefined ? "resume-same-operation" : "reconcile-provider-request";
    default:
      return "resume-same-operation";
  }
}

/** The exact command that settles a job's billing from a provider receipt, and the receipt file's fields. */
export function reconcileInstruction(projectId: string, job: GenerationJob) {
  return {
    operationId: job.operationId,
    provider: job.provider,
    endpoint: job.endpoint,
    ...(job.providerRequestId ? { providerRequestId: job.providerRequestId } : {}),
    reservedUsd: job.reservedMicros / 1_000_000,
    estimatedUsd: job.quote.expectedUsd,
    command: `pnpm budget --project ${projectId} --operation-id ${job.operationId} --receipt <receipt.json>`,
    receiptFields: {
      receiptId: "the provider's charge, invoice or transaction ID for this request",
      actualUsd: "the amount the provider actually billed, in USD",
      source: "where the amount was read (billing page, invoice, API response)",
      confirmedAt: "ISO date-time the amount was read",
    },
    note: "The quote is an estimate, not an invoice: settle only from the provider's billing record. A provider-confirmed no-charge goes through --release instead.",
  };
}
