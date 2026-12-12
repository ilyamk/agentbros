import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { getCompositions, renderFrames } from "@remotion/renderer";
import { planCueSounds, type PackSound } from "../audio/cue-sounds";
import { VERSION } from "remotion";
import { librarySourceHash } from "./catalogue";
import { previewFrames } from "./preview-frames";
import { loadAssets, sha256File } from "../shared-assets";
import { needsForLibraryItems } from "../shared-assets/needs";
import { emitProgress } from "../cli";
import { withComposition } from "../vision/composition";
import { compositionId, sourceFile } from "./paths";
import type { LibraryItem, LibraryFormat } from "../../motion/library/types";

export const LOOP_DIR = "out/library/motion";

export function audioArgs(item: LibraryItem, publicDir: string, count = item.durationInFrames) {
  const packPath = path.join(publicDir, "shared/sfx/synth/pack.json");
  if (!existsSync(packPath)) return [];
  const pack: PackSound[] = JSON.parse(readFileSync(packPath, "utf8")).entries;
  const cues = item.cues?.(item.defaultProps) ?? [];
  const { events } = planCueSounds([{ blockId: item.id, startFrame: item.previewLead ?? 0, cues }], {
    fps: 30,
    durationInFrames: count,
    pack: pack.filter((e) => existsSync(path.join(publicDir, "shared/sfx/synth", e.file))),
    trim: { hero: 0.75, support: 0.6 },
  });
  if (!events.length) return [];
  const mix = events
    .map((e, i) => {
      const length = e.durationInFrames / 30;
      const tone = e.foley;
      const pan = tone?.position === "left" ? -0.32 : tone?.position === "right" ? 0.32 : 0;
      const filter = tone
        ? {
            paper: "highpass=f=1200,lowpass=f=6800",
            switch: "highpass=f=390",
            glass: "highpass=f=680",
            "brushed-metal": "equalizer=f=1350:t=q:w=1:g=3",
          }[tone.material] + ","
        : "";
      const attack = tone?.speed === "slow" ? 0.012 : tone?.speed === "quick" ? 0.001 : 0;
      const fade = Math.min(0.024, length / 3);
      return `[${i + 1}:a]aresample=48000,aformat=channel_layouts=mono,atrim=duration=${length},${filter}${attack ? `afade=t=in:d=${attack},` : ""}afade=t=out:st=${length - fade}:d=${fade},volume=${e.gain},pan=stereo|c0=${Math.sqrt((1 - pan) / 2)}*c0|c1=${Math.sqrt((1 + pan) / 2)}*c0,adelay=${e.startFrame * 1600}S:all=1[a${i}]`;
    })
    .join(";");
  const channels = events.map((_, i) => `[a${i}]`).join("");
  const bus = `amix=inputs=${events.length}:normalize=0,alimiter=limit=0.92:latency=1,apad=whole_dur=${count / 30},atrim=duration=${count / 30}[sound]`;
  return [
    ...events.flatMap((e) => ["-i", path.join(publicDir, e.file)]),
    "-filter_complex",
    `${mix};${channels}${bus}`,
    "-map",
    "0:v",
    "-map",
    "[sound]",
    "-c:a",
    "aac",
    "-b:a",
    "96k",
  ];
}

export const loopName = (id: string, format: LibraryFormat) => compositionId(id, format).slice(4);
export const loopKey = (item: LibraryItem, format: LibraryFormat) => {
  const hash = createHash("sha256").update(
    JSON.stringify([item.id, format, item.defaultProps, item.cues?.(item.defaultProps), item.durationInFrames, 1]),
  );
  const file = sourceFile(item.importPath);
  if (file) hash.update(readFileSync(file));
  return hash.digest("hex");
};

