import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { z } from "zod";
import type { WalkthroughShortProps } from "../../components/WalkthroughShort";
import { textFor, type Walkthrough } from "../../types/walkthrough";
import type { WalkthroughStyle } from "../../types/walkthrough-style";
import { walkthroughShotsSchema, type WalkthroughShots } from "../../types/walkthrough-shots";
import { CliErrorObject } from "../cli";
import { readWords } from "../film/narration";
import { walkthroughPaths } from "./project";
import { draftShots, endCardFrom, hiddenByEndCard, resolveShots } from "./shots";
import type { ChapterTimeline } from "./time";

/**
 * The files of a short vertical film (docs/walkthroughs.md#short-vertical-films): drafts and checks shots.json
 * (`walkthrough:shots`) and gathers one chapter's props for the composition (`walkthrough:render`), refusing a framing
 * that is missing, not approved or wrong for this locale before anything renders.
 */

type Where = { root: string; project: string; chapter: string; locale: string };
type Recorded = {
  timeline: ChapterTimeline & { capture?: string };
  events: { frame: number; action: string; box?: number[] }[];
};

const readJson = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));
const command = ({ project, chapter, locale }: Where, extra = "") =>
  `walkthrough:shots --project ${project} --chapter ${chapter} --locale ${locale}${extra}`;

/** One locale's timeline and capture events; both must exist before a framing means anything. */
const recorded = (at: Where): Recorded => {
  const paths = walkthroughPaths(at.root, at.project);
  const files = [
    paths.timeline(at.chapter, at.locale),
    path.join(paths.captureDir(at.chapter, at.locale), "capture.json"),
  ];
  for (const file of files)
    if (!existsSync(file))
      throw new CliErrorObject({
        code: "STAGE_INCOMPLETE",
        message: `${at.chapter} (${at.locale}): no ${path.basename(file)}; run walkthrough:time and walkthrough:capture`,
      });
  return {
    timeline: readJson(files[0]!) as Recorded["timeline"],
    events: (readJson(files[1]!) as { events: Recorded["events"] }).events,
  };
};

const issuesOf = (error: z.ZodError) =>
  error.issues.map((issue) => `${issue.path.join(".") || "file"}: ${issue.message}`).join("; ");

/** Reads shots.json and checks it against one locale; throws VALIDATION naming everything that is wrong. */
const readFraming = (at: Where, { timeline, events }: Recorded): WalkthroughShots => {
  const file = walkthroughPaths(at.root, at.project).shots(at.chapter);
  let raw: unknown;
  try {
    raw = readJson(file);
  } catch (error) {
    throw new CliErrorObject({ code: "VALIDATION", message: `${file} is not JSON: ${(error as Error).message}` });
  }
  const parsed = walkthroughShotsSchema.safeParse(raw);
  if (!parsed.success)
    throw new CliErrorObject({ code: "VALIDATION", message: `${at.chapter}/shots.json: ${issuesOf(parsed.error)}` });
  const { problems } = resolveShots(parsed.data.shots, timeline, events);
  if (problems.length)
    throw new CliErrorObject({
      code: "VALIDATION",
      message: `${at.chapter}/shots.json does not fit the ${at.locale} capture: ${problems.join("; ")}`,
      details: { problems },
    });
  return parsed.data;
};

export type ShotsReport = {
  chapter: string;
  file: string;
  status: "drafted" | "valid";
  approved: boolean;
  shots: number;
  /** Where the framing that was there before `--replace` is now. */
  previous?: string;
  next: string;
};

