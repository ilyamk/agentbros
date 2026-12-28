import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { readWords } from "../film/narration";
import { walkthroughSchema, textFor, type Walkthrough } from "../../types/walkthrough";
import { WalkthroughTimeError, type Take } from "./time";

/**
 * Where a walkthrough's files live, all under public/projects/<id>/ (git-ignored):
 *
 *   walkthrough.json                                   the script (the only file a person or agent writes)
 *   walkthrough/research.md                            the product study the script is written from
 *   walkthrough/script.md                              readable view for approval
 *   walkthrough/voice/<locale>/request.json            the lines to voice
 *   walkthrough/voice/<locale>/<beat>.mp3              one take per beat, and <beat>.transcript.json with word timings
 *   walkthrough/voice/<locale>/takes.json              text hash, voice and duration per take (the line cache)
 *   walkthrough/<chapter>/shots.json                   the framing of a short vertical film, one for every locale
 *   walkthrough/<chapter>/<locale>/capture-steps.json  capture:app script with url, size and duration
 *   walkthrough/<chapter>/<locale>/timeline.json       what the composition plays
 *   walkthrough/<chapter>/<locale>/capture/            capture.mp4 and capture.json
 *
 * The ProRes master of a capture (source.master) is kept outside public/, which bundlers copy:
 *   out/<id>/masters/<chapter>/<locale>/[<segment>/]capture.master.mov
 *
 * A chapter of several apps (`segments`) writes capture-steps.<segment>.json beside the timeline, records each segment
 * into capture/<segment>/ and merges their events and tracks onto the chapter's frames in capture/capture.json.
 */
export const walkthroughPaths = (root: string, projectId: string) => {
  const project = path.join(root, "public", "projects", projectId);
  const base = path.join(project, "walkthrough");
  const pub = (...segments: string[]) => ["projects", projectId, "walkthrough", ...segments].join("/");
  return {
    project,
    /** public/projects/<id>/walkthrough/: generated files, the style lock. */
    root: base,
    script: path.join(project, "walkthrough.json"),
    markdown: path.join(base, "script.md"),
    /** The product study the script is written from (playbooks/screen-walkthrough, step 2). */
    research: path.join(base, "research.md"),
    voiceDir: (locale: string) => path.join(base, "voice", locale),
    voiceRequest: (locale: string) => path.join(base, "voice", locale, "request.json"),
    takesIndex: (locale: string) => path.join(base, "voice", locale, "takes.json"),
    take: (locale: string, beat: string) => path.join(base, "voice", locale, `${beat}.mp3`),
    takeWords: (locale: string, beat: string) => path.join(base, "voice", locale, `${beat}.transcript.json`),
    takePublic: (locale: string, beat: string) => pub("voice", locale, `${beat}.mp3`),
    chapterDir: (chapter: string, locale: string) => path.join(base, chapter, locale),
    /** The framing of the short vertical film (style.vertical.layout "short"), shared by every locale. */
    shots: (chapter: string) => path.join(base, chapter, "shots.json"),
    captureSteps: (chapter: string, locale: string) => path.join(base, chapter, locale, "capture-steps.json"),
    timeline: (chapter: string, locale: string) => path.join(base, chapter, locale, "timeline.json"),
    captureDir: (chapter: string, locale: string) => path.join(base, chapter, locale, "capture"),
    capturePublic: (chapter: string, locale: string) => pub(chapter, locale, "capture", "capture.mp4"),
    segmentSteps: (chapter: string, locale: string, segment: string) =>
      path.join(base, chapter, locale, `capture-steps.${segment}.json`),
    segmentCaptureDir: (chapter: string, locale: string, segment: string) =>
      path.join(base, chapter, locale, "capture", segment),
    segmentCapturePublic: (chapter: string, locale: string, segment: string) =>
      pub(chapter, locale, "capture", segment, "capture.mp4"),
    /** The folder of a capture's ProRes master: under out/, never public/. */
    masterDir: (chapter: string, locale: string, segment?: string) =>
      path.join(root, "out", projectId, "masters", chapter, locale, ...(segment ? [segment] : [])),
  };
};

export type TakeRecord = { textHash: string; voice: string; durationSec: number };
export type TakesIndex = Record<string, TakeRecord>;

export const sha256 = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");

/** A line's cache key: its words and the voice that speaks them. */
export const lineHash = (text: string, voice: string) => sha256(`${voice}\n${text}`);

export const readScript = (file: string): { script: Walkthrough; hash: string } => {
  if (!existsSync(file)) throw new WalkthroughTimeError(`No walkthrough script at ${file}`);
  const bytes = readFileSync(file);
  let raw: unknown;
  try {
    raw = JSON.parse(bytes.toString("utf8"));
  } catch (error) {
    throw new WalkthroughTimeError(`walkthrough.json is not JSON: ${error instanceof Error ? error.message : error}`);
  }
  const parsed = walkthroughSchema.safeParse(raw);
  if (!parsed.success)
    throw new WalkthroughTimeError(
      `walkthrough.json: ${parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ")}`,
    );
  return { script: parsed.data, hash: sha256(bytes) };
};

