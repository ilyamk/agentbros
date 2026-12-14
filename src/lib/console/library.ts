/**
 * The motion library on the console (RFC 0004 WP15, US21): `docs/library/catalogue.json` (written by
 * `pnpm library:catalogue`) trimmed to what a person browses — id, category, title, description, tags, formats,
 * length, import path, usage and the `inspiredBy` credits — without props schemas, default props or exports. Read-only.
 * Preview stills are served only through a catalogue entry's own `preview.image`, confined to the previews folder:
 * the client names a block id, never a path.
 */
import { closeSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import {
  FORMATS,
  LibraryMotionPreviewSchema,
  LibraryResponseSchema,
  type LibraryItem,
  type LibraryMotionPreview,
  type LibraryResponse,
} from "../../types/console";
import { compositionId, FORMAT_SUFFIX } from "../library/paths";
import { assertRealDirectory, openRegularFile } from "../local-server/paths";

export const LIBRARY_CATALOGUE = "docs/library/catalogue.json";
export const LIBRARY_PREVIEWS = "docs/library/previews";
export const LIBRARY_MOTION = "out/library/motion";
export const LIBRARY_BLOCK_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
/** The catalogue is about 0.8 MB; a file far beyond that is refused rather than parsed. */
const CATALOGUE_MAX_BYTES = 32 * 1024 * 1024;
const PREVIEW = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}\.(jpe?g|png|webp)$/;

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => !!value && typeof value === "object" && !Array.isArray(value);
const bounded = (value: unknown, max: number): string | undefined =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, max) : undefined;
const list = (value: unknown, count: number, max: number): string[] =>
  Array.isArray(value)
    ? value
        .map((item) => bounded(item, max))
        .filter((item): item is string => !!item)
        .slice(0, count)
    : [];
const FORMAT_SET = new Set<string>(FORMATS);
const isFile = (file: string) => {
  try {
    return statSync(file).isFile();
  } catch {
    return false;
  }
};

export interface LibraryCatalogue {
  response: LibraryResponse;
  /** Block id → absolute preview file (inside the previews folder), when the catalogue names one. */
  previews: Map<string, string>;
  motion: Map<string, Map<LibraryMotionPreview["format"], { clip: string; poster?: string }>>;
}

function motionDirectory(rootDir: string): { directory: string; files: Set<string> } | undefined {
  try {
    const directory = assertRealDirectory(path.join(rootDir, LIBRARY_MOTION), "Library motion folder");
    const files = readdirSync(directory, { withFileTypes: true }).filter((file) => file.isFile());
    return { directory, files: new Set(files.map((file) => file.name)) };
  } catch {
    return undefined;
  }
}

function motionVariant(
  id: string,
  format: LibraryMotionPreview["format"],
  source: NonNullable<ReturnType<typeof motionDirectory>>,
  sourceHash: unknown,
): { info: LibraryMotionPreview; clip: string; poster?: string } | undefined {
  const stem = `${id}-${FORMAT_SUFFIX[format]}`;
  const clip = `${stem}.mp4`;
  const poster = `${stem}.jpg`;
  const manifest = `${stem}.json`;
  if (!source.files.has(clip) || !source.files.has(manifest)) return undefined;
  try {
    const file = openRegularFile(path.join(source.directory, manifest));
    try {
      if (file.size > 16_384) return undefined;
      const data: unknown = JSON.parse(readFileSync(file.fd, "utf8"));
      if (
        !isObject(data) ||
        data.version !== 1 ||
        data.id !== id ||
        data.format !== format ||
        data.composition !== compositionId(id, format)
      )
        return undefined;
      const info = LibraryMotionPreviewSchema.safeParse({
        format,
        width: data.width,
        height: data.height,
        fps: data.fps,
        frames: data.frames,
        audio: data.audio,
        poster: source.files.has(poster),
        ...(source.files.has(`${stem}.failed.json`) || (typeof sourceHash === "string" && data.source !== sourceHash)
          ? { stale: true }
          : {}),
        hero: data.hero,
        samples: data.samples,
      });
      if (
        !info.success ||
        (info.data.hero !== undefined && info.data.hero >= info.data.frames) ||
        info.data.samples?.some((frame) => frame >= info.data.frames)
      )
        return undefined;
      return {
        info: info.data,
        clip: path.join(source.directory, clip),
        ...(info.data.poster ? { poster: path.join(source.directory, poster) } : {}),
      };
    } finally {
      closeSync(file.fd);
    }
  } catch {
    return undefined;
  }
}

