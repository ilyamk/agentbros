import type { CaptionCue } from "../captions/delivery";
import { slugify } from "../package/naming";
import type { ContentRow } from "../package/card";
import type { Chapter, Listing } from "../package/youtube";
import { cloneModel, DEFAULT_CLONE_MODEL } from "../speech/clone-voice";
import { textFor, voiceFor, type Walkthrough, type WalkthroughTarget } from "../../types/walkthrough";
import type { ChapterTimeline, TakeWord } from "./time";

/**
 * What walkthrough:package derives from a rendered chapter: its subtitle cues, a YouTube timed-text file with word
 * timing, the listing from the script's `publish` block, and the "said and shown" rows of its card.
 */

/** A target as a reader would name it: the visible label first. */
export const describeTarget = (target: WalkthroughTarget, locale: string): string => {
  if ("text" in target) return `"${textFor(target.text, locale)}"`;
  if ("role" in target) return `${target.role} "${textFor(target.name, locale)}"`;
  if ("tour" in target) return `[${target.tour}]`;
  if ("testId" in target) return `[${target.testId}]`;
  return `\`${target.css}\``;
};

/** Phrase cues from the timeline's captions, in milliseconds. */
export const chapterCues = (timeline: ChapterTimeline): CaptionCue[] =>
  timeline.captions.map((caption, i) => ({
    id: `c${i + 1}`,
    startMs: Math.round((caption.from / timeline.fps) * 1000),
    endMs: Math.round((caption.to / timeline.fps) * 1000),
    lines: [caption.text],
    wordIds: [],
  }));

const xml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * YouTube's timed-text format 3 (`.srv3`): each phrase a `<p>`, each word an `<s>` at its spoken offset, so YouTube
 * reveals the words as they are said. Only YouTube reads it; the VTT and SRT twins carry the same phrases elsewhere.
 * Words come from the takes (time from the beat's start); a phrase whose words do not line up is spread evenly.
 */
export const srv3 = (timeline: ChapterTimeline, wordsByBeat: Record<string, TakeWord[]>): string => {
  const sec = (frame: number) => frame / timeline.fps;
  const spoken = timeline.beats.flatMap((beat) =>
    (wordsByBeat[beat.id] ?? []).map((w) => ({ start: sec(beat.from) + w.start, text: w.text })),
  );
  const body = timeline.captions.map((caption) => {
    const from = sec(caption.from);
    const to = sec(caption.to);
    const words = caption.text.split(/\s+/).filter(Boolean);
    const inside = spoken.filter((w) => w.start >= from - 0.05 && w.start < to);
    const starts =
      inside.length === words.length
        ? inside.map((w) => w.start)
        : words.map((_, i) => from + ((to - from) * 0.9 * i) / Math.max(1, words.length));
    const ms = (s: number) => Math.max(0, Math.round(s * 1000));
    const spans = words
      .map((word, i) => `<s${i ? ` t="${ms(starts[i]! - from)}"` : ""}>${xml(i ? ` ${word}` : word)}</s>`)
      .join("");
    return `<p t="${ms(from)}" d="${ms(to - from)}">${spans}</p>`;
  });
  return `<?xml version="1.0" encoding="utf-8"?>\n<timedtext format="3">\n<body>\n${body.join("\n")}\n</body>\n</timedtext>\n`;
};

/** "Said and shown" rows: each beat's line and what the screen does under it. */
export const chapterContent = (
  script: Walkthrough,
  chapterId: string,
  locale: string,
  timeline: ChapterTimeline,
): ContentRow[] => {
  const chapter = script.chapters.find((c) => c.id === chapterId)!;
  return timeline.beats.map((tb) => {
    const beat = chapter.beats.find((b) => b.id === tb.id)!;
    const shown = [
      ...beat.actions.map((a) => {
        if (a.do === "key") return `key ${a.key}`;
        if (a.do === "scroll") return `scroll ${a.dy}px`;
        if (a.do === "state") return `state ${a.name}`;
        if (a.do === "type") return `type "${textFor(a.text, locale)}"`;
        return `${a.do} ${describeTarget(a.target, locale)}`;
      }),
      ...(beat.focus ? [`close on ${describeTarget(beat.focus.target, locale)}`] : []),
      ...beat.marks.map((m) => `${m.style} ${describeTarget(m.target, locale)}`),
    ];
    return {
      startSec: tb.from / timeline.fps,
      endSec: tb.to / timeline.fps,
      line: textFor(beat.say, locale) ?? "",
      screen: shown.join("; ") || (tb.camera === "wide" ? "whole screen" : "—"),
    };
  });
};

/** The listing in one locale, chapters placed at their beats' first frames. */
export const chapterListing = (script: Walkthrough, locale: string, timeline: ChapterTimeline): Listing => {
  const p = script.publish;
  const at = new Map(timeline.beats.map((b) => [b.id, b.from / timeline.fps]));
  const chapters: Chapter[] = (p?.chapters ?? [])
    .filter((c) => at.has(c.beat))
    .map((c) => ({ startSec: at.get(c.beat)!, title: textFor(c.title, locale) ?? c.beat }));
  // A voice model may be free only with its credit beside the video.
  const credit =
    script.voice.engine === "clone"
      ? cloneModel(voiceFor(script, locale).model ?? DEFAULT_CLONE_MODEL).acknowledgement
      : undefined;
  const description = [textFor(p?.description, locale), credit].filter(Boolean).join("\n\n");
  const tags = (p?.tags ?? []).map((t) => textFor(t, locale)).filter((t): t is string => Boolean(t));
  return {
    ...(textFor(p?.title, locale) ? { title: textFor(p?.title, locale) } : {}),
    ...(textFor(p?.summary, locale) ? { summary: textFor(p?.summary, locale) } : {}),
    ...(description ? { description } : {}),
    ...(tags.length ? { tags } : {}),
    ...(chapters.length ? { chapters } : {}),
  };
};

/** Topic and slug for the file name: `publish`, else the product's name and the project id without the topic. */
export const nameParts = (script: Walkthrough, projectId: string, chapterId: string, chapters: number) => {
  const topic = slugify(script.publish?.topic ?? script.product.name);
  const base =
    script.publish?.slug ?? (projectId.startsWith(`${topic}-`) ? projectId.slice(topic.length + 1) : projectId);
  return { topic, slug: chapters > 1 ? `${base}-${chapterId}` : base, order: script.publish?.order };
};
