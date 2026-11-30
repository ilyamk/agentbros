import path from "node:path";
import { CliErrorObject, parseArgs, runScript } from "../src/lib/cli";
import { measureActiveTime, readJournal, IDLE_GAP_SEC } from "../src/lib/film/time-claims";

const SPECS = [
  { name: "project", description: "Project whose pipeline/events.jsonl is read" },
  { name: "journal", description: "An events.jsonl to read instead of the project's" },
  { name: "from", description: "ISO time: only activity at or after it" },
  { name: "to", description: "ISO time: only activity at or before it" },
  {
    name: "idle-gap",
    type: "number",
    default: IDLE_GAP_SEC,
    description: "Seconds between activity above which the time counts as idle, not work",
  },
] as const;

void runScript(async () => {
  const args = parseArgs(SPECS);
  const journal =
    args.journal ?? (args.project ? path.join("public/projects", args.project, "pipeline/events.jsonl") : undefined);
  if (!journal) throw new CliErrorObject({ code: "INVALID_INPUT", message: "Pass --project or --journal." });
  if (!(args["idle-gap"]! > 0))
    throw new CliErrorObject({ code: "INVALID_INPUT", message: "--idle-gap must be a positive number of seconds." });
  const events = readJournal(journal);
  if (!events.length) throw new CliErrorObject({ code: "FILE_NOT_FOUND", message: `No journal events in ${journal}.` });
  const measured = measureActiveTime(events, {
    ...(args.from ? { from: args.from } : {}),
    ...(args.to ? { to: args.to } : {}),
    idleGapSec: args["idle-gap"]!,
  });
  return {
    outputs: [],
    metadata: {
      journal,
      ...measured,
      measuredTime: {
        activeSec: measured.activeSec,
        spanSec: measured.spanSec,
        source: journal,
        method: measured.method,
      },
      note: "Cite measuredTime on a product-truth claim that states agent time; say the active figure, never the span, as work.",
      apiCalls: 0,
    },
  };
});
