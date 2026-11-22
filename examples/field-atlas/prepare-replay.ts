import { readFileSync, statSync } from "node:fs";
import { prepareReplay, replayByteLimit } from "../../src/lib/console/replay";
import { replayCursors, replayLayoutSchema } from "./replay-cursors";
import { parseArgs, runScript } from "../../src/lib/cli";

void runScript(async () => {
  const args = parseArgs([
    { name: "journal", description: "Local Console events.jsonl file" },
    { name: "layout", description: "Optional JSON anchors for Remotion cursor props" },
  ] as const);
  if (!args.journal) throw new Error("--journal is required");
  const file = statSync(args.journal);
  if (!file.isFile() || file.size > replayByteLimit) throw new Error("Use a journal file of at most 8 MiB");
  const replay = prepareReplay(readFileSync(args.journal, "utf8"));
  const cursorPlan = args.layout
    ? replayCursors(replay, replayLayoutSchema.parse(JSON.parse(readFileSync(args.layout, "utf8"))))
    : undefined;
  return { metadata: { replay, cursorPlan } };
});
