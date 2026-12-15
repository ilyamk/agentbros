import { MINIMAX_EMOTIONS, type MinimaxEmotion } from "./fal-run";

/**
 * One vocabulary for how a line is read, whatever engine reads it. A script's `tone` is plain words (`warm`,
 * `quiet, a little sad`); each engine gets it in the form it understands, or not at all, and then the caller says so.
 */
export const VOICE_ENGINES = [
  "elevenlabs",
  "fish",
  "minimax",
  "voxcpm2",
  "chatterbox",
  "higgs3",
  "qwen3-tts",
  "zonos3",
] as const;
export type VoiceEngine = (typeof VOICE_ENGINES)[number];

export type Direction = {
  /** The text to send, with the direction written into it where the engine reads it there. */
  text: string;
  emotion?: MinimaxEmotion;
  /** Chatterbox: how far the delivery moves from neutral (0.5). */
  exaggeration?: number;
  /** The engine cannot act on this tone: the line is read plainly. */
  dropped?: true;
};

type Feeling = { feeling: MinimaxEmotion; words: RegExp; energy: number };
const FEELINGS: Feeling[] = [
  { feeling: "surprised", words: /surpris|amaz|astonish|curious|удивл|изумл|любопыт/iu, energy: 0.7 },
  { feeling: "angry", words: /angr|furious|annoy|зл|гнев|раздраж/iu, energy: 0.85 },
  { feeling: "fearful", words: /afraid|fear|anxious|nervous|worr|испуг|страх|тревож/iu, energy: 0.65 },
  { feeling: "disgusted", words: /disgust|отвращ|брезгл/iu, energy: 0.65 },
  { feeling: "sad", words: /\bsad|sorrow|melanchol|regret|груст|печал|сожал/iu, energy: 0.4 },
  {
    feeling: "happy",
    words: /happ|joy|cheer|excit|warm|playful|friendly|рад|весел|тепл|тёпл|воодуш|дружел/iu,
    energy: 0.7,
  },
  {
    feeling: "neutral",
    words: /neutral|calm|matter-of-fact|serious|quiet|спокой|нейтрал|серь[её]з|тих/iu,
    energy: 0.35,
  },
];

const plain = (tone: string) => tone.trim().replace(/^\[|\]$/g, "");
export const feelingOf = (tone: string): Feeling | undefined => FEELINGS.find((f) => f.words.test(tone));

const HIGGS: Partial<Record<MinimaxEmotion, string>> = {
  happy: "enthusiasm",
  sad: "sadness",
  angry: "anger",
  fearful: "fear",
  disgusted: "disgust",
  surprised: "surprise",
};

export function directLine(engine: VoiceEngine, text: string, tone?: string): Direction {
  if (!tone) return { text };
  const words = plain(tone);
  const feeling = feelingOf(words);
  switch (engine) {
    case "elevenlabs":
    case "fish":
      return { text: `[${words}] ${text}` };
    case "voxcpm2":
      return { text: `(${words})${text}` };
    case "minimax":
      return feeling ? { text, emotion: feeling.feeling } : { text, dropped: true };
    case "chatterbox":
      return feeling ? { text, exaggeration: feeling.energy } : { text, dropped: true };
    case "higgs3": {
      const tag = feeling && HIGGS[feeling.feeling];
      return tag ? { text: `<|emotion:${tag}|>${text}` } : { text, dropped: true };
    }
    default:
      return { text, dropped: true };
  }
}

/** A chapter read as one take: engines that read directions in the text get each line's own; the rest get one for all. */
export function directTake(engine: VoiceEngine, lines: { text: string; tone?: string }[]): Direction {
  const inline = engine === "elevenlabs" || engine === "fish" || engine === "higgs3";
  if (inline) {
    const parts = lines.map((line) => directLine(engine, line.text.trim(), line.tone));
    return {
      text: parts.map((part) => part.text).join(" "),
      ...(parts.some((part) => part.dropped) ? { dropped: true as const } : {}),
    };
  }
  const tones = [...new Set(lines.map((line) => line.tone))];
  const text = lines.map((line) => line.text.trim()).join(" ");
  if (tones.length === 1) return directLine(engine, text, tones[0]);
  return { text, dropped: true };
}

export const isMinimaxEmotion = (value: string | undefined): value is MinimaxEmotion =>
  MINIMAX_EMOTIONS.some((emotion) => emotion === value);
