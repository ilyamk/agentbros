// A score designed on the film's timeline for Suno, and a check of the track Suno returned against it.
// Pure: no files, no network.

import { z } from "zod";
import type { AudioMap } from "../../types/film";

/** Field limits of Suno's create form, read from its counters (2026-12). Exclude is reported by third parties only. */
export const SUNO_LIMITS = { style: 1000, lyrics: 5000, exclude: 1000 } as const;

const Seconds = z.number().finite().nonnegative();

export const SunoEventSchema = z.object({
  /** Film time of the event, in seconds from the first frame of the music. */
  atSec: Seconds,
  label: z.string().min(1),
  /** How the music should mark it. `silence` opens a planned silence that lasts `untilSec`. */
  kind: z.enum(["hit", "drop", "cut", "silence", "riser-end", "final-hit", "end"]).default("hit"),
  untilSec: Seconds.optional(),
  /** How much it matters that this event lands on a bar start (0..1). */
  weight: z.number().min(0).max(1).default(1),
});
export type SunoEvent = z.infer<typeof SunoEventSchema>;

export const SunoSectionSchema = z.object({
  name: z.string().min(1),
  /** Film time the section starts; snapped to the nearest bar. */
  startSec: Seconds,
  /** One instruction per line, written as a bracketed cue in the lyrics field. */
  cues: z.array(z.string().min(1)).min(1),
});

export const SunoBriefSchema = z.object({
  title: z.string().min(1),
  /** Length of the music in seconds, end card and ring-out included. */
  durationSec: z.number().positive(),
  meter: z.number().int().min(2).max(12).default(4),
  /** Fixed tempo; omitted, the tempo is chosen from `tempoRange` so the events land on bar starts. */
  bpm: z.number().min(40).max(220).optional(),
  tempoRange: z.tuple([z.number().min(40), z.number().max(220)]).default([80, 150]),
  key: z.string().min(1).optional(),
  instrumental: z.boolean().default(true),
  /** Style of music: genre and era first, then mood, instruments, production. Positive words only. */
  style: z.string().min(1),
  /** Exclude styles: what must not be in the track. */
  exclude: z.array(z.string().min(1)).default([]),
  events: z.array(SunoEventSchema).min(1),
  sections: z.array(SunoSectionSchema).min(1),
  /** Lyric lines for a sung track, keyed by section name. */
  lyrics: z.record(z.string(), z.array(z.string())).default({}),
});
export type SunoBrief = z.input<typeof SunoBriefSchema>;
type Brief = z.output<typeof SunoBriefSchema>;

export type TempoCandidate = {
  bpm: number;
  barSec: number;
  /** Weighted RMS distance of the events to their nearest bar start, seconds. */
  rmsErrorSec: number;
  maxErrorSec: number;
  events: { label: string; atSec: number; bar: number; barStartSec: number; errorSec: number }[];
};

const round = (value: number, digits = 3) => Number(value.toFixed(digits));

function fitTempo(events: SunoEvent[], bpm: number, meter: number): TempoCandidate {
  const barSec = (60 / bpm) * meter;
  let weighted = 0;
  let weights = 0;
  let maxError = 0;
  const placed = events.map((event) => {
    const bar = Math.round(event.atSec / barSec);
    const barStartSec = bar * barSec;
    const errorSec = event.atSec - barStartSec;
    const weight = event.weight ?? 1;
    weighted += weight * errorSec * errorSec;
    weights += weight;
    maxError = Math.max(maxError, Math.abs(errorSec));
    return {
      label: event.label,
      atSec: event.atSec,
      bar: bar + 1,
      barStartSec: round(barStartSec),
      errorSec: round(errorSec),
    };
  });
  return {
    bpm,
    barSec: round(barSec, 4),
    rmsErrorSec: round(Math.sqrt(weighted / Math.max(weights, 1e-9))),
    maxErrorSec: round(maxError),
    events: placed,
  };
}

/** Tempos (half-BPM steps) ranked by how closely the film's events fall on bar starts, the track starting on bar 1. */
export function chooseTempo(
  events: SunoEvent[],
  options: { meter?: number; range?: [number, number]; top?: number } = {},
): TempoCandidate[] {
  const meter = options.meter ?? 4;
  const [low, high] = options.range ?? [80, 150];
  if (!(low > 0 && high >= low)) throw new Error("tempo range must be positive and ascending");
  const candidates: TempoCandidate[] = [];
  for (let bpm = Math.ceil(low * 2) / 2; bpm <= high + 1e-9; bpm += 0.5) candidates.push(fitTempo(events, bpm, meter));
  // Whole BPM values read more naturally in a prompt: a half step must win by 10 ms to be preferred.
  const score = (c: TempoCandidate) => c.rmsErrorSec + (Number.isInteger(c.bpm) ? 0 : 0.01);
  return candidates.sort((a, b) => score(a) - score(b) || a.bpm - b.bpm).slice(0, options.top ?? 5);
}

