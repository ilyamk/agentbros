import { compileSpeechCues } from "../elevenlabs/direction";

/**
 * Speech for a walkthrough take read as one piece (RFC 0008): the beats' lines joined into one approved text, each
 * beat's `tone` as an audio tag at its start and `voice.pronunciations` as inline IPA (eleven_v4), then the provider's
 * word alignment cut back into beats at the pauses between them. A one-beat chapter is the per-line case.
 */
export type SpeechLine = { beat: string; text: string; tone?: string };
export type BeatSpan = { beat: string; start: number; end: number };
export type AlignedWord = { text: string; start: number; end: number };

const SEPARATOR = " ";
const letters = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function chapterSpeech(lines: SpeechLine[], pronunciations: Record<string, string> = {}) {
  let approvedText = "";
  const spans: BeatSpan[] = [];
  for (const line of lines) {
    if (approvedText) approvedText += SEPARATOR;
    const start = approvedText.length;
    approvedText += line.text.trim();
    spans.push({ beat: line.beat, start, end: approvedText.length });
  }
  const cues = lines.flatMap((line, i) =>
    line.tone ? [{ offset: spans[i]!.start, direction: line.tone.replace(/^\[|\]$/g, "") }] : [],
  );
  const inline = Object.entries(pronunciations)
    .flatMap(([word, ipa]) =>
      [...approvedText.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])${escape(word)}(?![\\p{L}\\p{N}])`, "gu"))].map(
        (match) => ({ start: match.index!, end: match.index! + word.length, ipa: ipa.replace(/^\/|\/$/g, "") }),
      ),
    )
    .sort((a, b) => a.start - b.start);
  const directedText = compileSpeechCues(approvedText, cues, inline);
  return { approvedText, directedText, pronunciations: inline, spans };
}

/**
 * Splits a whole take's words into beats by the letters each beat's line holds (punctuation, tags and IPA aside), and
 * cuts between two beats halfway through the pause that separates them. Returns each beat's window in the take and its
 * words relative to that window.
 */
export function splitTake(words: AlignedWord[], lines: SpeechLine[], durationSec: number) {
  const spoken = words.filter((w) => letters(w.text) && !/^\[.*\]$/.test(w.text.trim()) && !w.text.includes("/"));
  const pieces: { beat: string; words: AlignedWord[] }[] = [];
  let cursor = 0;
  for (const line of lines) {
    const need = letters(line.text).length;
    const taken: AlignedWord[] = [];
    let have = 0;
    while (cursor < spoken.length && have < need) {
      const word = spoken[cursor++]!;
      taken.push(word);
      have += letters(word.text).length;
    }
    if (!taken.length) throw new Error(`The take has no words for beat ${line.beat}`);
    pieces.push({ beat: line.beat, words: taken });
  }
  if (cursor < spoken.length)
    throw new Error(`The take has ${spoken.length - cursor} more word(s) than the lines: re-voice it`);
  return windows(pieces, durationSec);
}

const similarity = (a: string, b: string) => {
  if (a === b) return 1;
  let same = 0;
  while (same < Math.min(a.length, b.length) && a[same] === b[same]) same++;
  return same / Math.max(a.length, b.length);
};

/**
 * The same cut for a take whose words come from a recogniser, not from the voice's own alignment: what was heard can
 * differ from the script (`5` for `five`, a misheard name), so heard words are aligned to the script's words first and
 * each goes to the beat of the word it matched. An unmatched word stays with the one before it.
 */
export function splitHeardTake(words: AlignedWord[], lines: SpeechLine[], durationSec: number) {
  const heard = words.filter((word) => letters(word.text));
  const script = lines.flatMap((line, beat) =>
    line.text
      .split(/\s+/)
      .filter((word) => letters(word))
      .map((word) => ({ beat, word: letters(word) })),
  );
  const GAP = 0.6;
  const cost = Array.from({ length: heard.length + 1 }, (_, i) =>
    Array.from({ length: script.length + 1 }, (_, j) => (i === 0 ? j * GAP : j === 0 ? i * GAP : 0)),
  );
  const swap = (i: number, j: number) => 1 - similarity(letters(heard[i - 1]!.text), script[j - 1]!.word);
  for (let i = 1; i <= heard.length; i++)
    for (let j = 1; j <= script.length; j++)
      cost[i]![j] = Math.min(cost[i - 1]![j - 1]! + swap(i, j), cost[i - 1]![j]! + GAP, cost[i]![j - 1]! + GAP);
  const beatOf = new Array<number | undefined>(heard.length);
  let matched = 0;
  for (let i = heard.length, j = script.length; i > 0 && j > 0;) {
    if (cost[i]![j] === cost[i - 1]![j - 1]! + swap(i, j)) {
      beatOf[i - 1] = script[j - 1]!.beat;
      if (swap(i, j) < 0.5) matched++;
      i--;
      j--;
    } else if (cost[i]![j] === cost[i - 1]![j]! + GAP) i--;
    else j--;
  }
  if (matched < script.length * 0.6)
    throw new Error(
      `Only ${matched} of ${script.length} script words were heard in the take: listen to it and re-voice it`,
    );
  const pieces = lines.map((line) => ({ beat: line.beat, words: [] as AlignedWord[] }));
  let beat = 0;
  heard.forEach((word, i) => {
    beat = beatOf[i] ?? beat;
    pieces[beat]!.words.push(word);
  });
  const silent = pieces.find((piece) => !piece.words.length);
  if (silent) throw new Error(`No words of beat ${silent.beat} were heard in the take: re-voice it`);
  return windows(pieces, durationSec);
}

/** Each beat's window, cut halfway through the pause between two beats, and its words relative to that window. */
function windows(pieces: { beat: string; words: AlignedWord[] }[], durationSec: number) {
  return pieces.map((piece, i) => {
    const prev = pieces[i - 1];
    const next = pieces[i + 1];
    const from = prev ? (prev.words.at(-1)!.end + piece.words[0]!.start) / 2 : 0;
    const to = next ? (piece.words.at(-1)!.end + next.words[0]!.start) / 2 : durationSec;
    return {
      beat: piece.beat,
      from,
      to,
      words: piece.words.map((w) => ({ text: w.text, start: w.start - from, end: w.end - from })),
    };
  });
}
