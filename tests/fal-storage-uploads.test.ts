import "./helpers/fal-no-network";
import { USER_GRANT } from "./helpers/ceiling-grant";
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { useTempFalCatalog } from "./helpers/fal-temp-catalog";
import { OperationStore } from "../src/lib/jobs/store";
import { generationInputHash, runGenerationStep } from "../src/lib/jobs/runner";
import { createFalJobProvider, createFalRestQueue, type FalQueueTransport } from "../src/lib/jobs/fal-provider";
import {
  FAL_INLINE_MAX_BYTES,
  FAL_STORAGE_INITIATE_URL,
  createFalInputPreparer,
  describeFalReferenceTransport,
  falInlineMaxBytes,
  falSubmitTimeoutMs,
  falUploadTimeoutMs,
  planFalReferenceTransport,
  uploadToFalStorage,
} from "../src/lib/jobs/fal-uploads";

const dataUri = (size: number, fill: number, type = "image/png") =>
  `data:${type};base64,${Buffer.alloc(size, fill).toString("base64")}`;
const sha = (size: number, fill: number) => createHash("sha256").update(Buffer.alloc(size, fill)).digest("hex");

test("threshold: a single file over the limit uploads; small totals stay inline", () => {
  assert.equal(FAL_INLINE_MAX_BYTES, 10 * 1024 * 1024);
  const big = dataUri(300, 1),
    small = dataUri(30, 2);
  const plan = planFalReferenceTransport({ image_url: big, mask_url: small, prompt: "x" }, 200);
  assert.deepEqual(
    plan.entries.map((entry) => [entry.pointers, entry.action, entry.bytes]),
    [
      [["/image_url"], "upload", 300],
      [["/mask_url"], "inline", 30],
    ],
  );
  assert.equal(plan.inlineBytes, small.length);
  const none = planFalReferenceTransport({ image_url: small }, 200);
  assert.equal(none.entries[0].action, "inline");
});

test("threshold: a total over the limit uploads the largest first until the remainder fits", () => {
  // Nine references, none over the limit alone, together over it (the 9-image failure in miniature).
  const urls = Array.from({ length: 9 }, (_, index) => dataUri(60 + index, index + 1));
  const total = urls.reduce((sum, url) => sum + url.length, 0);
  const limit = Math.floor(total / 2);
  const plan = planFalReferenceTransport({ reference_image_urls: urls }, limit);
  const uploaded = plan.entries.filter((entry) => entry.action === "upload").map((entry) => entry.bytes);
  assert.ok(uploaded.length > 0 && uploaded.length < 9);
  assert.ok(plan.inlineBytes <= limit);
  const kept = plan.entries.filter((entry) => entry.action === "inline").map((entry) => entry.bytes);
  assert.ok(Math.min(...uploaded) > Math.max(...kept), "largest are uploaded first");
  // Deterministic: the same input always splits the same way.
  assert.deepEqual(planFalReferenceTransport({ reference_image_urls: urls }, limit).entries, plan.entries);
});

test("inline limit override is a validated positive integer", () => {
  assert.equal(falInlineMaxBytes({}), FAL_INLINE_MAX_BYTES);
  assert.equal(falInlineMaxBytes({ AGENTBROS_FAL_INLINE_MAX_BYTES: "1024" }), 1024);
  for (const bad of ["0", "-1", "1.5", "ten"])
    assert.throws(() => falInlineMaxBytes({ AGENTBROS_FAL_INLINE_MAX_BYTES: bad }), /positive integer/);
});

test("dry-run description carries no bytes or data URIs", () => {
  const big = dataUri(300, 7);
  const description = describeFalReferenceTransport({ image_url: big }, 100);
  const text = JSON.stringify(description);
  assert.doesNotMatch(text, /data:|base64/);
  assert.equal(description.entries[0].sha256, sha(300, 7));
  assert.equal(description.entries[0].action, "upload");
  assert.equal(description.uploadBytes, 300);
});

test("timeouts scale with size and keep the 30 s floor for small bodies", () => {
  assert.equal(falSubmitTimeoutMs(0), 30_000);
  assert.equal(falSubmitTimeoutMs(1024), 30_000 + 4);
  // A ~25 MB inline body (the failed request) gets well over the old 30 s.
  assert.ok(falSubmitTimeoutMs(25 * 1024 * 1024) >= 120_000);
  assert.ok(falSubmitTimeoutMs(10 ** 12) <= 30 * 60_000);
  assert.ok(falUploadTimeoutMs(20 * 1024 * 1024) > falUploadTimeoutMs(1024));
  assert.ok(falUploadTimeoutMs(0) >= 60_000);
});

