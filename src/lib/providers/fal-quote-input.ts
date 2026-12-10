import { resolveProviderSnapshot } from "../models/fal-catalog";
import { higgsfieldPriceFor } from "../models/hf-pricing";
import type { FalOperationContext, FalOperationPlan } from "../../types/generation";
import type { QuoteInput } from "../pricing";
import { resolveFalSnapshotForPlan } from "./fal-operations";
import { resolveSchema } from "./json-schema-validate";
import { findCatalogEntry } from "../models/fal-catalog";
import { findModel } from "../models/registry";
import { falPriceFor } from "../models/fal-pricing";
import { loadFalUnitSemantics, sameResolution } from "../models/fal-docs-pricing";
import { CliErrorObject } from "../cli";

const numeric = (value: unknown): number | undefined => {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return undefined;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : undefined;
};

/** Resolve provider duration aliases and the per-sample billing default from the pinned endpoint schema. */
export function resolveFalQuantities(
  endpoint: string,
  input: Record<string, unknown>,
): { durationSec?: number; sampleCount: number | null } {
  let durationFields: string[] = [];
  let sampleField: { default?: unknown } | undefined = findCatalogEntry(endpoint)?.inputs.find(
    (field) => field.name === "num_samples",
  );
  try {
    const snapshot = resolveFalSnapshotForPlan({ endpoint });
    const properties = resolveSchema(snapshot.input, snapshot.schemas).properties;
    durationFields = ["duration", "duration_seconds", "seconds"].filter(
      (key) => properties && Object.hasOwn(properties, key),
    );
    const field = properties?.num_samples;
    if (field) sampleField = resolveSchema(field, snapshot.schemas);
  } catch {
    /* Explicit quantities still work without a cached schema; absent sample defaults remain unknown. */
  }
  const durationSec = (durationFields.length ? durationFields : ["duration", "duration_seconds", "seconds"])
    .map((key) => input[key])
    .map(numeric)
    .find((value) => value !== undefined);
  const sampleValue = input.num_samples === undefined ? sampleField?.default : input.num_samples;
  const count = numeric(sampleValue);
  const sampleCount =
    input.num_samples === undefined && !sampleField
      ? 1
      : count !== undefined && Number.isSafeInteger(count)
        ? count
        : null;
  return { durationSec, sampleCount };
}

/** Derive billable quantities from provider bytes, measured context and pinned sample defaults. */
export function quoteInputForPlan(
  plan: Omit<FalOperationPlan, "provider"> & { provider: "fal" | "higgsfield" },
  input: Record<string, unknown>,
  context?: FalOperationContext,
): Omit<QuoteInput, "model"> {
  if (plan.provider === "higgsfield") {
    const properties = resolveProviderSnapshot("higgsfield", plan.endpoint)?.input.properties ?? {};
    const defaults = Object.fromEntries(
      Object.entries(properties)
        .filter(([, field]) => field.default !== undefined)
        .map(([key, field]) => [key, field.default]),
    );
    return {
      provider: "higgsfield",
      providerInput: input,
      providerContext: { defaults, media: context?.media, videoInput: plan.category === "video-to-video" },
    };
  }
  const quantities: Omit<QuoteInput, "model"> = {};
  const count = [input.num_images, input.num_outputs, input.num_generations, input.n]
    .map(numeric)
    .find((value) => value !== undefined);
  const { durationSec: duration, sampleCount } = resolveFalQuantities(plan.endpoint, input);
  // Output tariffs default to one in quote(). Leave variable-duration quantities
  // unset until measured, so generated-second tariffs cannot acquire a default second.
  if (plan.family === "seedance-2.5") quantities.units = 1;
  else if (plan.family !== "catalog" && plan.outputKinds?.includes("video")) quantities.units = duration ?? null;
  else if (count !== undefined) quantities.units = count;
  else if (duration === undefined && !plan.outputKinds?.some((kind) => kind === "video" || kind === "audio"))
    quantities.units = 1;
  if (duration !== undefined) quantities.durationSec = duration;
  if (sampleCount === null) quantities.units = null;
  else if (sampleCount !== 1) quantities.multiplier = sampleCount;
  if (
    plan.endpoint === "fal-ai/elevenlabs/speech-to-text/scribe-v2" &&
    Array.isArray(input.keyterms) &&
    input.keyterms.length
  )
    quantities.multiplier = (quantities.multiplier ?? 1) * 1.3;
  const text = [input.text, input.prompt, input.input, input.script].filter(
    (value): value is string => typeof value === "string",
  );
  if (text.length) quantities.inputCharacters = text.reduce((sum, value) => sum + value.length, 0);
  const audioDuration =
    typeof input.audio_url === "string" ? context?.media?.[input.audio_url]?.durationSec : undefined;
  if (audioDuration !== undefined && Number.isFinite(audioDuration) && audioDuration > 0)
    quantities.inputAudioSec = audioDuration;
  const size = input.image_size;
  if (size && typeof size === "object" && !Array.isArray(size)) {
    const { width, height } = size as Record<string, unknown>;
    if (typeof width === "number") quantities.width = width;
    if (typeof height === "number") quantities.height = height;
  }
  if (typeof input.resolution === "string") quantities.resolution = input.resolution as QuoteInput["resolution"];
  if (typeof input.generate_audio === "boolean") quantities.generateAudio = input.generate_audio;
  return quantities;
}

