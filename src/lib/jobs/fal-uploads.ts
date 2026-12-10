import { createHash } from "node:crypto";
import { CliErrorObject } from "../cli";
import type { ProviderUpload } from "./types";

/**
 * Large local references in fal requests go to fal's own storage instead of inline base64.
 *
 * Invariant: the operation identity, quote and input hash are always computed on the pre-upload input
 * (inline data URIs, content-addressed and stable). Only the frozen submit body carries the uploaded URLs,
 * and each upload is persisted in the job's `uploads` (keyed by content sha256) before the body is frozen,
 * so a resume reuses the same `file_url` and never changes the paid identity.
 */
export const FAL_INLINE_MAX_BYTES = 10 * 1024 * 1024;
/** Positive integer byte override of {@link FAL_INLINE_MAX_BYTES}. */
export const FAL_INLINE_MAX_BYTES_ENV = "AGENTBROS_FAL_INLINE_MAX_BYTES";
/**
 * fal storage upload, as the official client does it (fal-ai/fal-js `libs/client/src/storage.ts`, `config.ts`
 * `getRestApiUrl()` and `request.ts`, checked 2026-12-11): POST JSON `{content_type, file_name}` with
 * `Authorization: Key <FAL_KEY>` returns `{upload_url, file_url}`; the bytes are PUT to `upload_url` with only
 * `Content-Type`. Files over the client's 90 MiB `MULTIPART_THRESHOLD` use a multipart flow, which is not implemented.
 */
export const FAL_STORAGE_INITIATE_URL = "https://rest.fal.ai/storage/upload/initiate?storage_type=fal-cdn-v3";
export const FAL_SINGLE_UPLOAD_MAX_BYTES = 90 * 1024 * 1024;
/** Conservative sustained upstream throughput used to size body timeouts (256 KiB/s). */
const MIN_BYTES_PER_SECOND = 256 * 1024;
const MAX_TIMEOUT_MS = 30 * 60_000;

/** The submit POST: the historical 30 s plus the time to send the body at a slow uplink. */
export function falSubmitTimeoutMs(bodyBytes: number, baseMs = 30_000): number {
  return Math.min(MAX_TIMEOUT_MS, Math.max(baseMs, baseMs + Math.ceil((bodyBytes / MIN_BYTES_PER_SECOND) * 1000)));
}
/** The storage PUT: a separate, generous budget that scales with the file. */
export function falUploadTimeoutMs(bytes: number): number {
  return Math.min(MAX_TIMEOUT_MS, 60_000 + Math.ceil((bytes / MIN_BYTES_PER_SECOND) * 1000));
}

export function falInlineMaxBytes(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env === process.env ? process.env.AGENTBROS_FAL_INLINE_MAX_BYTES : env[FAL_INLINE_MAX_BYTES_ENV];
  if (raw === undefined || raw === "") return FAL_INLINE_MAX_BYTES;
  if (!/^[1-9]\d*$/.test(raw) || !Number.isSafeInteger(Number(raw)))
    throw new CliErrorObject({
      code: "INVALID_INPUT",
      message: `${FAL_INLINE_MAX_BYTES_ENV} must be a positive integer number of bytes.`,
    });
  return Number(raw);
}

export interface FalReferenceEntry {
  /** JSON pointer of each occurrence in the provider input. */
  pointers: string[];
  contentType: string;
  /** Decoded bytes; for an unparsed data URI, its characters. */
  bytes: number;
  sha256: string;
  action: "upload" | "inline";
  /** A data URI this harness does not decode (charset/codecs parameters, utf8, base64url...): sent inline as given. */
  unparsed?: true;
}
export interface FalReferencePlan {
  thresholdBytes: number;
  entries: FalReferenceEntry[];
  /** Data URI characters the body carries inline before any upload. */
  inlineBytesBefore: number;
  /** Data URI characters left inline in the body. */
  inlineBytes: number;
  uploadBytes: number;
}

