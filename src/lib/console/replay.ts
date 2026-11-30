import { ConsoleEventSchema, EVENT_DATA_SCHEMAS } from "../../types/console";
import { z } from "zod";

const token = z
  .string()
  .min(1)
  .max(128)
  .refine((value) => !/[\x00-\x1f\x7f]/.test(value));
export const replayEventSchema = z.strictObject({
  id: z.ulid(),
  at: z.iso.datetime({ offset: true }),
  actor: token,
  target: token,
  action: z.enum(["read", "link", "run", "check", "write"]),
  state: token,
});
const maxEvents = 4000;
export const replaySchema = z
  .strictObject({ version: z.literal(1), events: z.array(replayEventSchema).min(1).max(maxEvents) })
  .refine(
    ({ events }) =>
      new Set(events.map((event) => event.id)).size === events.length &&
      events.every((event, i) => i === 0 || Date.parse(events[i - 1]!.at) <= Date.parse(event.at)),
    "Replay events must be unique and in timestamp order",
  );
export type Replay = z.infer<typeof replaySchema>;
export const replayByteLimit = 8 * 1024 * 1024;

export function prepareReplay(journal: string): Replay {
  if (new TextEncoder().encode(journal).length > replayByteLimit) throw new Error("Replay journal exceeds 8 MiB");
  const seen = new Map<string, string>();
  const events: Replay["events"] = [];
  for (const [index, line] of journal.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    let event;
    try {
      event = ConsoleEventSchema.parse(JSON.parse(line));
    } catch {
      throw new Error(`Invalid Console journal event on line ${index + 1}`);
    }
    const { id, at } = event;
    const identity = JSON.stringify(event);
    if (seen.has(id)) {
      if (seen.get(id) !== identity) throw new Error(`Conflicting event ID on line ${index + 1}`);
      continue;
    }
    seen.set(id, identity);
    if (event.kind === "agent.start" || event.kind === "agent.end") {
      const data = EVENT_DATA_SCHEMAS[event.kind].parse(event.data);
      const target = event.step ?? "session";
      const outcome = "outcome" in data && typeof data.outcome === "string" ? data.outcome : "unknown";
      events.push({
        id,
        at,
        actor: data.agentId,
        target,
        action: event.kind === "agent.start" ? "read" : "write",
        state: event.kind === "agent.start" ? "started" : outcome,
      });
    }
    if (event.kind === "cli.start" || event.kind === "cli.end")
      events.push({
        id,
        at,
        actor: event.runId!,
        target: event.alias!,
        action: event.kind === "cli.start" ? "run" : "check",
        state: event.kind === "cli.start" ? "started" : event.ok ? "succeeded" : "failed",
      });
    if (event.kind === "job.state") {
      const data = EVENT_DATA_SCHEMAS["job.state"].parse(event.data);
      events.push({
        id,
        at,
        actor: data.jobId,
        target: typeof data.stage === "string" ? data.stage : "generation",
        action: "link",
        state: data.state,
      });
    }
    if (events.length > maxEvents) throw new Error("Replay exceeds 4,000 events. Select a shorter journal window.");
  }
  return replaySchema.parse({
    version: 1,
    events: events.sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || a.id.localeCompare(b.id, "en")),
  });
}