export function loopRevision(publicDir: string, gl: string) {
  const assets = loadAssets(process.cwd(), ["synth", "hdri", "3d", "plates"]);
  const hashes = new Map<string, string>();
  const source = librarySourceHash();
  const fonts = sha256File("pnpm-lock.yaml");
  const pipeline = librarySourceHash([
    "src/lib/library/motion-preview.ts",
    "src/lib/library/preview-frames.ts",
    "src/lib/audio/cue-sounds.ts",
    "src/lib/audio/sfx-synth.ts",
    "src/motion/fonts-flex.ts",
    "src/lib/fonts.ts",
  ]);
  const instrument = sha256File("src/motion/library/three/surface-to-object.json");
  return (item: LibraryItem) => {
    const needs = needsForLibraryItems([item.id]);
    const files = assets
      .filter((e) => needs.includes(e.id) || e.id.startsWith("synth:"))
      .map((e) => {
        const file = path.join(publicDir, e.target.replace(/^public\//, ""));
        if (!hashes.has(file)) hashes.set(file, existsSync(file) ? sha256File(file) : "missing");
        return [e.id, hashes.get(file)];
      });
    const samples = previewFrames(item);
    const renderer = {
      version: VERSION,
      gl,
      fonts,
      pipeline,
      ...(item.id === "surface-to-object" ? { instrument } : {}),
    };
    const defaults = item.previewProps
      ? item.formats.map((format) => [format, { ...item.defaultProps, ...item.previewProps?.(format) }])
      : item.defaultProps;
    const inputs = createHash("sha256").update(JSON.stringify(defaults)).digest("hex");
    const revision = createHash("sha256")
      .update(JSON.stringify([renderer, source, files, inputs, samples]))
      .digest("hex");
    return {
      revision,
      source,
      renderer,
      inputs,
      assets: Object.fromEntries(files),
      samples,
      hero: samples[1],
      role:
        item.shotTechnique?.experiment || item.id.startsWith("continuity-study-")
          ? "experiment"
          : item.overlay?.pairsWith
            ? "companion"
            : item.category === "scenes"
              ? "composition"
              : "sample",
      rights: needs.length ? "manifest attribution required" : "library defaults",
    };
  };
}

export function isCurrentLoop(stem: string, key: string, revision: string) {
  try {
    const data = JSON.parse(readFileSync(stem + ".json", "utf8"));
    return (
      !existsSync(stem + ".failed.json") &&
      data.key === key &&
      data.revision === revision &&
      sha256File(stem + ".mp4") === data.sha256
    );
  } catch {
    return false;
  }
}

export function recordLoopFailure(item: LibraryItem, error: string) {
  mkdirSync(LOOP_DIR, { recursive: true });
  for (const format of item.formats) {
    const id = compositionId(item.id, format);
    writeFileSync(path.join(LOOP_DIR, id.slice(4) + ".failed.json"), JSON.stringify({ id, error, stale: true }));
  }
}

export async function renderLoops(items: LibraryItem[], publicDir: string, gl: string, refresh = false) {
  const failed: { id: string; error: string }[] = [];
  const outputs: string[] = [];
  const revisionFor = loopRevision(publicDir, gl);
  const jobs = items.flatMap((item) =>
    item.formats.map((format) => ({ item, format, key: loopKey(item, format), id: compositionId(item.id, format) })),
  );
  const pending = jobs.filter(({ id, key, item }) => {
    const stem = path.join(LOOP_DIR, id.slice(4));
    return refresh || !isCurrentLoop(stem, key, revisionFor(item).revision);
  });
  if (!pending.length) return { failed, outputs };
  mkdirSync(LOOP_DIR, { recursive: true });
  await withComposition(
    { entry: "src/motion/library/index.tsx", composition: pending[0]!.id, publicDir, gl },
    async ({ serveUrl, browser, chromiumOptions }) => {
      const session = {
        serveUrl,
        puppeteerInstance: browser,
        chromiumOptions,
        logLevel: "error" as const,
        inputProps: {},
      };
      const configs = await getCompositions(serveUrl, {
        puppeteerInstance: browser,
        chromiumOptions,
        inputProps: {},
        logLevel: "error",
      });
      let completed = 0;
      async function work() {
        while (pending.length) {
          const { id, item, format, key } = pending.shift()!;
          const temp = mkdtempSync(path.join(LOOP_DIR, ".frames-"));
          try {
            const composition = configs.find((c) => c.id === id);
            if (!composition) throw new Error("Unknown composition " + id);
            const started = performance.now();
            const count = composition.durationInFrames;
            let n = 0;
            await renderFrames({
              ...session,
              composition,
              outputDir: null,
              scale: 1 / 3,
              concurrency: 2,
              muted: true,
              imageFormat: "jpeg",
              jpegQuality: 92,
              timeoutInMilliseconds: 35000,
              onFrameBuffer: (bytes, frame) => {
                writeFileSync(path.join(temp, String(frame) + ".jpg"), bytes);
                n++;
              },
              onStart: () => {},
              onFrameUpdate: () => {},
            });
            if (n !== count) throw new Error("Expected " + count + " frames, received " + n);
            const sound = audioArgs(item, publicDir, count);
            const movie = path.join(temp, "loop.mp4");
            execFileSync(
              "ffmpeg",
              [
                "-v",
                "error",
                "-nostdin",
                "-framerate",
                "30",
                "-i",
                path.join(temp, "%d.jpg"),
                ...sound,
                "-threads",
                "3",
                "-c:v",
                "libx264",
                "-preset",
                "veryfast",
                "-crf",
                "17",
                "-pix_fmt",
                "yuv420p",
                "-movflags",
                "+faststart",
                movie,
              ],
              { stdio: "pipe" },
            );
            const base = path.join(LOOP_DIR, loopName(item.id, format));
            writeFileSync(
              path.join(temp, "manifest.json"),
              JSON.stringify({
                version: 1,
                ...revisionFor(item),
                id: item.id,
                composition: id,
                format,
                key,
                fps: 30,
                frames: count,
                width: composition.width / 3,
                height: composition.height / 3,
                audio: sound.length > 0,
                sha256: createHash("sha256").update(readFileSync(movie)).digest("hex"),
              }),
            );
            const poster = path.join(temp, "poster.jpg");
            const hero = previewFrames(item, count)[1]!;
            execFileSync("ffmpeg", [
              "-v",
              "error",
              "-nostdin",
              "-i",
              path.join(temp, hero + ".jpg"),
              "-frames:v",
              "1",
              "-q:v",
              "2",
              "-update",
              "1",
              poster,
            ]);
            writeFileSync(base + ".failed.json", JSON.stringify({ id, error: "Publication interrupted", stale: true }));
            renameSync(movie, base + ".mp4");
            renameSync(poster, base + ".jpg");
            renameSync(path.join(temp, "manifest.json"), base + ".json");
            rmSync(base + ".failed.json", { force: true });
            outputs.push(base + ".mp4", base + ".jpg", base + ".json");
            emitProgress(++completed + " " + id + " " + Math.round(performance.now() - started) + " ms");
          } catch (e) {
            const error = String(e).slice(-450);
            writeFileSync(
              path.join(LOOP_DIR, id.slice(4) + ".failed.json"),
              JSON.stringify({ id, error, stale: true }),
            );
            failed.push({ id, error });
            emitProgress("Failed " + id + " " + error);
          } finally {
            rmSync(temp, { force: true, recursive: true });
          }
        }
      }
      await Promise.all([work(), work(), work()]);
    },
  );
  return { failed, outputs };
}