const URL_FIELD = /(?:^|_)urls?$/;
const DATA_URI = /^data:([^;,]+);base64,([A-Za-z0-9+/]*={0,2})$/;
const pointerPart = (part: string) => part.replaceAll("~", "~0").replaceAll("/", "~1");
type InlineReference = {
  contentType: string;
  bytes?: Buffer;
  sha256: string;
  pointers: string[];
  uri: string;
  encoded: number;
};
/** The canonical base64 payload of a data URI, or undefined when it is anything else (left untouched). */
function decodeDataUri(value: string): { contentType: string; bytes: Buffer } | undefined {
  const match = DATA_URI.exec(value);
  if (!match || !match[2]) return undefined;
  const bytes = Buffer.from(match[2], "base64");
  return bytes.toString("base64") === match[2] ? { contentType: match[1].toLowerCase(), bytes } : undefined;
}

/** Inline data URIs in provider URL fields (`image_url`, `image_urls[i]`, nested objects), grouped by content. */
function inlineReferences(input: Record<string, unknown>): InlineReference[] {
  const found = new Map<string, InlineReference>();
  const byUri = new Map<string, InlineReference>();
  const visit = (value: unknown, key: string, pointer: string): void => {
    if (typeof value === "string" && URL_FIELD.test(key) && value.startsWith("data:")) {
      const seen = byUri.get(value);
      if (seen) {
        seen.pointers.push(pointer);
        return;
      }
      const decoded = decodeDataUri(value);
      const row: InlineReference = decoded
        ? {
            contentType: decoded.contentType,
            bytes: decoded.bytes,
            sha256: createHash("sha256").update(decoded.bytes).digest("hex"),
            pointers: [pointer],
            uri: value,
            encoded: value.length,
          }
        : {
            contentType: (/^data:([^;,]*)/.exec(value)?.[1] ?? "").toLowerCase() || "text/plain",
            sha256: createHash("sha256").update(value).digest("hex"),
            pointers: [pointer],
            uri: value,
            encoded: value.length,
          };
      const id = decoded ? `${row.sha256}:${row.contentType}` : `unparsed:${row.sha256}`;
      const same = found.get(id);
      if (same) {
        same.pointers.push(pointer);
        byUri.set(value, same);
      } else {
        found.set(id, row);
        byUri.set(value, row);
      }
      return;
    }
    if (Array.isArray(value)) value.forEach((item, index) => visit(item, key, `${pointer}/${index}`));
    else if (value && typeof value === "object")
      for (const [childKey, item] of Object.entries(value))
        visit(item, childKey, `${pointer}/${pointerPart(childKey)}`);
  };
  visit(input, "input", "");
  return [...found.values()];
}

/**
 * Which inline references a fal request uploads. When any decodable reference is over the threshold, or the body's
 * inline data URIs together are, every decodable reference is uploaded, so the frozen submit body stays small.
 * Unparsed data URIs are always sent as given. Pure; dry-run reports the same split.
 */
export function planFalReferenceTransport(
  input: Record<string, unknown>,
  thresholdBytes = falInlineMaxBytes(),
): FalReferencePlan & { references: InlineReference[] } {
  const references = inlineReferences(input);
  const before = references.reduce((sum, row) => sum + row.encoded * row.pointers.length, 0);
  const upload = references.some((row) => row.bytes && row.bytes.length > thresholdBytes) || before > thresholdBytes;
  const entries = references.map((row) => ({
    pointers: row.pointers,
    contentType: row.contentType,
    bytes: row.bytes ? row.bytes.length : row.encoded,
    sha256: row.sha256,
    action: upload && row.bytes ? ("upload" as const) : ("inline" as const),
    ...(row.bytes ? {} : { unparsed: true as const }),
  }));
  return {
    thresholdBytes,
    entries,
    inlineBytesBefore: before,
    inlineBytes: references.reduce(
      (sum, row, index) => sum + (entries[index].action === "inline" ? row.encoded * row.pointers.length : 0),
      0,
    ),
    uploadBytes: entries.filter((row) => row.action === "upload").reduce((sum, row) => sum + row.bytes, 0),
    references,
  };
}
/** The dry-run view: no bytes, no data URIs. */
export function describeFalReferenceTransport(
  input: Record<string, unknown>,
  thresholdBytes = falInlineMaxBytes(),
): FalReferencePlan {
  const { references: _references, ...plan } = planFalReferenceTransport(input, thresholdBytes);
  return plan;
}
/**
 * Deterministic checks run before any reservation: the inline limit override parses, and nothing marked for upload
 * is over the single-part limit. A failure here must never leave a reserved job behind.
 */
