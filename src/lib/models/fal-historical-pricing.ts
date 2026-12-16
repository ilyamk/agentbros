import { appendFileSync, existsSync, mkdirSync, readFileSync, truncateSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { HistoricalPriceSchema, HistoricalPricesFileSchema, type HistoricalPrice } from "../../types/price-matrix";
import type { FalCatalogEntry } from "../../types/fal-catalog";
import type { ModelSlotsFile } from "../../types/model-slots";
import { isEndpointSuccessor } from "./model-slots-refresh";
export type HistoricalFetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal },
) => Promise<{ ok: boolean; status: number; headers: { get(name: string): string | null }; json(): Promise<unknown> }>;

export const FAL_HISTORICAL_URL = "https://api.fal.ai/v1/models/pricing/estimate";
export const FAL_HISTORICAL_FILE = fileURLToPath(new URL("./fal-historical-prices.json", import.meta.url));
export function falHistoricalPricesPath(): string {
  return process.env.AGENTBROS_FAL_HISTORICAL_PRICES ?? FAL_HISTORICAL_FILE;
}
/** Every record, zeros included: a sync needs to know which endpoints it already asked about, and when. */
export function loadFalHistoricalRecords(file = falHistoricalPricesPath()): ReadonlyMap<string, HistoricalPrice> {
  return new Map(
    HistoricalPricesFileSchema.parse(JSON.parse(readFileSync(file, "utf8"))).records.map((row) => [row.endpoint, row]),
  );
}
export function loadFalHistoricalPrices(file = falHistoricalPricesPath()): ReadonlyMap<string, HistoricalPrice> {
  // fal answers 0 for an endpoint without usage history: that is "no data", never a free price.
  return new Map([...loadFalHistoricalRecords(file)].filter(([, row]) => row.usdPerCall > 0));
}
export function historicalEndpoints(
  slots: ModelSlotsFile,
  catalog: ReadonlyMap<string, FalCatalogEntry>,
  all = false,
): string[] {
  const listed = slots.slots.flatMap((slot) =>
    slot.candidates.filter((c) => c.provider === "fal" && c.status !== "retired").map((c) => c.endpoint),
  );
  return [
    ...new Set(
      all
        ? [...catalog.values()].filter((row) => row.status === "active").map((row) => row.endpoint)
        : [
            ...listed,
            ...[...catalog.values()]
              .filter(
                (row) =>
                  row.status === "active" && listed.some((endpoint) => isEndpointSuccessor(endpoint, row.endpoint)),
              )
              .map((row) => row.endpoint),
          ],
    ),
  ].sort();
}
const AnswerSchema = z.object({
  estimate_type: z.literal("historical_api_price"),
  total_cost: z.number().finite().nonnegative(),
  currency: z.literal("USD"),
});
const CheckpointSchema = z.object({ date: z.iso.date(), endpoint: z.string(), record: HistoricalPriceSchema });
/** Free historical estimates, one endpoint per request: a multi-endpoint answer contains only a total. */
export async function syncFalHistoricalPrices(
  endpoints: readonly string[],
  fetchImpl: HistoricalFetch,
  options: {
    apiKey: string;
    now: Date;
    checkpointFile?: string;
    resume?: boolean;
    previous?: ReadonlyMap<string, HistoricalPrice>;
    sleep?: (ms: number) => Promise<void>;
    deadlineMs?: number;
    clock?: () => number;
  },
) {
  const date = options.now.toISOString().slice(0, 10),
    records = new Map(options.previous),
    completed = new Map<string, HistoricalPrice>();
  const failed: { endpoint: string; reason: string }[] = [];
  const sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  if (options.resume && options.checkpointFile && existsSync(options.checkpointFile)) {
    const contents = readFileSync(options.checkpointFile, "utf8"),
      complete = contents.slice(0, contents.lastIndexOf("\n") + 1);
    if (contents !== complete) truncateSync(options.checkpointFile, Buffer.byteLength(complete));
    for (const line of complete.split("\n").filter(Boolean)) {
      const row = CheckpointSchema.parse(JSON.parse(line));
      if (row.date === date) completed.set(row.endpoint, row.record);
    }
  }
  if (!options.apiKey) throw new Error("FAL_KEY is required for historical pricing");
  // Stalest first (never asked, then the oldest answer): a time-boxed daily run rotates through the whole catalogue.
  const previous = options.previous,
    clock = options.clock ?? Date.now;
  const lastAsked = (endpoint: string) => {
    const row = previous?.get(endpoint);
    return row?.checkedAsOf ?? row?.observedAsOf ?? "";
  };
  const queue = [...new Set(endpoints)].sort((a, b) => lastAsked(a).localeCompare(lastAsked(b)) || a.localeCompare(b));
  let cursor = 0,
    requests = 0,
    rateLimited = 0,
    timedOut = false;
  // Shared pacing: a 429 pauses both workers until its Retry-After and widens the gap between
  // request starts; successes narrow it again. Without it each worker burns its retries alone.
  let pausedUntil = 0,
    spacingMs = 0,
    lastStart = 0;
  const outOfTime = (at: number) => options.deadlineMs !== undefined && at >= options.deadlineMs;
  /** Reserves the next start slot synchronously, then waits for it; false when it falls past the time box. */
  const waitTurn = async () => {
    if (pausedUntil === 0 && spacingMs === 0) return true;
    // Never before the last reserved start: time already waited for is not waited for again.
    const at = Math.max(clock(), lastStart),
      start = Math.max(at, pausedUntil, lastStart + spacingMs);
    if (outOfTime(start)) return false;
    lastStart = start;
    if (start > at) await sleep(start - at);
    return true;
  };
  await Promise.all(
    Array.from({ length: Math.min(2, queue.length) }, async () => {
      while (cursor < queue.length) {
        const endpoint = queue[cursor++]!;
        const cached = completed.get(endpoint);
        if (cached) {
          records.set(endpoint, cached);
          continue;
        }
        if (options.deadlineMs !== undefined && clock() >= options.deadlineMs) {
          timedOut = true;
          cursor = queue.length;
          break;
        }
        try {
          let record: HistoricalPrice | undefined,
            reachedTimeBox = false;
          for (let attempt = 0, limited = 0; attempt < 3;) {
            if (!(await waitTurn())) {
              reachedTimeBox = true;
              break;
            }
            requests++;
            const response = await fetchImpl(FAL_HISTORICAL_URL, {
              method: "POST",
              headers: { Authorization: `Key ${options.apiKey}`, "Content-Type": "application/json" },
              body: JSON.stringify({
                estimate_type: "historical_api_price",
                endpoints: { [endpoint]: { call_quantity: 1 } },
              }),
              signal: AbortSignal.timeout(30000),
            });
            if (response.status === 429) {
              rateLimited++;
              // Rate limits are retried until the time box, up to 6 per endpoint; other failures get 3 attempts.
              if (++limited >= 6) throw new Error("rate_limited");
              const retry = response.headers.get("retry-after"),
                at = clock();
              const delay =
                retry && Number.isFinite(Number(retry))
                  ? Number(retry) * 1000
                  : retry && Number.isFinite(Date.parse(retry))
                    ? Date.parse(retry) - at
                    : 1000 * 2 ** (limited - 1);
              pausedUntil = Math.max(pausedUntil, at + Math.min(60000, Math.max(1000, delay)));
              spacingMs = Math.min(5000, Math.max(250, spacingMs * 2));
              continue;
            }
            attempt++;
            if (!response.ok) throw new Error(`Historical pricing HTTP ${response.status}`);
            const answer = AnswerSchema.parse(await response.json());
            const earlier = previous?.get(endpoint);
            // 0 means no recent usage, so it never replaces a real average: that one stays, with its own date.
            record =
              answer.total_cost === 0 && earlier && earlier.usdPerCall > 0
                ? { ...earlier, checkedAsOf: date }
                : { endpoint, usdPerCall: answer.total_cost, currency: "USD", observedAsOf: date };
            spacingMs = Math.floor(spacingMs * 0.9);
            break;
          }
          if (reachedTimeBox) {
            // Not a failure: the endpoint keeps its previous evidence and goes first next run.
            timedOut = true;
            cursor = queue.length;
            break;
          }
          if (!record) throw new Error("No historical estimate returned");
          records.set(endpoint, record);
          if (options.checkpointFile) {
            mkdirSync(path.dirname(options.checkpointFile), { recursive: true });
            appendFileSync(options.checkpointFile, `${JSON.stringify({ date, endpoint, record })}\n`);
          }
        } catch {
          // Provider bodies and transport errors can contain credentials. Never echo either.
          failed.push({
            endpoint,
            reason:
              "Historical estimate failed (network, rate_limited or invalid response); previous evidence retained",
          });
        }
      }
    }),
  );
  return {
    version: 1 as const,
    timedOut,
    syncedAt: failed.length || timedOut ? null : date,
    records: [...records.values()].sort((a, b) => a.endpoint.localeCompare(b.endpoint)),
    partial: failed.length > 0 || timedOut,
    failed: failed.sort((a, b) => a.endpoint.localeCompare(b.endpoint)),
    requests,
    rateLimited,
  };
}