const NEGATION = /\b(?:no|without|avoid|never|not|non)[\s-]+([a-z][\w-]*(?:\s+[a-z][\w-]*)?)/gi;

/** Negative phrases in the style text; several guides report Suno can read "no X" as a request for X. */
export function negativesInStyle(style: string): string[] {
  return [...style.matchAll(NEGATION)].map((match) => match[0].trim());
}

export type DesignedSection = {
  name: string;
  bar: number;
  bars: number;
  startSec: number;
  endSec: number;
  cues: string[];
};

export type SunoDesign = {
  schemaVersion: 1;
  title: string;
  bpm: number;
  meter: number;
  barSec: number;
  key?: string;
  durationSec: number;
  totalBars: number;
  instrumental: boolean;
  sections: DesignedSection[];
  events: (SunoEvent & { bar: number; barStartSec: number; errorSec: number })[];
  fields: { style: string; exclude: string; lyrics: string };
  lengths: { style: number; exclude: number; lyrics: number };
  warnings: string[];
};

/** Lay the brief on a bar grid and write Suno's three fields, with their lengths checked. */
export function designScore(input: SunoBrief): SunoDesign {
  const brief: Brief = SunoBriefSchema.parse(input);
  const warnings: string[] = [];
  const bpm = brief.bpm ?? chooseTempo(brief.events, { meter: brief.meter, range: brief.tempoRange, top: 1 })[0]!.bpm;
  const fit = fitTempo(brief.events, bpm, brief.meter);
  const barSec = fit.barSec;
  const totalBars = Math.max(1, Math.round(brief.durationSec / barSec));
  if (Math.abs(totalBars * barSec - brief.durationSec) > barSec / 4)
    warnings.push(
      `Duration ${brief.durationSec} s is not a whole number of bars at ${bpm} BPM; the design uses ${totalBars} bars (${round(totalBars * barSec, 2)} s).`,
    );
  for (const event of fit.events)
    if (Math.abs(event.errorSec) > barSec / 8)
      warnings.push(
        `${event.label} at ${event.atSec} s is ${event.errorSec} s off bar ${event.bar}: move the cut to ${event.barStartSec} s or accept a hit inside the bar.`,
      );

  const ordered = [...brief.sections].sort((a, b) => a.startSec - b.startSec);
  const starts = ordered.map((section) => Math.min(totalBars - 1, Math.max(0, Math.round(section.startSec / barSec))));
  if (starts[0] !== 0) {
    warnings.push("The first section did not start at 0 s; it now starts on bar 1, as Suno starts immediately.");
    starts[0] = 0;
  }
  const sections: DesignedSection[] = [];
  ordered.forEach((section, index) => {
    const bar = starts[index]!;
    const next = index + 1 < starts.length ? starts[index + 1]! : totalBars;
    if (next <= bar) {
      warnings.push(`Section ${section.name} snaps to no bars and was merged into the one before it.`);
      sections.at(-1)?.cues.push(...section.cues);
      return;
    }
    sections.push({
      name: section.name,
      bar: bar + 1,
      bars: next - bar,
      startSec: round(bar * barSec),
      endSec: round(next * barSec),
      cues: [...section.cues],
    });
  });

  const negatives = negativesInStyle(brief.style);
  if (negatives.length)
    warnings.push(
      `Style holds negative phrases (${negatives.join("; ")}). Keep the style positive and put these in exclude: several guides report Suno can add what a style negates.`,
    );
  const exclude = [...new Set(brief.exclude.map((item) => item.trim()).filter(Boolean))].join(", ");

  const head = [
    brief.instrumental ? "[Instrumental]" : undefined,
    `[Tempo: ${bpm} BPM, ${brief.meter}/4${brief.key ? `, ${brief.key}` : ""}]`,
  ].filter(Boolean);
  const blocks = sections.map((section) => {
    const lines = [
      `[${section.name} – ${section.bars} bar${section.bars === 1 ? "" : "s"}]`,
      ...section.cues.map((cue) => `[${cue}]`),
    ];
    const sung = brief.lyrics[section.name] ?? [];
    if (sung.length && brief.instrumental)
      warnings.push(`Section ${section.name} has lyric lines in an instrumental brief; they were left out.`);
    if (!brief.instrumental) lines.push(...sung);
    return lines.join("\n");
  });
  const lyrics = [head.join("\n"), ...blocks, "[End]"].join("\n\n");
  if (!brief.instrumental && Object.values(brief.lyrics).every((lines) => lines.length === 0))
    warnings.push("Not instrumental, yet no lyric lines were given: Suno will write its own words.");

  const fields = { style: brief.style.trim(), exclude, lyrics };
  const lengths = { style: fields.style.length, exclude: fields.exclude.length, lyrics: fields.lyrics.length };
  for (const name of ["style", "exclude", "lyrics"] as const)
    if (lengths[name] > SUNO_LIMITS[name])
      warnings.push(
        `${name} is ${lengths[name]} characters, over Suno's ${SUNO_LIMITS[name]}: the rest is cut silently.`,
      );

  return {
    schemaVersion: 1,
    title: brief.title,
    bpm,
    meter: brief.meter,
    barSec,
    ...(brief.key ? { key: brief.key } : {}),
    durationSec: round(totalBars * barSec),
    totalBars,
    instrumental: brief.instrumental,
    sections,
    events: brief.events.map((event, index) => ({ ...event, ...fit.events[index]! })),
    fields,
    lengths,
    warnings,
  };
}

