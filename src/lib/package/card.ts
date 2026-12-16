import { spawnSync } from "node:child_process";
import { statSync } from "node:fs";
import { fullDescription, timestamp, type Listing } from "./youtube";

/**
 * The card beside a finished video (`<stem>.md`): its technical facts, the YouTube listing (title, short and full
 * description, chapters, tags) and what it shows, second by second, in the video's language (English by default). The
 * facts are measured; the listing is written by the agent into the project's script (`publish`), so a re-render keeps
 * it. Fifty cards can be read instead of watching fifty videos.
 */

export type MediaFacts = {
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  videoCodec: string;
  videoProfile?: string;
  videoKbps?: number;
  colour?: string;
  audioCodec?: string;
  sampleRate?: number;
  audioKbps?: number;
  channels?: number;
  sizeBytes: number;
  integratedLufs?: number;
  truePeakDb?: number;
};

/** ffprobe of a finished file (and its loudness when ffmpeg can measure it). */
export const probeMedia = (file: string, loudness = true): MediaFacts => {
  const probe = spawnSync("ffprobe", ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", file], {
    encoding: "utf8",
  });
  if (probe.status !== 0) throw new Error(`ffprobe failed on ${file}: ${probe.stderr}`);
  const json = JSON.parse(probe.stdout) as {
    format: { duration: string; bit_rate?: string };
    streams: Record<string, string | number | undefined>[];
  };
  const video = json.streams.find((s) => s.codec_type === "video") ?? {};
  const audio = json.streams.find((s) => s.codec_type === "audio");
  const [num, den] = String(video.avg_frame_rate ?? "0/1")
    .split("/")
    .map(Number);
  const kbps = (value: unknown) => (value ? Math.round(Number(value) / 1000) : undefined);
  const facts: MediaFacts = {
    durationSec: Number(json.format.duration),
    width: Number(video.width),
    height: Number(video.height),
    fps: Math.round((num! / (den || 1)) * 100) / 100,
    videoCodec: String(video.codec_name ?? "unknown"),
    ...(video.profile ? { videoProfile: String(video.profile) } : {}),
    ...(kbps(video.bit_rate) ? { videoKbps: kbps(video.bit_rate) } : {}),
    ...(video.color_primaries ? { colour: String(video.color_primaries) } : {}),
    ...(audio
      ? {
          audioCodec: String(audio.codec_name),
          sampleRate: Number(audio.sample_rate),
          channels: Number(audio.channels),
          ...(kbps(audio.bit_rate) ? { audioKbps: kbps(audio.bit_rate) } : {}),
        }
      : {}),
    sizeBytes: statSync(file).size,
  };
  if (loudness && audio) {
    const run = spawnSync(
      "ffmpeg",
      ["-hide_banner", "-nostdin", "-i", file, "-map", "0:a:0", "-af", "loudnorm=print_format=json", "-f", "null", "-"],
      { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
    );
    const text = run.stderr ?? "";
    const start = text.lastIndexOf("{");
    const end = text.lastIndexOf("}");
    try {
      const parsed = JSON.parse(text.slice(start, end + 1)) as Record<string, string>;
      facts.integratedLufs = Number(parsed.input_i);
      facts.truePeakDb = Number(parsed.input_tp);
    } catch {
      // No measurement printed: the card says so by leaving the row out.
    }
  }
  return facts;
};

export type ContentRow = { startSec: number; endSec: number; line: string; screen: string };

export type CardInput = {
  stem: string;
  lang: string;
  facts: MediaFacts;
  listing: Listing;
  /** Rows of "what is said, what is shown". */
  content: ContentRow[];
  /** Extra technical rows: profile, voice, style, script hash, product build. */
  production: Record<string, string>;
  files: string[];
  problems: string[];
};

