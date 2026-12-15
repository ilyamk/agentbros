import { readFileSync } from "node:fs";
import { hashFile } from "../assets/registry";
import { CliErrorObject, type ErrorCode } from "../cli";
import { referenceFile, saveVoiceCard, type VoiceCard } from "./voice-card";
import { executeElevenLabsRequest, saveGeneratedAudio, type AudioPaidContext } from "../jobs/elevenlabs-boundary";
import { quote } from "../pricing";

/**
 * Fish Audio S3 Pro, called directly (docs.fish.audio, read 2026-12-15): `POST /v1/tts` with the model in a header and
 * a library or cloned voice as `reference_id`. Expression is written into the text: `[bracket]` directions in plain
 * words, and paired tags such as `<whisper>` around the words they change. Billed by UTF-8 bytes of text.
 */

const API = "https://api.fish.audio";
export const FISH_MODELS = ["s3-pro"] as const;
export type FishModel = (typeof FISH_MODELS)[number];

export type FishTake = {
  text: string;
  /** Voice model id: from the Fish library, or a voice cloned into the account. */
  voice: string;
  model?: FishModel;
  language?: string;
  output: string;
  paid?: AudioPaidContext;
  fetch?: typeof fetch;
};

const kilobytes = (text: string) => Buffer.byteLength(text, "utf8") / 1000;
export const fishQuote = (text: string, model: FishModel = "s3-pro") =>
  quote({ model: `fish:${model}`, units: kilobytes(text) });

const REFUSALS: Record<
  number,
  [code: "MISSING_API_KEY" | "INSUFFICIENT_BALANCE" | "VALIDATION" | "RATE_LIMIT" | "NETWORK", message: string]
> = {
  401: ["MISSING_API_KEY", "Fish Audio refused the key; check FISH_AUDIO_API_KEY"],
  402: ["INSUFFICIENT_BALANCE", "The Fish Audio account has no API credit; the user tops it up at fish.audio"],
  403: ["VALIDATION", "The Fish Audio key may not use this voice or model"],
  429: ["RATE_LIMIT", "Fish Audio is at the account's concurrency limit"],
  503: ["NETWORK", "Fish Audio is overloaded"],
};

const apiKey = () => {
  const key = process.env.FISH_AUDIO_API_KEY;
  if (!key)
    throw new CliErrorObject({ code: "MISSING_API_KEY", message: "FISH_AUDIO_API_KEY is not set; add it to .env" });
  return key;
};

/** The journal keeps a refusal as that attempt's answer, so the same take is asked again only as a new attempt. */
function refuse(response: Response) {
  if (response.ok) return;
  const [code, message] = REFUSALS[response.status] ?? ["INTERNAL" as const, `Fish Audio answered ${response.status}`];
  throw new CliErrorObject({
    code,
    message: `${message}. The journal has closed this attempt: once the cause is gone, run again with a new --retake number.`,
  });
}

/** One paid take, budgeted and journalled like every other: a repeat of the same request replays it, never pays twice. */
export const fishTake = async (take: FishTake): Promise<void> => {
  const key = apiKey();
  const model = take.model ?? "s3-pro";
  const body = {
    text: take.text,
    reference_id: take.voice,
    format: "mp3",
    mp3_bitrate: 192,
    sample_rate: 44100,
    latency: "normal",
    ...(take.language ? { language: take.language } : {}),
  };
  const response = await executeElevenLabsRequest({
    provider: "fish-audio",
    endpoint: `${API}/v1/tts`,
    model: `fish:${model}`,
    identity: { ...body, model },
    anchor: take.output,
    units: kilobytes(take.text),
    paid: take.paid,
    perform: () =>
      (take.fetch ?? fetch)(`${API}/v1/tts`, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(10 * 60 * 1000),
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", model },
        body: JSON.stringify(body),
      }),
  });
  refuse(response);
  saveGeneratedAudio(take.output, new Uint8Array(await response.arrayBuffer()));
};

/**
 * Registers a consented voice as a private Fish voice model (`POST /model`) and keeps its id in the card. The service
 * publishes no price for this, so it needs the user's own bound like any unknown price.
 */
export async function fishClone(card: VoiceCard, options: { paid?: AudioPaidContext; fetch?: typeof fetch } = {}) {
  if (card.remote.fish) return card;
  const key = apiKey();
  const reference = referenceFile(card);
  const fields = {
    type: "tts",
    train_mode: "fast",
    visibility: "private",
    title: card.id,
    texts: card.transcript,
    enhance_audio_quality: "false",
  };
  const response = await executeElevenLabsRequest({
    provider: "fish-audio",
    endpoint: `${API}/model`,
    model: "fish:voice-model",
    identity: { ...fields, voices: hashFile(reference), consent: card.consent.recordedAt },
    anchor: reference,
    paid: options.paid,
    perform: () => {
      const form = new FormData();
      for (const [name, value] of Object.entries(fields)) form.append(name, value);
      form.append("voices", new Blob([readFileSync(reference)], { type: "audio/wav" }), "reference.wav");
      return (options.fetch ?? fetch)(`${API}/model`, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(5 * 60 * 1000),
        headers: { Authorization: `Bearer ${key}` },
        body: form,
      });
    },
  });
  refuse(response);
  const created = (await response.json()) as { _id?: unknown; state?: unknown };
  if (typeof created._id !== "string" || created.state === "failed")
    throw new CliErrorObject({ code: "VALIDATION", message: "Fish Audio made no usable voice from this recording" });
  const next = { ...card, remote: { ...card.remote, fish: created._id } };
  saveVoiceCard(next);
  return next;
}