test("queue submit passes a size-scaled abort signal; GETs keep theirs", async () => {
  const seen: { method?: string; signal?: AbortSignal | null }[] = [];
  const queue = createFalRestQueue({
    credentials: "test-key",
    fetch: (async (_url: string, init: RequestInit) => {
      seen.push({ method: init.method, signal: init.signal });
      return new Response(JSON.stringify({ request_id: "req-1", status: "IN_QUEUE" }), { status: 200 });
    }) as unknown as typeof fetch,
  });
  await queue.submit("fal-ai/model", { input: { image_url: dataUri(1000, 3) } });
  await queue.status("fal-ai/model", { requestId: "req-1" });
  assert.deepEqual(
    seen.map((row) => row.method),
    ["POST", "GET"],
  );
  assert.ok(seen.every((row) => row.signal instanceof AbortSignal));
});

function storageFetch(calls: { url: string; init: RequestInit }[], fileUrl = "https://v3.fal.media/files/a/b.png") {
  return (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    if (init.method === "POST")
      return new Response(
        JSON.stringify({ upload_url: "https://upload.example.com/signed?sig=SECRET", file_url: fileUrl }),
        {
          status: 200,
        },
      );
    return new Response("", { status: 200 });
  }) as unknown as typeof fetch;
}

test("storage upload: initiate with the key, PUT bytes without it, return the fal file URL", async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const bytes = Buffer.alloc(64, 9);
  const url = await uploadToFalStorage({
    credentials: "test-key",
    bytes,
    contentType: "image/png",
    sha256: sha(64, 9),
    fetch: storageFetch(calls),
  });
  assert.equal(url, "https://v3.fal.media/files/a/b.png");
  assert.equal(calls[0].url, FAL_STORAGE_INITIATE_URL);
  assert.equal((calls[0].init.headers as Record<string, string>).Authorization, "Key test-key");
  const body = JSON.parse(String(calls[0].init.body));
  assert.deepEqual(Object.keys(body).sort(), ["content_type", "file_name"]);
  assert.equal(body.file_name, `${sha(64, 9).slice(0, 32)}.png`);
  assert.equal(calls[1].init.method, "PUT");
  assert.equal(calls[1].url, "https://upload.example.com/signed?sig=SECRET");
  assert.equal((calls[1].init.headers as Record<string, string>).Authorization, undefined);
  assert.ok(calls[1].init.signal instanceof AbortSignal);
});

test("storage upload refuses a non-fal file URL and never echoes secrets on failure", async () => {
  await assert.rejects(
    uploadToFalStorage({
      credentials: "test-key",
      bytes: Buffer.alloc(4),
      contentType: "image/png",
      sha256: sha(4, 0),
      fetch: storageFetch([], "https://evil.example.com/x.png"),
    }),
    /no fal media file URL/,
  );
  const failing = (async (_url: string, init: RequestInit) =>
    init.method === "POST"
      ? new Response(
          JSON.stringify({
            upload_url: "https://upload.example.com/signed?sig=SECRET",
            file_url: "https://v3.fal.media/x.png",
          }),
        )
      : new Response("", { status: 503 })) as unknown as typeof fetch;
  await assert.rejects(
    uploadToFalStorage({
      credentials: "test-key",
      bytes: Buffer.alloc(4),
      contentType: "image/png",
      sha256: sha(4, 0),
      fetch: failing,
    }),
    (error: Error) => !/test-key|SECRET/.test(error.message) && /HTTP 503/.test(error.message),
  );
});

test("storage upload maps thrown transport errors to TIMEOUT/NETWORK without the signed URL", async () => {
  const upload = (thrown: Error) =>
    uploadToFalStorage({
      credentials: "test-key",
      bytes: Buffer.alloc(4),
      contentType: "image/png",
      sha256: sha(4, 0),
      fetch: (async (_url: string, init: RequestInit) => {
        if (init.method === "POST")
          return new Response(
            JSON.stringify({
              upload_url: "https://upload.example.com/signed?sig=SECRET",
              file_url: "https://v3.fal.media/x.png",
            }),
          );
        throw thrown;
      }) as unknown as typeof fetch,
    });
  const timeout = new Error("signal timed out https://upload.example.com/signed?sig=SECRET");
  timeout.name = "TimeoutError";
  await assert.rejects(
    upload(timeout),
    (error: Error & { code?: string; cause?: unknown }) =>
      error.code === "TIMEOUT" && !/SECRET|test-key/.test(error.message) && error.cause === undefined,
  );
  await assert.rejects(
    upload(new TypeError("fetch failed https://upload.example.com/signed?sig=SECRET")),
    (error: Error & { code?: string }) => error.code === "NETWORK" && !/SECRET/.test(error.message),
  );
});

