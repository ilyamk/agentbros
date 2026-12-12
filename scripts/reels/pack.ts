import { execFileSync } from "node:child_process";
import { statSync, readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import path from "node:path";
import { frames, fps } from "./direction";
import type { Shot } from "./programme";

const root = path.resolve("out/qa/reels");
const shots = JSON.parse(readFileSync(path.join(root, "shots.json"), "utf8")) as Shot[];
const output = path.join(root, "Reels");
for (const { id } of shots) {
  for (let f = 0; f < frames; f++) {
    const file = path.join(root, "frames", id, String(f).padStart(3, "0") + ".jpg");
    if (!statSync(file, { throwIfNoEntry: false })?.size) throw Error("Missing frame: " + file);
  }
}
const credit =
  "World Economic Forum, Conversation with Elon Musk, Davos 2026 https://commons.wikimedia.org/wiki/File:Conversation_with_Elon_Musk_-_World_Economic_Forum_Annual_Meeting_2026.webm • Toronto cutaways by LeoTor https://commons.wikimedia.org/wiki/File:A380_Taking_off_from_YYZ.webm • CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ • Excerpted, reframed, levelled and overlaid. Independent editorial study. The graphics, UI examples and edit notes are not quotations or endorsements.";
for (const dir of ["clips", "stills"]) mkdirSync(path.join(output, dir), { recursive: true });
writeFileSync(path.join(output, "Sources.txt"), credit + "\n");
writeFileSync(path.join(output, "shots.json"), JSON.stringify(shots, null, 2));
const encode = (input: string, id: string, title: string) =>
  execFileSync(
    "ffmpeg",
    [
      "-nostdin",
      "-y",
      "-v",
      "error",
      "-framerate",
      String(fps),
      "-start_number",
      "0",
      "-i",
      input,
      "-i",
      path.join(root, "take.mp4"),
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-t",
      String(frames / fps),
      "-vf",
      "scale=360:640:flags=lanczos,setsar=1",
      "-c:v",
      "libx264",
      "-threads",
      "3",
      "-crf",
      "18",
      "-preset",
      "fast",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "copy",
      "-movflags",
      "+faststart",
      "-metadata",
      "title=" + title,
      "-metadata",
      "comment=" + credit,
      path.join(output, "clips", id + ".mp4"),
    ],
    { stdio: "inherit" },
  );
encode(path.join(root, "public/plate/%03d.jpg"), "original", "Original framing");
const data = shots.map(({ id, title, family, overlays, poster }, i) => {
  const name = String(i + 1).padStart(2, "0") + "-" + id;
  const src = path.join(root, "frames", id);
  copyFileSync(path.join(src, String(poster).padStart(3, "0") + ".jpg"), path.join(output, "stills", name + ".jpg"));
  encode(path.join(src, "%03d.jpg"), name, title);
  console.log(name);
  return { name, id, family, title, poster, blocks: overlays.map((o) => o.block) };
});
const html = readFileSync("scripts/reels/gallery.html", "utf8").replace("__SHOTS__", () =>
  JSON.stringify(data).replaceAll("<", "\\u003c"),
);
writeFileSync(path.join(output, "index.html"), html);
