/**
 * Names of finished videos and their sidecars. One stem per video:
 *
 *   <topic>-<NN>-<slug>_<lang>_<format><tag>_<yymmdd>   e.g. okko-03-goals_ru_2160p60_261215
 *
 * Videos of one topic sort together (the topic leads), a series sorts by its two-digit number, and language, format,
 * quality and render date read at a glance. Landscape has no format letter; vertical is `v`, square `s`. Sidecars share
 * the stem and differ only in their suffix (`.vtt`, `.srt`, `.srv3`, `.md`, `.storyboard.jpg`, `.screens.json`), so a
 * folder of fifty videos stays in order and nothing is mistaken for another video's file. A stem is at most 50
 * characters: the slug is shortened to fit, never the rest.
 */

export const STEM_MAX = 50;

export const SIDECARS = {
  video: ".mp4",
  vtt: ".vtt",
  srt: ".srt",
  srv3: ".srv3",
  card: ".md",
  storyboard: ".storyboard.jpg",
  screens: ".screens.json",
} as const;
export type SidecarKind = keyof typeof SIDECARS;

/** Lowercase ASCII letters, digits and single dashes; Cyrillic is transliterated. */
export const slugify = (text: string): string => {
  const map: Record<string, string> = {
    а: "a",
    б: "b",
    в: "v",
    г: "g",
    д: "d",
    е: "e",
    ё: "e",
    ж: "zh",
    з: "z",
    и: "i",
    й: "y",
    к: "k",
    л: "l",
    м: "m",
    н: "n",
    о: "o",
    п: "p",
    р: "r",
    с: "s",
    т: "t",
    у: "u",
    ф: "f",
    х: "h",
    ц: "ts",
    ч: "ch",
    ш: "sh",
    щ: "sch",
    ъ: "",
    ы: "y",
    ь: "",
    э: "e",
    ю: "yu",
    я: "ya",
  };
  return [...text.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")]
    .map((c) => map[c] ?? c)
    .join("")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
};

export type StemParts = {
  topic: string;
  /** Place in a series, 1-99. */
  order?: number;
  slug: string;
  /** Language code; omitted for a video with no speech or text. */
  lang?: string;
  format: "landscape" | "vertical" | "square";
  /** Quality tag of the render profile: 1080p30, 2160p60. */
  quality: string;
  date: Date;
};

const yymmdd = (date: Date) =>
  `${String(date.getUTCFullYear()).slice(2)}${String(date.getUTCMonth() + 1).padStart(2, "0")}${String(
    date.getUTCDate(),
  ).padStart(2, "0")}`;

export const FORMAT_LETTER = { landscape: "", vertical: "v", square: "s" } as const;

export const videoStem = (parts: StemParts): string => {
  const topic = slugify(parts.topic).slice(0, 12).replace(/-+$/, "");
  if (!topic) throw new Error("a video name needs a topic");
  if (parts.order !== undefined && !(Number.isInteger(parts.order) && parts.order >= 1 && parts.order <= 99))
    throw new Error(`order ${parts.order} is not 1-99`);
  const lang = parts.lang ? slugify(parts.lang).slice(0, 5) : undefined;
  const tail = [lang, `${FORMAT_LETTER[parts.format]}${parts.quality}`, yymmdd(parts.date)].filter(Boolean).join("_");
  const head = [topic, parts.order === undefined ? undefined : String(parts.order).padStart(2, "0")]
    .filter(Boolean)
    .join("-");
  const room = STEM_MAX - head.length - tail.length - 2;
  const slug = slugify(parts.slug).slice(0, Math.max(0, room)).replace(/-+$/, "");
  const stem = `${slug ? `${head}-${slug}` : head}_${tail}`;
  if (stem.length > STEM_MAX) throw new Error(`${stem} is longer than ${STEM_MAX} characters`);
  return stem;
};

export const sidecarName = (stem: string, kind: SidecarKind) => `${stem}${SIDECARS[kind]}`;
