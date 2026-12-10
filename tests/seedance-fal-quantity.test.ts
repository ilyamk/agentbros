import "./helpers/fal-no-network";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { buildFalOperation } from "../src/lib/providers/fal-operations";
import { providerUnitQuantity, seedancePlanningEstimate } from "../src/lib/providers/fal-quote-input";
import { sameResolution } from "../src/lib/models/fal-docs-pricing";
import { executeFalOperation } from "../src/lib/jobs/execution";
import { CliErrorObject } from "../src/lib/cli";

// The reviewed Seedance 2.5 page tiers (fal-unit-semantics.json, observed 2026-11-21), pinned here so a later price
// refresh cannot change these expectations; memory-root.ts gives every test an empty semantics file by default.
const semanticsFile = path.join(
  path.dirname(process.env.AGENTBROS_FAL_UNIT_SEMANTICS ?? path.join(tmpdir(), "x")),
  "seedance-unit-semantics.json",
);
writeFileSync(
  semanticsFile,
  JSON.stringify({
    version: 1,
    syncedAt: "2026-12-07",
    records: ["reference-to-video", "text-to-video", "image-to-video"].map((operation) => ({
      endpoint: `bytedance/seedance-2.5/${operation}`,
      unitPrice: 0.2205,
      meaning: "generated-second",
      approximate: true,
      tiers: [
        { when: { resolution: "480p" }, usdPerUnit: 0.2205 },
        { when: { resolution: "720p" }, usdPerUnit: 0.473 },
        { when: { resolution: "1080p" }, usdPerUnit: 1.164 },
        { when: { resolution: "4K" }, usdPerUnit: 1.84 },
      ],
      apiSnapshot: { unit: "1000 tokens", unitPrice: 0.0214 },
      evidence: {
        url: `https://fal.ai/models/bytedance/seedance-2.5/${operation}/llms.txt`,
        quote: "For 480p, your request will cost roughly $0.2205 per second of generated video.",
        observedAsOf: "2026-11-21",
      },
    })),
  }),
);
process.env.AGENTBROS_FAL_UNIT_SEMANTICS = semanticsFile;

const r2v = "bytedance/seedance-2.5/reference-to-video";
const endpoints = [r2v, "bytedance/seedance-2.5/text-to-video", "bytedance/seedance-2.5/image-to-video"];
const media = (endpoint: string): Record<string, unknown> =>
  endpoint === r2v
    ? { image_urls: ["https://example.com/a.jpg"] }
    : endpoint.endsWith("image-to-video")
      ? { image_url: "https://example.com/a.jpg" }
      : {};
const planned = (estimate: ReturnType<typeof seedancePlanningEstimate>) => {
  assert.equal(estimate?.kind, "page-generated-second-tier");
  return estimate as Extract<NonNullable<typeof estimate>, { kind: "page-generated-second-tier" }>;
};

test("fal Seedance 2.5 durations are string enums priced from the reviewed per-second tier by resolution", () => {
  for (const endpoint of endpoints) {
    const estimate = planned(
      seedancePlanningEstimate(endpoint, { prompt: "x", duration: "10", resolution: "720p", ...media(endpoint) }),
    );
    assert.equal(estimate.durationSec, 10);
    assert.equal(estimate.usdPerSecond, 0.473);
    assert.equal(estimate.expectedUsd, 4.73);
    assert.equal(estimate.highUsd, 4.9665);
    assert.equal(estimate.suggestedMaxCostUsd, 4.97);
    assert.equal(estimate.admissible, false);
    assert.equal(estimate.approximate, true);
    assert.deepEqual(estimate.apiUnit, { unit: "1000 tokens", unitPrice: 0.0214 });
  }
  // Omitted resolution takes the schema default (720p); the schema's lowercase "4k" matches the page's "4K".
  assert.equal(
    planned(seedancePlanningEstimate(r2v, { prompt: "x", duration: "5", ...media(r2v) })).resolution,
    "720p",
  );
  const fourK = planned(seedancePlanningEstimate(r2v, { prompt: "x", duration: "4", resolution: "4k", ...media(r2v) }));
  assert.equal(fourK.usdPerSecond, 1.84);
  assert.equal(fourK.expectedUsd, 7.36);
  assert.equal(sameResolution("4K", "4k"), true);
  assert.equal(sameResolution("4K", undefined), false);
});

test('duration "auto" (and its schema default) stays unknown and names the 30 s bound instead of a small number', () => {
  for (const input of [
    { prompt: "x", resolution: "720p", ...media(r2v) },
    { prompt: "x", duration: "auto", resolution: "720p", ...media(r2v) },
  ]) {
    const estimate = seedancePlanningEstimate(r2v, input);
    assert.equal(estimate?.kind, "unknown");
    if (estimate?.kind !== "unknown") continue;
    assert.equal(estimate.boundDurationSec, 30);
    assert.equal(estimate.boundUsd, 14.9);
    assert.match(estimate.reason, /--max-cost-usd 14\.9/);
  }
  const plan = buildFalOperation({ endpoint: r2v, input: { prompt: "x", duration: "auto", ...media(r2v) } });
  assert.throws(
    () => providerUnitQuantity(plan, plan.input),
    (error: unknown) => error instanceof CliErrorObject && /auto/.test(error.message),
  );
});

test("video references and unreviewed resolutions stay unknown", () => {
  const withVideo = seedancePlanningEstimate(r2v, {
    prompt: "x",
    duration: "5",
    video_urls: ["https://example.com/a.mp4"],
  });
  assert.equal(withVideo?.kind, "unknown");
  assert.equal(seedancePlanningEstimate(r2v, { prompt: "x", duration: "5", resolution: "2k" })?.kind, "unknown");
  assert.equal(seedancePlanningEstimate("fal-ai/flux/schnell", { prompt: "x" }), undefined);
});

test("--provider-estimate never sends the page tier back to fal as a quantity (review, 2026-12-10)", () => {
  for (const endpoint of endpoints) {
    const plan = buildFalOperation({
      endpoint,
      input: { prompt: "x", duration: "10", resolution: "720p", ...media(endpoint) },
    });
    assert.throws(
      () => providerUnitQuantity(plan, plan.input),
      /page-tier planning estimate \(\$4\.73\) is not provider evidence; a paid job uses context\.videoForecast or --max-cost-usd/,
      endpoint,
    );
  }
});

test("the generate:model dry run shows a planning estimate and the bound to pass, never an admissible quote", async () => {
  const directory = mkdtempSync(path.join(tmpdir(), "seedance-dry-"));
  try {
    const run = (duration: string) =>
      executeFalOperation({
        endpoint: r2v,
        model: r2v,
        input: { prompt: "x", duration, resolution: "720p", image_urls: ["https://example.com/a.jpg"] },
        output: path.join(directory, "out.mp4"),
        mediaKind: "video",
        dryRun: true,
      });
    const fixed = (await run("10")).metadata;
    assert.equal(fixed.quote, null);
    assert.equal(fixed.executable, false);
    assert.equal((fixed.planningEstimate as { suggestedMaxCostUsd: number }).suggestedMaxCostUsd, 4.97);
    assert.match(String(fixed.nextAction), /--max-cost-usd 4\.97/);
    const auto = (await run("auto")).metadata;
    assert.equal((auto.planningEstimate as { kind: string }).kind, "unknown");
    assert.match(String(auto.nextAction), /--max-cost-usd 14\.9/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
