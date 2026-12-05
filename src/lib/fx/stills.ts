import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { TimelineIR } from "../../types/timeline";
import { CliErrorObject } from "../cli";
import { planProjectRender } from "../render-plan";
import { DEFAULT_ENTRY, renderStills } from "../vision/composition";
import { RgbImage } from "../vision/image";
import { writeImage } from "../vision/media";
import { composeGrid, type Cell } from "../vision/sheets";

const TILE_LONG_SIDE = 320;

function readTile(file: string, width: number, height: number): RgbImage {
  const result = spawnSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-nostdin",
      "-i",
      file,
      "-vf",
      `scale=${width}:${height}`,
      "-frames:v",
      "1",
      "-f",
      "rawvideo",
    ].concat(["-pix_fmt", "rgb24", "pipe:1"]),
    { maxBuffer: width * height * 3 + 1024 },
  );
  if (result.error || result.status !== 0)
    throw new CliErrorObject({
      code: "FFMPEG_FAILED",
      message: `Could not read ${file}: ${result.error?.message ?? result.stderr?.toString().slice(-300)}`,
    });
  return new RgbImage(width, height, result.stdout);
}

export type StillRequest = { frame: number; label: string; caption?: string };

/**
 * Renders a project's vertical timeline at the given output frames (the same props `pnpm render --timeline` uses)
 * and lays them out as one labelled contact sheet. Frames repeat once; tiles keep the request order.
 */
export async function renderProjectSheet(
  projectId: string,
  requests: StillRequest[],
  outputDir: string,
  sheetFile: string,
  title: string,
  options: { previewTimeline?: TimelineIR; root?: string } = {},
): Promise<{ sheet: string; stills: { frame: number; path: string }[] }> {
  const root = options.root ?? process.cwd();
  const plan = planProjectRender(projectId, "vertical", root, {
    timeline: true,
    ...(options.previewTimeline ? { previewTimeline: options.previewTimeline } : {}),
  });
  const job = plan.jobs[0];
  if (!job) throw new CliErrorObject({ code: "VALIDATION", message: `${projectId} has no vertical render job` });
  // A sheet's frames are this run's only: an older run's PNG must never pass for a current one.
  rmSync(path.join(outputDir, "frames"), { recursive: true, force: true });
  mkdirSync(outputDir, { recursive: true });
  const propsFile = path.join(outputDir, "props.json");
  writeFileSync(propsFile, JSON.stringify(job.props));
  const last = job.durationInFrames - 1;
  const frames = [...new Set(requests.map((request) => Math.min(last, Math.max(0, request.frame))))].sort(
    (a, b) => a - b,
  );
  const { stills, composition } = await renderStills(
    {
      entry: DEFAULT_ENTRY,
      composition: job.compositionId,
      publicDir: path.join(root, "public"),
      gl: "angle",
      propsFile,
    },
    frames,
    path.join(outputDir, "frames"),
  );
  const scale = TILE_LONG_SIDE / Math.max(composition.width, composition.height);
  const width = Math.round((composition.width * scale) / 2) * 2;
  const height = Math.round((composition.height * scale) / 2) * 2;
  const cells: Cell[] = requests.map((request) => {
    const frame = Math.min(last, Math.max(0, request.frame));
    const still = stills.find((item) => item.frame === frame)!;
    return {
      image: readTile(still.path, width, height),
      label: request.label,
      ...(request.caption ? { caption: request.caption } : {}),
    };
  });
  const sheet = writeImage(composeGrid(cells, { title, columns: Math.min(6, cells.length) }), sheetFile);
  return { sheet, stills: stills.map((still) => ({ frame: still.frame, path: still.path })) };
}
