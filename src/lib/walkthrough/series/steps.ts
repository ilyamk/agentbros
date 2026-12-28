import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { SeriesFormat, WalkthroughSeries } from "../../../types/walkthrough-series";
import { textFor, type Walkthrough } from "../../../types/walkthrough";
import { readScript, sha256, walkthroughPaths } from "../project";
import { resolveStyle } from "../styles";

/**
 * What a series makes and what of it is already made. An item is one chapter in one locale. Each finished step keeps a
 * fingerprint of everything it was made from, so a changed line, take or look makes exactly the later steps stale.
 * State is a file in the project (`walkthrough/<chapter>/<locale>/series.json`): it goes with the project.
 */
export type SeriesStep = "verify" | "voice" | "time" | "capture" | `render:${SeriesFormat}` | `package:${SeriesFormat}`;
export type Lane = "record" | "film";
export type StepRecord = { done: boolean; from: string; outputs: string[]; at: string };
export type ItemState = Partial<Record<SeriesStep, StepRecord>>;
export type SeriesItem = {
  key: string;
  project: string;
  chapter: string;
  locale: string;
  formats: SeriesFormat[];
};

export const STEP_KINDS = ["verify", "voice", "time", "capture", "render", "package"] as const;
export type StepKind = (typeof STEP_KINDS)[number];
export const kindOf = (step: SeriesStep) => step.split(":")[0] as StepKind;
export const formatOfStep = (step: SeriesStep) => step.split(":")[1] as SeriesFormat | undefined;
/** The browser records in one lane, films are encoded in the other: the two use different parts of the machine. */
export const laneOf = (step: SeriesStep): Lane => (["render", "package"].includes(kindOf(step)) ? "film" : "record");

export const stepsOf = (item: SeriesItem): SeriesStep[] => [
  "verify",
  "voice",
  "time",
  "capture",
  ...item.formats.flatMap((f) => [`render:${f}`, `package:${f}`] as SeriesStep[]),
];
/** What has to be finished first: one format's failure never holds another format back. */
export const needs = (step: SeriesStep): SeriesStep | undefined => {
  const format = formatOfStep(step);
  if (kindOf(step) === "package") return `render:${format!}`;
  if (kindOf(step) === "render") return "capture";
  return ({ voice: "verify", time: "voice", capture: "time" } as Record<string, SeriesStep>)[step];
};

export const seriesItems = (root: string, series: WalkthroughSeries): SeriesItem[] => {
  const seen = new Set<string>();
  return series.items.flatMap((entry) => {
    const { script } = readScript(walkthroughPaths(root, entry.project).script);
    const pick = <T extends string>(what: string, wanted: T[] | undefined, all: readonly T[]) => {
      const missing = wanted?.find((w) => !all.includes(w));
      if (missing) throw new Error(`${entry.project}: no ${what} ${missing} in its walkthrough.json`);
      return wanted ?? [...all];
    };
    const chapters = pick(
      "chapter",
      entry.chapters,
      script.chapters.map((c) => c.id),
    );
    const locales = pick("locale", entry.locales, script.locales);
    return chapters.flatMap((chapter) =>
      locales.map((locale) => {
        const key = `${entry.project}/${chapter}/${locale}`;
        if (seen.has(key)) throw new Error(`${key} is listed twice`);
        seen.add(key);
        return { key, project: entry.project, chapter, locale, formats: entry.formats ?? script.formats };
      }),
    );
  });
};

const stateFile = (root: string, item: SeriesItem) =>
  path.join(walkthroughPaths(root, item.project).chapterDir(item.chapter, item.locale), "series.json");

export const readState = (root: string, item: SeriesItem): ItemState => {
  const file = stateFile(root, item);
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as ItemState) : {};
};

export const recordStep = (root: string, item: SeriesItem, step: SeriesStep, record: StepRecord): void => {
  const file = stateFile(root, item);
  mkdirSync(path.dirname(file), { recursive: true });
  const part = `${file}.${process.pid}.part`;
  writeFileSync(part, `${JSON.stringify({ ...readState(root, item), [step]: record }, null, 2)}\n`);
  renameSync(part, file);
};

const hash = (value: unknown) => sha256(JSON.stringify(value)).slice(0, 20);
const fileHash = (file: string) => (existsSync(file) ? sha256(readFileSync(file)).slice(0, 20) : null);

/** The look a film is drawn in, with its preset or topic style read in; an unreadable style is the render's to report. */
const lookOf = (root: string, { style }: Walkthrough): unknown => {
  try {
    return resolveStyle(style, root).hash;
  } catch {
    return style;
  }
};