/** The prompt sheet a person pastes into Suno, field by field. */
export function designMarkdown(design: SunoDesign): string {
  const grid = design.sections
    .map((s) => `| ${s.bar}–${s.bar + s.bars - 1} | ${s.startSec}–${s.endSec} s | ${s.name} |`)
    .join("\n");
  const events = design.events
    .map((e) => `| ${e.atSec} s | ${e.label} | bar ${e.bar} (${e.barStartSec} s) | ${e.errorSec} s |`)
    .join("\n");
  return [
    `# Suno score: ${design.title}`,
    "",
    `${design.bpm} BPM, ${design.meter}/4${design.key ? `, ${design.key}` : ""}: one bar is ${design.barSec} s; ${design.totalBars} bars, ${design.durationSec} s.`,
    "",
    "| Bars | Film time | Section |",
    "|---|---|---|",
    grid,
    "",
    "| Event | What | Lands on | Off by |",
    "|---|---|---|---|",
    events,
    "",
    `## Style of music (${design.lengths.style}/${SUNO_LIMITS.style})`,
    "",
    "```text",
    design.fields.style,
    "```",
    "",
    `## Exclude styles (${design.lengths.exclude}/${SUNO_LIMITS.exclude})`,
    "",
    "```text",
    design.fields.exclude,
    "```",
    "",
    `## Lyrics (${design.lengths.lyrics}/${SUNO_LIMITS.lyrics})`,
    "",
    "```text",
    design.fields.lyrics,
    "```",
    ...(design.warnings.length ? ["", "## Warnings", "", ...design.warnings.map((w) => `- ${w}`)] : []),
    "",
  ].join("\n");
}

export type ConformanceEvent = {
  label: string;
  kind: SunoEvent["kind"];
  designedSec: number;
  /** The measured downbeat (or, for kinds without one, key moment) nearest the designed bar start. */
  measuredSec: number | null;
  offsetSec: number | null;
  found: boolean;
  note: string;
};

export type Conformance = {
  tempo: { designedBpm: number; measuredBpm: number; errorPct: number; gridTrust: string };
  durationSec: { designed: number; measured: number };
  events: ConformanceEvent[];
  /** Picture moves that make the film meet the track as delivered, film time in seconds. */
  retime: { label: string; fromSec: number; toSec: number; shiftSec: number }[];
  verdict: "fits" | "retime-picture" | "regenerate";
  reasons: string[];
};

const nearest = (values: number[], target: number) =>
  values.reduce<number | null>(
    (best, value) => (best === null || Math.abs(value - target) < Math.abs(best - target) ? value : best),
    null,
  );

const overlaps = (spans: { startSec: number; endSec: number }[], start: number, end: number) =>
  spans.some((span) => span.startSec < end && span.endSec > start);

/**
 * Compare the track Suno returned (its audio:map) with the design. Suno follows tempo and length closely and
 * structure only loosely, so the usual answer is to move the picture to the track, not to regenerate.
 */