/** Every beat in script order, with its line in one locale. */
export const linesFor = (script: Walkthrough, locale: string) =>
  script.chapters.flatMap((chapter) =>
    chapter.beats.map((beat) => {
      const text = textFor(beat.say, locale);
      if (!text) throw new WalkthroughTimeError(`beat ${beat.id}: no ${locale} line`);
      return { chapter: chapter.id, beat: beat.id, text };
    }),
  );

/** Loads one chapter's takes in one locale: the audio, its duration from the index and the transcript's words. */
export const loadTakes = (
  paths: ReturnType<typeof walkthroughPaths>,
  script: Walkthrough,
  chapterId: string,
  locale: string,
): Record<string, Take> => {
  const indexFile = paths.takesIndex(locale);
  if (!existsSync(indexFile))
    throw new WalkthroughTimeError(`No ${locale} takes yet: run walkthrough:voice --locale ${locale} first`);
  const index = JSON.parse(readFileSync(indexFile, "utf8")) as TakesIndex;
  const chapter = script.chapters.find((c) => c.id === chapterId);
  if (!chapter) throw new WalkthroughTimeError(`No chapter ${chapterId}`);
  const takes: Record<string, Take> = {};
  for (const beat of chapter.beats) {
    const record = index[beat.id];
    const words = paths.takeWords(locale, beat.id);
    if (!record || !existsSync(paths.take(locale, beat.id)) || !existsSync(words))
      throw new WalkthroughTimeError(`beat ${beat.id}: no ${locale} take with word timings; run walkthrough:voice`);
    const text = textFor(beat.say, locale)!;
    if (record.textHash !== lineHash(text, record.voice))
      throw new WalkthroughTimeError(
        `beat ${beat.id}: the ${locale} line changed since its take; run walkthrough:voice`,
      );
    takes[beat.id] = {
      durationSec: record.durationSec,
      file: paths.takePublic(locale, beat.id),
      words: readWords(words).map(({ text: t, start, end }) => ({ text: t, start, end })),
    };
  }
  return takes;
};

/** Rough takes for checking targets before any voice exists: 2.6 words a second, words spread evenly. */
export const estimatedTakes = (script: Walkthrough, chapterId: string, locale: string): Record<string, Take> => {
  const chapter = script.chapters.find((c) => c.id === chapterId);
  if (!chapter) throw new WalkthroughTimeError(`No chapter ${chapterId}`);
  return Object.fromEntries(
    chapter.beats.map((beat) => {
      const tokens = (textFor(beat.say, locale) ?? "").split(/\s+/).filter(Boolean);
      const per = 1 / 2.6;
      return [
        beat.id,
        {
          durationSec: Math.max(1, tokens.length * per),
          file: "",
          words: tokens.map((text, i) => ({ text, start: i * per, end: (i + 1) * per })),
        },
      ];
    }),
  );
};

/** The script as a reading view: each line with the actions it shows in the margin. Markdown is a view; approval hashes the JSON. */
export const scriptMarkdown = (script: Walkthrough, locale: string, hash: string): string => {
  const out: string[] = [
    `# ${script.product.name} walkthrough (${locale})`,
    "",
    `Script hash: \`${hash.slice(0, 16)}\`. Approve the JSON by this hash; this page is a view of it.`,
    "",
  ];
  if (script.brief) {
    const { audience, goal, values, cta, placement } = script.brief;
    out.push(`**For:** ${audience}`, "", `**Goal:** ${goal}`, "");
    if (values?.length) out.push(`**Values:** ${values.join("; ")}`, "");
    if (textFor(cta, locale)) out.push(`**Call to action:** ${textFor(cta, locale)}`, "");
    if (placement) out.push(`**Plays on:** ${placement}`, "");
  }
  for (const chapter of script.chapters) {
    out.push(`## ${textFor(chapter.title, locale) ?? chapter.id}`, "");
    if (!chapter.segments) out.push(`Start: \`${chapter.scenario ?? chapter.url}\``, "");
    for (const beat of chapter.beats) {
      const segment = chapter.segments?.find((s) => s.from === beat.id);
      if (segment) {
        const app = segment.source?.app ?? segment.source?.adapter ?? script.source.app ?? script.source.adapter;
        out.push(
          `### ${segment.id}: ${segment.desktop?.appName ?? app}, from \`${segment.scenario ?? segment.url}\``,
          "",
        );
      }
      out.push(
        `**${beat.id}** · camera ${beat.camera}${beat.focus ? " on the focus" : ""}${beat.tone ? ` · ${beat.tone}` : ""}`,
        "",
        `> ${textFor(beat.say, locale) ?? "(no line)"}`,
        "",
      );
      for (const action of beat.actions) {
        const on = action.on === undefined ? "at the start" : `on "${textFor(action.on, locale)}"`;
        const what =
          action.do === "key"
            ? action.key
            : action.do === "type"
              ? `"${textFor(action.text, locale)}"`
              : action.do === "scroll"
                ? `${action.dy}px`
                : action.do === "state"
                  ? `state "${action.name}"`
                  : JSON.stringify(action.target);
        out.push(
          `- ${action.do} ${what} ${on}${action.offset ? ` ${action.offset > 0 ? "+" : ""}${action.offset}s` : ""}`,
        );
      }
      if (beat.actions.length) out.push("");
    }
  }
  return `${out.join("\n")}\n`;
};
