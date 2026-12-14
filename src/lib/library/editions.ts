import { withComposition } from "../vision/composition";
import { selectComposition, renderFrames } from "@remotion/renderer";
import { audioArgs, LOOP_DIR } from "./motion-preview";
import { sha256File } from "../shared-assets";
import { emitProgress, CliErrorObject } from "../cli";
import type { LibraryItem } from "../../motion/library/types";
import study from "../../motion/library/three/surface-to-object.json";
import { mkdirSync, writeFileSync, existsSync, mkdtempSync, rmSync, renameSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";

type Edition = [name: string, version: string, props: Record<string, unknown>, scale?: number];
export const editions: Edition[] = [
  ["one-red-dot-L", "master", {}, 1],
  ["one-sentence-V", "master", {}, 1],
  ["surface-to-object-L", "master", {}, 1],
  ["one-red-dot-L", "straight", { edit: "straight" }],
  ["one-red-dot-L", "match", { edit: "match" }],
  ["one-red-dot-L", "en", { language: "en" }],
  ["one-red-dot-V", "straight", { edit: "straight" }],
  ["one-red-dot-V", "match", { edit: "match" }],
  ["one-sentence-V", "captions", { edit: "captions" }],
  ["one-sentence-V", "energetic", { edit: "energetic" }],
  ["one-sentence-V", "en", { language: "en" }],
  ["surface-to-object-L", "blender", { plate: { src: "shared/3d/plates/aperture.mp4", frameCount: study.cut } }],
  ["surface-to-object-L", "focus", { focus: false }],
  ["surface-to-object-L", "neutral", { finish: false }],
  ...["L", "V", "S"].map(
    (f) =>
      [
        "film-finish-" + f,
        "neutral",
        { preset: "none", grain: 0, vignette: 0, aberration: 0, lightLeak: 0, drift: 0, bloom: 0 },
      ] as Edition,
  ),
];

export function checkBrowserLog(text: string) {
  return /shader is not compiled|VALIDATE_STATUS false|shader error|context lost|GL_INVALID_OPERATION/i.test(text);
}

export async function renderEditions(items: LibraryItem[], publicDir: string, gl: string) {
  const click = path.join(publicDir, "shared/sfx/synth/click.wav");
  const inputs = [
    click,
    path.join(publicDir, "shared/sfx/synth/pack.json"),
    path.join(publicDir, "shared/3d/plates/aperture.mp4"),
    path.join(LOOP_DIR, "surface-to-object-L.mp4"),
  ];
  const missing = inputs.filter((p) => !existsSync(p));
  if (missing.length)
    throw new CliErrorObject({
      code: "ASSET_MISSING",
      message: "The comparison set requires the aperture plate, synth pack and local previews.",
      details: { missing },
    });
  const dir = "out/library/editions";
  mkdirSync(dir, { recursive: true });
  const stage = mkdtempSync(path.join(dir, ".takes-"));
  const jobs = [...editions];
  try {
    await withComposition(
      { entry: "src/motion/library/index.tsx", composition: "Lib-one-red-dot-L", publicDir, gl },
      async ({ serveUrl, browser, chromiumOptions }) => {
        async function work() {
          while (jobs.length) {
            const [name, version, props, scale = 1 / 3] = jobs.shift()!;
            const item = items.find((i) => i.id === name.slice(0, -2));
            if (!item) throw new Error("Unknown edition " + name);
            const target = path.join(stage, name + "-" + version);
            const source = { ...item, defaultProps: item.schema.parse({ ...item.defaultProps, ...props }) };
            const session = {
              serveUrl,
              puppeteerInstance: browser,
              chromiumOptions,
              logLevel: "error" as const,
              inputProps: source.defaultProps,
            };
            const tmp = mkdtempSync(path.join(stage, ".frames-"));
            const start = performance.now();
            try {
              const composition = await selectComposition({ ...session, id: "Lib-" + name });
              if (composition.fps !== 30) throw new Error("Expected 30 fps for " + name);
              let graphicsError: string | undefined;
              const times: number[] = [];
              let last = start;
              await renderFrames({
                ...session,
                composition,
                outputDir: null,
                scale,
                concurrency: 2,
                muted: true,
                imageFormat: "jpeg",
                jpegQuality: scale === 1 ? 98 : 93,
                timeoutInMilliseconds: 50000,
                onBrowserLog: (log) => {
                  if (checkBrowserLog(log.text)) graphicsError = log.text.slice(0, 500);
                },
                onStart: () => {},
                onFrameUpdate: () => {},
                onFrameBuffer: (bytes, f) => {
                  const t = performance.now();
                  times.push(t - last);
                  last = t;
                  writeFileSync(path.join(tmp, f + ".jpg"), bytes);
                },
              });
              if (graphicsError) throw new Error(name + " " + graphicsError);
              if (times.length !== composition.durationInFrames) throw new Error("Incomplete frames for " + name);
              const movie = target + ".mp4";
              const sound = audioArgs(source, publicDir, times.length);
              execFileSync("ffmpeg", [
                "-nostdin",
                "-v",
                "error",
                "-framerate",
                "30",
                "-i",
                path.join(tmp, "%d.jpg"),
                ...sound,
                "-c:v",
                "libx264",
                "-threads",
                "4",
                "-preset",
                "fast",
                "-crf",
                scale === 1 ? "14" : "17",
                "-pix_fmt",
                "yuv420p",
                "-movflags",
                "+faststart",
                movie,
              ]);
              const duration = performance.now() - start,
                first = times.shift();
              times.sort((a, b) => a - b);
              const report = {
                version,
                name,
                scale,
                source: source.defaultProps,
                firstMs: first,
                medianDeliveryMs: times[Math.floor(times.length / 2)],
                slowestDeliveryMs: times.at(-1),
                elapsedMs: duration,
                processPeakRSS: process.resourceUsage().maxRSS,
                audio: sound.length > 0,
                sha256: sha256File(movie),
              };
              writeFileSync(target + ".json", JSON.stringify(report));
              emitProgress("Rendered " + name + " " + version);
            } finally {
              rmSync(tmp, { recursive: true, force: true });
            }
          }
        }
        const settled = await Promise.allSettled([work(), work()]);
        for (const result of settled) if (result.status === "rejected") throw result.reason;
      },
    );
    const name = "surface-to-object-L";
    for (const version of ["quiet", "dry"]) {
      const target = path.join(stage, name + "-" + version);
      const sound =
        version === "quiet"
          ? ["-an"]
          : [
              "-i",
              click,
              "-map",
              "0:v",
              "-map",
              "1:a",
              "-af",
              `aresample=48000,volume=0.25,adelay=${study.cut * 1600}S:all=1,apad=whole_dur=${study.frames / 30},atrim=duration=${study.frames / 30}`,
              "-c:a",
              "aac",
              "-b:a",
              "96k",
            ];
      execFileSync("ffmpeg", [
        "-nostdin",
        "-v",
        "error",
        "-i",
        path.join(LOOP_DIR, name + ".mp4"),
        ...sound,
        "-c:v",
        "copy",
        "-movflags",
        "+faststart",
        target + ".mp4",
      ]);
      writeFileSync(
        target + ".json",
        JSON.stringify({ name, version, audio: version === "dry", sha256: sha256File(target + ".mp4") }),
      );
    }
    return readdirSync(stage).map((file) => {
      const output = path.join(dir, file);
      renameSync(path.join(stage, file), output);
      return output;
    });
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}