test("preparer substitutes uploaded URLs in nested fields and leaves other strings alone", async () => {
  const big = dataUri(300, 1),
    other = dataUri(310, 2),
    small = dataUri(20, 3);
  const input = {
    prompt: "keep",
    image_url: big,
    image_urls: [big, small],
    reference_image_urls: [other],
    elements: [{ frontal_image_url: other, note: big }],
  };
  const uploads: string[] = [];
  const prepare = createFalInputPreparer({
    credentials: "test-key",
    thresholdBytes: 200,
    upload: async ({ sha256 }) => {
      uploads.push(sha256);
      return `https://v3.fal.media/files/${sha256.slice(0, 8)}.png`;
    },
  });
  const persisted: unknown[] = [];
  const prepared = await prepare(input, { uploads: [], persistUpload: (upload) => persisted.push(upload) });
  const bigUrl = `https://v3.fal.media/files/${sha(300, 1).slice(0, 8)}.png`,
    otherUrl = `https://v3.fal.media/files/${sha(310, 2).slice(0, 8)}.png`;
  assert.deepEqual(prepared, {
    prompt: "keep",
    image_url: bigUrl,
    image_urls: [bigUrl, small],
    reference_image_urls: [otherUrl],
    elements: [{ frontal_image_url: otherUrl, note: big }],
  });
  assert.equal(uploads.length, 2, "each distinct reference uploads once");
  assert.equal(persisted.length, 2);
  // Nothing to upload: the very same object comes back (no frozen body, no behaviour change).
  const smallInput = { image_url: small };
  assert.equal(await prepare(smallInput, { uploads: [], persistUpload: () => assert.fail() }), smallInput);
});

const quote = {
  lowUsd: 1,
  expectedUsd: 1,
  highUsd: 1,
  bounded: true as const,
  currency: "USD" as const,
  source: "fixture",
  asOf: "2026-12-11",
  confidence: "user-bound" as const,
};

