import "./helpers/fal-no-network";
import assert from "node:assert/strict";
import test from "node:test";
import { catalogEntry } from "./helpers/fal-temp-catalog";
import {
  SCHEMALESS_PROBE_SCENARIO,
  higgsfieldPricingFor,
  parseHiggsfieldPricing,
  syncHiggsfieldScenarioEstimates,
  type HiggsfieldFetch,
  type HiggsfieldScenarioEntry,
} from "../src/lib/models/hf-pricing";
import { loadPriceScenarios } from "../src/lib/models/price-matrix";
import type { HiggsfieldPriceRecord } from "../src/types/higgsfield";
import type { FalCatalogEntry } from "../src/types/fal-catalog";

// Recorded /estimate answers of 2026-12-10 for prompt-only requests.
const HAPPY_WAN =
  "USD per second by resolution: 480p $0.05; 720p $0.10; 1080p $0.20. Price = (total measured input video seconds + output seconds) × rate. Output seconds equal the requested duration.";
const HAPPY_WAN_PRIME =
  "USD per second by resolution (480p / 720p / 1080p): input video $0.0408 / $0.084 / $0.168; output video $0.068 / $0.14 / $0.28. Price = total measured input video seconds × input rate + output seconds × output rate. Output seconds equal the requested duration.";
const now = new Date("2026-12-10T12:00:00Z");

function record(endpoint: string, description: string): HiggsfieldPriceRecord {
  return {
    endpoint,
    list: null,
    estimates: [
      { input: { prompt: "x" }, type: "description", pricingDescription: description, observedAt: "2026-12-10" },
    ],
    observedAsOf: "2026-12-10",
    ...parseHiggsfieldPricing(description),
  };
}
const usd = (row: HiggsfieldPriceRecord, input: Record<string, unknown>) => {
  const price = higgsfieldPricingFor(row, input, { now });
  return price.pricing.kind === "fixed" ? Math.round(price.pricing.usdPerUnit * 1e6) / 1e6 : price.pricing.kind;
};

test("summed input+output Happy Wan rates price text-to-video and leave video input unknown", () => {
  const parsed = parseHiggsfieldPricing(HAPPY_WAN);
  assert.equal(parsed.unparsed, undefined);
  assert.equal(parsed.tiers.length, 3);
  assert.ok(parsed.tiers.every((tier) => tier.when.$videoInput === "absent" && tier.basis === "output-second"));
  const row = record("alibaba/happy-wan/text-to-video", HAPPY_WAN);
  assert.equal(usd(row, { prompt: "x", duration: 10, resolution: "720p" }), 1);
  assert.equal(usd(row, { prompt: "x", duration: 5, resolution: "1080p" }), 1);
  // A video input adds measured input seconds: no output-only underprice.
  assert.equal(usd(row, { prompt: "x", duration: 10, resolution: "720p", video_url: "https://x/v.mp4" }), "unknown");
  // Without a schema there is no known default: no cheapest-tier or minimum-duration guess.
  assert.equal(usd(row, { prompt: "x", duration: 10 }), "unknown");
  assert.equal(usd(row, { prompt: "x", resolution: "720p" }), "unknown");
});

test("split input/output Happy Wan Prime rates use the output column only without video input", () => {
  const parsed = parseHiggsfieldPricing(HAPPY_WAN_PRIME);
  assert.equal(parsed.unparsed, undefined);
  assert.deepEqual(
    parsed.tiers.map((tier) => [tier.when.resolution, tier.usdPerUnit]),
    [
      ["480p", 0.068],
      ["720p", 0.14],
      ["1080p", 0.28],
    ],
  );
  const row = record("alibaba/happy-wan-prime/text-to-video", HAPPY_WAN_PRIME);
  assert.equal(usd(row, { prompt: "x", duration: 10, resolution: "720p" }), 1.4);
  assert.equal(usd(row, { prompt: "x", duration: 10, resolution: "720p", video_urls: ["https://x/v.mp4"] }), "unknown");
});

test("near-miss Happy Wan descriptions stay unparsed", () => {
  for (const text of [
    HAPPY_WAN.replace("Output seconds", "Output frames"),
    HAPPY_WAN.replace("(total measured input video seconds + output seconds)", "output seconds"),
    HAPPY_WAN_PRIME.replace("$0.0408 / $0.084 / $0.168", "$0.0408 / $0.084"),
    HAPPY_WAN_PRIME.replace("× input rate", "× output rate"),
  ])
    assert.equal(parseHiggsfieldPricing(text).tiers.length, 0, text);
});

function schemaless(
  endpoint: string,
  category: FalCatalogEntry["category"] = "text-to-video",
): HiggsfieldScenarioEntry {
  const entry = catalogEntry("fal-ai/flux/schnell", {
    provider: "higgsfield",
    endpoint,
    category,
    outputs: { kinds: ["video"], fields: [] },
    inputs: [],
  });
  return { ...entry, schema: undefined } as unknown as HiggsfieldScenarioEntry;
}
const response = (body: unknown, status = 200) => ({
  ok: status < 400,
  status,
  headers: { get: () => null },
  json: async () => body,
});

test("a schemaless catalogue model gets one prompt-only probe; a rejection is a gap, not a failure", async () => {
  const bodies: { url: string; body: unknown }[] = [];
  const fetchImpl: HiggsfieldFetch = async (url, init) => {
    bodies.push({ url, body: JSON.parse(init.body!) });
    return url.includes("fixture/schemaless-video")
      ? response({ type: "description", pricing_description: HAPPY_WAN })
      : response({ detail: "Unsupported input" }, 422);
  };
  const result = await syncHiggsfieldScenarioEstimates(
    [schemaless("fixture/schemaless-video"), schemaless("fixture/schemaless-rejects")],
    loadPriceScenarios(),
    fetchImpl,
    {
      apiKey: "fixture-id:fixture-secret",
      now,
      slots: [{ id: "video.text-to-video", categories: ["text-to-video"] }],
      previous: new Map(),
      maxRetries: 0,
    },
  );
  assert.equal(bodies.length, 2);
  assert.ok(bodies.every((row) => Object.keys(row.body as object).length === 1));
  assert.equal(result.partial, false);
  assert.equal(result.failed.length, 0);
  const probes = result.results.filter((row) => row.scenario === SCHEMALESS_PROBE_SCENARIO);
  assert.deepEqual(
    probes.map((row) => [row.endpoint, row.status]),
    [
      ["fixture/schemaless-rejects", "skipped"],
      ["fixture/schemaless-video", "success"],
    ],
  );
  const priced = result.records.find((row) => row.endpoint === "fixture/schemaless-video")!;
  assert.equal(priced.tiers.length, 3);
  assert.equal(usd(priced, { prompt: "y", duration: 10, resolution: "1080p" }), 2);
  assert.equal(
    result.records.some((row) => row.endpoint === "fixture/schemaless-rejects"),
    false,
  );
});
