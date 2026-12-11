import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";

// Remotion packages share internals across package boundaries, so they move together. A partial bump
// (for example only the dev-side @remotion/bundler, @remotion/renderer and @remotion/tailwind-v4)
// mixes two Remotion versions at runtime.
const manifest = JSON.parse(readFileSync("package.json", "utf8")) as Record<string, Record<string, string> | undefined>;
const declared = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"].flatMap((field) =>
  Object.entries(manifest[field] ?? {})
    .filter(([name]) => name === "remotion" || name.startsWith("@remotion/"))
    .map(([name, version]) => ({ field, name, version })),
);

test("remotion and every @remotion/* package are pinned to one exact version", () => {
  assert.ok(
    declared.some(({ name }) => name === "remotion"),
    "remotion is declared",
  );
  for (const { field, name, version } of declared)
    assert.match(version, /^\d+\.\d+\.\d+$/, `${field}.${name} is an exact version, not a range`);
  const versions = new Set(declared.map(({ version }) => version));
  assert.equal(versions.size, 1, `one Remotion version: ${declared.map((d) => `${d.name}@${d.version}`).join(", ")}`);
});

test("installed Remotion packages match the declared version", () => {
  const require = createRequire(path.resolve("package.json"));
  const mismatched = declared
    .map(({ name, version }) => ({
      name,
      version,
      installed: (JSON.parse(readFileSync(require.resolve(`${name}/package.json`), "utf8")) as { version: string })
        .version,
    }))
    .filter(({ version, installed }) => version !== installed);
  assert.deepEqual(mismatched, []);
});
