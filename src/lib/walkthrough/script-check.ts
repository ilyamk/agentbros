import { isPaidVoice, textFor, voiceFor, type Walkthrough, type WalkthroughBeat } from "../../types/walkthrough";

/**
 * Craft checks on a walkthrough script (playbooks/screen-walkthrough): the writing rules a reviewer would otherwise
 * catch by ear, made mechanical so they run before anything is voiced and again on the real takes. Every finding is a
 * warning: the script stays valid, the user decides.
 *
 * - `brief`: no `brief` (audience, goal, call to action) to judge the lines against.
 * - `research`: no `walkthrough/research.md`, the product study the script is written from.
 * - `hook`: the first line explains over a still screen, or runs past {@link HOOK_MAX_SEC}.
 * - `static`: a line longer than {@link STATIC_MAX_SEC} with nothing moving (no action, mark or focus).
 * - `pace`: a line spoken faster than the locale's rate allows, or too long to follow in one breath.
 * - `pronounce`: a brand or foreign word the paid voice may misread, with no entry in `pronunciations`.
 * - `cta`: the brief names a call to action but the last line does not carry its words.
 * - `vector`: the scenario data loads a raster image (a path to .png, .jpg, .webp, .gif) for something that is not a
 *   wallpaper, photograph, avatar, thumbnail or screenshot: icons, logos and text are vector (`pnpm logo:find`).
 */

export type ScriptFinding = { rule: string; beat?: string; message: string };

/** Comfortable narration rates, in words a second; above 1.2 times this a line is rushed. */
export const WORDS_PER_SEC: Record<string, number> = { en: 2.5, ru: 2.2, de: 2.2, fr: 2.5, es: 2.6 };
const DEFAULT_RATE = 2.4;
export const rateFor = (locale: string) => WORDS_PER_SEC[locale.split("-")[0]!] ?? DEFAULT_RATE;

export const HOOK_MAX_SEC = 6;
export const STATIC_MAX_SEC = 2.5;
/** A line above this many words is hard to follow and to anchor; split it into two beats. */
export const LINE_MAX_WORDS = 30;
const RUSHED = 1.2;