export function checkConformance(
  design: SunoDesign,
  map: AudioMap,
  options: { toleranceSec?: number } = {},
): Conformance {
  const tolerance = options.toleranceSec ?? 0.1;
  const measuredBpm = map.tempo.bpm ?? design.bpm;
  const tempoUnknown = map.tempo.bpm === undefined;
  const ratio = [measuredBpm / design.bpm, (measuredBpm * 2) / design.bpm, measuredBpm / 2 / design.bpm].reduce(
    (best, r) => (Math.abs(r - 1) < Math.abs(best - 1) ? r : best),
  );
  const errorPct = round((ratio - 1) * 100, 2);
  const reasons: string[] = [];
  const keyTimes = map.keyMoments.map((moment) => moment.timeSec);
  const events: ConformanceEvent[] = design.events.map((event) => {
    const target = event.barStartSec;
    if (event.kind === "silence") {
      const end = event.untilSec ?? target + design.barSec;
      const found = overlaps(map.silences, target, end) || overlaps(map.structure?.breaks ?? [], target, end);
      return {
        label: event.label,
        kind: event.kind,
        designedSec: target,
        measuredSec: null,
        offsetSec: null,
        found,
        note: found ? "a silence or break is measured here" : "no silence or break measured: Suno ignored it",
      };
    }
    if (event.kind === "riser-end") {
      const end = nearest(
        map.risers.map((riser) => riser.endSec),
        target,
      );
      const offset = end === null ? null : round(end - target);
      const found = offset !== null && Math.abs(offset) <= design.barSec / 2;
      return {
        label: event.label,
        kind: event.kind,
        designedSec: target,
        measuredSec: end,
        offsetSec: offset,
        found,
        note: found ? "riser ends near the bar" : "no riser ends near the bar",
      };
    }
    if (event.kind === "end") {
      const end = map.source.durationSec;
      const offset = round(end - target);
      const found = Math.abs(offset) <= design.barSec;
      return {
        label: event.label,
        kind: event.kind,
        designedSec: target,
        measuredSec: round(end),
        offsetSec: offset,
        found,
        note: found ? "the track ends near the designed end" : `the track ends ${offset} s from the design`,
      };
    }
    const pool = event.kind === "final-hit" ? [...map.downbeatsSec, ...keyTimes] : map.downbeatsSec;
    const measured = nearest(pool, target);
    const offset = measured === null ? null : round(measured - target);
    const found = offset !== null && Math.abs(offset) <= design.barSec / 2;
    return {
      label: event.label,
      kind: event.kind,
      designedSec: target,
      measuredSec: measured,
      offsetSec: offset,
      found,
      note: found
        ? Math.abs(offset!) <= tolerance
          ? "on the bar"
          : `downbeat ${offset} s from the design`
        : "no downbeat near the designed bar",
    };
  });

  const retime = events
    .filter(
      (event) =>
        event.kind !== "end" &&
        event.found &&
        event.offsetSec !== null &&
        event.measuredSec !== null &&
        Math.abs(event.offsetSec) > tolerance,
    )
    .map((event) => ({
      label: event.label,
      fromSec: event.designedSec,
      toSec: event.measuredSec!,
      shiftSec: event.offsetSec!,
    }));
  const missing = events.filter((event) => !event.found);
  const measuredDuration = map.source.durationSec;

  if (Math.abs(errorPct) > 3)
    reasons.push(`Tempo is ${errorPct}% off the design: the bar grid drifts across the film.`);
  if (tempoUnknown) reasons.push("audio:map measured no tempo; the tempo check was skipped.");
  if (map.tempo.gridTrust === "none")
    reasons.push("audio:map could not trust the beat grid; judge by ear and key moments.");
  if (Math.abs(measuredDuration - design.durationSec) > design.barSec)
    reasons.push(`Length is ${round(measuredDuration, 2)} s against ${design.durationSec} s designed.`);
  for (const event of missing) reasons.push(`${event.label}: ${event.note}.`);
  if (retime.length)
    reasons.push(
      `${retime.length} event(s) land off their bar by more than ${tolerance} s: move the picture to the track.`,
    );

  const structural = missing.filter((event) => event.kind !== "silence" && event.kind !== "riser-end").length;
  const verdict: Conformance["verdict"] =
    Math.abs(errorPct) > 3 || structural > Math.max(1, design.events.length / 3)
      ? "regenerate"
      : retime.length || missing.length
        ? "retime-picture"
        : "fits";
  return {
    tempo: { designedBpm: design.bpm, measuredBpm, errorPct, gridTrust: map.tempo.gridTrust },
    durationSec: { designed: design.durationSec, measured: round(measuredDuration) },
    events,
    retime,
    verdict,
    reasons,
  };
}
