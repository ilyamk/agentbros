import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { captureApp } from "../capture-app";
import { timestamp } from "../package/youtube";
import type { Walkthrough } from "../../types/walkthrough";
import { estimatedTakes, loadTakes, walkthroughPaths } from "./project";
import { compareScreens, frameDhash, textAt, type DriftBeat, type ScreenBeat, type ScreensManifest } from "./screens";
import { compileChapter } from "./time";

/**
 * walkthrough:drift: for each packaged video (its `<stem>.screens.json`), replays the chapter against today's product
 * from the current script without recording it, screenshots only the beats' keyframes, and compares them with the
 * manifest: a control that is gone breaks the beats from there on, a control that moved or a screen whose hash
 * changed marks its beat. Nothing is written; the report names the stale beats with their timecodes in the video and
 * the commands that reshoot the chapter.
 */

export type DriftReport = {
  video: string;
  chapter: string;
  locale: string;
  scriptChanged: boolean;
  stale: (DriftBeat & { at: string })[];
  same: number;
  reshoot?: string[];
};

/** Screens manifests of one project in a folder, newest file name last. */
export const findManifests = (dir: string, project: string, chapter?: string, locale?: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter((name) => name.endsWith(".screens.json"))
        .sort()
        .map((name) => path.join(dir, name))
        .filter((file) => {
          const m = JSON.parse(readFileSync(file, "utf8")) as ScreensManifest;
          return m.project === project && (!chapter || m.chapter === chapter) && (!locale || m.locale === locale);
        })
    : [];

export const driftOne = async (
  root: string,
  script: Walkthrough,
  scriptHash: string,
  manifestFile: string,
  openUrl: (url: string) => Promise<string>,
  progress: (line: string) => void,
): Promise<DriftReport> => {
  const manifest = JSON.parse(readFileSync(manifestFile, "utf8")) as ScreensManifest;
  const { project, chapter, locale } = manifest;
  const paths = walkthroughPaths(root, project);
  const report = (stale: DriftBeat[]): DriftReport => {
    const marked = stale.filter((b) => b.status !== "same");
    return {
      video: manifest.video,
      chapter,
      locale,
      scriptChanged: manifest.scriptHash !== scriptHash,
      stale: marked.map((b) => ({ ...b, at: `${timestamp(b.startSec)}–${timestamp(b.endSec)}` })),
      same: stale.length - marked.length,
      ...(marked.length
        ? {
            reshoot: [
              `pnpm walkthrough:capture --project ${project} --chapter ${chapter} --locale ${locale} --replace`,
              `pnpm walkthrough:render --project ${project} --chapter ${chapter} --locale ${locale}`,
              `pnpm walkthrough:package --project ${project} --chapter ${chapter} --locale ${locale}`,
            ],
          }
        : {}),
    };
  };
  if (!script.chapters.some((c) => c.id === chapter))
    return report(
      compareScreens(manifest.beats, undefined, { message: `chapter ${chapter} is no longer in the script` }),
    );
  let takes;
  try {
    takes = loadTakes(paths, script, chapter, locale);
  } catch {
    takes = estimatedTakes(script, chapter, locale);
  }
  const { capture, timeline } = compileChapter(script, chapter, locale, takes);
  const dir = mkdtempSync(path.join(tmpdir(), "walkthrough-drift-"));
  const keyframes = manifest.beats.map((b) => b.keyframe);
  progress(`Replaying ${chapter} (${locale}) against ${capture.url}: ${keyframes.length} keyframes`);
  const fresh = await captureApp(
    {
      url: await openUrl(capture.url),
      ...(capture.data === undefined ? {} : { data: capture.data }),
      ...(capture.mocks ? { mocks: capture.mocks } : {}),
      steps: capture.steps,
      track: capture.track,
      fps: capture.fps,
      durationSec: capture.durationSec,
      output: dir,
      width: capture.viewport[0],
      height: capture.viewport[1],
      scale: capture.scale,
      format: "png",
      settleMs: capture.settleMs,
      seed: capture.seed,
      mode: "verify",
      keyframes: { frames: keyframes, dir },
    },
    progress,
  );
  const issue = fresh.issues?.[0];
  const ranges = new Map(timeline.beats.map((b) => [b.id, [b.from, b.to] as const]));
  const after: ScreenBeat[] = manifest.beats.flatMap((old) => {
    const range = ranges.get(old.beat);
    const png = path.join(dir, `f${String(old.keyframe).padStart(5, "0")}.png`);
    if (!range || !existsSync(png)) return [];
    return [
      {
        ...old,
        dhash: frameDhash(png, 0),
        ...(textAt(fresh.texts, old.keyframe) ? { text: textAt(fresh.texts, old.keyframe) } : {}),
        events: fresh.events
          .filter((e) => e.frame >= range[0] && e.frame < range[1])
          .map((e) => ({ action: e.action, frame: e.frame, ...(e.box ? { box: e.box } : {}) })),
      },
    ];
  });
  return report(
    compareScreens(
      manifest.beats,
      after,
      issue
        ? { frame: issue.frame, message: `${issue.target} is ${issue.problem} at frame ${issue.frame}` }
        : undefined,
    ),
  );
};