/** Seedance 2.5 generation operations whose page publishes a per-second tier by resolution. */
const SEEDANCE_TIERED = /^bytedance\/seedance-2\.5\/(?:us\/)?(?:text|image|reference)-to-video$/;
/** Margin on the page's "roughly" per-second tiers, the same as the token tariff's forecast margin. */
const TIER_MARGIN = 0.05;
const cents = (usd: number) => Math.ceil(usd * 100 - 1e-9) / 100;

export type SeedancePlanningEstimate =
  | {
      kind: "page-generated-second-tier";
      endpoint: string;
      durationSec: number;
      resolution: string;
      usdPerSecond: number;
      lowUsd: number;
      expectedUsd: number;
      highUsd: number;
      /** The smallest --max-cost-usd that covers highUsd, in whole cents. */
      suggestedMaxCostUsd: number;
      /** The API unit this estimate converts to for fal's pricing-estimate API (e.g. 1000 tokens). */
      apiUnit?: { unit: string; unitPrice: number };
      approximate: true;
      admissible: false;
      source: string;
      observedAsOf: string;
      note: string;
    }
  | { kind: "unknown"; endpoint: string; reason: string; boundUsd?: number; boundDurationSec?: number };

/**
 * A planning estimate for fal Seedance 2.5 text/image/reference-to-video from the reviewed page tiers in
 * fal-unit-semantics.json (2026-12-10): the explicit `duration` (a string enum "4".."30" on fal) × the per-second rate
 * of `resolution` (schema default when omitted; "4k" matches the page's "4K"). The tiers are "roughly" on the page, so
 * this plans and suggests a bound; it never admits a paid job by itself (admission still needs --max-cost-usd or a
 * context.videoForecast). `duration` "auto" (also the schema default) lets the model choose, so it is unknown, with
 * the bound for the longest schema duration named. Video references bill the whole request by tokens over input
 * and output seconds, so they stay unknown here.
 */
export function seedancePlanningEstimate(
  endpoint: string,
  input: Record<string, unknown>,
): SeedancePlanningEstimate | undefined {
  if (!SEEDANCE_TIERED.test(endpoint)) return undefined;
  const semantics = loadFalUnitSemantics().get(endpoint);
  if (!semantics?.tiers || semantics.meaning !== "generated-second") return undefined;
  const unknown = (reason: string, bound?: { usd: number; seconds: number }) => ({
    kind: "unknown" as const,
    endpoint,
    reason,
    ...(bound ? { boundUsd: bound.usd, boundDurationSec: bound.seconds } : {}),
  });
  if (input.draft === true || input.task === "editing")
    return unknown("Draft and editing requests bill other tariffs; the generation tiers do not apply.");
  if (Array.isArray(input.video_urls) && input.video_urls.length)
    return unknown(
      "Video references bill the whole request by tokens over input and output seconds; supply context.videoForecast or --max-cost-usd.",
    );
  let properties: Record<string, { default?: unknown; enum?: unknown[] }> = {};
  try {
    const snapshot = resolveFalSnapshotForPlan({ endpoint });
    properties = (resolveSchema(snapshot.input, snapshot.schemas).properties ?? {}) as typeof properties;
  } catch {
    /* Without a cached schema, an omitted field stays unknown. */
  }
  const resolution = (input.resolution ?? properties.resolution?.default) as unknown;
  if (typeof resolution !== "string") return unknown("Resolution is not set and the schema default is unknown.");
  const tiers = semantics.tiers.filter((tier) => sameResolution(tier.when.resolution, resolution));
  if (tiers.length !== 1) return unknown(`No reviewed page tier for resolution ${resolution}.`);
  const usdPerSecond = tiers[0]!.usdPerUnit;
  const durations = (properties.duration?.enum ?? [])
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value) && value > 0);
  const longest = durations.length ? Math.max(...durations) : 30;
  const raw = input.duration ?? properties.duration?.default ?? "auto";
  const duration = raw === "auto" ? undefined : numeric(raw);
  if (duration === undefined || !Number.isInteger(duration))
    return unknown(
      `Duration "${String(raw)}" lets the model choose the length (up to ${longest} s), so the price is unknown. Set an explicit duration, or pass --max-cost-usd ${cents(longest * usdPerSecond * (1 + TIER_MARGIN))} (${longest} s × $${usdPerSecond}/s at ${resolution}, +${TIER_MARGIN * 100}%).`,
      { usd: cents(longest * usdPerSecond * (1 + TIER_MARGIN)), seconds: longest },
    );
  const expected = duration * usdPerSecond;
  const high = expected * (1 + TIER_MARGIN);
  return {
    kind: "page-generated-second-tier",
    endpoint,
    durationSec: duration,
    resolution,
    usdPerSecond,
    lowUsd: Number((expected * (1 - TIER_MARGIN)).toFixed(4)),
    expectedUsd: Number(expected.toFixed(4)),
    highUsd: Number(high.toFixed(4)),
    suggestedMaxCostUsd: cents(high),
    ...(semantics.apiSnapshot ? { apiUnit: semantics.apiSnapshot } : {}),
    approximate: true,
    admissible: false,
    source: semantics.evidence.url,
    observedAsOf: semantics.evidence.observedAsOf,
    note: `Planning only: ${duration} s × the page's rough $${usdPerSecond}/s at ${resolution} (±${TIER_MARGIN * 100}%). A paid job needs --max-cost-usd ${cents(high)} (a planning bound, not a cap on billing) or a context.videoForecast.`,
  };
}

