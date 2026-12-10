import "./helpers/fal-no-network";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import {
  loadProviderCatalog,
  readHiggsfieldSchemaDoc,
  resetProviderCatalogCache,
  resolveProviderSnapshot,
} from "../src/lib/models/fal-catalog";
import { runHiggsfieldSync } from "../src/lib/models/hf-sync";
import { buildFalOperation } from "../src/lib/providers/fal-operations";
import { FalEndpointRequestSchema } from "../src/types/generation";
import { HiggsfieldProbedFileSchema } from "../src/types/higgsfield";

const fixtures = path.resolve("tests/fixtures/higgsfield");
const probe = (endpoint: string) => ({
  source: `https://api.higgsfield.ai/estimate/${endpoint}`,
  observedAt: "2026-12-10",
  method: "estimate-validator" as const,
});
const record = (endpoint: string, family: string, required: string[], properties: Record<string, unknown>) => ({
  endpoint,
  title: `${endpoint} (probed)`,
  family,
  usageNotes: ["Recorded from the estimate validator."],
  schema: { type: "object", required, properties },
  probe: probe(endpoint),
});

function setup(t: TestContext) {
  const root = mkdtempSync(path.join(tmpdir(), "hf-probed-"));
  t.after(() => {
    resetProviderCatalogCache();
    rmSync(root, { recursive: true, force: true });
  });
  return {
    root,
    outDir: path.join(root, "catalog"),
    schemaDir: path.join(root, "schemas"),
    checkpointDir: path.join(root, "checkpoints"),
    reportFile: path.join(root, "drift.md"),
    now: () => new Date("2026-12-10T12:00:00Z"),
    fromFixtures: fixtures,
  };
}

test("sync adds probed modes of listed families, never over documentation or for unlisted families", async (t) => {
  const options = setup(t);
  const probedFile = path.join(options.root, "probed.json");
  writeFileSync(
    probedFile,
    JSON.stringify({
      version: 1,
      entries: [
        // A catalogue-only, schema-less mode gains a schema.
        record("kling-video/v4.0/text-to-video", "kling4", ["prompt"], { prompt: { type: "string" } }),
        // A mode the catalogue does not list joins its family.
        record("kling-video/v4.0/reference-to-video", "kling4", ["prompt", "video_urls"], {
          prompt: { type: "string" },
          video_urls: { type: "array", items: { type: "string" }, minItems: 1 },
        }),
        // Documentation wins over a probe.
        record("bytedance/seedance-2.5/text-to-video", "bytedance-seedance-2-5", ["prompt"], {
          prompt: { type: "string" },
        }),
        // A family the catalogue does not list is skipped.
        record("alibaba/not-listed/text-to-video", "not-listed", ["prompt"], { prompt: { type: "string" } }),
      ],
    }),
  );
  const result = await runHiggsfieldSync({ ...options, probedFile });
  assert.equal(result.workflows, 84);
  assert.equal(result.probed, 2);
  const catalog = loadProviderCatalog("higgsfield", options.outDir);

  const added = catalog.get("kling-video/v4.0/reference-to-video")!;
  assert.equal(added.family?.slug, "kling4");
  assert.equal(added.category, "video-to-video");
  assert.equal(added.schema?.source, "https://api.higgsfield.ai/estimate/kling-video/v4.0/reference-to-video");
  assert.equal(added.schema?.asOf, "2026-12-10");
  assert.equal(added.docsUrl, undefined);
  assert.deepEqual(readHiggsfieldSchemaDoc(added.schema!.sha256, options.schemaDir)?.probe, probe(added.endpoint));
  assert.ok(result.drift.added.includes(added.endpoint));

  const schemaLess = catalog.get("kling-video/v4.0/text-to-video")!;
  assert.ok(schemaLess.schema);
  const snapshot = resolveProviderSnapshot("higgsfield", schemaLess.endpoint, {
    dir: options.outDir,
    schemaDir: options.schemaDir,
  })!;
  assert.equal(snapshot.schemaSource, "https://api.higgsfield.ai/estimate/kling-video/v4.0/text-to-video");

  const documented = catalog.get("bytedance/seedance-2.5/text-to-video")!;
  assert.match(documented.docsUrl ?? "", /^https:\/\/docs\.higgsfield\.ai\//);
  assert.equal(documented.schema?.source, documented.docsUrl);
  assert.equal(readHiggsfieldSchemaDoc(documented.schema!.sha256, options.schemaDir)?.probe, undefined);

  assert.equal(catalog.has("alibaba/not-listed/text-to-video"), false);
  assert.ok(result.familiesWithoutDocs.includes("kling4"));
});

test("the tracked probed file is valid and its Happy Wan modes are in the catalogue", () => {
  const probed = HiggsfieldProbedFileSchema.parse(JSON.parse(readFileSync("src/lib/models/hf-probed.json", "utf8")));
  const catalog = loadProviderCatalog("higgsfield");
  for (const row of probed.entries) {
    const entry = catalog.get(row.endpoint);
    assert.ok(entry?.schema, row.endpoint);
    assert.equal(entry.schema.source, row.probe.source, row.endpoint);
    assert.equal(entry.family?.slug, row.family, row.endpoint);
  }
});

const plan = (endpoint: string, input: Record<string, unknown>) =>
  buildFalOperation(FalEndpointRequestSchema.parse({ provider: "higgsfield", endpoint, input }));

test("Happy Wan text-to-video refuses reference media that the provider would silently drop", () => {
  for (const family of ["happy-wan", "happy-wan-prime"]) {
    assert.throws(
      () => plan(`alibaba/${family}/text-to-video`, { prompt: "p", video_urls: ["https://example.com/a.mp4"] }),
      /video_urls: unsupported field/,
    );
    assert.equal(plan(`alibaba/${family}/text-to-video`, { prompt: "p", duration: 45 }).verification.schema, true);
    assert.throws(() => plan(`alibaba/${family}/text-to-video`, { prompt: "p", duration: 46 }), /duration/);
  }
});

test("Happy Wan reference-to-video needs video, image and audio references; video-edit needs a source", () => {
  const references = {
    prompt: "A bee flies through the room of the reference video",
    video_urls: ["https://example.com/room.mp4"],
    image_urls: ["https://example.com/room.jpg"],
    audio_urls: ["https://example.com/room.mp3"],
    duration: 13,
    resolution: "720p",
    aspect_ratio: "9:16",
  };
  const operation = plan("alibaba/happy-wan/reference-to-video", references);
  assert.equal(operation.verification.schema, true);
  assert.equal(operation.category, "video-to-video");
  const { audio_urls: _audio, ...withoutAudio } = references;
  assert.throws(() => plan("alibaba/happy-wan/reference-to-video", withoutAudio), /audio_urls: required/);
  assert.throws(() => plan("alibaba/happy-wan/reference-to-video", { ...references, image_urls: [] }), /image_urls/);

  assert.equal(
    plan("alibaba/happy-wan/video-edit", { prompt: "p", video_url: "https://example.com/a.mp4" }).verification.schema,
    true,
  );
  assert.throws(
    () =>
      plan("alibaba/happy-wan/video-edit", {
        prompt: "p",
        video_url: "https://example.com/a.mp4",
        aspect_ratio: "9:16",
      }),
    /aspect_ratio: unsupported field/,
  );
});
