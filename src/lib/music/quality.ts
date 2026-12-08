import { spawnSync } from "node:child_process";
import { resourceCatalogue } from "../resources/catalogues";
import type { MusicHit, MusicQuality, ProviderStatus } from "./types";

/**
 * Production-quality gates for free-stock music. Structural fit (tempo, drop) says nothing about
 * whether a track is mastered, credited or licensed properly; these gates do. They are measurements
 * and metadata checks, not hearing: a track that passes can still sound wrong to the user.
 *
 * Calibrated 2026-11-28 on a real product film's Internet Archive pool (true peak 0 to +7.4 dBTP,
 * two 22.05 kHz encodes, one file at -3.5 LUFS) against Incompetech masters (320 kbps,
 * 44.1 kHz, -0.2 to -2.4 dBTP).
 */
export const MUSIC_QUALITY_THRESHOLDS = {
  /** Above this the master is clipped hard: excluded. MP3 decoding alone overshoots by well under 1 dB. */
  excludeTruePeakDbtp: 3,
  /** Louder than this the master is crushed: excluded. */
  excludeLoudnessLufs: -7,
  /** Overshoot above 0 dBTP: the master clips. Demoted, more above 1 dB. */
  overshootDbtp: 0,
  heavyOvershootDbtp: 1,
  /** Louder than this, with almost no dynamics left. */
  crushedLufs: -9,
  minSampleRate: 44_100,
  minBitRate: 128_000,
} as const;

/** Catalogues whose music is composed or curated for use, against open upload archives. */
export const PROVIDER_PRIOR: Record<string, { prior: number; note?: string }> = {
  incompetech: { prior: 1.5, note: "a professional composer's catalogue" },
  jamendo: { prior: 0.5 },
  freesound: { prior: 0 },
  ccmixter: { prior: 0 },
  openverse: { prior: -0.5, note: "aggregator row" },
  "internet-archive": {
    prior: -1.5,
    note: "open upload archive (netlabels): production quality varies and the licence is the uploader's own claim",
  },
};

export type AudioMeasurement = NonNullable<MusicQuality["measured"]>;

/** Sample rate, channels and bitrate from ffprobe; loudness and true peak from ffmpeg's EBU R128 meter. */
export function measureAudioQuality(file: string, seconds = 90): AudioMeasurement | undefined {
  const probe = spawnSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-select_streams",
      "a:0",
      "-show_entries",
      "stream=codec_name,sample_rate,channels,bit_rate:format=bit_rate",
      "-of",
      "json",
      file,
    ],
    { encoding: "utf8", timeout: 60_000 },
  );
  if (probe.status !== 0) return undefined;
  const data = JSON.parse(probe.stdout) as {
    streams?: { codec_name?: string; sample_rate?: string; channels?: number; bit_rate?: string }[];
    format?: { bit_rate?: string };
  };
  const stream = data.streams?.[0];
  if (!stream) return undefined;
  const meter = spawnSync(
    "ffmpeg",
    ["-nostdin", "-hide_banner", "-t", String(seconds), "-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"],
    { encoding: "utf8", timeout: 180_000, maxBuffer: 64 * 1024 * 1024 },
  );
  const summary = (meter.stderr ?? "").split("Summary:").pop() ?? "";
  const read = (label: string) => {
    const match = summary.match(new RegExp(`${label}:\\s+(-?[\\d.]+|-inf)`));
    return match && match[1] !== "-inf" ? Number(match[1]) : undefined;
  };
  const bitRate = Number(stream.bit_rate ?? data.format?.bit_rate);
  const measurement: AudioMeasurement = {
    seconds,
    ...(stream.codec_name ? { codec: stream.codec_name } : {}),
    ...(Number(stream.sample_rate) > 0 ? { sampleRate: Number(stream.sample_rate) } : {}),
    ...(stream.channels ? { channels: stream.channels } : {}),
    ...(bitRate > 0 ? { bitRate } : {}),
  };
  const integrated = read("I"),
    lra = read("LRA"),
    peak = read("Peak");
  if (meter.status === 0) {
    if (integrated !== undefined) measurement.integratedLufs = integrated;
    if (lra !== undefined) measurement.loudnessRangeLu = lra;
    if (peak !== undefined) measurement.truePeakDbtp = peak;
  }
  return measurement;
}

const needsAttribution = (code: string) => !/^(CC0|PDM)/.test(code) && code !== "unknown";
type Issue = MusicQuality["issues"][number];

/**
 * Pure. Judges a hit's metadata and, when present, its measured file. `exclude` keeps it off a
 * shortlist; `demote` lowers its rank by `penalty`.
 */
