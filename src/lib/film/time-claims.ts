import { existsSync, readFileSync } from "node:fs";

// Time claims: a film that says how long the agent worked must say what was measured. On a real product film the screen said
// "about 6 h" of agent work; the figure was the journal's wall-clock span, 10:42 to 16:26, idle gaps and waits included.

/** A gap between journal activity longer than this is idle time, not work. */
export const IDLE_GAP_SEC = 300;
/** A stated figure within this share of the measured one is the same figure, rounded. */
const SAME_FIGURE = 0.25;
/** Active time under this share of the span means the span is mostly waiting. */
const MOSTLY_WAITING = 0.75;

const UNIT_SEC: Record<string, number> = { d: 86400, h: 3600, m: 60 };
const DURATION =
  /(\d+(?:[.,]\d+)?)\s*(?:-|–)?\s*(days?|d|дн(?:я|ей|ь)?|hours?|hrs?|h|ч(?:ас(?:а|ов)?)?|minutes?|mins?|min|мин(?:ут(?:а|ы)?)?)(?![\p{L}])/giu;
const CLOCK_SPAN = /\b\d{1,2}:\d{2}\s*(?:-|–|—|to|до)\s*\d{1,2}:\d{2}\b/i;
/** Who did the work: the agent or the harness, in English and Russian. "12 h battery" names no one and is not a claim here. */
const AGENT_SUBJECT = /\b(agents?|AI|Claude|Codex|harness|Agent Bros)\b|агент|\bИИ\b|нейросет/u;
/** Words that make a figure a claim about effort rather than a product's own time, in English and Russian. */
const EFFORT =
  /\b(agents?|work(?:ed|ing)?|effort|took|spent|built|made|ran|run|generated|in under|end to end)\b|агент|работ|заняло|потрат|собрал|сделал/iu;

const unitOf = (word: string) => {
  const lower = word.toLowerCase();
  if (/^(d|day|days|дн)/u.test(lower)) return "d";
  if (/^(h|hr|hrs|hour|hours|ч)/u.test(lower)) return "h";
  return "m";
};

/** The first duration a text states, in seconds: "about 6 h" is 21,600. Seconds are left out: they are timecodes. */
export function statedDurationSec(text: string): number | undefined {
  DURATION.lastIndex = 0;
  const match = DURATION.exec(text);
  if (!match) return undefined;
  return Number(match[1]!.replace(",", ".")) * UNIT_SEC[unitOf(match[2]!)]!;
}

/**
 * True when a text states how long the agent worked: a duration or clock span, the agent as its subject and an effort
 * word. "8 h of working time on one charge" and "built in 2 weeks" are product claims, not agent time.
 */
export function statesAgentTime(text: string): boolean {
  return (
    (statedDurationSec(text) !== undefined || CLOCK_SPAN.test(text)) && AGENT_SUBJECT.test(text) && EFFORT.test(text)
  );
}

export type MeasuredTime = { activeSec: number; spanSec?: number; source: string; method?: string };
type TruthClaim = { text?: unknown; status?: unknown; id?: unknown; measuredTime?: MeasuredTime };

const near = (a: number, b: number) => Math.abs(a - b) <= SAME_FIGURE * b;
const hours = (seconds: number) => `${Math.round((seconds / 3600) * 10) / 10} h`;

/** Problems with one claim that states agent time: no measure, a span presented as work, or a figure the measure denies. */
export function timeClaimProblem(text: string, measured: MeasuredTime | undefined): string | undefined {
  const quoted = `"${text.length > 80 ? `${text.slice(0, 77)}...` : text}"`;
  if (!measured)
    return `${quoted} states agent time with no measured active time: add measuredTime {activeSec, spanSec, source} from journal:active, and say the active figure`;
  const stated = statedDurationSec(text);
  const span = measured.spanSec;
  const waiting = span !== undefined && span > 0 && measured.activeSec < MOSTLY_WAITING * span;
  if (stated === undefined)
    return waiting && CLOCK_SPAN.test(text)
      ? `${quoted} gives a clock span as the work, but only ${hours(measured.activeSec)} of its ${hours(span!)} was active: state the active time`
      : undefined;
  if (near(stated, measured.activeSec)) return undefined;
  if (waiting && near(stated, span!))
    return `${quoted} presents a wall-clock span as work: ${hours(stated)} is the ${hours(span!)} span, the measured active time is ${hours(measured.activeSec)}`;
  return `${quoted} states ${hours(stated)}, but the measured active time is ${hours(measured.activeSec)}`;
}

/** Working product-truth claims that state agent time must cite a measured active time that agrees with them. */
export function truthTimeProblems(truth: unknown): string[] {
  const claims = ((truth as { claims?: TruthClaim[] } | undefined)?.claims ?? []).filter(
    (claim) => typeof claim.text === "string" && claim.status === "working",
  );
  return claims.flatMap((claim) => {
    const text = String(claim.text);
    if (!statesAgentTime(text)) return [];
    const problem = timeClaimProblem(text, claim.measuredTime);
    return problem ? [`product-truth claim ${problem}`] : [];
  });
}

