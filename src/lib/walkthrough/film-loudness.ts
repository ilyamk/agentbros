import { spawnSync } from "node:child_process";
import { existsSync, renameSync, rmSync } from "node:fs";
import path from "node:path";
import { analyzeAudio } from "../audio/analysis";

export type FilmLoudness = { before: number | null; after: number | null; peakDb: number | null; raw: string };

/** Limiting takes a little off the measured level, so the gain aims this much above the target. */
const LIMITER_MAKEUP_DB = 0.4;

/** The ffmpeg audio chain: one constant gain, then a limiter at four times the sample rate, which holds true peaks. */
export const loudnessFilter = (measured: number, target: { lufs: number; peakDb: number }): string =>
  [
    `volume=${(target.lufs - measured + LIMITER_MAKEUP_DB).toFixed(2)}dB`,
    "aresample=192000",
    `alimiter=limit=${(10 ** ((target.peakDb - 0.4) / 20)).toFixed(4)}:attack=8:release=120:level=false`,
    "aresample=48000",
  ].join(",");

/** `film.mp4` → `film.raw.mp4`: the render as it was, kept beside the mastered film. */
export const rawFilm = (film: string): string => path.join(path.dirname(film), `${path.parse(film).name}.raw.mp4`);

/**
 * Brings a rendered film to one loudness. The gain is constant, so the voice keeps its dynamics, and the picture is
 * copied, never encoded again. A film with no sound (or silence) is left as it is.
 */
export const masterFilmLoudness = (film: string, target: { lufs: number; peakDb: number }): FilmLoudness | null => {
  const raw = rawFilm(film);
  if (existsSync(raw)) throw new Error(`${path.basename(raw)} already exists: this film has been mastered`);
  const before = analyzeAudio(film).integratedLufs;
  if (before === null || before < -60) return null;
  const part = path.join(path.dirname(film), `${path.parse(film).name}.part.mp4`);
  const run = spawnSync(
    "ffmpeg",
    // prettier-ignore
    ["-hide_banner", "-nostdin", "-v", "error", "-y", "-i", film, "-map", "0:v", "-map", "0:a", "-c:v", "copy",
      "-af", loudnessFilter(before, target), "-c:a", "aac", "-b:a", "320k", "-movflags", "+faststart", part],
    { encoding: "utf8" },
  );
  if (run.status !== 0) {
    rmSync(part, { force: true });
    throw new Error(`Cannot master ${path.basename(film)}: ${run.error?.message ?? run.stderr.slice(-400)}`);
  }
  const after = analyzeAudio(part);
  renameSync(film, raw);
  renameSync(part, film);
  return { before, after: after.integratedLufs, peakDb: after.truePeakDb, raw };
};
