import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadLibrary } from "../../src/lib/library/load";
import { FORMAT_SIZE, previewDuration } from "../../src/motion/library/types";

const root = path.resolve("out/qa");
const output = path.join(root, "gallery");
const base = path.join(root, "frames");
const cuts = new Set(["caption-over-flash-montage", "library-reel"]);
const codec = [
  "-c:v",
  "libx264",
  "-pix_fmt",
  "yuv420p",
  "-preset",
  "fast",
  "-threads",
  "3",
  "-crf",
  "17",
  "-movflags",
  "+faststart",
];

async function encode() {
  const { items } = await loadLibrary();
  const index = [];
  mkdirSync(path.join(output, "clips"), { recursive: true });
  for (const item of items) {
    const { id, category, title } = item;
    const format = item.formats.includes("vertical") ? "vertical" : item.formats[0]!;
    const { width, height } = FORMAT_SIZE[format];
    const count = Math.ceil(previewDuration(item) / 2);
    const folder = path.join(base, id);
    const file = path.join(output, "clips", id + ".mp4");
    const direct =
      !cuts.has(id) &&
      (id.startsWith("live-") ||
        id.startsWith("reel-") ||
        category === "captions" ||
        category === "backgrounds" ||
        id.startsWith("behind-"));
    const hasFrames = existsSync(folder) && readdirSync(folder).filter((n) => /^\d{4}\.jpg$/.test(n)).length === count;
    if (!hasFrames) continue;
    const previous = existsSync(file) ? statSync(file).mtimeMs : 0;
    const sources = Array.from({ length: count }, (_, i) => path.join(folder, String(i * 2).padStart(4, "0") + ".jpg"));
    if (!direct) sources.push(path.join(root, "src/take.mp4"), path.join(root, "src/reverse.mp4"));
    if (sources.some((source) => statSync(source).mtimeMs > previous)) {
      // Full-screen designs are cutaways. Keep a real approach and return around their entire timeline.
      const head =
        "fps=15,scale=" +
        width / 3 +
        ":" +
        height / 3 +
        ":force_original_aspect_ratio=increase,crop=" +
        width / 3 +
        ":" +
        height / 3 +
        ",setsar=1,format=yuv420p,trim=end_frame=7,setpts=PTS-STARTPTS";
      const bookends = direct
        ? []
        : [
            "-t",
            "0.6",
            "-i",
            path.join(root, "src/take.mp4"),
            "-ss",
            "2",
            "-t",
            "0.6",
            "-i",
            path.join(root, "src/reverse.mp4"),
            "-filter_complex",
            `[1:v]${head}[a];[0:v]setsar=1,format=yuv420p,setpts=PTS-STARTPTS[b];[2:v]${head}[c];[a][b][c]concat=n=3:v=1:a=0[v]`,
            "-map",
            "[v]",
          ];
      execFileSync("ffmpeg", [
        "-nostdin",
        "-v",
        "error",
        "-y",
        "-framerate",
        "15",
        "-pattern_type",
        "glob",
        "-i",
        folder + "/*.jpg",
        ...bookends,
        "-an",
        ...codec,
        "-metadata",
        "title=" + title,
        "-metadata",
        "comment=Independent editorial study. Footage by cottonbro studio on Pexels. Illustrative text.",
        file,
      ]);
    }
    const sums = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-vf", "scale=92:160", "-f", "framemd5", "-"], {
      encoding: "utf8",
    })
      .split("\n")
      .filter((line) => line.startsWith("0,"))
      .map((line) => line.split(",").at(-1)!);
    const active = direct ? sums : sums.slice(7, -7);
    if (active.length !== count) throw Error("Incomplete decode for " + id);
    const distinct = new Set(active).size;
    if (distinct < 2) console.warn("Inspect static design", id);
    index.push({ id, title, category, format, frames: sums.length, distinct, cutaway: !direct });
    if (index.length % 25 === 0) console.log("Checked", index.length);
  }
  writeFileSync(path.join(output, "review.json"), JSON.stringify(index, null, 2) + "\n");
  const template = readFileSync("scripts/reels/stock-gallery.html", "utf8");
  const data = JSON.stringify(index).replaceAll("<", "\\u003c");
  writeFileSync(
    path.join(output, "index.html"),
    template.replace("__SHOTS__", () => data),
  );
  console.log(index.length, "of", items.length);
  if (index.length !== items.length) process.exitCode = 1;
}
encode().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
