/**
 * The Media tab's albums (2026-11-20): every media file of the project grouped by how it was made. Read-only and derived
 * from what the project already records, never a second registry:
 *
 * - the asset registry (`pipeline/asset-registry.json`): origin, tool, `generationJobId`, reference ids, hash;
 * - the job store: which registered files went into a job (preparation) and which files a job published (generation);
 * - model preparations (`pipeline/model-preparations/<id>/receipt.json`): the source and the prepared clip;
 * - renders under `out/<id>/` (builds);
 * - files under `footage/` and `assets/` that none of these lists: shown as not registered. Bytes equal to a registered
 *   file make an alias of it (content hash, memoised by path, size and mtime; only files of a registered size are hashed).
 *
 * A job's own result is not repeated here: the Generations album shows `generations.jobs`.
 */
import { resolveConfined } from "../../local-server/paths";
import { readdirSync } from "node:fs";
import path from "node:path";
import { isSafeRelativePath } from "../../../types/console";
import type { Gallery, Generation, MediaAlbum, MediaItem, MediaRef, ProjectView } from "../../../types/console";
import { AssetRegistrySchema, type AssetRecord } from "../../../types/assets";
import type { GenerationJob } from "../../jobs/types";
import { hashFile, locate, mediaKind, readJsonFile, statOf, toIso, type ProjectPaths } from "./files";
import { mediaRef } from "./generations";

const MAX_ITEMS = 2000;
const MAX_WALK = 4000;
/** Unregistered files above this size are listed without a content hash (no alias detection). */
const MAX_HASH_BYTES = 2 * 1024 * 1024 * 1024;
const ALBUM_ORDER: MediaAlbum[] = ["sources", "preparation", "generations", "builds", "unregistered"];
const GENERATED_ORIGINS = new Set(["provider"]);

const record = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;

const iso = (value: unknown): string | undefined => {
  const ms = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isFinite(ms) ? new Date(ms).toISOString() : undefined;
};

/** A human label: the original filename unless it is a temporary or hash name. */
function labelOf(asset: AssetRecord, fallback: string): string {
  const original = asset.provenance.originalFilename;
  if (original && !original.startsWith(".") && !/^[a-f0-9]{40,}(-\d+)?\./.test(original)) return original.slice(0, 160);
  return fallback.slice(0, 160);
}

type Preparations = {
  /** Prepared clip asset id → its source file and preparation id. */
  prepared: Map<string, { parent?: string; preparation: string }>;
  /** Asset ids a preparation names as its source. */
  sources: Set<string>;
};

