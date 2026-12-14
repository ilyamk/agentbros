import type React from "react";
import type { z } from "zod";
import { defineItem, type LibraryItem } from "../types";
import { captionCues, StyledCaptions, StyledCaptionsPreview } from "./Captions";
import { SAMPLE_EN, SAMPLE_RU } from "./sample";
import {
  CAPTION_PRESETS,
  captionStyleSchema,
  LEGACY_CAPTION_PROFILES,
  resolveCaptionProps,
  type CaptionPresetId,
  type CaptionStyleProps,
  type LegacyCaptionProfileId,
} from "./style";

const DURATION = 150;
const FORMATS = ["vertical", "square", "landscape"] as const;
const SHARED_DOC =
  "Pages from TranscriptSchema words (`wordsFromTranscript`) or a words.json (`wordsFromAlignment`), never across a speaker change or sentence end, inside the platform safe zone; no blurred scrim, legibility comes from the preset's outline, shadow or box.";

type Entry = { title: string; description: string; tags: string[]; inspiredBy: string[]; sample?: "ru" };

const ENTRIES: Record<CaptionPresetId, Entry> = {
  "outline-pop": {
    title: "Outline pop",
    description:
      "White heavy caps (Montserrat Black) with a thick round-jointed black outline and a hard drop; the spoken word turns green and pops with overshoot. 3 words a page. Loud talking heads, hooks, sales.",
    tags: [
      "captions",
      "subtitles",
      "uppercase",
      "outline",
      "stroke",
      "pop",
      "active-word",
      "shorts",
      "reels",
      "tiktok",
      "loud",
    ],
    inspiredBy: [
      "TikTok and Reels creator captions: heavy caps, thick outline, coloured active word (method only)",
      "remotion: template-tiktok Page.tsx stroke-behind-fill recipe (licence unverified, method only)",
    ],
  },
  "italic-shadow": {
    title: "Yellow italic, hard shadow",
    description:
      "Condensed italic caps, all in warm yellow, on a hard black drop shadow; each word pops in as it is spoken. 4 words a page. Business and podcast clips.",
    tags: [
      "captions",
      "subtitles",
      "uppercase",
      "italic",
      "condensed",
      "yellow",
      "shadow",
      "pop",
      "per-word",
      "podcast",
    ],
    inspiredBy: ["Short-form business podcast captions: yellow condensed italic with hard shadow (method only)"],
  },
  "keyword-colour": {
    title: "Key-word colour",
    description:
      "White heavy italic caps on a hard shadow; the page's key word (marked, listed, a number, or its longest content word) in yellow and slightly larger; words rise in as spoken. Emoji over listed keywords.",
    tags: ["captions", "subtitles", "uppercase", "italic", "keyword", "emphasis", "accent", "shadow", "rise", "emoji"],
    inspiredBy: ["Shorts creator captions with one coloured key word per line (method only)"],
  },
  "word-box": {
    title: "Sliding word box",
    description:
      'Sentence-case heavy sans with a thin outline; a solid accent box glides behind the spoken word. Set `active.boxMotion: "elastic"` for independently eased edges and a fresh reveal at line wraps. Explainers and product shorts over busy footage.',
    tags: ["captions", "subtitles", "box", "pill", "highlight", "active-word", "slide", "explainer", "product"],
    inspiredBy: [
      "CapCut and Submagic active-word box captions (method only)",
      "DesignBookmark Motion: Read along and Tab pill, independent edge speeds and line-wrap reveal (method only)",
    ],
    sample: "ru",
  },
  "line-box": {
    title: "Line label box",
    description:
      "Dark sentence-case grotesk on a solid white rounded box per line, like the platforms' own text labels; the page rises in. Calm, clean, reads over anything.",
    tags: ["captions", "subtitles", "box", "label", "solid", "sentence-case", "calm", "rise", "instagram"],
    inspiredBy: ["Instagram and TikTok native text labels with a solid box per line (method only)"],
  },
  "chunky-stack": {
    title: "Chunky stack",
    description:
      "Chunky rounded caps (Rubik Black) in pale pink, one word per line, centred on the speaker; each word bounces in as spoken. Lifestyle and creator reels.",
    tags: ["captions", "subtitles", "rounded", "chunky", "stack", "pink", "bounce", "lifestyle", "reels"],
    inspiredBy: ["Lifestyle reel captions: chunky rounded caps stacked over the speaker (method only)"],
  },
  "editorial-mix": {
    title: "Editorial mixed scale",
    description:
      "Sizes by importance: tiny connective words, one huge key word in mint, one serif italic word in yellow, staggered lines; each word blurs in as spoken. Premium explainers and founder talks.",
    tags: ["captions", "subtitles", "editorial", "mixed-scale", "serif", "italic", "hierarchy", "blur-in", "premium"],
    inspiredBy: ["Editorial mixed-scale caption layouts (user's reference grid of 15, method only)"],
  },
  "clean-sentence": {
    title: "Clean sentence",
    description:
      'Quiet sentence-case Inter with a thin dark outline; up to 6 words, each brightening from dim to white as spoken. `active.fill: "switch"` (`cleanSentenceSwitchPreset`) instead shows the page in white and switches each word to the accent in one frame as it is spoken, where it stays. Calm interviews, tutorials, long talk.',
    tags: [
      "captions",
      "subtitles",
      "minimal",
      "clean",
      "sentence-case",
      "calm",
      "interview",
      "tutorial",
      "karaoke",
      "colour fill",
      "switch",
    ],
    inspiredBy: [
      "Minimal broadcast-style subtitles with word-by-word fill (method only)",
      "abdulah 34.0-36.5 s: 4-5 white serif words a line, each turning accent in one frame as spoken (steps(1))",
    ],
  },
  "speech-ribbon": {
    title: "Speech ribbon",
    description:
      "Subtitle lines reveal in sequence. A warm sweep follows the stressed word or its measured syllables. Use performance analysis to select emphasis and tracked rectangles to clear faces and graphics through each phrase.",
    tags: ["captions", "speech", "syllables", "interview", "editorial", "tracked", "accent"],
    inspiredBy: [],
  },
  "single-punch": {
    title: "Single-word punch",
    description:
      "One huge condensed word at a time, slammed in from scale; key words yellow. Hooks, fast cuts, the first two seconds.",
    tags: ["captions", "subtitles", "single-word", "one-word", "huge", "condensed", "slam", "hook", "fast"],
    inspiredBy: ["One-word-at-a-time hook captions (method only)"],
  },
  typewriter: {
    title: "Typewriter",
    description:
      "Monospaced words typed on as they are spoken, with a yellow block cursor, on a black box that grows with each line. Tech, coding and story beats.",
    tags: ["captions", "subtitles", "typewriter", "mono", "cursor", "type-on", "box", "tech"],
    inspiredBy: ["Typewriter caption effect with cursor (method only)"],
  },
  "haze-soft": {
    title: "Haze soft",
    description:
      "Sentence-case grotesk (Inter Tight ExtraBold) in white on a soft shadow; each word condenses out of a short cool haze as it is spoken (7 frames: blur to sharp, a 0.25 em rise, a pale tint settling to white). 4 words a page. Calm explainers, wellness, product stories.",
    tags: [
      "captions",
      "subtitles",
      "sentence-case",
      "haze",
      "blur-in",
      "condense",
      "soft",
      "calm",
      "per-word",
      "premium",
    ],
    inspiredBy: ["Agent Bros. type effects plan 2026-12 (behaviour spec, clean-room)"],
  },
  "neon-sign": {
    title: "Neon sign",
    description:
      "Condensed white caps with a black outline that strike on like neon tubes as they are spoken (6 frames with one seeded dropout); only the spoken word glows hot pink #FF3EA5. 3 words a page. Night-life, music, gaming and bold hooks.",
    tags: [
      "captions",
      "subtitles",
      "uppercase",
      "condensed",
      "neon",
      "glow",
      "flicker",
      "pink",
      "active-word",
      "night",
    ],
    inspiredBy: ["Agent Bros. type effects plan 2026-12 (behaviour spec, clean-room)"],
    sample: "ru",
  },
  "ghost-ink": {
    title: "Ghost ink",
    description:
      "The whole page appears at once in a dim ghost tone (35%); each word ink-fills to full white from left to right in 4 frames as it is spoken, a feathered horizontal wipe with no reflow. 6 words a page. Read-along tutorials, interviews, quotes and lyrics.",
    tags: ["captions", "subtitles", "sentence-case", "read-along", "karaoke", "ink", "wipe", "fill", "ghost", "calm"],
    inspiredBy: ["Agent Bros. type effects plan 2026-12 (behaviour spec, clean-room)"],
  },
};

