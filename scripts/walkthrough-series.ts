import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { assertPathWithin, CliErrorObject, emitProgress, parseArgs, runScript } from "../src/lib/cli";
import { WalkthroughTimeError } from "../src/lib/walkthrough/time";
import { LaneLock } from "../src/lib/walkthrough/series/lanes";
import { machine, scriptRunner, stopChildren } from "../src/lib/walkthrough/series/machine";
import { pauseFile, runSeries, SeriesHalt, type StepResult } from "../src/lib/walkthrough/series/run";
import { seriesItems, STEP_KINDS, stepsOf, stepStatus, type StepKind } from "../src/lib/walkthrough/series/steps";
import { walkthroughSeriesSchema } from "../src/types/walkthrough-series";

/**
 * walkthrough:series makes many scripted walkthroughs from one list: verify, voice, time, capture, render and package,
 * only what is missing or out of date, a recording and a film side by side (docs/walkthroughs.md#a-series-of-walkthroughs).
 */
const ROOT = process.cwd();
const DIR = path.join(ROOT, ".cache", "walkthrough-series");

runScript(async () => {
  const args = parseArgs([
    { name: "action", choices: ["status", "run", "pause", "resume"], default: "status", description: "status: what is done and what is out of date; run: make the rest; pause: let the running step finish, start no other; resume: lift the pause (then run again)" }, // prettier-ignore
    { name: "series", description: "The list, a JSON file (status, run); schema: src/types/walkthrough-series.ts" },
    { name: "project", description: "Only these projects of the list, separated by commas" },
    { name: "locale", description: "Only this locale" },
    { name: "steps", description: `Only these steps, separated by commas: ${STEP_KINDS.join(", ")}` },
    { name: "replace", type: "boolean", default: false, description: "run: record, render or package again what is out of date (the user has said so); earlier files move to out/<project>/replaced/" }, // prettier-ignore
    { name: "execute", type: "boolean", default: false, description: "run: make paid voice takes; without it they are quoted and their films wait" }, // prettier-ignore
    { name: "max-cost-usd", type: "number", description: "run --execute: the user's bound for one take" },
    { name: "max-total-usd", type: "number", description: "run --execute: the user's bound for this whole run" },
    { name: "min-free-gb", type: "number", default: 20, description: "run: stop before a step when the disk has less free space" }, // prettier-ignore
  ] as const);
  mkdirSync(DIR, { recursive: true });
  const lanes = () =>
    Object.fromEntries((["record", "film"] as const).map((lane) => [lane, new LaneLock(DIR, lane).holder()]));

  if (args.action === "pause" || args.action === "resume") {
    if (args.action === "pause") writeFileSync(pauseFile(DIR), `${new Date().toISOString()}\n`);
    else rmSync(pauseFile(DIR), { force: true });
    return { outputs: [], metadata: { paused: args.action === "pause", running: lanes() } };
  }

  const invalid = (message: string) => new CliErrorObject({ code: "INVALID_INPUT", message });
  if (!args.series) throw invalid(`--action ${args.action} needs --series <file>`);
  const file = path.resolve(ROOT, args.series);
  if (!existsSync(file)) throw new CliErrorObject({ code: "FILE_NOT_FOUND", message: `No series file ${args.series}` });
  const guard = <T>(work: () => T): T => {
    try {
      return work();
    } catch (error) {
      if (error instanceof CliErrorObject) throw error;
      const message = error instanceof Error ? error.message : String(error);
      throw new CliErrorObject({ code: error instanceof WalkthroughTimeError ? "VALIDATION" : "INVALID_INPUT", message }); // prettier-ignore
    }
  };
  const parsed = walkthroughSeriesSchema.safeParse(guard(() => JSON.parse(readFileSync(file, "utf8")) as unknown));
  if (!parsed.success)
    throw new CliErrorObject({
      code: "VALIDATION",
      message: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; "),
    });
  const series = parsed.data;
  if (series.out) assertPathWithin(path.join(ROOT, "out"), path.resolve(ROOT, series.out));
  const only = args.project?.split(",").map((s) => s.trim());
  const steps = args.steps?.split(",").map((s) => s.trim());
  const unknown = steps?.find((s) => !(STEP_KINDS as readonly string[]).includes(s));
  if (unknown) throw invalid(`No step ${unknown}; steps are ${STEP_KINDS.join(", ")}`);
  const items = guard(() => seriesItems(ROOT, series)).filter(
    (item) => (!only || only.includes(item.project)) && (!args.locale || item.locale === args.locale),
  );
  if (!items.length) throw invalid("Nothing in the series matches --project and --locale");

  if (args.action === "status") {
    const rows = items.map((item) => ({
      item: item.key,
      steps: Object.fromEntries(stepsOf(item).map((step) => [step, stepStatus(ROOT, item, step, series)])),
    }));
    const finished = rows.filter((row) => Object.values(row.steps).every((s) => s === "done")).length;
    return {
      outputs: [],
      metadata: {
        series: series.id,
        paused: existsSync(pauseFile(DIR)),
        running: lanes(),
        finished,
        total: rows.length,
        items: rows,
      },
    };
  }

  const [perTakeUsd, totalUsd] = [args["max-cost-usd"], args["max-total-usd"]];
  if (args.execute && !(perTakeUsd && perTakeUsd > 0 && totalUsd && totalUsd > 0))
    throw invalid("--execute needs the user's bounds: --max-cost-usd for one take and --max-total-usd for the run");
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, stopChildren);
  let results: StepResult[];
  try {
    results = await runSeries({
      root: ROOT,
      dir: DIR,
      series,
      items,
      steps: steps as StepKind[] | undefined,
      replace: args.replace,
      ...(args.execute ? { spend: { perTakeUsd: perTakeUsd!, totalUsd: totalUsd! } } : {}),
      minFreeGb: args["min-free-gb"],
      run: scriptRunner(ROOT, path.join(DIR, "logs")),
      machine,
      say: (line) => emitProgress(line),
    });
  } catch (error) {
    if (error instanceof SeriesHalt) throw new CliErrorObject({ code: error.code, message: error.message });
    throw error;
  }
  const of = (state: StepResult["state"]) => results.filter((r) => r.state === state);
  const metadata = {
    series: series.id,
    done: of("done").length,
    kept: of("kept").length,
    waiting: of("waiting"),
    failed: of("failed"),
    skipped: of("skipped").length,
    warnings: results.flatMap((r) => (r.warnings ?? []).map((w) => `${r.item} ${r.step}: ${w}`)),
  };
  if (metadata.failed.length)
    throw new CliErrorObject({
      code: "PARTIAL_FAILURE",
      message: metadata.failed.map((r) => `${r.item} ${r.step}: ${r.why}`).join("; "),
      details: metadata,
    });
  return { outputs: [], metadata };
});
