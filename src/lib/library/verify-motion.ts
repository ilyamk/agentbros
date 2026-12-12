import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { FORMAT_SIZE, previewDuration, type LibraryItem } from "../../motion/library/types";
import { isCurrentLoop, loopKey, loopName, loopRevision, LOOP_DIR } from "./motion-preview";
import { previewFrames } from "./preview-frames";
const exec = promisify(execFile);
const PIXELS = 48 * 32;

/** A flat frame is legitimate during a flash. A flat take cannot demonstrate a mounted block. */
export function pictureEvidence(luma: Uint8Array, frames: number, hero: number) {
  if (luma.length !== frames * PIXELS) throw new Error(`Expected ${frames} frames, received ${luma.length / PIXELS}`);
  let heroContrast = 0,
    maximum = 0,
    flatFrames = 0;
  for (let f = 0; f < frames; f++) {
    let total = 0,
      squares = 0;
    for (const value of luma.subarray(f * PIXELS, (f + 1) * PIXELS)) {
      total += value;
      squares += value * value;
    }
    const sd = Math.sqrt(Math.max(0, squares / PIXELS - (total / PIXELS) ** 2));
    if (sd < 1.5) flatFrames++;
    if (f === hero) heroContrast = sd;
    maximum = Math.max(maximum, sd);
  }
  if (maximum < 1.5) throw new Error("No visible subject in any decoded frame. Check the preview anchor and matte.");
  return { flatFrames, heroContrast: Math.round(heroContrast * 100) / 100 };
}

/** Bounded offline verification. This command never bundles code or changes media. */
export async function verifyMotion(items: LibraryItem[], publicDir: string, gl: string) {
  const revision = loopRevision(publicDir, gl);
  const pending = items.flatMap((item) => item.formats.map((format) => ({ item, format })));
  const checked: { name: string; frames: number; heroContrast: number; flatFrames: number; audio: boolean }[] = [];
  const failed: { name: string; error: string }[] = [];
  async function next() {
    while (pending.length) {
      const { item, format } = pending.shift()!;
      const name = loopName(item.id, format),
        stem = path.join(LOOP_DIR, name);
      try {
        if (!isCurrentLoop(stem, loopKey(item, format), revision(item).revision) || !existsSync(stem + ".jpg"))
          throw new Error("Missing, damaged or stale preview");
        const m = JSON.parse(readFileSync(stem + ".json", "utf8"));
        const size = FORMAT_SIZE[format],
          frames = previewDuration(item),
          samples = previewFrames(item);
        if (
          m.version !== 1 ||
          m.id !== item.id ||
          m.composition !== "Lib-" + name ||
          m.format !== format ||
          m.frames !== frames ||
          m.hero !== samples[1] ||
          m.fps !== 30 ||
          m.width !== size.width / 3 ||
          m.height !== size.height / 3 ||
          JSON.stringify(m.samples) !== JSON.stringify(samples)
        )
          throw new Error("Receipt contradicts the catalogue");
        const { stdout } = await exec(
          "ffmpeg",
          [
            "-v",
            "error",
            "-nostdin",
            "-xerror",
            "-threads",
            "1",
            "-i",
            stem + ".mp4",
            "-filter_threads",
            "1",
            "-map",
            "0:v:0",
            "-vf",
            "scale=48:32:flags=area,format=gray",
            "-fps_mode",
            "passthrough",
            "-f",
            "rawvideo",
            "pipe:1",
            ...(m.audio ? ["-map", "0:a:0", "-f", "null", "-"] : []),
          ],
          { encoding: "buffer", maxBuffer: Math.max(1024 * 1024, (frames + 1) * PIXELS) },
        );
        checked.push({ name, frames, audio: m.audio, ...pictureEvidence(stdout, frames, m.hero) });
      } catch (e) {
        failed.push({ name, error: String(e).slice(-300) });
      }
    }
  }
  await Promise.all([next(), next(), next()]);
  checked.sort((a, b) => a.name.localeCompare(b.name));
  return { checked, failed, frames: checked.reduce((sum, m) => sum + m.frames, 0) };
}