const defaults = (id: CaptionPresetId): CaptionStyleProps => {
  const sample = ENTRIES[id].sample === "ru";
  return captionStyleSchema.parse({
    ...CAPTION_PRESETS[id],
    words: sample ? SAMPLE_RU : SAMPLE_EN,
    language: sample ? "ru" : "en",
    keywords: id === "keyword-colour" ? [{ word: "fix", emoji: "🔧" }] : [],
  });
};

type CaptionBlock = { component: React.FC<never>; schema: z.ZodType; defaultProps: Record<string, unknown> };

/**
 * Caption blocks a timeline can select by `captionStyle.profile`: every preset, and the four profiles saved before the
 * presets, drawn by their closest preset (`LEGACY_CAPTION_PROFILES`).
 */
export const captionBlocks = Object.fromEntries(
  [
    ...(Object.keys(CAPTION_PRESETS) as CaptionPresetId[]),
    ...(Object.keys(LEGACY_CAPTION_PROFILES) as LegacyCaptionProfileId[]),
  ].map((id) => [
    id,
    {
      component: StyledCaptions as React.FC<never>,
      schema: captionStyleSchema as z.ZodType,
      defaultProps: resolveCaptionProps(id),
    },
  ]),
) as Record<CaptionPresetId | LegacyCaptionProfileId, CaptionBlock>;
export type CaptionBlockId = keyof typeof captionBlocks;

