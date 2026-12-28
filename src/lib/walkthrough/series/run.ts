import path from "node:path";
import { existsSync } from "node:fs";
import type { WalkthroughSeries } from "../../../types/walkthrough-series";
import { isPaidVoice, type WalkthroughVoice } from "../../../types/walkthrough";
import { masterFilmLoudness } from "../film-loudness";
import { loadTakes, readScript, walkthroughPaths } from "../project";
import { LaneLock } from "./lanes";
import type { Envelope, Machine, RunCommand } from "./machine";
import {
  fingerprint,
  formatOfStep,
  kindOf,
  laneOf,
  madeFiles,
  needs,
  recordStep,
  setAside,
  stepStatus,
  stepsOf,
  type Lane,
  type SeriesItem,
  type SeriesStep,
  type StepKind,
} from "./steps";

/** `waiting`: a person decides first (a price, a framing, replacing a film). `failed`: it broke; its log is named. */
export type StepResult = {
  item: string;
  step: SeriesStep;
  state: "done" | "kept" | "waiting" | "failed" | "skipped";
  why?: string;
  log?: string;
  warnings?: string[];
  quotedUsd?: number;
};
export type SeriesOptions = {
  root: string;
  /** Locks, the pause file and logs. */
  dir: string;
  series: WalkthroughSeries;
  items: SeriesItem[];
  steps?: StepKind[];
  /** Earlier recordings and films may be made again; the old files move to out/<project>/replaced/. */
  replace?: boolean;
  /** The user's bounds for paid takes. Without them a paid voice is only quoted. */
  spend?: { perTakeUsd: number; totalUsd: number };
  minFreeGb?: number;
  run: RunCommand;
  machine: Machine;
  say: (line: string) => void;
  now?: () => Date;
  pollMs?: number;
  retryPauseMs?: number;
  /** Tests replace the encoder. */
  master?: typeof masterFilmLoudness;
};

export const pauseFile = (dir: string) => path.join(dir, "pause");

/** Why the whole queue stops; the job already running in the other lane finishes first. */
export class SeriesHalt extends Error {
  constructor(
    readonly code: "PAUSED" | "VALIDATION",
    message: string,
  ) {
    super(message);
  }
}
class Waiting extends Error {
  constructor(
    message: string,
    readonly quotedUsd?: number,
  ) {
    super(message);
  }
}
class Failed extends Error {
  constructor(
    message: string,
    readonly log?: string,
  ) {
    super(message);
  }
}

const CAPTURE_ATTEMPTS = 4;
const RENDER_ATTEMPTS = 3;
/** With this much memory free or less, a film does not start beside a recording, nor a recording beside a film. */
const MEMORY_FLOOR_PERCENT = 20;
const CAPTURE_QUIET_MS = 15 * 60_000;
/** Codes another try cannot change. */
// prettier-ignore
const FINAL_CODES = new Set(["PAUSED", "BUDGET_EXCEEDED", "FFMPEG_MISSING", "ASSET_MISSING", "PROJECT_NOT_FOUND", "INVALID_INPUT", "VALIDATION", "STAGE_INCOMPLETE", "MISSING_API_KEY", "INSUFFICIENT_BALANCE"]);
/** Codes that wait for a person rather than for a repair. */
const WAITING_CODES = new Set(["PAUSED", "BUDGET_EXCEEDED", "STAGE_INCOMPLETE", "INSUFFICIENT_BALANCE"]);

/** A recording that has asked for the same picture three times, or said nothing for a quarter of an hour, has hung. */
export const captureStuck = (log: string, quietMs: number): boolean => {
  const asked = /asking again \((\d+)\)\s*$/.exec(log.trimEnd().split("\n").at(-1) ?? "");
  return Number(asked?.[1] ?? 0) >= 3 || quietMs > CAPTURE_QUIET_MS;
};

