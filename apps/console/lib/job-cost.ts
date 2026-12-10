/**
 * What one paid job cost, in one vocabulary for every place that shows it (2026-12-10): the generation card, the cost
 * list per video, the paid jobs table and the assets table. Spend is only a receipt (`costUsd`); a quote is planning
 * and a reservation is money held, so neither is ever shown as spent, and neither as free.
 */
import type { Generation } from "@contract";
import type { I18n } from "@/i18n";
import { formatUsd } from "./format";
import type { Tone } from "./status";

export type CostState =
  /** A receipt exists: `settledUsd` is what the provider billed, less refunds. */
  | "settled"
  /** The provider confirmed it charged nothing (a refunded or released failure). */
  | "no-charge"
  /** Published or validated without a receipt: the reservation is held until billing is reconciled. */
  | "awaiting-settlement"
  /** Still running (or planned): the reservation is held. */
  | "held"
  /** Failed or cancelled with money still held: billing is not confirmed either way. */
  | "failed-held"
  /** Failed or cancelled, nothing held and no receipt. */
  | "failed-released"
  /** No known price and no receipt: never free. */
  | "unknown-price";

export type JobCostInput = Pick<Generation, "state" | "costUsd" | "noCharge" | "priceKnown" | "quotedUsd"> & {
  reservedUsd?: number;
};

export type JobCost = { state: CostState; settledUsd?: number; heldUsd: number; quotedUsd?: number };

const ENDED = new Set<Generation["state"]>(["failed", "cancelled"]);
const DELIVERED = new Set<Generation["state"]>(["published", "validated"]);

export function jobCost(job: JobCostInput): JobCost {
  const heldUsd = Math.max(0, job.reservedUsd ?? 0);
  const quotedUsd = job.quotedUsd;
  if (job.costUsd !== undefined) return { state: "settled", settledUsd: job.costUsd, heldUsd };
  // A release the store has not finished (money still held) is not yet "no charge".
  if (job.noCharge && heldUsd === 0) return { state: "no-charge", heldUsd };
  if (job.noCharge) return { state: "failed-held", heldUsd };
  if (ENDED.has(job.state)) return { state: heldUsd > 0 ? "failed-held" : "failed-released", heldUsd };
  if (!job.priceKnown) return { state: "unknown-price", heldUsd };
  if (DELIVERED.has(job.state))
    return { state: "awaiting-settlement", heldUsd, ...(quotedUsd !== undefined ? { quotedUsd } : {}) };
  return { state: "held", heldUsd, ...(quotedUsd !== undefined ? { quotedUsd } : {}) };
}

/** The cost as one short line in the UI language ("$5.29 held, not settled yet · quote $5.29"). */
export function costText({ d, f, locale }: Pick<I18n, "d" | "f" | "locale">, cost: JobCost): string {
  const usd = (value: number) => formatUsd(value, locale);
  const quote = cost.quotedUsd !== undefined ? f(d.cost.quote, { amount: usd(cost.quotedUsd) }) : undefined;
  const withQuote = (text: string) => (quote ? `${text} · ${quote}` : text);
  switch (cost.state) {
    case "settled":
      return cost.heldUsd > 0
        ? `${f(d.cost.settled, { amount: usd(cost.settledUsd ?? 0) })} · ${f(d.cost.stillHeld, { amount: usd(cost.heldUsd) })}`
        : f(d.cost.settled, { amount: usd(cost.settledUsd ?? 0) });
    case "no-charge":
      return d.cost.noCharge;
    case "awaiting-settlement":
      return withQuote(f(d.cost.awaiting, { amount: usd(cost.heldUsd) }));
    case "held":
      return withQuote(f(d.cost.held, { amount: usd(cost.heldUsd) }));
    case "failed-held":
      return f(d.cost.failedHeld, { amount: usd(cost.heldUsd) });
    case "failed-released":
      return d.cost.failedReleased;
    case "unknown-price":
      return cost.heldUsd > 0 ? `${d.cost.unknown} · ${f(d.cost.held, { amount: usd(cost.heldUsd) })}` : d.cost.unknown;
  }
}

export type CostTotals = {
  /** Receipts only. */
  settledUsd: number;
  /** Money still reserved for these jobs. */
  heldUsd: number;
  /** Quotes of the jobs with no receipt that can still be billed (delivered or running). */
  quotedUsd: number;
  /** Jobs the provider confirmed it did not bill, plus failures that hold nothing. */
  notBilled: number;
  /** Jobs without a known price and without a receipt. */
  unknown: number;
  /** Delivered jobs that have no receipt yet. */
  awaiting: number;
};

export function costTotals(jobs: readonly JobCostInput[]): CostTotals {
  const totals: CostTotals = { settledUsd: 0, heldUsd: 0, quotedUsd: 0, notBilled: 0, unknown: 0, awaiting: 0 };
  for (const job of jobs) {
    const cost = jobCost(job);
    totals.settledUsd += cost.settledUsd ?? 0;
    totals.heldUsd += cost.heldUsd;
    totals.quotedUsd += cost.quotedUsd ?? 0;
    if (cost.state === "no-charge" || cost.state === "failed-released") totals.notBilled += 1;
    if (cost.state === "unknown-price") totals.unknown += 1;
    if (cost.state === "awaiting-settlement") totals.awaiting += 1;
  }
  const round = (value: number) => Math.round(value * 1_000_000) / 1_000_000;
  return {
    ...totals,
    settledUsd: round(totals.settledUsd),
    heldUsd: round(totals.heldUsd),
    quotedUsd: round(totals.quotedUsd),
  };
}

/** Tone of a cost state for its icon and colour (`lib/status.ts`): settled done, held waiting, failures muted. */
export const COST_TONE: Record<CostState, Tone> = {
  settled: "done",
  "no-charge": "skipped",
  "awaiting-settlement": "waiting",
  held: "paused",
  "failed-held": "blocked",
  "failed-released": "skipped",
  "unknown-price": "waiting",
};
