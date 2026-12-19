/**
 * Builds the replica host page (main.tsx) into one classic script and an index.html, so the capturer can open it
 * from a file:// URL (module scripts are refused there). Rebuilt only when the host or a replica's source changes.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { REPLICA_REGISTRY } from "./registry";

const HOST = path.dirname(new URL(import.meta.url).pathname);

/** Every source file the bundle depends on that we own: the host and the replica blocks. */
const sources = (root: string) => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const file = path.join(dir, name);
      if (statSync(file).isDirectory()) walk(file);
      else if (/\.(ts|tsx)$/.test(name)) files.push(file);
    }
  };
  walk(HOST);
  for (const entry of Object.values(REPLICA_REGISTRY))
    for (const source of entry.sources) {
      const file = path.join(root, source);
      if (!existsSync(file)) continue;
      if (statSync(file).isDirectory()) walk(file);
      else files.push(file);
    }
  return [...new Set(files)].sort();
};

/** Returns the path of index.html, building it first when it is missing or stale. */
export const buildReplicaHost = async (root: string, log: (line: string) => void = () => {}): Promise<string> => {
  const hash = createHash("sha256");
  for (const file of sources(root)) hash.update(file).update(readFileSync(file));
  const key = hash.digest("hex").slice(0, 16);
  const out = path.join(root, "out/replica-host", key);
  const html = path.join(out, "index.html");
  if (existsSync(html)) return html;
  log("Building the replica host page");
  mkdirSync(out, { recursive: true });
  const { build } = await import("vite");
  await build({
    configFile: false,
    logLevel: "warn",
    root,
    // The page needs no public/ files: never copy them (gigabytes of project media).
    publicDir: false,
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
    build: {
      outDir: out,
      emptyOutDir: false,
      minify: true,
      lib: {
        entry: path.join(HOST, "main.tsx"),
        formats: ["iife"],
        name: "ReplicaHost",
        fileName: () => "host.js",
      },
    },
  });
  writeFileSync(
    html,
    '<!doctype html><html><head><meta charset="utf-8"><title>Replica</title></head><body><script src="host.js"></script></body></html>\n',
  );
  return html;
};
