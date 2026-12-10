import type { GenerationJob } from "./types";

/**
 * Provider messages that refuse a request before any work is done or charged: the account cannot pay for it yet.
 * Narrow on purpose. Moderation (nsfw), cancellation and generic failures stay terminal: the same input would fail
 * again, so they need a new operation. Recorded Higgsfield text (2026-12-10): "Your credit balance is too low to
 * complete this request. Please top up your balance and try again."
 */
const PRE_BILLING_REFUSAL = [
  /credit balance is too low/i,
  /insufficient (?:account )?(?:balance|credits?|funds)/i,
  /not enough (?:credits?|balance)/i,
  /\btop[ -]?up your (?:balance|account|credits?)\b/i,
  /\bout of credits\b/i,
];

export function isPreBillingRefusal(message: string | undefined): boolean {
  return typeof message === "string" && PRE_BILLING_REFUSAL.some((pattern) => pattern.test(message));
}

/** Most unbilled refusals one operation may be resubmitted after; past it a new operation is needed. */
export const MAX_REFUSED_ATTEMPTS = 20;

/**
 * Whether resuming this job submits it again: a provider-confirmed, no-charge refusal of an idempotent request
 * (`retryableRefusal`, or for a job stored before that flag, a no-charge release whose error text classifies as one).
 */
export function reopenableRefusal(job: GenerationJob): boolean {
  return (
    job.state === "failed" &&
    !job.receipt &&
    !job.result &&
    job.requestBody !== undefined &&
    (job.refusedAttempts?.length ?? 0) < MAX_REFUSED_ATTEMPTS &&
    (job.refundedFailure === true || job.release?.reason === "confirmed-no-charge") &&
    (job.retryableRefusal === true || isPreBillingRefusal(job.error))
  );
}

/**
 * The idempotency key of the job's current attempt. The first attempt keeps the operation ID (every historical job);
 * after n refused attempts it is `<operationId>.r<n>`. A provider replays a reused key's original request, so a new
 * attempt needs its own key, derived from durable state so a lost response retries the same key.
 */
export function attemptIdempotencyKey(job: Pick<GenerationJob, "operationId" | "refusedAttempts">): string {
  const refused = job.refusedAttempts?.length ?? 0;
  return refused === 0 ? job.operationId : `${job.operationId}.r${refused}`;
}
