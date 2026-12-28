import {
  constants,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { subtitleText } from "../captions/delivery";
import { cardMarkdown, probeMedia } from "../package/card";
import { compareVideoNames, sidecarName, videoStem } from "../package/naming";
import { checkListing, checkLoudness, timestamp } from "../package/youtube";
import { renderProfile } from "../render-profiles";
import { probeVideo, writeImage } from "../vision/media";
import { buildReviewSheet } from "../vision/sheets";
import { voiceFor, type Walkthrough } from "../../types/walkthrough";
import { chapterContent, chapterCues, chapterListing, nameParts, srv3 } from "./package";
import { loadTakes, walkthroughPaths } from "./project";
import { segmentAt } from "./segments";
import { dataHash, screenBeats, SCREENS_VERSION, sha256File, type ScreensManifest } from "./screens";
import type { ChapterTimeline, TakeWord } from "./time";

/**
 * walkthrough:package: turns each rendered chapter into a finished video and its sidecars in one folder, all named
 * from one stem (src/lib/package/naming.ts):
 *   <stem>.mp4  .vtt  .srt  .srv3  .md  .storyboard.jpg  .screens.json
 * and rewrites the folder's index.md. Text that needs writing (the YouTube listing) comes from the script's `publish`
 * block; what is missing or over YouTube's limits is listed in the card and returned as warnings.
 */

export type PackageInput = {
  root: string;
  projectId: string;
  script: Walkthrough;
  scriptHash: string;
  locale: string;
  chapters: string[];
  formats: readonly ("landscape" | "vertical" | "square")[];
  outDir?: string;
  /** YYYY-MM-DD; default: the rendered file's date. */
  date?: string;
};

export const STORYBOARD_FRAMES = 12;

/** Twelve times from the first frame to the last, evenly spaced. */
export const storyboardTimes = (durationSec: number, fps: number, count = STORYBOARD_FRAMES) => {
  const last = Math.max(0, durationSec - 1 / fps);
  return Array.from({ length: count }, (_, i) => (count === 1 ? 0 : (last * i) / (count - 1)));
};

const parseDate = (text: string | undefined, fallback: Date) => {
  if (!text) return fallback;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new Error(`--date ${text} is not YYYY-MM-DD`);
  return new Date(`${text}T00:00:00Z`);
};

export const packageChapters = (input: PackageInput) => {
  const { root, projectId, script, locale } = input;
  const paths = walkthroughPaths(root, projectId);
  const profile = renderProfile(script.profile);
  const outputs: string[] = [];
  const warnings: string[] = [];
  const videos: { stem: string; problems: string[] }[] = [];
  const first = nameParts(script, projectId, input.chapters[0] ?? "", input.chapters.length);
  const outDir = path.resolve(root, input.outDir ?? path.join("out", first.topic));
  mkdirSync(outDir, { recursive: true });

  for (const chapterId of input.chapters) {
    const timeline = JSON.parse(readFileSync(paths.timeline(chapterId, locale), "utf8")) as ChapterTimeline;
    const captureDir = paths.captureDir(chapterId, locale);
    const capture = JSON.parse(readFileSync(path.join(captureDir, "capture.json"), "utf8")) as {
      frames: number;
      texts?: { from: number; hash: string }[];
      events: { frame: number; action: string; box?: [number, number, number, number] }[];
    };
    let words: Record<string, TakeWord[]> = {};
    try {
      words = Object.fromEntries(
        Object.entries(loadTakes(paths, script, chapterId, locale)).map(([beat, take]) => [beat, take.words]),
      );
    } catch {
      warnings.push(`${chapterId} (${locale}): no takes with word timing; the .srv3 spreads words evenly`);
    }
    for (const format of input.formats) {
      const source = path.join(root, "out", projectId, `walkthrough-${chapterId}-${locale}-${format}.mp4`);
      if (!existsSync(source)) {
        warnings.push(`${chapterId} (${locale}, ${format}): not rendered; run walkthrough:render`);
        continue;
      }
      const names = nameParts(script, projectId, chapterId, input.chapters.length);
      const stem = videoStem({
        ...names,
        lang: locale,
        format,
        quality: profile.tag,
        date: parseDate(input.date, statSync(source).mtime),
      });
      const file = (kind: Parameters<typeof sidecarName>[1]) => path.join(outDir, sidecarName(stem, kind));
      copyFileSync(source, file("video"), constants.COPYFILE_FICLONE);

      const cues = chapterCues(timeline);
      writeFileSync(file("vtt"), subtitleText(cues, "vtt"));
      writeFileSync(file("srt"), subtitleText(cues, "srt"));
      writeFileSync(file("srv3"), srv3(timeline, words));

      const info = probeVideo(file("video"));
      const sheet = buildReviewSheet(file("video"), info, {
        times: storyboardTimes(info.durationSec, info.fps),
        columns: 4,
        width: 480,
      });
      writeImage(sheet.image, file("storyboard"));

      const publicFile = (rel: string) => path.join(root, "public", rel);
      const segments = timeline.segments?.map((segment) => ({
        id: segment.id,
        from: segment.from,
        to: segment.to,
        url: segment.url,
        file:
          segment.capture ?? path.relative(path.join(root, "public"), path.join(captureDir, segment.id, "capture.mp4")),
        sha256: "",
        viewport: segment.viewport,
      }));
      for (const segment of segments ?? []) segment.sha256 = sha256File(publicFile(segment.file));
      const firstCapture = segments ? publicFile(segments[0]!.file) : path.join(captureDir, "capture.mp4");
      const manifest: ScreensManifest = {
        version: SCREENS_VERSION,
        project: projectId,
        chapter: chapterId,
        locale,
        video: sidecarName(stem, "video"),
        scriptHash: input.scriptHash,
        product: { name: script.product.name },
        url: timeline.url,
        dataHash: dataHash(script, chapterId),
        capture: {
          file: path.relative(path.join(root, "public"), firstCapture),
          sha256: sha256File(firstCapture),
          fps: timeline.fps,
          viewport: timeline.viewport,
        },
        ...(segments ? { segments } : {}),
        capturedAt: statSync(firstCapture).mtime.toISOString(),
        beats: screenBeats(
          script,
          chapterId,
          locale,
          timeline,
          segments
            ? (frame) => {
                const { segment, local } = segmentAt(segments, frame);
                return { file: publicFile(segment.file), frame: local, segment: segment.id };
              }
            : path.join(captureDir, "capture.mp4"),
          capture.events,
          capture.frames,
          capture.texts,
        ),
      };
      writeFileSync(file("screens"), `${JSON.stringify(manifest, null, 2)}\n`);

      const facts = probeMedia(file("video"));
      const listing = chapterListing(script, locale, timeline);
      const problems = [...checkListing(listing, facts.durationSec), ...checkLoudness(facts.integratedLufs)];
      const voice = voiceFor(script, locale);
      writeFileSync(
        file("card"),
        cardMarkdown({
          stem,
          lang: locale,
          facts,
          listing,
          content: chapterContent(script, chapterId, locale, timeline),
          production: {
            Project: `${projectId} / ${chapterId}`,
            Product: `${script.product.name} (${segments ? segments.map((s) => s.url).join(", ") : timeline.url})`,
            Profile: `${profile.id} (${profile.tag})`,
            Voice: `${voice.engine}${voice.voice ? ` ${voice.voice}` : ""}${voice.model ? ` (${voice.model})` : ""}`,
            Script: `sha256 ${input.scriptHash.slice(0, 12)}`,
            Captured: manifest.capturedAt.slice(0, 10),
          },
          files: (["video", "vtt", "srt", "srv3", "storyboard", "screens"] as const).map((k) => sidecarName(stem, k)),
          problems,
        }),
      );
      for (const kind of ["video", "vtt", "srt", "srv3", "card", "storyboard", "screens"] as const)
        outputs.push(file(kind));
      if (problems.length) warnings.push(...problems.map((p) => `${stem}: ${p}`));
      videos.push({ stem, problems });
    }
  }
  outputs.push(writeIndex(outDir));
  return { outputs, videos, warnings };
};

/** index.md of a topic folder: every video in series order with its title, length and language, from its card. */
export const writeIndex = (dir: string) => {
  const rows = readdirSync(dir)
    .filter((name) => name.endsWith(".mp4"))
    .sort(compareVideoNames(path.basename(dir)))
    .map((name) => {
      const stem = name.slice(0, -4);
      const card = path.join(dir, `${stem}.md`);
      const text = existsSync(card) ? readFileSync(card, "utf8") : "";
      const title = /^# (.+)$/m.exec(text)?.[1] ?? stem;
      const duration = /\| Duration \| ([^|(]+)/.exec(text)?.[1]?.trim() ?? "";
      const lang = /\| Language \| ([^|]+)/.exec(text)?.[1]?.trim() ?? "";
      return `| [${title.replace(/[\\|]/g, "\\$&")}](${stem}.md) | ${duration} | ${lang} | \`${name}\` |`;
    });
  const file = path.join(dir, "index.md");
  writeFileSync(
    file,
    [
      `# ${path.basename(dir)}`,
      "",
      `${rows.length} videos. Each has a card (.md), captions (.vtt, .srt, .srv3), a storyboard and a screens manifest.`,
      "",
      "| Title | Length | Lang | File |",
      "|---|---|---|---|",
      ...rows,
      "",
    ].join("\n"),
  );
  return file;
};

export { timestamp };