function readPreparations(paths: ProjectPaths): Preparations {
  const prepared: Preparations["prepared"] = new Map();
  const sources = new Set<string>();
  const base = path.join(paths.projectDir, "pipeline", "model-preparations");
  let names: string[] = [];
  try {
    names = readdirSync(base, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
      .map((entry) => entry.name)
      .slice(0, 500);
  } catch {
    return { prepared, sources };
  }
  for (const name of names) {
    const receipt = record(readJsonFile(path.join(base, name, "receipt.json")));
    const source = record(receipt?.source);
    const preparedSource = record(receipt?.preparedSource);
    if (typeof source?.assetId === "string") sources.add(source.assetId);
    if (typeof preparedSource?.assetId === "string" && preparedSource.assetId !== source?.assetId)
      prepared.set(preparedSource.assetId, {
        preparation: name.slice(0, 80),
        ...(typeof source?.original === "string" ? { parent: source.original } : {}),
      });
  }
  return { prepared, sources };
}

/** Media files under `directory` (relative to the project), skipping hidden entries and `skip` folders. */
function walk(paths: ProjectPaths, relative: string, skip: Set<string>, found: string[], budget: { left: number }) {
  let entries: import("node:fs").Dirent[];
  try {
    entries = readdirSync(resolveConfined(paths.projectDir, relative), { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (budget.left-- <= 0) return;
    if (entry.name.startsWith(".")) continue;
    const child = `${relative}/${entry.name}`;
    if (entry.isDirectory()) {
      if (!skip.has(child)) walk(paths, child, skip, found, budget);
    } else if (entry.isFile() && mediaKind(child) && mediaKind(child) !== "document") found.push(child);
  }
}

function readRegistry(paths: ProjectPaths, advisories: string[]): AssetRecord[] {
  const raw = readJsonFile(path.join(paths.projectDir, "pipeline", "asset-registry.json"));
  if (raw === undefined) return [];
  const parsed = AssetRegistrySchema.safeParse(raw);
  if (!parsed.success) {
    advisories.push("gallery: pipeline/asset-registry.json does not validate; registered files are listed as files.");
    return [];
  }
  return parsed.data.assets;
}

export function readGallery(
  paths: ProjectPaths,
  jobs: readonly GenerationJob[],
  media: ProjectView["media"],
  advisories: string[],
  generations: readonly Generation[] = [],
  full = false,
): Gallery | undefined {
  const registry = readRegistry(paths, advisories);
  const byId = new Map(registry.map((asset) => [asset.id, asset]));
  const preparations = readPreparations(paths);
  const jobPaths = new Set<string>();
  const jobHashes = new Set<string>();
  for (const { output } of generations) {
    if (!output) continue;
    jobPaths.add(output.path);
    if (output.sha256) jobHashes.add(output.sha256);
  }
  // Registered videos a job took as input: material prepared for a generation.
  const jobInputs = new Set<string>();
  for (const job of jobs) {
    for (const id of job.publication?.referenceAssetIds ?? []) if (byId.get(id)?.kind === "video") jobInputs.add(id);
  }
  const footageNames = new Set<string>();
  const footage: string[] = [];
  const budget = { left: full ? 100000 : MAX_WALK };
  walk(paths, "footage", new Set(), footage, budget);
  for (const file of footage) footageNames.add(file.split("/").at(-1)!);

  const items = new Map<string, MediaItem>();
  const refOf = (relative: string, label: string, sha256?: string): MediaRef | undefined => {
    const ref = mediaRef(paths, path.join(paths.projectDir, relative), label);
    return ref ? { ...ref, ...(sha256 ? { sha256 } : {}) } : undefined;
  };
  const parentRef = (asset: AssetRecord, prepared?: { parent?: string }): MediaRef | undefined => {
    if (prepared?.parent) {
      const source = registry.find(
        (candidate) => locate(paths, candidate.files.original)?.path === locate(paths, prepared.parent!)?.path,
      );
      return mediaRef(paths, prepared.parent, source ? labelOf(source, "source") : "source");
    }
    const parent = asset.provenance.referenceAssetIds
      .map((id) => byId.get(id))
      .find((candidate) => candidate && candidate.kind === asset.kind);
    return parent ? mediaRef(paths, parent.files.original, labelOf(parent, parent.kind)) : undefined;
  };

  for (const asset of registry) {
    const generationJobId = asset.provenance.generationJobId;
    const where = locate(paths, asset.files.original);
    if (!where || where.root !== "project" || (!full && jobPaths.has(where.path))) continue;
    const kind = mediaKind(where.path);
    if (!kind || kind === "document") continue;
    const prepared = preparations.prepared.get(asset.id);
    const ref = refOf(
      where.path,
      labelOf(asset, prepared ? `${prepared.preparation} · prepared` : where.path.split("/").at(-1)!),
      asset.hash,
    );
    if (!ref) continue;
    // A stale registry hash must not hide an intact source or link different bytes to a job.
    if (
      (generationJobId || jobHashes.has(asset.hash)) &&
      hashFile(path.join(paths.projectDir, ref.path)) !== asset.hash
    ) {
      advisories.push("gallery: a generation asset no longer matches its registered hash.");
      continue;
    }
    if (!full && jobHashes.has(asset.hash)) continue;
    const tool = asset.provenance.tool;
    const isSource = preparations.sources.has(asset.id) || footageNames.has(asset.provenance.originalFilename ?? "");
    const album: MediaAlbum =
      generationJobId || GENERATED_ORIGINS.has(asset.provenance.origin)
        ? "generations"
        : prepared || tool === "model:prepare"
          ? "preparation"
          : isSource || kind !== "video"
            ? "sources"
            : jobInputs.has(asset.id)
              ? "preparation"
              : "builds";
    const parent = album === "sources" ? undefined : parentRef(asset, prepared);
    items.set(asset.hash, {
      id: asset.id,
      album,
      media: ref,
      registered: true,
      origin: asset.provenance.origin.slice(0, 64),
      ...(tool && tool !== "unknown" ? { tool: tool.slice(0, 64) } : {}),
      ...(iso(asset.createdAt) ? { createdAt: iso(asset.createdAt) } : {}),
      ...(parent && parent.path !== ref.path ? { parent } : {}),
      ...(generationJobId ? { generation: generationJobId.slice(0, 200) } : {}),
      ...(prepared ? { preparation: prepared.preparation } : {}),
    });
  }

  const registeredPaths = new Set([...items.values()].map((i) => i.media.path));
  const knownSizes = new Set(registry.map((asset) => asset.files.bytes));
  for (const job of jobs)
    for (const output of [job.publication?.output])
      if (output) {
        const where = locate(paths, output);
        const size = where?.root === "project" ? statOf(path.join(paths.projectDir, where.path))?.size : undefined;
        if (size !== undefined) knownSizes.add(size);
      }
  // Files no registry entry lists: an alias when the bytes match, else shown as not registered.
  const loose: string[] = [...footage];
  for (const folder of ["source", "incoming", "refs", "music", "voiceover", "assets"])
    walk(paths, folder, new Set(), loose, budget);
  if (budget.left < 0) advisories.push("gallery: file scan limit reached.");
  for (const relative of loose) {
    if (!isSafeRelativePath(relative) || registeredPaths.has(relative) || jobPaths.has(relative)) continue;
    const file = path.join(paths.projectDir, relative);
    const info = statOf(file);
    if (!info?.isFile()) continue;
    // Only a file the size of a registered asset or a job's published file can be one of them; a large recording
    // the registry does not know is listed without reading its bytes.
    const hash = info.size <= MAX_HASH_BYTES && knownSizes.has(info.size) ? hashFile(file) : undefined;
    if (!full && hash && jobHashes.has(hash)) continue;
    const known = hash ? items.get(hash) : undefined;
    if (known) {
      if (/^(source|incoming|footage|refs)\//.test(relative)) known.album = "sources";
      if (known.media.path !== relative) {
        if ((known.aliases?.length ?? 0) < 8) known.aliases = [...(known.aliases ?? []), relative];
        else if (full) advisories.push("gallery: alias limit reached.");
      }
      continue;
    }
    const ref = refOf(relative, relative.split("/").at(-1)!, hash);
    if (!ref) continue;
    items.set(hash ?? `file:${relative}`, {
      id: `file:${relative}`.slice(0, 1100),
      album: /^(source|incoming|footage|refs)\//.test(relative) ? "sources" : "unregistered",
      media: ref,
      registered: false,
      createdAt: toIso(info.mtimeMs),
    });
  }

  // The route's renders.
  for (const render of [media.latestRender, media.animatic, ...(media.renders ?? [])]) {
    if (!render) continue;
    items.set(`out:${render.path}`, {
      id: `out:${render.path}`.slice(0, 1100),
      album: "builds",
      media: render,
      // Renders are the route's own output, recorded by their receipts; never "not registered".
      registered: true,
      ...(render.renderedAt ? { createdAt: render.renderedAt } : {}),
    });
  }

  if (!items.size) return undefined;
  const sorted = [...items.values()].sort(
    (a, b) =>
      ALBUM_ORDER.indexOf(a.album) - ALBUM_ORDER.indexOf(b.album) ||
      (b.createdAt ?? "").localeCompare(a.createdAt ?? "") ||
      a.id.localeCompare(b.id),
  );
  return {
    items: full ? sorted : sorted.slice(0, MAX_ITEMS),
    ...(budget.left < 0 || (!full && sorted.length > MAX_ITEMS) ? { truncated: true } : {}),
  };
}