/** Words a script puts on screen or in the voice: each beat's text and its on-screen lines. */
export function scriptTexts(script: unknown): string[] {
  const beats = (script as { beats?: { text?: unknown; onScreen?: { text?: unknown }[] }[] } | undefined)?.beats ?? [];
  return beats.flatMap((beat) => [
    ...(typeof beat.text === "string" ? [beat.text] : []),
    ...(beat.onScreen ?? []).flatMap((line) => (typeof line.text === "string" ? [line.text] : [])),
  ]);
}

/**
 * A duration on screen is an agent-time claim when its line names the agent, or when it is the figure of a product-truth
 * claim that states agent time ("5 versions. About 6 h." under "About 6 h of agent work"): the film around it says whose
 * time. Such a figure must be a measured active time. Other durations ("Setup in 5 min", "12 h battery") are left alone.
 */
export function scriptTimeProblems(script: unknown, truth: unknown): string[] {
  const agentClaims = ((truth as { claims?: TruthClaim[] } | undefined)?.claims ?? []).filter(
    (claim) => claim.status === "working" && typeof claim.text === "string" && statesAgentTime(claim.text),
  );
  const measured = agentClaims.filter(
    (claim): claim is TruthClaim & { measuredTime: MeasuredTime } => claim.measuredTime !== undefined,
  );
  return [...new Set(scriptTexts(script))].flatMap((text) => {
    const stated = statedDurationSec(text);
    if (stated === undefined || stated < 60) return [];
    if (measured.some((claim) => near(stated, claim.measuredTime.activeSec))) return [];
    const span = measured.find(
      (claim) => claim.measuredTime.spanSec !== undefined && near(stated, claim.measuredTime.spanSec),
    );
    if (span)
      return [
        `the script's "${text}" is the wall-clock span of "${String(span.text)}" (${hours(span.measuredTime.spanSec!)}), not its measured active time (${hours(span.measuredTime.activeSec)})`,
      ];
    const echoes = agentClaims.find((claim) => {
      const figure = statedDurationSec(String(claim.text));
      return figure !== undefined && near(stated, figure);
    });
    if (!statesAgentTime(text) && !echoes) return [];
    return [
      `the script's "${text}" states agent time that no working product-truth claim measures: cite a claim with measuredTime from journal:active, or drop the figure`,
    ];
  });
}

// --- Measuring active time from the CLI journal ---

type JournalEvent = { at?: string; kind?: string; runId?: string; data?: { state?: unknown; jobId?: unknown } };

export type ActiveTime = {
  activeSec: number;
  spanSec: number;
  commands: number;
  firstAt?: string;
  lastAt?: string;
  idleGaps: { fromAt: string; toAt: string; sec: number }[];
  method: string;
};

/**
 * Active time from a project's events.jsonl: the union of commands (cli.start to cli.end) and jobs' state changes, with
 * gaps of `idleGapSec` or less between activity counted as work (the agent reading and deciding), longer gaps as idle.
 */
export function measureActiveTime(
  events: JournalEvent[],
  options: { from?: string; to?: string; idleGapSec?: number } = {},
): ActiveTime {
  const idleGapSec = options.idleGapSec ?? IDLE_GAP_SEC;
  const from = options.from ? Date.parse(options.from) : -Infinity;
  const to = options.to ? Date.parse(options.to) : Infinity;
  const starts = new Map<string, number>();
  const intervals: [number, number][] = [];
  for (const event of events) {
    const at = event.at ? Date.parse(event.at) : NaN;
    if (!Number.isFinite(at) || at < from || at > to) continue;
    if (event.kind === "cli.start" && event.runId) starts.set(event.runId, at);
    else if (event.kind === "cli.end" && event.runId && starts.has(event.runId)) {
      intervals.push([starts.get(event.runId)!, at]);
      starts.delete(event.runId);
    } else intervals.push([at, at]);
  }
  const commands = intervals.filter(([start, end]) => end > start).length;
  intervals.sort((a, b) => a[0] - b[0]);
  const idleGaps: ActiveTime["idleGaps"] = [];
  let active = 0;
  let current: [number, number] | undefined;
  for (const [start, end] of intervals) {
    if (current && start - current[1] <= idleGapSec * 1000) current[1] = Math.max(current[1], end);
    else {
      if (current) {
        active += current[1] - current[0];
        if (start > current[1])
          idleGaps.push({
            fromAt: new Date(current[1]).toISOString(),
            toAt: new Date(start).toISOString(),
            sec: Math.round((start - current[1]) / 1000),
          });
      }
      current = [start, end];
    }
  }
  if (current) active += current[1] - current[0];
  const first = intervals[0]?.[0];
  const last = intervals.length ? Math.max(...intervals.map(([, end]) => end)) : undefined;
  return {
    activeSec: Math.round(active / 1000),
    spanSec: first !== undefined && last !== undefined ? Math.round((last - first) / 1000) : 0,
    commands,
    ...(first !== undefined ? { firstAt: new Date(first).toISOString() } : {}),
    ...(last !== undefined ? { lastAt: new Date(last).toISOString() } : {}),
    idleGaps,
    method: `CLI commands and job events from the journal, with gaps of ${idleGapSec} s or less between them counted as work`,
  };
}

export function readJournal(file: string): JournalEvent[] {
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8")
    .split("\n")
    .flatMap((line) => {
      if (!line.trim()) return [];
      try {
        return [JSON.parse(line) as JournalEvent];
      } catch {
        return [];
      }
    });
}