/** A renderer whose browser, page or fonts did not load in time: a busy computer, not a fault of the film. */
export const renderTimedOut = (reply: Envelope): boolean =>
  !reply.ok && /(timed out|not cleared) after \d+ ?ms|timeout (\(\d+|\d+ ?ms exceeded)/i.test(reply.message ?? "");

/** The most the takes still to be made can cost. A price nobody can bound is a refusal, never zero. */
export const quoteTakes = (metadata: Record<string, unknown> | undefined): { total: number; top: number } => {
  let total = 0;
  let top = 0;
  for (const take of (metadata?.["lines"] ?? []) as Record<string, unknown>[]) {
    if (take["state"] === "published") continue; // paid for earlier: only cutting it is left
    const quote = take["quote"] as { bounded?: boolean; highUsd?: unknown } | undefined;
    if (!quote?.bounded || typeof quote.highUsd !== "number")
      throw new Waiting(`the price of take ${String(take["take"])} has no upper bound`);
    total += quote.highUsd;
    top = Math.max(top, quote.highUsd);
  }
  return { total, top };
};

/** Makes everything in the series that is missing or out of date, one job at a time in each lane. */
export const runSeries = async (options: SeriesOptions): Promise<StepResult[]> => {
  const { root, dir, series, items, steps: wanted, run, machine, say, pollMs = 3000, retryPauseMs = 30_000 } = options;
  const now = options.now ?? (() => new Date());
  const results = new Map<string, StepResult>();
  const running = new Set<string>();
  const lanes = { record: new LaneLock(dir, "record"), film: new LaneLock(dir, "film") };
  let spent = 0;
  let halt: SeriesHalt | undefined;
  let wake: (() => void)[] = [];

  const id = (item: SeriesItem, step: SeriesStep) => `${item.key} ${step}`;
  const settle = (item: SeriesItem, step: SeriesStep, result: Omit<StepResult, "item" | "step">) => {
    results.set(id(item, step), { item: item.key, step, ...result });
    if (result.state !== "kept" && result.state !== "skipped")
      say(`${id(item, step)}: ${result.state}${result.why ? `, ${result.why}` : ""}`);
  };
  const checkHalt = () => {
    if (machine.stopped()) throw new SeriesHalt("PAUSED", "the series queue was stopped; run it again to go on");
    if (existsSync(pauseFile(dir))) throw new SeriesHalt("PAUSED", "the series queue is paused; resume it to go on");
    const free = machine.freeGb(root);
    const floor = options.minFreeGb ?? 20;
    if (free < floor)
      throw new SeriesHalt("VALIDATION", `${free.toFixed(0)} GB free on the disk, the queue needs ${floor} GB`);
  };

  const cli = (item: SeriesItem, action: string, extra: string[] = []) =>
    // prettier-ignore
    ["scripts/walkthrough.ts", "--action", action, "--project", item.project, "--chapter", item.chapter, "--locale", item.locale, ...extra];

  const succeed = (reply: Envelope & { log: string }) => {
    if (reply.ok) return reply;
    if (machine.stopped()) checkHalt();
    const why = `${reply.error ?? "INTERNAL"}: ${reply.message ?? "no message"}`;
    if (WAITING_CODES.has(reply.error ?? "")) throw new Waiting(why);
    throw new Failed(why, reply.log);
  };
  /** Runs one command; a throttled one waits as long as it is told to and tries once more. */
  const once = async (args: string[], label: string, follow: (pid: number) => void) => {
    const reply = await run(args, label, { started: follow });
    if (reply.ok || reply.error !== "RATE_LIMIT" || !reply.retryAfterMs) return succeed(reply);
    say(`${label}: throttled, trying again in ${Math.ceil(reply.retryAfterMs / 1000)} s`);
    await new Promise((done) => setTimeout(done, reply.retryAfterMs));
    return succeed(await run(args, label, { started: follow }));
  };

  const voice = async (item: SeriesItem, label: string, follow: (pid: number) => void) => {
    const { script } = readScript(walkthroughPaths(root, item.project).script);
    // A free voice reads the changed lines at once; a paid one answers with a plan and its price.
    const plan = await once(cli(item, "voice"), label, follow);
    if (!isPaidVoice(script.voice.engine as WalkthroughVoice)) return plan;
    if (!((plan.metadata?.["lines"] ?? []) as unknown[]).length) return plan;
    const { total, top } = quoteTakes(plan.metadata);
    const { spend } = options;
    if (!spend) throw new Waiting(`the voice costs up to $${total.toFixed(4)}; the user decides`, total);
    if (top > spend.perTakeUsd)
      throw new Waiting(`one take costs up to $${top.toFixed(4)}, over the $${spend.perTakeUsd} a take allowed`, total);
    if (spent + total > spend.totalUsd + 1e-9)
      throw new Waiting(`$${total.toFixed(4)} more would pass the $${spend.totalUsd} allowed for this run`, total);
    // Counted before it is asked for: a take whose answer is lost may still have been paid.
    spent += total;
    return once(cli(item, "voice", ["--execute", "--max-cost-usd", String(spend.perTakeUsd)]), label, follow);
  };

  const capture = async (item: SeriesItem, label: string, follow: (pid: number) => void) => {
    for (let attempt = 1; ;) {
      const slept = machine.lastSleep();
      // What a cut attempt of this very run left behind is half a recording: the next one records over it.
      const reply = await run(cli(item, "capture", ["--replace"]), label, { started: follow, stuck: captureStuck });
      if (reply.ok) return reply;
      if (machine.stopped()) checkHalt();
      const asleep = machine.lastSleep() !== slept;
      if (FINAL_CODES.has(reply.error ?? "") || (attempt >= CAPTURE_ATTEMPTS && !asleep)) return succeed(reply);
      say(`${label}: ${asleep ? "the computer slept" : `attempt ${attempt} of ${CAPTURE_ATTEMPTS} failed`} (${reply.error}), recording again`); // prettier-ignore
      if (!asleep) attempt += 1;
      checkHalt();
      await new Promise((done) => setTimeout(done, retryPauseMs));
    }
  };

  const render = async (item: SeriesItem, step: SeriesStep, label: string, follow: (pid: number) => void) => {
    for (let attempt = 1; ; attempt += 1) {
      const reply = await run(cli(item, "render", ["--format", formatOfStep(step)!]), label, { started: follow });
      if (!renderTimedOut(reply) || attempt >= RENDER_ATTEMPTS) return succeed(reply);
      checkHalt();
      say(`${label}: attempt ${attempt} of ${RENDER_ATTEMPTS} timed out opening the browser, rendering again`);
      await new Promise((done) => setTimeout(done, retryPauseMs));
    }
  };

  const make = async (item: SeriesItem, step: SeriesStep, follow: (pid: number) => void) => {
    const paths = walkthroughPaths(root, item.project);
    const label = id(item, step);
    const rel = (files: string[]) => files.map((f) => path.relative(root, path.resolve(root, f)));
    switch (kindOf(step)) {
      case "verify":
        return { reply: await once(cli(item, "verify"), label, follow), outputs: [] };
      case "voice": {
        const reply = await voice(item, label, follow);
        const { script } = readScript(paths.script);
        loadTakes(paths, script, item.chapter, item.locale); // every line has a take of its present words
        return { reply, outputs: rel([paths.takesIndex(item.locale)]) };
      }
      case "time": {
        const reply = await once(cli(item, "time"), label, follow);
        return { reply, outputs: rel([paths.timeline(item.chapter, item.locale)]) };
      }
      case "capture": {
        const reply = await capture(item, label, follow);
        return { reply, outputs: rel([path.join(paths.captureDir(item.chapter, item.locale), "capture.json")]) };
      }
      case "render": {
        const reply = await render(item, step, label, follow);
        const film = path.join(root, "out", item.project, `walkthrough-${item.chapter}-${item.locale}-${formatOfStep(step)}.mp4`); // prettier-ignore
        const { loudness } = series;
        const level = loudness ? (options.master ?? masterFilmLoudness)(film, loudness) : null;
        const off = level?.after != null && Math.abs(level.after - loudness!.lufs) > 1.5;
        return {
          reply,
          outputs: rel([film]),
          warnings: off ? [`loudness is ${level.after} LUFS, not ${loudness!.lufs}`] : [],
        };
      }
      case "package": {
        const out = series.out ? ["--out", series.out] : [];
        const reply = await once(cli(item, "package", ["--format", formatOfStep(step)!, ...out]), label, follow);
        if (!reply.outputs?.some((f) => f.endsWith(".mp4"))) throw new Failed("packaging gave no film", reply.log);
        return { reply, outputs: rel(reply.outputs) };
      }
    }
  };

  const perform = async (item: SeriesItem, step: SeriesStep) => {
    const lane = laneOf(step);
    const other = lanes[lane === "record" ? "film" : "record"];
    const allowed = () => {
      checkHalt();
      const memory = machine.freeMemory();
      return memory !== null && memory < MEMORY_FLOOR_PERCENT && other.holder()
        ? `${memory}% of memory is free and the other lane is busy`
        : null;
    };
    const waiting = (why: string) => say(`${id(item, step)}: waiting, ${why}`);
    await lanes[lane].hold(
      id(item, step),
      async (follow) => {
        // Another queue may have made it while this one waited.
        const status = stepStatus(root, item, step, series);
        if (status === "done") return settle(item, step, { state: "kept" });
        const made = madeFiles(root, item, step);
        if (made.length && status !== "unfinished" && !options.replace)
          throw new Waiting(`${made[0]} was made from something else; --replace makes it again and keeps the old one`);
        const from = fingerprint(root, item, step, series);
        if (!from) throw new Failed("something it is made from is missing");
        const begin = { done: false, from, outputs: [], at: now().toISOString() };
        const aside = setAside(root, item, made, begin.at.replace(/[:.]/g, "-"));
        if (aside) say(`${id(item, step)}: earlier files moved to ${aside}`);
        recordStep(root, item, step, begin);
        const { reply, outputs, warnings = [] } = await make(item, step, follow);
        recordStep(root, item, step, { done: true, from, outputs, at: now().toISOString() });
        // A step answers with its own warnings, or with one list for each chapter.
        const told = (reply.metadata ?? {}) as { warnings?: unknown[]; chapters?: { warnings?: unknown[] }[] };
        const own = [told.warnings, ...(told.chapters ?? []).map((c) => c?.warnings)].flatMap((list) =>
          Array.isArray(list) ? list : [],
        );
        const all = [...own.map(String), ...warnings];
        settle(item, step, { state: "done", ...(all.length ? { warnings: all } : {}) });
      },
      { waiting, allowed, pollMs },
    );
  };

  /** The first step, in the order of the list, that this lane can do now. Settles whatever needs no work on the way. */
  const next = (lane: Lane): { item: SeriesItem; step: SeriesStep } | "later" | undefined => {
    let later = false;
    for (const item of items)
      for (const step of stepsOf(item)) {
        const key = id(item, step);
        if (results.has(key)) continue;
        if (running.has(key)) {
          later = true;
          continue;
        }
        const before = needs(step);
        const chosen = !wanted || wanted.includes(kindOf(step));
        const first = before && results.get(id(item, before));
        if (before && !first) {
          later = true;
          continue;
        }
        let status;
        try {
          status = stepStatus(root, item, step, series);
        } catch (error) {
          settle(item, step, { state: "failed", why: error instanceof Error ? error.message : String(error) });
          continue;
        }
        const ready = !first || first.state === "done" || first.state === "kept";
        if (!ready) settle(item, step, { state: "skipped", why: `${before} is not finished` });
        else if (status === "done") settle(item, step, { state: "kept" });
        else if (!chosen) settle(item, step, { state: "skipped", why: "not among the chosen steps" });
        else if (laneOf(step) === lane) return { item, step };
        else later = true;
      }
    return later ? "later" : undefined;
  };

  const work = async (lane: Lane) => {
    while (!halt) {
      const job = next(lane);
      if (!job) return;
      if (job === "later") {
        await new Promise<void>((done) => wake.push(done));
        continue;
      }
      const { item, step } = job;
      running.add(id(item, step));
      try {
        await perform(item, step);
      } catch (error) {
        if (error instanceof SeriesHalt) halt = error;
        else if (error instanceof Waiting)
          settle(item, step, { state: "waiting", why: error.message, quotedUsd: error.quotedUsd });
        else {
          const why = error instanceof Error ? error.message : String(error);
          settle(item, step, { state: "failed", why, log: error instanceof Failed ? error.log : undefined });
        }
      } finally {
        running.delete(id(item, step));
        wake.forEach((go) => go());
        wake = [];
      }
    }
  };
  await Promise.all([work("record").finally(() => wake.forEach((go) => go())), work("film")]);
  if (halt) throw halt;
  return [...results.values()];
};