const HEADINGS = {
  en: {
    tech: "Technical",
    production: "Production",
    youtube: "YouTube",
    title: "Title",
    summary: "Short description",
    description: "Full description",
    chapters: "Chapters",
    tags: "Tags",
    paste: "Description as pasted",
    content: "What it says and shows",
    time: "Time",
    line: "Voice",
    screen: "On screen",
    files: "Files",
    todo: "To write",
    missing: "(not written yet: add it to `publish` in walkthrough.json)",
  },
  ru: {
    tech: "Технические характеристики",
    production: "Производство",
    youtube: "YouTube",
    title: "Название",
    summary: "Краткое описание",
    description: "Полное описание",
    chapters: "Главы",
    tags: "Теги",
    paste: "Описание для вставки",
    content: "Что говорится и показывается",
    time: "Время",
    line: "Голос",
    screen: "На экране",
    files: "Файлы",
    todo: "Дописать",
    missing: "(ещё не написано: добавьте в `publish` в walkthrough.json)",
  },
} as const;

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;
const cell = (text: string) => text.replace(/[\\|]/g, "\\$&").replace(/\n/g, " ");

export const cardMarkdown = (input: CardInput): string => {
  const h = HEADINGS[(input.lang.split("-")[0] as keyof typeof HEADINGS) ?? "en"] ?? HEADINGS.en;
  const { facts, listing } = input;
  const out: string[] = [`# ${listing.title ?? input.stem}`, ""];
  const tech: [string, string][] = [
    ["File", `${input.stem}.mp4 (${mb(facts.sizeBytes)})`],
    ["Duration", `${timestamp(facts.durationSec)} (${facts.durationSec.toFixed(2)} s)`],
    ["Picture", `${facts.width}×${facts.height}, ${facts.fps} fps`],
    [
      "Video",
      `${facts.videoCodec}${facts.videoProfile ? ` ${facts.videoProfile}` : ""}${facts.videoKbps ? `, ${(facts.videoKbps / 1000).toFixed(1)} Mbps` : ""}${facts.colour ? `, ${facts.colour}` : ""}`,
    ],
    ...(facts.audioCodec
      ? ([
          [
            "Audio",
            `${facts.audioCodec}, ${facts.sampleRate} Hz, ${facts.channels} ch${facts.audioKbps ? `, ${facts.audioKbps} kbps` : ""}`,
          ],
        ] as [string, string][])
      : []),
    ...(facts.integratedLufs !== undefined && Number.isFinite(facts.integratedLufs)
      ? ([["Loudness", `${facts.integratedLufs.toFixed(1)} LUFS, true peak ${facts.truePeakDb?.toFixed(1)} dBTP`]] as [
          string,
          string,
        ][])
      : []),
    ["Language", input.lang],
  ];
  out.push(`## ${h.tech}`, "", "| | |", "|---|---|", ...tech.map(([k, v]) => `| ${k} | ${cell(v)} |`), "");
  out.push(
    `## ${h.production}`,
    "",
    "| | |",
    "|---|---|",
    ...Object.entries(input.production).map(([k, v]) => `| ${k} | ${cell(v)} |`),
    "",
  );
  out.push(`## ${h.youtube}`, "");
  out.push(`**${h.title}:** ${listing.title ?? h.missing}`, "");
  out.push(`**${h.summary}:** ${listing.summary ?? h.missing}`, "");
  out.push(`### ${h.description}`, "", listing.description ?? h.missing, "");
  if (listing.chapters?.length)
    out.push(`### ${h.chapters}`, "", ...listing.chapters.map((c) => `- ${timestamp(c.startSec)} ${c.title}`), "");
  out.push(`**${h.tags}:** ${listing.tags?.length ? listing.tags.join(", ") : h.missing}`, "");
  out.push(`### ${h.paste}`, "", "```text", fullDescription(listing) || h.missing, "```", "");
  out.push(`## ${h.content}`, "", `| ${h.time} | ${h.line} | ${h.screen} |`, "|---|---|---|");
  for (const row of input.content)
    out.push(`| ${timestamp(row.startSec)}–${timestamp(row.endSec)} | ${cell(row.line)} | ${cell(row.screen)} |`);
  out.push("", `## ${h.files}`, "", ...input.files.map((f) => `- \`${f}\``), "");
  if (input.problems.length) out.push(`## ${h.todo}`, "", ...input.problems.map((p) => `- ${p}`), "");
  return `${out.join("\n")}`;
};