const wordsOf = (text: string) => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
const bare = (word: string) => word.replace(/[^\p{L}\p{N}'’-]+/gu, "").replace(/^[-'’]+|[-'’]+$/g, "");
const moves = (beat: WalkthroughBeat) => beat.actions.length > 0 || beat.marks.length > 0 || Boolean(beat.focus);

/** Words the voice may misread: the product's name, all-caps words and, in a non-Latin locale, any Latin word. */
export const pronunciationCandidates = (script: Walkthrough, locale: string): string[] => {
  const nonLatin = (text: string) => /[^\p{Script=Latin}\p{N}\s\p{P}\p{S}]/u.test(text);
  const found = new Set<string>();
  for (const word of wordsOf(script.product.name).map(bare)) if (word.length > 1) found.add(word);
  for (const chapter of script.chapters)
    for (const beat of chapter.beats) {
      const line = textFor(beat.say, locale) ?? "";
      const foreign = nonLatin(line);
      for (const raw of wordsOf(line)) {
        const word = bare(raw);
        if (word.length < 2 || /^\p{N}+$/u.test(word)) continue;
        const caps = /^\p{Lu}[\p{Lu}\p{N}]+$/u.test(word);
        const latin = /^\p{Script=Latin}[\p{Script=Latin}\p{N}'’-]*$/u.test(word);
        if (caps || (foreign && latin)) found.add(word);
      }
    }
  return [...found];
};

export type CheckInput = {
  locale: string;
  /** Whether walkthrough/research.md exists. */
  hasResearch: boolean;
  /** Real takes, beat id to spoken seconds; without them durations are estimated at the locale's rate. */
  takes?: Record<string, number>;
};

export const checkScript = (script: Walkthrough, input: CheckInput): ScriptFinding[] => {
  const { locale } = input;
  const rate = rateFor(locale);
  const findings: ScriptFinding[] = [];
  const secondsOf = (beat: WalkthroughBeat, words: number) => input.takes?.[beat.id] ?? words / rate;

  if (!script.brief)
    findings.push({
      rule: "brief",
      message: "no brief: write audience, goal, values and cta in walkthrough.json before the lines",
    });
  if (!input.hasResearch)
    findings.push({
      rule: "research",
      message:
        "no walkthrough/research.md: study the product first (what it does, for whom, the values and the moment they land, its exact labels)",
    });

  const first = script.chapters[0]!.beats[0]!;
  const firstWords = wordsOf(textFor(first.say, locale) ?? "").length;
  if (!moves(first))
    findings.push({
      rule: "hook",
      beat: first.id,
      message: "the opening line explains over a still screen; open on the result or act in the first line",
    });
  if (secondsOf(first, firstWords) > HOOK_MAX_SEC)
    findings.push({
      rule: "hook",
      beat: first.id,
      message: `the opening line runs ${secondsOf(first, firstWords).toFixed(1)} s; land the hook within ${HOOK_MAX_SEC} s`,
    });

  for (const chapter of script.chapters)
    for (const beat of chapter.beats) {
      const words = wordsOf(textFor(beat.say, locale) ?? "").length;
      const seconds = secondsOf(beat, words);
      if (!moves(beat) && seconds > STATIC_MAX_SEC)
        findings.push({
          rule: "static",
          beat: beat.id,
          message: `${seconds.toFixed(1)} s of voice over a still screen; hover what it names or add a mark`,
        });
      if (words > LINE_MAX_WORDS)
        findings.push({
          rule: "pace",
          beat: beat.id,
          message: `${words} words in one line; split it above ${LINE_MAX_WORDS}`,
        });
      const take = input.takes?.[beat.id];
      if (take && words / take > rate * RUSHED)
        findings.push({
          rule: "pace",
          beat: beat.id,
          message: `spoken at ${(words / take).toFixed(1)} words a second (comfortable: ${rate} for ${locale}); cut words or slow the voice`,
        });
    }

  const voice = voiceFor(script, locale);
  if (isPaidVoice(voice.engine) || voice.engine === "clone") {
    const known = new Set(Object.keys(voice.pronunciations ?? {}).map((w) => w.toLowerCase()));
    const missing = pronunciationCandidates(script, locale).filter((w) => !known.has(w.toLowerCase()));
    if (missing.length)
      findings.push({
        rule: "pronounce",
        message: `check how the voice reads ${missing.join(", ")}; ${
          voice.engine === "elevenlabs"
            ? "add IPA to voice.pronunciations (eleven_v4) where it misreads"
            : "where it misreads, reword the line or use eleven_v4, the only voice here that takes IPA"
        }`,
      });
  }

  const cta = textFor(script.brief?.cta, locale);
  if (cta) {
    const lastChapter = script.chapters.at(-1)!;
    const last = lastChapter.beats.at(-1)!;
    const line = (textFor(last.say, locale) ?? "").toLowerCase();
    const key = wordsOf(cta)
      .map((w) => bare(w).toLowerCase())
      .filter((w) => w.length > 3);
    if (key.length && !key.some((w) => line.includes(w)))
      findings.push({
        rule: "cta",
        beat: last.id,
        message: `the brief's call to action ("${cta}") is not in the last line`,
      });
  }
  for (const [where, data] of [
    ["source.data", script.source.data],
    ...script.chapters.map((c) => [`chapters.${c.id}.data`, c.data] as const),
  ] as const)
    for (const found of rasterPaths(data, where))
      findings.push({
        rule: "vector",
        message: `${found} is a raster; icons and logos must be vector: find the real one with pnpm logo:find --name <brand>`,
      });
  return findings;
};

/** Keys whose images may be raster: pictures of the world, not drawn interface. */
const RASTER_ALLOWED = /wallpaper|photo|avatar|thumb|screenshot|background|cover|poster|picture/i;
const RASTER_PATH = /^(?:projects|shared|https?:)\/?.*\.(?:png|jpe?g|webp|gif|bmp|tiff?)(?:\?.*)?$/i;

/** Paths to raster files in a scenario's data, as `where.key.path`, outside the keys that may hold photographs. */
export const rasterPaths = (value: unknown, where: string): string[] => {
  if (typeof value === "string") return RASTER_PATH.test(value) && value.includes("/") ? [`${where} (${value})`] : [];
  if (Array.isArray(value)) return value.flatMap((item, i) => rasterPaths(item, `${where}[${i}]`));
  if (value && typeof value === "object")
    return Object.entries(value).flatMap(([key, item]) =>
      RASTER_ALLOWED.test(key) ? [] : rasterPaths(item, `${where}.${key}`),
    );
  return [];
};

export const formatFinding = (f: ScriptFinding) => `${f.rule}${f.beat ? ` (beat ${f.beat})` : ""}: ${f.message}`;
