import { execFileSync } from "node:child_process";
import { bundle } from "@remotion/bundler";
import { openBrowser, selectComposition, renderFrames } from "@remotion/renderer";
import fs from "node:fs";
import path from "node:path";
import { loadLibrary } from "../../src/lib/library/load";
import { previewDuration, FORMAT_SIZE } from "../../src/motion/library/types";
const root = path.resolve("out/qa");
async function main() {
  const { items } = await loadLibrary();
  const args = process.argv.slice(2);
  if (args.some((a) => !items.some((i) => i.id === a || i.category === a))) throw Error("Unknown item or category");
  const failures: string[] = [];
  const evidence: Record<string, number> = {};
  const selected = items
    .map((i) => {
      const format = i.formats.includes("vertical") ? "vertical" : i.formats[0]!;
      return { id: i.id, category: i.category, format, ...FORMAT_SIZE[format], count: previewDuration(i) };
    })
    .sort((a, b) => rank(a) - rank(b));
  function rank(i: { id: string; category: string }) {
    return i.id.startsWith("live-")
      ? 0
      : i.id.startsWith("reel-")
        ? 1
        : i.category === "captions"
          ? 2
          : i.category === "three"
            ? 10
            : 4;
  }
  fs.writeFileSync(root + "/jobs.json", JSON.stringify(selected));
  const serveUrl = await bundle({
    entryPoint: path.resolve("scripts/reels/StockReview.tsx"),
    outDir: root + "/bundle",
    publicDir: root + "/public",
  });
  const chromiumOptions = { gl: "angle" as const };
  const browser = await openBrowser("chrome", { chromiumOptions, logLevel: "error" });
  const inputProps = { id: "live-glass-type", format: "vertical" };
  try {
    const options = { serveUrl, puppeteerInstance: browser, chromiumOptions, timeoutInMilliseconds: 38000 };
    const base = await selectComposition({ ...options, id: "Review", inputProps });
    for (const [i, job] of selected.entries()) {
      const { id, format, count, width, height } = job;
      if (args.length && !args.some((x) => x === id || x === job.category)) continue;
      const folder = root + "/frames/" + id;
      const frames = Array.from({ length: Math.ceil(count / 2) }, (_, n) => n * 2);
      const file = (f: number) => folder + "/" + String(f).padStart(4, "0") + ".jpg";

      fs.mkdirSync(folder, { recursive: true });
      const start = Date.now();
      const props = { id, format };
      try {
        await renderFrames({
          ...options,
          inputProps: props,
          composition: { ...base, width, height, durationInFrames: count, props },
          everyNthFrame: 2,
          concurrency: 4,
          scale: 1 / 3,
          imageFormat: "jpeg",
          jpegQuality: 95,
          outputDir: null,
          onStart: () => {},
          onFrameUpdate: () => {},
          onFrameBuffer: (b, f) => fs.writeFileSync(file(f), b),
        });
        if (frames.some((f) => !fs.existsSync(file(f)))) throw Error("missing frames");

        if (id.startsWith("live-") || id.startsWith("reel-") || id === "caption-speech-ribbon") {
          // Keep the effect frame fixed. Move only the source and its matte by 14 time samples.
          const sample = 32;
          const probeProps = { ...props, probe: 14 };
          let other = Buffer.alloc(0);
          await renderFrames({
            ...options,
            inputProps: probeProps,
            composition: { ...base, width, height, durationInFrames: count, props: probeProps },
            frameRange: [sample, sample],
            concurrency: 1,
            scale: 1 / 3,
            imageFormat: "jpeg",
            jpegQuality: 95,
            outputDir: null,
            onStart: () => {},
            onFrameUpdate: () => {},
            onFrameBuffer: (b) => {
              other = Buffer.from(b);
            },
          });
          const luma = (input: Buffer) =>
            execFileSync(
              "ffmpeg",
              ["-v", "error", "-i", "pipe:0", "-vf", "scale=180:320", "-f", "rawvideo", "-pix_fmt", "gray", "pipe:1"],
              { input },
            );
          const left = luma(fs.readFileSync(file(sample))),
            right = luma(other);
          const share = left.reduce((sum, x, n) => sum + Number(Math.abs(x - right[n]!) > 9), 0) / left.length;
          evidence[id] = Number(share.toFixed(5));
          if (share < 0.001) throw Error("No visible response to a different source frame");
        }
        console.log(i, id, count, Date.now() - start);
      } catch (e) {
        failures.push(id);
        console.error("FAIL", id, String(e).slice(0, 340));
        fs.appendFileSync(root + "/errors.log", id + " " + String(e) + "\n");
      }
    }
  } finally {
    await browser.close({ silent: true });
  }
  if (Object.keys(evidence).length)
    fs.writeFileSync(root + "/source-check.json", JSON.stringify(evidence, null, 2) + "\n");
  if (failures.length) throw Error("Incomplete review: " + failures.join(", "));
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
