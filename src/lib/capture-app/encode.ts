import { createHash } from "node:crypto";
import { createReadStream, statSync } from "node:fs";

/**
 * ffmpeg arguments that turn a capture's PNG frames (`f%05d.png`) into its files: the working `capture.mp4` (H.264,
 * 4:2:0, crf 16) and, when asked, `capture.master.mov`, a ProRes 4444 master kept for later editing. Both come from
 * the same frames at the same rate, padded to even sizes the same way, so a frame of one is the frame of the other.
 */

/** The lossless-for-editing master a capture can keep beside its mp4. */
export const CAPTURE_MASTERS = ["prores4444"] as const;
export type CaptureMaster = (typeof CAPTURE_MASTERS)[number];

export const MASTER_FILE = "capture.master.mov";

/**
 * ProRes 4444 (prores_ks profile 4), 10-bit 4:4:4. Capture frames are opaque screenshots (the page is never given a
 * transparent background), so the master carries no alpha plane; `alpha` adds one (yuva444p10le).
 */
export const masterPixFmt = (alpha = false) => (alpha ? "yuva444p10le" : "yuv444p10le");

const input = (fps: number, frames: string) => ["-y", "-loglevel", "error", "-framerate", String(fps), "-i", frames];

export const mp4EncodeArgs = (fps: number, frames: string, output: string) => [
  ...input(fps, frames),
  "-vf",
  "pad=ceil(iw/2)*2:ceil(ih/2)*2",
  "-c:v",
  "libx264",
  "-pix_fmt",
  "yuv420p",
  "-crf",
  "16",
  "-preset",
  "slow",
  "-movflags",
  "+faststart",
  output,
];

export const masterEncodeArgs = (
  master: CaptureMaster,
  fps: number,
  frames: string,
  output: string,
  options: { alpha?: boolean } = {},
) => {
  if (master !== "prores4444") throw new Error(`unknown capture master ${String(master)}`);
  return [
    ...input(fps, frames),
    "-vf",
    "pad=ceil(iw/2)*2:ceil(ih/2)*2",
    "-c:v",
    "prores_ks",
    "-profile:v",
    "4",
    "-vendor",
    "apl0",
    "-pix_fmt",
    masterPixFmt(options.alpha),
    output,
  ];
};

/** What the capture manifest records about its master. */
export type CaptureMasterRecord = {
  file: string;
  master: CaptureMaster;
  codec: "prores_ks";
  profile: "4444";
  pixFmt: string;
  bytes: number;
  sha256: string;
};

export const sha256Stream = (file: string) =>
  new Promise<string>((resolve, reject) => {
    const hash = createHash("sha256");
    createReadStream(file)
      .on("data", (chunk) => hash.update(chunk))
      .on("error", reject)
      .on("end", () => resolve(hash.digest("hex")));
  });

export const masterRecord = async (
  master: CaptureMaster,
  file: string,
  options: { alpha?: boolean } = {},
): Promise<CaptureMasterRecord> => ({
  file,
  master,
  codec: "prores_ks",
  profile: "4444",
  pixFmt: masterPixFmt(options.alpha),
  bytes: statSync(file).size,
  sha256: await sha256Stream(file),
});