/** The script without the texts that change nothing on screen: the listing, and the brief it was written against. */
const onScreen = ({ publish: _publish, brief: _brief, ...script }: Walkthrough) => script;

/** What a step is made from. Undefined: something it reads is not there yet. */
export const fingerprint = (
  root: string,
  item: SeriesItem,
  step: SeriesStep,
  series: Pick<WalkthroughSeries, "loudness" | "out">,
  state = readState(root, item),
): string | undefined => {
  const paths = walkthroughPaths(root, item.project);
  const { script } = readScript(paths.script);
  const chapter = script.chapters.find((c) => c.id === item.chapter)!;
  const format = formatOfStep(step);
  const dir = paths.chapterDir(item.chapter, item.locale);
  switch (kindOf(step)) {
    case "verify":
      return hash([onScreen(script), item.chapter]);
    case "voice":
      return hash([script.voice, chapter.beats.map((b) => [b.id, textFor(b.say, item.locale), b.tone])]);
    case "time": {
      const takes = chapter.beats.map((b) => [
        fileHash(paths.take(item.locale, b.id)),
        fileHash(paths.takeWords(item.locale, b.id)),
      ]);
      return takes.flat().includes(null) ? undefined : hash([onScreen(script), takes]);
    }
    case "capture": {
      if (!existsSync(paths.timeline(item.chapter, item.locale))) return undefined;
      // The timeline names the whole script's hash; a new title must not record the product again.
      const { scriptHash: _hash, ...timeline } = JSON.parse(
        readFileSync(paths.timeline(item.chapter, item.locale), "utf8"),
      ) as Record<string, unknown>;
      const steps = readdirSync(dir).filter((f) => /^capture-steps.*\.json$/.test(f));
      return hash([timeline, steps.sort().map((f) => [f, fileHash(path.join(dir, f))])]);
    }
    case "render": {
      if (!state.capture?.done) return undefined;
      // The short vertical layout draws the title, the end card's line and its own framing.
      const own =
        format === "vertical"
          ? [script.publish?.title, script.publish?.tagline, fileHash(path.join(dir, "..", "shots.json"))]
          : [];
      return hash([state.capture.at, lookOf(root, script), script.profile, series.loudness ?? null, own]);
    }
    case "package": {
      const render = state[`render:${format!}`];
      return render?.done ? hash([render.at, script.publish, series.out ?? null]) : undefined;
    }
  }
};

export type StepStatus = "done" | "stale" | "missing" | "unfinished";

/**
 * `stale`: made, but from something that has changed since. `unfinished`: a run was cut short, so what is there may be
 * half a file. An output made outside the series counts as stale: nobody knows what it was made from.
 */
export const stepStatus = (
  root: string,
  item: SeriesItem,
  step: SeriesStep,
  series: Pick<WalkthroughSeries, "loudness" | "out">,
): StepStatus => {
  const state = readState(root, item);
  const record = state[step];
  if (record && !record.done) return "unfinished";
  if (!record) return madeFiles(root, item, step).length ? "stale" : "missing";
  if (!record.outputs.every((f) => existsSync(path.join(root, f)))) return "missing";
  const before = needs(step);
  // Upstream first: while the take is out of date, so is everything cut to it.
  if (before && stepStatus(root, item, before, series) !== "done") return "stale";
  return record.from === fingerprint(root, item, step, series, state) ? "done" : "stale";
};

/** The files a step would write over, from the repository root. Only a recording and a film cost time to make again. */
export const madeFiles = (root: string, item: SeriesItem, step: SeriesStep): string[] => {
  const paths = walkthroughPaths(root, item.project);
  const film = path.join(
    root,
    "out",
    item.project,
    `walkthrough-${item.chapter}-${item.locale}-${formatOfStep(step)}.mp4`,
  );
  const files = {
    verify: [],
    voice: [],
    time: [],
    capture: [
      paths.captureDir(item.chapter, item.locale),
      path.join(root, "out", item.project, "masters", item.chapter, item.locale),
    ],
    render: [film, film.replace(/\.mp4$/, ".raw.mp4")],
    package: (readState(root, item)[step]?.outputs ?? []).map((f) => path.join(root, f)),
  }[kindOf(step)];
  return files.filter((f) => existsSync(f)).map((f) => path.relative(root, f));
};

/** Moves earlier results to out/<project>/replaced/<stamp>/ under the same path; nothing is deleted. */
export const setAside = (root: string, item: SeriesItem, files: string[], stamp: string): string | undefined => {
  if (!files.length) return undefined;
  const box = path.join("out", item.project, "replaced", stamp);
  for (const file of files) {
    const to = path.join(root, box, file);
    mkdirSync(path.dirname(to), { recursive: true });
    renameSync(path.join(root, file), to);
  }
  return box;
};
