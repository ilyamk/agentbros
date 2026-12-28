import { compileSpeechCues } from "../elevenlabs/direction";

/**
 * Speech for a walkthrough take read as one piece (RFC 0008): the beats' lines joined into one approved text, each
 * beat's `tone` as an audio tag at its start and `voice.pronunciations` as inline IPA (eleven_v4), then the provider's
 * word alignment cut back into beats at the silences between them. A one-beat chapter is the per-line case.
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
 * cuts between two beats in the silence that separates them. Returns each beat's window in the take and its
 * words relative to that window.
 */
export function splitTake(words: AlignedWord[], lines: SpeechLine[], durationSec: number, sound?: TakeSound) {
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
  return windows(pieces, durationSec, sound);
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
export function splitHeardTake(words: AlignedWord[], lines: SpeechLine[], durationSec: number, sound?: TakeSound) {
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
  return windows(pieces, durationSec, sound);
}

/** A take's loudness: one level in dB for every `stepSec` from its start. */
export type TakeSound = { levels: number[]; stepSec: number };

/** Mono samples to 5 ms levels. */
export function takeSound(samples: Float32Array, sampleRate: number): TakeSound {
  const step = Math.round(sampleRate / 200);
  const levels = Array.from({ length: Math.floor(samples.length / step) }, (_, i) => {
    let sum = 0;
    for (let k = i * step; k < (i + 1) * step; k++) sum += samples[k]! * samples[k]!;
    return 10 * Math.log10(sum / step + 1e-12);
  });
  return { levels, stepSec: step / sampleRate };
}

/** How far a silence may lie from where the word times put the cut, and how short it may be. */
const BEFORE_SEC = 0.45;
const AFTER_SEC = 0.3;
const SILENCE_SEC = 0.04;
/** Silence is this far under the take's loud speech. */
const UNDER_SPEECH_DB = 32;

/**
 * The middle of the real silence next to `at`. Word times from a provider or a recogniser run up to a few hundred
 * milliseconds late, so the point halfway between two words can lie inside the second one: its first sound then stays
 * in the beat before and is heard alone when the film pauses between the beats. Undefined when nothing near is silent.
 */
export function silenceNear({ levels, stepSec }: TakeSound, at: number, from: number, to: number) {
  const loud = [...levels].sort((a, b) => a - b)[Math.floor(levels.length * 0.95)] ?? 0;
  const last = Math.min(levels.length, Math.floor(Math.min(to, at + AFTER_SEC) / stepSec));
  let best: { middle: number; score: number } | undefined;
  let start: number | undefined;
  for (let i = Math.max(0, Math.ceil(Math.max(from, at - BEFORE_SEC) / stepSec)); i <= last; i++) {
    const quiet = i < last && levels[i]! < loud - UNDER_SPEECH_DB;
    if (quiet) start ??= i;
    else if (start !== undefined) {
      const [a, b] = [start * stepSec, i * stepSec];
      start = undefined;
      if (b - a < SILENCE_SEC - 1e-9) continue;
      const away = at >= a && at <= b ? 0 : Math.min(Math.abs(a - at), Math.abs(b - at));
      // A real pause between sentences wins over the short closure of a consonant that happens to be nearer.
      const score = away - Math.min(b - a, 0.4) / 2;
      if (!best || score < best.score) best = { middle: (a + b) / 2, score };
    }
  }
  return best?.middle;
}

/** A piece of a word is shorter than this, and stands between silences at least this long. */
const STRAY_SEC = [0.015, 0.16] as const;
const ALONE_SEC = 0.18;
/** A breath before a line is noise near the silence threshold; a piece of a word comes closer to speech than this. */
const BREATH_DB = 26;

/**
 * Sounds too short to be a word that stand alone in a beat's take: what a cut through a word leaves behind, heard as a
 * stutter. The take's edges count as silence, since the film pauses between beats.
 */
export function strayPieces({ levels, stepSec }: TakeSound): { at: number; sec: number }[] {
  const loud = [...levels].sort((a, b) => a - b)[Math.floor(levels.length * 0.95)] ?? 0;
  const sounds: { from: number; to: number }[] = [];
  levels.forEach((level, i) => {
    if (level < loud - UNDER_SPEECH_DB) return;
    const last = sounds.at(-1);
    if (last && (i - last.to) * stepSec < ALONE_SEC) last.to = i + 1;
    else sounds.push({ from: i, to: i + 1 });
  });
  if (sounds.length < 2) return [];
  return sounds
    .filter(({ from, to }) => levels.slice(from, to).some((level) => level > loud - BREATH_DB))
    .map(({ from, to }) => ({ at: from * stepSec, sec: (to - from) * stepSec }))
    .filter(({ sec }) => sec >= STRAY_SEC[0] - 1e-9 && sec < STRAY_SEC[1]);
}

/**
 * Each beat's window and its words relative to that window. Two beats are cut in the silence between them when the
 * take's `sound` is given, and never through a word; from word times alone, halfway through the pause they claim.
 */
function windows(pieces: { beat: string; words: AlignedWord[] }[], durationSec: number, sound?: TakeSound) {
  const cuts = pieces.slice(1).map((piece, i) => {
    const before = pieces[i]!.words;
    const at = (before.at(-1)!.end + piece.words[0]!.start) / 2;
    if (!sound) return at;
    const cut = silenceNear(sound, at, before[0]!.start, piece.words.at(-1)!.end);
    if (cut === undefined)
      throw new Error(
        `No silence between beats ${pieces[i]!.beat} and ${piece.beat} near ${at.toFixed(2)} s: a cut there would split a word; re-voice the take`,
      );
    return cut;
  });
  return pieces.map((piece, i) => {
    const from = cuts[i - 1] ?? 0;
    const to = cuts[i] ?? durationSec;
    return {
      beat: piece.beat,
      from,
      to,
      words: piece.words.map((w) => ({
        text: w.text,
        start: Math.max(0, w.start - from),
        end: Math.min(to, w.end) - from,
      })),
    };
  });
}