test("resume reuses persisted uploads, keeps the input hash and submits once", async () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), "fal-uploads-"));
  const store = new OperationStore("fixture", { directory });
  store.configure({ ceilingUsd: 5, maxJobUsd: 2, repairReserveFraction: 0 }, USER_GRANT);
  const input = { prompt: "p", reference_image_urls: [dataUri(300, 1), dataUri(310, 2)], image_url: dataUri(20, 3) };
  const operation = { operationId: "fal-1", assetId: "a", provider: "fal.ai", endpoint: "fal-ai/model", quote };
  let uploadCalls = 0,
    failSecond = true;
  const submitted: Record<string, unknown>[] = [];
  const queue: FalQueueTransport = {
    submit: async (_endpoint, { input: body }) => {
      submitted.push(body);
      return { request_id: "req-1" };
    },
    status: async () => ({ status: "IN_QUEUE" }),
    result: async () => ({ data: {} }),
  };
  const provider = () =>
    createFalJobProvider(queue, {
      credentials: "test-key",
      thresholdBytes: 200,
      fetch: (async (_url: string, init: RequestInit) => {
        if (init.method === "POST") {
          uploadCalls++;
          if (uploadCalls === 2 && failSecond) {
            failSecond = false;
            return new Response("", { status: 500 });
          }
          return new Response(
            JSON.stringify({
              upload_url: "https://upload.example.com/signed",
              file_url: `https://v3.fal.media/files/${uploadCalls}.png`,
            }),
          );
        }
        return new Response("", { status: 200 });
      }) as unknown as typeof fetch,
    });
  try {
    // First run: the first upload lands and is persisted, the second fails; nothing is submitted.
    await assert.rejects(runGenerationStep({ store, operation, input, provider: provider() }), /HTTP 500/);
    let job = store.snapshot().jobs["fal-1"];
    assert.equal(job.state, "reserved");
    assert.equal(job.uploads?.length, 1);
    assert.equal(job.requestBody, undefined);
    const hash = job.inputHash;
    assert.equal(submitted.length, 0);
    // Resume: the persisted upload is reused (one more upload, not two) and the body is frozen with both URLs.
    job = await runGenerationStep({
      store: new OperationStore("fixture", { directory }),
      operation,
      input,
      provider: provider(),
    });
    assert.equal(job.state, "queued");
    assert.equal(uploadCalls, 3);
    assert.equal(job.inputHash, hash);
    assert.equal(job.inputHash, generationInputHash(input));
    assert.equal(submitted.length, 1);
    const sent = submitted[0] as { reference_image_urls: string[]; image_url: string };
    assert.deepEqual(sent.reference_image_urls.sort(), [
      "https://v3.fal.media/files/1.png",
      "https://v3.fal.media/files/3.png",
    ]);
    assert.equal(sent.image_url, input.image_url, "small reference stays inline");
    assert.deepEqual(JSON.parse(job.requestBody!), sent);
    // A later resume neither uploads nor submits again.
    await runGenerationStep({
      store: new OperationStore("fixture", { directory }),
      operation,
      input,
      provider: provider(),
    });
    assert.equal(uploadCalls, 3);
    assert.equal(submitted.length, 1);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("small references keep today's behaviour: no frozen body, no upload", async () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), "fal-uploads-small-"));
  const store = new OperationStore("fixture", { directory });
  store.configure({ ceilingUsd: 5, maxJobUsd: 2, repairReserveFraction: 0 }, USER_GRANT);
  const input = { image_url: dataUri(20, 3) };
  const submitted: Record<string, unknown>[] = [];
  const provider = createFalJobProvider(
    {
      submit: async (_endpoint, { input: body }) => {
        submitted.push(body);
        return { request_id: "req-2" };
      },
      status: async () => ({ status: "IN_QUEUE" }),
      result: async () => ({ data: {} }),
    },
    { credentials: "test-key", fetch: (async () => assert.fail("no upload")) as unknown as typeof fetch },
  );
  try {
    const job = await runGenerationStep({
      store,
      operation: { operationId: "fal-2", assetId: "a", provider: "fal.ai", endpoint: "fal-ai/model", quote },
      input,
      provider,
    });
    assert.equal(job.state, "queued");
    assert.equal(job.requestBody, undefined);
    assert.deepEqual(submitted, [input]);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("generate:model --dry-run reports uploaded vs inline references offline", () => {
  const repository = process.cwd();
  const root = mkdtempSync(path.join(os.tmpdir(), "fal-uploads-cli-"));
  const catalog = useTempFalCatalog([
    { endpoint: "meshy/v7/image-to-3d", patch: { outputs: { kinds: ["model3d", "image"], fields: [] } } },
  ]);
  try {
    mkdirSync(path.join(root, "public/projects/demo/pipeline"), { recursive: true });
    writeFileSync(path.join(root, "public/projects/demo/project.json"), "{}");
    mkdirSync(path.join(root, "refs"));
    // A PNG signature plus padding: 4 KiB against a 1 KiB limit.
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(4096, 1)]);
    writeFileSync(path.join(root, "refs/cup.png"), png);
    writeFileSync(
      path.join(root, "request.json"),
      JSON.stringify({ endpoint: "meshy/v7/image-to-3d", input: { image_url: "refs/cup.png" } }),
    );
    const result = spawnSync(
      process.execPath,
      [
        "--import",
        path.join(repository, "node_modules/tsx/dist/loader.mjs"),
        "--import",
        path.join(repository, "tests/helpers/fal-no-network.ts"),
        path.join(repository, "scripts/generate-model.ts"),
        "--request",
        "request.json",
        "--project",
        "demo",
        "--output",
        path.join(root, "public/projects/demo/cup.glb"),
        "--dry-run",
      ],
      {
        cwd: root,
        encoding: "utf8",
        env: {
          AGENTBROS_NO_DOTENV: "1",
          PATH: process.env.PATH,
          AGENTBROS_MEMORY_ROOT: process.env.AGENTBROS_MEMORY_ROOT,
          AGENTBROS_FAL_CATALOG_DIR: catalog.catalogDir,
          AGENTBROS_FAL_SCHEMA_CACHE: catalog.cacheDir,
          AGENTBROS_FAL_INLINE_MAX_BYTES: "1024",
        },
      },
    );
    assert.equal(result.stdout.trim().split("\n").length, 1, result.stderr);
    const envelope = JSON.parse(result.stdout);
    assert.equal(envelope.ok, true, result.stdout);
    const transport = envelope.metadata.referenceTransport;
    assert.equal(transport.thresholdBytes, 1024);
    assert.deepEqual(
      transport.entries.map((entry: { pointers: string[]; action: string; bytes: number; sources?: string[] }) => [
        entry.pointers,
        entry.action,
        entry.bytes,
        entry.sources,
      ]),
      [[["/image_url"], "upload", png.length, ["refs/cup.png"]]],
    );
    assert.doesNotMatch(JSON.stringify(transport), /data:/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
