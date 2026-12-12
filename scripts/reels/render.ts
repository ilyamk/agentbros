import path from "node:path";
import { mkdirSync, writeFileSync, unlinkSync, readdirSync } from "node:fs";
import { bundle } from "@remotion/bundler";
import { openBrowser, selectComposition, renderFrames } from "@remotion/renderer";
import { loadLibrary } from "../../src/lib/library/load";
import { frames } from "./direction";
import { contacts } from "./cards";
import { programme } from "./programme";

async function render() {
  const root = path.resolve("out/qa/reels");
  contacts(path.join(root, "public"));
  const all = programme((await loadLibrary()).items);
  const sheet = process.argv.includes("--sheet");
  const only = process.argv
    .find((a) => a.startsWith("--only="))
    ?.slice(7)
    .split(",");
  const shots = all.filter((s) => !only || only.includes(s.id));
  if (!shots.length) throw Error("No matching shots");
  console.log(shots.length, "shots");
  const folder = path.join(root, sheet ? "posters" : "frames");
  for (const s of shots) {
    const dir = path.join(folder, s.id);
    mkdirSync(dir, { recursive: true });
    for (const file of readdirSync(dir)) if (/^\d{3}\.jpg$/.test(file)) unlinkSync(path.join(dir, file));
  }
  if (!sheet) writeFileSync(path.join(root, "shots.json"), JSON.stringify(all, null, 2));
  const serveUrl = await bundle({
    entryPoint: path.resolve("scripts/reels/Entry.tsx"),
    publicDir: path.join(root, "public"),
    outDir: path.join(root, "bundle"),
  });
  const browser = await openBrowser("chrome", { logLevel: "error" });
  try {
    const common = { serveUrl, inputProps: { shots, sheet }, puppeteerInstance: browser };
    const composition = await selectComposition({ ...common, id: "Reel" });
    await renderFrames({
      ...common,
      composition,
      frameRange: sheet ? [0, shots.length - 1] : undefined,
      outputDir: null,
      scale: 1 / 3,
      concurrency: 4,
      muted: true,
      imageFormat: "jpeg",
      jpegQuality: 94,
      onStart: () => {},
      onFrameUpdate: () => {},
      onFrameBuffer: (bytes, frame) => {
        const index = sheet ? frame : Math.floor(frame / frames);
        const shot = shots[index]!;
        if (sheet || frame % frames === 0) console.log(index, shot.id);
        writeFileSync(
          path.join(folder, shot.id, String(sheet ? shot.poster : frame % frames).padStart(3, "0") + ".jpg"),
          bytes,
        );
      },
    });
  } finally {
    await browser.close({ silent: true });
  }
}
void render().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
