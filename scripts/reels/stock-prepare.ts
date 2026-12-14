import { execFileSync } from "node:child_process";
import { copyFileSync, cpSync, mkdirSync, existsSync } from "node:fs";
import path from "node:path";

const [speaker, reverse, detail] = process.argv.slice(2);
if (!speaker || !reverse || !detail)
  throw Error("Supply the speaker, reverse and detail takes. See docs/live-motion.md.");
const root = path.resolve("out/qa");
const pub = path.join(root, "public");
const src = path.join(root, "src");
const ff = (...args: string[]) =>
  execFileSync("ffmpeg", ["-nostdin", "-v", "error", "-y", ...args], { stdio: "inherit" });
const name = (i: number) => String(i).padStart(3, "0");
if (existsSync(path.join(pub, "take")))
  throw Error("Use a clean review folder. Preserve any previous take and its masks together.");
for (const folder of [src, ...["take", "reverse", "detail", "mask", "match"].map((d) => path.join(pub, d))])
  mkdirSync(folder, { recursive: true });
cpSync("public/shared", path.join(pub, "shared"), { recursive: true });
for (const [input, start, crop, folder] of [
  [speaker, "5.72", "864:1536:108:174", "take"],
  [reverse, "4.48", "1080:1920:0:50", "reverse"],
  [detail, "3.6", "1080:1920:0:42", "detail"],
] as const) {
  const output = path.join(src, folder + ".mp4");
  ff(
    "-ss",
    start,
    "-i",
    input,
    "-an",
    "-vf",
    `crop=${crop},scale=540:960:flags=lanczos,eq=contrast=1.025:brightness=0.024:saturation=1.08,setsar=1`,
    "-frames:v",
    "160",
    "-c:v",
    "libx264",
    "-crf",
    "12",
    "-preset",
    "fast",
    "-pix_fmt",
    "yuv420p",
    output,
  );
  ff("-i", output, "-frames:v", "160", "-start_number", "0", "-q:v", "2", path.join(pub, folder, "%03d.jpg"));
  if (!existsSync(path.join(pub, folder, "159.jpg"))) throw Error("Insufficient handle on " + folder);
}
const shot = path.join(src, "take.mp4");
copyFileSync(shot, path.join(pub, "speaker.mp4"));
for (let i = 0; i < 144; i++)
  copyFileSync(path.join(pub, "take", name(i + 14) + ".jpg"), path.join(pub, "match", name(i) + ".jpg"));
// A defocused edge sample gives the demo a neutral replacement room. Use a genuine locked-off plate in production.
ff(
  "-i",
  path.join(pub, "take/020.jpg"),
  "-vf",
  "crop=64:860:0:0,scale=540:960,gblur=sigma=38,eq=brightness=-0.17:saturation=0.55",
  "-frames:v",
  "1",
  path.join(pub, "room.jpg"),
);
const matte = path.join(root, "stock-matte");
execFileSync("pnpm", ["matte", "--kind", "person", "--input", shot, "--out", matte, "--refine"], { stdio: "inherit" });
for (let i = 0; i < 160; i++)
  copyFileSync(
    path.join(matte, "cutout", "frame-" + String(i).padStart(5, "0") + ".png"),
    path.join(pub, "mask", name(i) + ".png"),
  );