/** walkthrough:shots for one chapter: checks the framing that is there, or drafts one; `replace` keeps the old file. */
export const frameChapter = (at: Where, replace = false): ShotsReport => {
  const paths = walkthroughPaths(at.root, at.project);
  const file = paths.shots(at.chapter);
  const source = recorded(at);
  if (existsSync(file) && !replace) {
    const framing = readFraming(at, source);
    return {
      chapter: at.chapter,
      file,
      status: "valid",
      approved: framing.approved,
      shots: framing.shots.length,
      next: framing.approved
        ? `walkthrough:render --project ${at.project} --chapter ${at.chapter} --locale ${at.locale} --format vertical`
        : `Look at the framing, correct the crops, then set "approved": true in ${path.relative(at.root, file)}`,
    };
  }
  const draft = draftShots(source.timeline, source.events);
  const { problems } = resolveShots(draft.shots, source.timeline, source.events);
  if (problems.length)
    throw new CliErrorObject({
      code: "VALIDATION",
      message: `${at.chapter} (${at.locale}) cannot be framed for a short: ${problems.join("; ")}`,
      details: { problems },
    });
  let previous: string | undefined;
  if (existsSync(file)) {
    for (let n = 1; !previous || existsSync(previous); n++) previous = file.replace(/\.json$/, `.replaced-${n}.json`);
    renameSync(file, previous);
  }
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(draft, null, 2)}\n`);
  return {
    chapter: at.chapter,
    file,
    status: "drafted",
    approved: false,
    shots: draft.shots.length,
    ...(previous ? { previous } : {}),
    next: `Correct the crops in ${path.relative(at.root, file)}, check them with ${command(at)}, then set "approved": true`,
  };
};

/** Everything WalkthroughShort needs for one chapter and locale, or the reason it cannot render yet. */
export const shortProps = (at: Where, script: Walkthrough, style: WalkthroughStyle): WalkthroughShortProps => {
  const paths = walkthroughPaths(at.root, at.project);
  const source = recorded(at);
  const file = paths.shots(at.chapter);
  if (!existsSync(file))
    throw new CliErrorObject({
      code: "STAGE_INCOMPLETE",
      message: `${at.chapter}: a short vertical film needs its framing; draft it with ${command(at)}, correct it and set "approved": true`,
    });
  const framing = readFraming(at, source);
  if (!framing.approved)
    throw new CliErrorObject({
      code: "STAGE_INCOMPLETE",
      message: `${at.chapter}: the framing is not approved; look at ${path.relative(at.root, file)}, correct it, then set "approved": true`,
    });

  const { timeline, events } = source;
  const outroSec = style.vertical!.outroSec;
  const hidden = hiddenByEndCard(resolveShots(framing.shots, timeline, events).keys, timeline, events, outroSec);
  if (hidden.length)
    throw new CliErrorObject({
      code: "VALIDATION",
      message: `${at.chapter} (${at.locale}): the end card comes in at ${(endCardFrom(timeline, outroSec) / timeline.fps).toFixed(1)} s and hides ${hidden.join(", ")}; end on a beat that only speaks, or shorten style.vertical.outroSec`,
      details: { hidden },
    });

  const brand = style.vertical?.brand;
  const headline = textFor(script.publish?.title, at.locale);
  const tagline = textFor(script.publish?.tagline, at.locale);
  const missing = [
    ...(headline ? [] : ["publish.title (the headline)"]),
    ...(script.publish?.tagline && !tagline ? ["publish.tagline"] : []),
    ...(brand?.nameNote && !textFor(brand.nameNote, at.locale) ? ["style.vertical.brand.nameNote"] : []),
    ...(brand?.address && !textFor(brand.address, at.locale) ? ["style.vertical.brand.address"] : []),
  ];
  if (missing.length)
    throw new CliErrorObject({
      code: "VALIDATION",
      message: `The short film has no ${at.locale} ${missing.join(", ")}`,
    });
  for (const image of [brand?.mark, brand?.icon])
    if (image && !existsSync(path.join(at.root, "public", image)))
      throw new CliErrorObject({ code: "FILE_NOT_FOUND", message: `style.vertical.brand: no public/${image}` });

  const wallpaper = style.desktop.wallpaper;
  if (wallpaper) {
    // Its shape sets the drawing, so a short cannot do without it. Same rule as wallpaperPath in WalkthroughChapter.tsx.
    const shared = !/\.[a-z0-9]+$/i.test(wallpaper);
    const image = shared ? `shared/wallpapers/${wallpaper}.jpg` : wallpaper;
    if (!existsSync(path.join(at.root, "public", image)))
      throw new CliErrorObject({
        code: shared ? "ASSET_MISSING" : "FILE_NOT_FOUND",
        message: `desktop.wallpaper: no public/${image}${shared ? "; run pnpm assets:sync --family wallpapers" : ""}`,
      });
  }

  const words: NonNullable<WalkthroughShortProps["words"]> = {};
  for (const { id } of source.timeline.beats) {
    const transcript = paths.takeWords(at.locale, id);
    if (!existsSync(transcript))
      throw new CliErrorObject({
        code: "STAGE_INCOMPLETE",
        message: `beat ${id}: no ${at.locale} word timings for the captions; run walkthrough:voice`,
      });
    words[id] = readWords(transcript).map(({ text, start, end }) => ({ text, start, end }));
  }
  return {
    project: at.project,
    chapter: at.chapter,
    locale: at.locale,
    style,
    headline: headline!,
    ...(tagline ? { tagline } : {}),
    shots: framing.shots,
    words,
    seed: script.source.seed,
  };
};
