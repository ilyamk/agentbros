import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { frames, fps } from "./direction";

const [interview, cutaway] = process.argv.slice(2);
if (!interview || !cutaway) throw Error("Supply the WEF interview and Toronto take-off WebM paths, in that order.");
const root = path.resolve("out/qa/reels");
const take = path.join(root, "take.mp4");
const matte = path.join(root, "subject");
const run = (...args: string[]) =>
  execFileSync("ffmpeg", ["-nostdin", "-y", "-v", "error", ...args], { stdio: "inherit" });
const seconds = String(frames / fps);
for (const folder of ["plate", "person", "jet"]) mkdirSync(path.join(root, "public", folder), { recursive: true });
run(
  "-ss",
  "1668.933333",
  "-i",
  interview,
  "-t",
  seconds,
  "-vf",
  "fps=30,crop=608:1080:516:0,setsar=1",
  "-c:v",
  "libx264",
  "-pix_fmt",
  "yuv420p",
  "-crf",
  "12",
  "-c:a",
  "aac",
  "-b:a",
  "196k",
  "-af",
  "volume=5dB,afade=t=in:d=0.006,afade=t=out:st=4.34:d=0.06",
  take,
);
run(
  "-i",
  take,
  "-vf",
  "scale=450:800,setsar=1",
  "-start_number",
  "0",
  "-q:v",
  "1",
  path.join(root, "public/plate/%03d.jpg"),
);
run(
  "-ss",
  "12.8",
  "-i",
  cutaway,
  "-t",
  seconds,
  "-vf",
  "fps=30,scale=800:450,setsar=1",
  "-start_number",
  "0",
  "-q:v",
  "2",
  path.join(root, "public/jet/%03d.jpg"),
);
execFileSync("pnpm", ["matte", "--input", take, "--out", matte, "--kind", "person", "--engine", "vision"], {
  stdio: "inherit",
});
run(
  "-i",
  path.join(matte, "cutout/frame-%05d.png"),
  "-vf",
  "scale=450:800",
  "-start_number",
  "0",
  path.join(root, "public/person/%03d.png"),
);