const presets: LibraryItem[] = (Object.keys(CAPTION_PRESETS) as CaptionPresetId[]).map((id) =>
  defineItem({
    id: `caption-${id}`,
    category: "captions",
    title: ENTRIES[id].title,
    description: `${ENTRIES[id].description} ${SHARED_DOC}`,
    tags: ENTRIES[id].tags,
    component: StyledCaptionsPreview,
    schema: captionStyleSchema,
    defaultProps: defaults(id),
    durationInFrames: DURATION,
    formats: [...FORMATS],
    inspiredBy: [
      ...ENTRIES[id].inspiredBy,
      "remotion: @remotion/captions createTikTokStyleCaptions (MIT, used as a dependency)",
    ],
    importPath: "src/motion/library/captions/Captions",
    usage: `<StyledCaptions {...CAPTION_PRESETS["${id}"]} words={wordsFromTranscript(transcript)} startOffsetSec={clipStartSec} /> (or the timeline: {"type":"caption-style","style":{"profile":"${id}"}})`,
    cues: (p) => captionCues(p),
  }),
);

const phraseDefaults = captionStyleSchema.parse({
  ...CAPTION_PRESETS["clean-sentence"],
  language: "ru",
  maxWords: 5,
  active: { ...CAPTION_PRESETS["clean-sentence"].active, upcomingOpacity: 1 },
  emphasis: { source: "marked", recolour: true, scale: 1, serif: false },
  accent: "#EBCF8D",
  keywords: [],
  words: [
    { text: "Сначала", start: 0.26, end: 0.62, speaker: "A" },
    { text: "мы", start: 0.63, end: 0.73, speaker: "A" },
    { text: "слышим.", start: 0.74, end: 1.28, speaker: "A" },
    { text: "Потом", start: 2.04, end: 2.35, speaker: "A" },
    { text: "замечаем", start: 2.36, end: 2.9, speaker: "A" },
    { text: "паузу.", start: 2.91, end: 3.31, speaker: "A", emphasis: true },
  ],
  phrasing: { breakAt: [2.04], pauseMs: 420, tailSec: 0.24 },
});

export const items: LibraryItem[] = [
  defineItem({
    id: "caption-phrase-hold",
    category: "captions",
    title: "Phrased interview captions",
    description:
      "A phrase holds in place and leaves room for the next voice or silence. Add editorial boundaries and an optional single marked emphasis to the timed words.",
    tags: ["captions", "interview", "silence", "phrase", "speech", "editorial"],
    component: StyledCaptionsPreview,
    schema: captionStyleSchema,
    defaultProps: phraseDefaults,
    durationInFrames: DURATION,
    formats: [...FORMATS],
    importPath: "src/motion/library/captions/Captions",
    usage:
      '<StyledCaptions {...CAPTION_PRESETS["clean-sentence"]} words={words} phrasing={{ breakAt: boundaries, pauseMs: 420, tailSec: 0.25 }} /> or set the same phrasing in the options of the clean-sentence timeline profile.',
    cues: captionCues,
  }),
  ...presets,
];
