import "./helpers/fal-no-network";
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { useTempFalCatalog } from "./helpers/fal-temp-catalog";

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