export function assertFalReferenceTransport(input: Record<string, unknown>): FalReferencePlan {
  const plan = describeFalReferenceTransport(input, falInlineMaxBytes());
  if (plan.entries.some((entry) => entry.action === "upload" && entry.bytes > FAL_SINGLE_UPLOAD_MAX_BYTES))
    throw new CliErrorObject({
      code: "VALIDATION",
      message: `A reference is over fal's ${FAL_SINGLE_UPLOAD_MAX_BYTES / 1024 / 1024} MiB single-part upload limit; use a smaller prepared original.`,
    });
  return plan;
}

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "image/bmp": "bmp",
  "image/tiff": "tiff",
  "audio/wav": "wav",
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
  "audio/flac": "flac",
  "audio/ogg": "ogg",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
};
function httpsUrl(value: unknown): URL | undefined {
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url : undefined;
  } catch {
    return undefined;
  }
}
/** A fal storage file URL: HTTPS on a fal media host, without credentials. */
export function validFalFileUrl(value: unknown): string | undefined {
  const url = httpsUrl(value);
  if (!url) return undefined;
  const host = url.hostname;
  return host === "fal.media" || host.endsWith(".fal.media") || host.endsWith(".fal.ai") ? url.href : undefined;
}

/** One single-part upload to fal storage. Neither the key nor the signed upload URL appears in errors. */
export async function uploadToFalStorage(options: {
  credentials: string;
  bytes: Buffer;
  contentType: string;
  sha256: string;
  fetch?: typeof fetch;
}): Promise<string> {
  const fetchImpl = options.fetch ?? fetch;
  // Transport failures become fixed messages: the signed upload URL must not leak through an error or its cause.
  const request = async (step: string, url: string, init: RequestInit): Promise<Response> => {
    try {
      return await fetchImpl(url, init);
    } catch (error) {
      const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
      throw new CliErrorObject({
        code: timedOut ? "TIMEOUT" : "NETWORK",
        message: `fal storage ${step} ${timedOut ? "timed out" : "failed to connect"}; nothing was submitted, retry the same operation.`,
      });
    }
  };
  if (options.bytes.length > FAL_SINGLE_UPLOAD_MAX_BYTES)
    throw new CliErrorObject({
      code: "VALIDATION",
      message: `Reference is over fal's ${FAL_SINGLE_UPLOAD_MAX_BYTES / 1024 / 1024} MiB single-part upload limit; use a smaller prepared original.`,
    });
  const extension = EXTENSIONS[options.contentType] ?? "bin";
  const initiated = await request("upload initiation", FAL_STORAGE_INITIATE_URL, {
    method: "POST",
    headers: { Authorization: `Key ${options.credentials}`, "Content-Type": "application/json" },
    // A content name only: a local path could carry project or user names.
    body: JSON.stringify({
      content_type: options.contentType,
      file_name: `${options.sha256.slice(0, 32)}.${extension}`,
    }),
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
  });
  if (!initiated.ok)
    throw new CliErrorObject({
      code: initiated.status === 429 ? "RATE_LIMIT" : "NETWORK",
      message: `fal storage upload initiation returned HTTP ${initiated.status}; nothing was submitted, retry the same operation.`,
    });
  let data: { upload_url?: unknown; file_url?: unknown } | null;
  try {
    data = (await initiated.json()) as typeof data;
  } catch (error) {
    // Fixed messages only: the response body is never echoed.
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    throw new CliErrorObject({
      code: timedOut ? "TIMEOUT" : "VALIDATION",
      message: timedOut
        ? "fal storage upload initiation timed out reading its reply; nothing was submitted, retry the same operation."
        : "fal storage upload initiation returned no JSON object; nothing was submitted.",
    });
  }
  const uploadUrl = httpsUrl(data?.upload_url);
  const fileUrl = validFalFileUrl(data?.file_url);
  if (!uploadUrl || !fileUrl)
    throw new CliErrorObject({
      code: "VALIDATION",
      message: "fal storage returned no HTTPS upload URL or no fal media file URL.",
    });
  const put = await request("upload", uploadUrl.href, {
    method: "PUT",
    headers: { "Content-Type": options.contentType },
    body: new Uint8Array(options.bytes),
    redirect: "error",
    signal: AbortSignal.timeout(falUploadTimeoutMs(options.bytes.length)),
  });
  if (!put.ok)
    throw new CliErrorObject({
      code: put.status === 429 ? "RATE_LIMIT" : "NETWORK",
      message: `fal storage upload returned HTTP ${put.status}; nothing was submitted, retry the same operation.`,
    });
  return fileUrl;
}

