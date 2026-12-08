import { createHash } from "node:crypto";
import type { FxBeat } from "../../types/fx-plan";
import type { ClockWord } from "./words";

/**
 * Deterministic beat marking for `fx:plan`: what a word list shows on its face (numbers, negations, questions,
 * enumerations, calls to action, the hook, long explanations). Meaning the words do not show (a story turn, a
 * punchline, an emotion, proof) is the reel-editor agent's, which confirms, corrects or drops every beat here.
 * English and Russian word lists; other languages get the punctuation- and timing-based beats only.
 */

/** A sentence ends at terminal punctuation or a pause of at least this long. */
export const SENTENCE_PAUSE_SEC = 0.45;
export const HOOK_SEC = 3;
export const EXPLANATION_SEC = 4;

const norm = (text: string) =>
  text
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%]+$/gu, "");

const NUMBER_WORDS = new Set([
  ..."one two three four five six seven eight nine ten eleven twelve fifteen twenty thirty forty fifty hundred thousand million billion percent half double triple twice".split(
    " ",
  ),
  ..."один одна одно два две три четыре пять шесть семь восемь девять десять двадцать тридцать сорок пятьдесят сто двести тысяча тысячи тысяч миллион миллиона миллионов миллиард процент процента процентов половина половину вдвое втрое".split(
    " ",
  ),
]);
const NEGATIONS = new Set([
  ..."not no never don't doesn't didn't isn't aren't wasn't won't can't cannot nothing nobody stop wrong myth".split(
    " ",
  ),
  ..."не нет никогда ничего никто нельзя хватит перестаньте миф ошибка".split(" "),
]);
const ORDINALS = new Set([
  ..."first second third fourth fifth firstly secondly thirdly finally".split(" "),
  ..."во-первых во-вторых в-третьих в-четвертых первое второе третье четвертое первый второй третий наконец".split(" "),
]);
const CTA_STEMS = [
  "subscribe",
  "follow",
  "link",
  "comment",
  "save",
  "share",
  "dm",
  "подпиш",
  "ссылк",
  "коммент",
  "сохран",
  "поделит",
  "переходи",
  "пиши",
  "напиши",
];

export const isNumberWord = (text: string) => /\d/.test(text) || NUMBER_WORDS.has(norm(text));
export const isNegation = (text: string) => NEGATIONS.has(norm(text));
export const isOrdinal = (text: string) => ORDINALS.has(norm(text));
export const isCta = (text: string) => CTA_STEMS.some((stem) => norm(text).startsWith(stem));

/** Words in output order, split into sentences at terminal punctuation or a pause. */
export function sentencesOf(words: readonly ClockWord[], fps: number): ClockWord[][] {
  const sorted = [...words].sort((a, b) => a.start - b.start);
  const sentences: ClockWord[][] = [];
  let current: ClockWord[] = [];
  sorted.forEach((word, index) => {
    current.push(word);
    const next = sorted[index + 1];
    const ends = /[.!?…]["»”)]*$/.test(word.text.trim());
    const pause = next ? (next.start - word.end) / fps >= SENTENCE_PAUSE_SEC : true;
    if (ends || pause) {
      sentences.push(current);
      current = [];
    }
  });
  if (current.length) sentences.push(current);
  return sentences;
}

/** sha256 of the timeline's words in output order (id and text): what a plan's word ids refer to. */
export function transcriptHashOf(words: readonly ClockWord[]): string {
  const rows = [...words].sort((a, b) => a.start - b.start || a.id.localeCompare(b.id)).map((w) => [w.id, w.text]);
  return `sha256:${createHash("sha256").update(JSON.stringify(rows)).digest("hex")}`;
}

export type MarkedBeat = FxBeat & { text: string; startFrame: number };

/** The beats a word list shows, in output order, each with `source: "auto"` and its quoted words. */
export function markBeats(words: readonly ClockWord[], fps: number): MarkedBeat[] {
  const sentences = sentencesOf(words, fps);
  const all = sentences.flat();
  const beats: Omit<MarkedBeat, "id">[] = [];
  const quote = (from: ClockWord, to: ClockWord) =>
    all
      .slice(all.indexOf(from), all.indexOf(to) + 1)
      .map((word) => word.text)
      .join(" ");
  const add = (kind: FxBeat["kind"], from: ClockWord, to: ClockWord, items?: [string, string][]) =>
    beats.push({
      kind,
      words: [from.id, to.id],
      ...(items ? { items } : {}),
      source: "auto",
      text: quote(from, to),
      startFrame: from.start,
    });

  // The hook: the opening words up to 3 s, at least the first sentence's first word.
  if (all.length) {
    const first = all[0]!;
    const inHook = all.filter((word) => word.start - first.start < HOOK_SEC * fps);
    add("hook", first, inHook[inHook.length - 1] ?? first);
  }

  for (const sentence of sentences) {
    const head = sentence[0]!,
      tail = sentence[sentence.length - 1]!;
    let marked = false;
    if (tail.text.trim().endsWith("?")) {
      add("question", head, tail);
      marked = true;
    }
    const cta = sentence.some((word) => isCta(word.text));
    if (cta) {
      add("cta", head, tail);
      marked = true;
    }
    for (let index = 0; index < sentence.length; index += 1) {
      const word = sentence[index]!;
      if (isNumberWord(word.text)) {
        let end = index;
        while (end + 1 < sentence.length && isNumberWord(sentence[end + 1]!.text)) end += 1;
        // The unit after a number ("10 times", "три клиента") belongs to it.
        const unit = sentence[end + 1];
        add("number", word, unit ?? sentence[end]!);
        index = end;
        marked = true;
      } else if (isNegation(word.text) && !cta) {
        // "Subscribe so you don't miss it" is a call to action, not a myth to stamp.
        add("negation", word, sentence[index + 1] ?? word);
        marked = true;
      }
    }
    if (!marked && (tail.end - head.start) / fps >= EXPLANATION_SEC) add("explanation", head, tail);
  }

  // Enumerations: two or more ordinals within 30 s make a list, each item from its ordinal to its sentence's end.
  const ordinals = sentences.flatMap((sentence) =>
    sentence.filter((word) => isOrdinal(word.text)).map((word) => ({ word, end: sentence[sentence.length - 1]! })),
  );
  let run: typeof ordinals = [];
  const flush = () => {
    if (run.length >= 2)
      add(
        "list",
        run[0]!.word,
        run[run.length - 1]!.end,
        run.map((item) => [item.word.id, item.end.id]),
      );
    run = [];
  };
  for (const item of ordinals) {
    if (run.length && (item.word.start - run[0]!.word.start) / fps > 30) flush();
    run.push(item);
  }
  flush();

  return beats
    .sort((a, b) => a.startFrame - b.startFrame || a.kind.localeCompare(b.kind))
    .map((beat, index) => ({ id: `b${index + 1}`, ...beat }));
}