/** Provider unit quantities depend on tariff semantics, independently of quote evidence. */
export function providerUnitQuantity(
  plan: Omit<FalOperationPlan, "provider"> & { provider: "fal" | "higgsfield" },
  input: Record<string, unknown>,
  context?: FalOperationContext,
): number {
  const quantities = quoteInputForPlan(plan, input, context);
  const pricing =
    plan.provider === "higgsfield"
      ? higgsfieldPriceFor(plan.endpoint, input, quantities.providerContext)?.pricing
      : (findModel(plan.endpoint)?.pricing ?? falPriceFor(plan.endpoint)?.pricing);
  let units: number | null | undefined;
  if (quantities.units === null) units = null;
  else if (pricing?.kind === "fixed") {
    switch (pricing.quantity) {
      case "request":
        units = 1;
        break;
      case "output":
        units = quantities.units ?? 1;
        break;
      case "generated-second":
        units = quantities.durationSec;
        break;
      case "input-audio-minute":
        units = quantities.inputAudioSec === undefined ? undefined : quantities.inputAudioSec / 60;
        break;
      case "input-kilo-characters":
        units =
          quantities.inputCharacters === undefined
            ? undefined
            : Math.max(1, Math.ceil(quantities.inputCharacters / 1000));
        break;
      default:
        units = quantities.units ?? quantities.durationSec;
    }
  } else if (pricing?.kind === "range") units = quantities.units ?? quantities.durationSec;
  else if (pricing?.kind === "megapixels" && quantities.width && quantities.height)
    units = Math.ceil((quantities.width * quantities.height) / 1e6) * (quantities.units ?? 1);
  else if (pricing?.kind === "video-tokens") units = videoTokenUnits(quantities);
  const quantity = units == null ? undefined : units * (quantities.multiplier ?? 1);
  if (quantity === undefined || !Number.isFinite(quantity) || quantity <= 0) {
    const planning = pricing?.kind === "video-tokens" ? seedancePlanningEstimate(plan.endpoint, input) : undefined;
    throw new CliErrorObject({
      code: "VALIDATION",
      message: `Cannot derive provider unit quantity for ${plan.endpoint}; ${
        planning?.kind === "unknown"
          ? planning.reason
          : planning
            ? `the page-tier planning estimate ($${planning.expectedUsd}) is not provider evidence; a paid job uses context.videoForecast or --max-cost-usd.`
            : "inspect its unit semantics and request quantities."
      }`,
    });
  }
  return quantity;
}

/**
 * fal's API unit for token-priced video is 1000 tokens (2026-12-10): (width × height × (output + input video seconds)
 * × 24) / 1024, from request pixels when the input states them. Seedance 2.5 states none, so its quantity stays
 * underivable: a page-tier estimate divided back into units would make fal's answer repeat the page's number as
 * provider evidence (review, 2026-12-10). `planningEstimate` carries the page tier; paid admission uses the
 * context.videoForecast path in `jobs/seedance-forecast.ts` or `--max-cost-usd`.
 */
function videoTokenUnits(quantities: Omit<QuoteInput, "model">): number | undefined {
  if (!quantities.width || !quantities.height || !quantities.durationSec) return undefined;
  const seconds = quantities.durationSec + (quantities.inputVideoDurationSec ?? 0);
  return ((quantities.width * quantities.height * seconds * 24) / 1024 / 1000) * (quantities.units ?? 1);
}