/**
 * The fal provider's `prepareInput`: uploads what the plan marks, reusing the job's persisted uploads by
 * content sha256, persisting each new one before the next, and returns the input itself when nothing uploads.
 */
export function createFalInputPreparer(options: {
  credentials: string;
  fetch?: typeof fetch;
  thresholdBytes?: number;
  upload?: typeof uploadToFalStorage;
}) {
  return async (
    input: Record<string, unknown>,
    context: { uploads: ProviderUpload[]; persistUpload: (upload: ProviderUpload) => void },
  ): Promise<Record<string, unknown>> => {
    const plan = planFalReferenceTransport(input, options.thresholdBytes ?? falInlineMaxBytes());
    const marked = plan.references.filter((_, index) => plan.entries[index].action === "upload");
    if (!marked.length) return input;
    const replacements = new Map<string, string>();
    const uploads = [...context.uploads];
    for (const row of marked) {
      const bytes = row.bytes;
      if (!bytes)
        throw new CliErrorObject({
          code: "VALIDATION",
          message: "A reference marked for upload could not be decoded.",
        });
      const previous = uploads.find(
        (upload) => upload.sourceSha256 === row.sha256 && upload.contentType === row.contentType,
      );
      let url = previous ? validFalFileUrl(previous.publicUrl) : undefined;
      if (previous && !url)
        throw new CliErrorObject({ code: "VALIDATION", message: "Stored fal upload is not a fal media HTTPS URL." });
      if (!url) {
        url = await (options.upload ?? uploadToFalStorage)({
          credentials: options.credentials,
          bytes,
          contentType: row.contentType,
          sha256: row.sha256,
          ...(options.fetch ? { fetch: options.fetch } : {}),
        });
        const saved = { sourceSha256: row.sha256, publicUrl: url, contentType: row.contentType };
        context.persistUpload(saved);
        uploads.push(saved);
      }
      replacements.set(row.uri, url);
    }
    // Every occurrence of an uploaded reference is replaced; identical bytes under another data URI spelling too.
    const bySha = new Map(marked.map((row) => [`${row.sha256}:${row.contentType}`, replacements.get(row.uri)!]));
    const replace = (value: unknown, key: string): unknown => {
      if (typeof value === "string" && URL_FIELD.test(key) && value.startsWith("data:")) {
        if (replacements.has(value)) return replacements.get(value);
        const decoded = decodeDataUri(value);
        if (!decoded) return value;
        const sha = createHash("sha256").update(decoded.bytes).digest("hex");
        return bySha.get(`${sha}:${decoded.contentType}`) ?? value;
      }
      if (Array.isArray(value)) return value.map((item) => replace(item, key));
      if (value && typeof value === "object")
        return Object.fromEntries(Object.entries(value).map(([childKey, item]) => [childKey, replace(item, childKey)]));
      return value;
    };
    return replace(input, "input") as Record<string, unknown>;
  };
}