export function assessHitQuality(
  hit: Pick<MusicHit, "provider" | "creator" | "licence" | "instrumental" | "shareAlike" | "sourceVerified"> & {
    quality?: Pick<MusicQuality, "measured">;
  },
  options: { commercial?: boolean } = {},
): MusicQuality {
  const issues: Issue[] = [];
  const add = (code: string, severity: Issue["severity"], detail: string, penalty = 0) =>
    issues.push({ code, severity, detail, penalty });
  const t = MUSIC_QUALITY_THRESHOLDS;
  const code = hit.licence.code;

  if (!hit.creator?.trim()) {
    if (needsAttribution(code))
      add("no-author", "exclude", `${code} needs a credit, and the source names no author to credit`);
    else add("no-author", "demote", "the source names no author", 1);
  }
  if (code === "unknown" || hit.licence.commercial === "unknown") {
    if (options.commercial) add("licence-unknown", "exclude", "no licence evidence that allows commercial use");
    else add("licence-unknown", "demote", "the licence is not known", 3);
  }
  if (hit.instrumental === "no") add("vocals", "demote", "has vocals, which fight a voiceover", 2);
  else if (hit.instrumental === "unknown") add("vocals-unknown", "demote", "nobody states whether it has vocals", 1);
  if (options.commercial && hit.shareAlike)
    add("share-alike", "demote", "ShareAlike would reach the whole commercial film", 1);
  const prior = PROVIDER_PRIOR[hit.provider];
  if (prior && prior.prior < 0) add("open-upload", "demote", prior.note ?? `${hit.provider} row`, -prior.prior);

  const m = hit.quality?.measured;
  if (m) {
    if (m.truePeakDbtp !== undefined && m.truePeakDbtp > t.excludeTruePeakDbtp)
      add("clipping", "exclude", `true peak ${m.truePeakDbtp} dBTP: the master clips hard`);
    else if (m.truePeakDbtp !== undefined && m.truePeakDbtp > t.heavyOvershootDbtp)
      add("clipping", "demote", `true peak ${m.truePeakDbtp} dBTP: the master clips`, 2);
    else if (m.truePeakDbtp !== undefined && m.truePeakDbtp > t.overshootDbtp)
      add("overshoot", "demote", `true peak ${m.truePeakDbtp} dBTP, above 0`, 1);
    if (m.integratedLufs !== undefined && m.integratedLufs > t.excludeLoudnessLufs)
      add("crushed", "exclude", `${m.integratedLufs} LUFS integrated: crushed past use`);
    else if (m.integratedLufs !== undefined && m.integratedLufs > t.crushedLufs)
      add("loud", "demote", `${m.integratedLufs} LUFS integrated: very little dynamics left`, 1);
    if (m.sampleRate !== undefined && m.sampleRate < t.minSampleRate)
      add("low-sample-rate", "demote", `${m.sampleRate / 1000} kHz encode: dull top end`, 2);
    if (m.bitRate !== undefined && m.bitRate < t.minBitRate)
      add("low-bitrate", "demote", `${Math.round(m.bitRate / 1000)} kbps encode`, 2);
    if (m.channels === 1) add("mono", "demote", "mono file", 1);
  }
  const verdict = issues.some((item) => item.severity === "exclude")
    ? "exclude"
    : issues.some((item) => item.penalty > 0)
      ? "demote"
      : "pass";
  return {
    verdict,
    penalty: issues.reduce((sum, item) => sum + item.penalty, 0),
    issues,
    ...(m ? { measured: m } : {}),
  };
}

/** Measured-file issues that make a track sound amateur on its own, before any taste. */
const FILE_ISSUES = new Set(["clipping", "crushed", "low-sample-rate", "low-bitrate"]);
export const MIN_CREDIBLE_SHORTLIST = 3;
const MANUAL_ROUTES = ["pixabay-music", "youtube-audio-library"];

export type PoolAssessment = {
  credible: boolean;
  reasons: string[];
  survivors: number;
  providers: string[];
  gaps: { provider: string; status: string; message?: string; howToConnect?: string }[];
  manualRoutes: { provider: string; catalogUrl: string; note: string; how: string }[];
  ownTrack: string;
};

/**
 * Pure. Whether the tracks that survived the gates are a shortlist worth a user's time.
 * Not credible: fewer than three, all from Internet Archive, or most with an amateur file.
 */
export function assessPool(
  survivors: Pick<MusicHit, "provider" | "quality">[],
  statuses: ProviderStatus[],
  query = "",
): PoolAssessment {
  const reasons: string[] = [];
  const providers = [...new Set(survivors.map((hit) => hit.provider))];
  if (survivors.length < MIN_CREDIBLE_SHORTLIST)
    reasons.push(
      `only ${survivors.length} track(s) passed the quality gates; a credible shortlist needs ${MIN_CREDIBLE_SHORTLIST}`,
    );
  if (survivors.length && providers.every((provider) => provider === "internet-archive"))
    reasons.push("every surviving track is an Internet Archive netlabel upload");
  const clean = survivors.filter(
    (hit) => !(hit.quality?.issues ?? []).some((issue) => FILE_ISSUES.has(issue.code) && issue.penalty > 0),
  ).length;
  if (survivors.length >= MIN_CREDIBLE_SHORTLIST && clean * 2 < survivors.length)
    reasons.push(`only ${clean} of ${survivors.length} surviving files are cleanly encoded and mastered`);
  // Latest status per provider: a provider that worked in any search counts as reached.
  const byProvider = new Map<string, ProviderStatus>();
  for (const status of statuses) {
    const prior = byProvider.get(status.provider);
    if (!prior || status.status === "ok") byProvider.set(status.provider, status);
  }
  const gaps = [...byProvider.values()]
    .filter((status) => status.status !== "ok")
    .map(({ provider, status, message, howToConnect }) => ({
      provider,
      status,
      ...(message ? { message } : {}),
      ...(howToConnect ? { howToConnect } : {}),
    }));
  if (reasons.length && gaps.length)
    reasons.push(`not reached: ${gaps.map((gap) => `${gap.provider} (${gap.status})`).join(", ")}`);
  return {
    credible: reasons.length === 0,
    reasons,
    survivors: survivors.length,
    providers,
    gaps,
    manualRoutes: MANUAL_ROUTES.map((id) => {
      const entry = resourceCatalogue(id, query);
      return {
        provider: entry.id,
        catalogUrl: entry.catalogUrl,
        note: entry.note,
        how: "Download a track by hand, then give its path: it goes on the shortlist as a user-supplied entry with the licence page link, and `music --action record --route user-supplied` records it.",
      };
    }),
    ownTrack: "Or send your own track (a file you hold the rights to): route user-supplied.",
  };
}