/** The previews folder's file for a catalogue `preview.image`, or undefined when it points anywhere else. */
export function previewFile(rootDir: string, image: unknown): string | undefined {
  if (typeof image !== "string") return undefined;
  const prefix = `${LIBRARY_PREVIEWS}/`;
  if (!image.startsWith(prefix)) return undefined;
  const name = image.slice(prefix.length);
  if (!PREVIEW.test(name)) return undefined;
  return path.join(rootDir, LIBRARY_PREVIEWS, name);
}

/** Parses a catalogue object into the trimmed response (pure; tests feed it objects). */
export function trimCatalogue(rootDir: string, catalogue: unknown): LibraryCatalogue {
  const source = isObject(catalogue) ? catalogue : {};
  const previews = new Map<string, string>();
  const motion = new Map<string, Map<LibraryMotionPreview["format"], { clip: string; poster?: string }>>();
  const motionSource = motionDirectory(rootDir);
  const items: LibraryItem[] = [];
  const seen = new Set<string>();
  for (const raw of Array.isArray(source.items) ? source.items : []) {
    if (!isObject(raw)) continue;
    const id = bounded(raw.id, 128);
    const category = bounded(raw.category, 64);
    const title = bounded(raw.title, 200);
    const importPath = bounded(raw.importPath, 512);
    if (!id || !category || !title || !importPath || seen.has(id)) continue;
    seen.add(id);
    const named = previewFile(rootDir, isObject(raw.preview) ? raw.preview.image : undefined);
    // A still the catalogue names but the checkout lacks (not rendered yet) is no preview.
    const preview = named && isFile(named) ? named : undefined;
    if (preview) previews.set(id, preview);
    const duration = raw.durationInFrames;
    const usage = bounded(typeof raw.usage === "string" ? raw.usage : undefined, 4000);
    const formats = [
      ...new Set(list(raw.formats, 3, 16).filter((format) => FORMAT_SET.has(format))),
    ] as LibraryItem["formats"];
    const variants: LibraryMotionPreview[] = [];
    if (motionSource && LIBRARY_BLOCK_ID.test(id)) {
      const media = new Map<LibraryMotionPreview["format"], { clip: string; poster?: string }>();
      for (const format of formats) {
        const variant = motionVariant(id, format, motionSource, source.sourceHash);
        if (!variant) continue;
        variants.push(variant.info);
        media.set(format, { clip: variant.clip, poster: variant.poster });
      }
      if (variants.length) motion.set(id, media);
    }
    items.push({
      id,
      category,
      title,
      description: bounded(raw.description, 4000) ?? "",
      tags: list(raw.tags, 64, 128),
      formats,
      ...(typeof duration === "number" && Number.isInteger(duration) && duration >= 0
        ? { durationInFrames: duration }
        : {}),
      importPath,
      inspiredBy: list(raw.inspiredBy, 32, 1000),
      ...(usage ? { usage } : {}),
      preview: !!preview,
      ...(variants.length ? { motion: variants } : {}),
    });
    if (items.length >= 2000) break;
  }
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
  const version =
    typeof source.version === "number" && Number.isInteger(source.version) && source.version >= 0 ? source.version : 0;
  const response = LibraryResponseSchema.parse({
    v: 1,
    version,
    items,
    categories: [...counts].slice(0, 64).map(([id, count]) => ({ id, count })),
  });
  return { response, previews, motion };
}

/** Reads the catalogue of `rootDir`, memoised by size and mtime; undefined when there is none or it is unreadable. */
export class LibraryReader {
  private cached: { key: string; value: LibraryCatalogue } | undefined;
  constructor(private readonly rootDir: string) {}

  read(): LibraryCatalogue | undefined {
    const file = path.join(this.rootDir, LIBRARY_CATALOGUE);
    let info;
    try {
      info = statSync(file);
    } catch {
      return undefined;
    }
    if (!info.isFile() || info.size > CATALOGUE_MAX_BYTES) return undefined;
    let motionStamp = 0;
    try {
      motionStamp = statSync(path.join(this.rootDir, LIBRARY_MOTION)).mtimeMs;
    } catch {
      // Motion files are optional in a checkout that has never generated previews.
    }
    const key = `${info.size}:${info.mtimeMs}:${motionStamp}`;
    if (this.cached?.key === key) return this.cached.value;
    try {
      const value = trimCatalogue(this.rootDir, JSON.parse(readFileSync(file, "utf8")) as unknown);
      this.cached = { key, value };
      return value;
    } catch {
      return undefined;
    }
  }
}
