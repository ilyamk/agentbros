/**
 * The agent's story from the journal (2026-12-10): chat sessions and turns from hook narrative, CLI runs joined to the
 * shell call that started them, job states folded per job, older lines without a session adopted by the chat before
 * them, and a journal with commands only flagged as not narrated.
 */
import { describe, expect, it } from "vitest";
import type { ConsoleEvent } from "@contract";
import { ADOPT_MS, buildFeed, commandRuns, openTurnOf } from "./activity-feed";

const SESSION = "5f0c2a1e-8d3b-4c6a-9e7f-2b1d0c9a8e71";
const OTHER = "9b1e0c2a-1d3b-4c6a-9e7f-2b1d0c9a8e72";
let seq = 0;
const at = (minute: number, second = 0) => new Date(Date.UTC(2026, 11, 10, 3, minute, second)).toISOString();
const id = () => `01M9F0TVF4F1H9G0D728RX${String(seq++).padStart(4, "0")}`;

const hook = (minute: number, data: Record<string, unknown>, session = SESSION, second = 0): ConsoleEvent => ({
  v: 1,
  id: id(),
  at: at(minute, second),
  project: "demo",
  kind: "agent.notification",
  agent: { name: "main", role: "orchestrator", harness: "claude-code", sessionId: session },
  actor: "agent",
  channel: "hook",
  data: data as ConsoleEvent["data"],
});

const cli = (
  minute: number,
  runId: string,
  alias: string,
  end?: { ok: boolean; error?: string; elapsedMs?: number },
  session?: string,
): ConsoleEvent[] => {
  const common = {
    v: 1 as const,
    project: "demo",
    runId,
    alias,
    agent: { harness: "claude-code" as const, ...(session ? { sessionId: session } : {}) },
    actor: "agent" as const,
    channel: "cli" as const,
  };
  return [
    { ...common, id: id(), at: at(minute, 1), kind: "cli.start", argv: ["--project", "demo"] },
    ...(end ? [{ ...common, id: id(), at: at(minute, 5), kind: "cli.end" as const, ...end }] : []),
  ];
};

const job = (minute: number, state: string, jobId = "higgsfield:abc"): ConsoleEvent => ({
  v: 1,
  id: id(),
  at: at(minute, 30),
  project: "demo",
  kind: "job.state",
  agent: { harness: "claude-code" },
  actor: "agent",
  channel: "cli",
  data: { jobId, state, provider: "higgsfield" } as ConsoleEvent["data"],
});

describe("activity feed", () => {
  it("joins a shell call and the pnpm run it started into one step", () => {
    expect(commandRuns("pnpm generate:model --project demo", "generate:model")).toBe(true);
    expect(commandRuns("cd x && pnpm -s budget --project demo", "budget")).toBe(true);
    expect(commandRuns("pnpm run render --project demo", "render")).toBe(true);
    expect(commandRuns("pnpm budget:show", "budget")).toBe(false);
    expect(commandRuns("echo pnpm-budget", "budget")).toBe(false);
  });

  it("tells one chat as turns: the request, the steps and the reply", () => {
    const events = [
      hook(0, { type: "user-prompt", text: "Make episode two", body: "Make episode two\n720p, one take" }),
      hook(1, {
        type: "tool",
        text: "Generate episode two",
        description: "Generate episode two",
        command: "pnpm generate:model --project demo",
      }),
      ...cli(1, "RUN1", "generate:model", { ok: true, elapsedMs: 300_000 }),
      job(2, "reserved"),
      job(3, "running"),
      job(6, "published"),
      hook(7, { type: "turn-end", text: "Episode two is ready.", body: "Episode two is ready.\n\n**20 s**, 9:16." }),
      hook(8, { type: "user-prompt", text: "What did it cost?" }),
      hook(8, { type: "tool", text: "Show the budget", command: "pnpm budget --project demo" }, SESSION, 10),
    ];
    const feed = buildFeed(events);
    expect(feed.narrated).toBe(true);
    expect(feed.sessions).toHaveLength(1);
    const [session] = feed.sessions;
    expect(session!.id).toBe(SESSION);
    expect(session!.turns).toHaveLength(2);
    const [first, second] = session!.turns;
    expect(first!.request?.body).toBe("Make episode two\n720p, one take");
    expect(first!.reply?.body).toContain("**20 s**");
    // The shell call carries its pnpm run; the job's states fold into one step with the newest state.
    expect(first!.steps.map((step) => step.kind)).toEqual(["tool", "job"]);
    const call = first!.steps[0]!;
    expect(call.kind === "tool" && call.cli).toEqual({
      runId: "RUN1",
      alias: "generate:model",
      ok: true,
      elapsedMs: 300_000,
    });
    expect(first!.steps[1]).toMatchObject({ kind: "job", state: "published" });
    // The newest turn has no reply yet: it is the one in progress.
    expect(second!.request?.text).toBe("What did it cost?");
    expect(openTurnOf(feed)).toBe(second);
  });

  it("keeps a failed command as its own step with the error, and turns without a request", () => {
    const events = [
      ...cli(0, "RUN2", "generate:model", { ok: false, error: "BUDGET_EXCEEDED" }, SESSION),
      hook(1, { type: "turn-end", text: "The budget stopped the run." }),
      hook(2, { type: "tool-failure", text: "Bash failed: exit 1" }),
      hook(3, { type: "turn-end", text: "Fixed." }),
    ];
    const turns = buildFeed(events).sessions[0]!.turns;
    expect(turns).toHaveLength(2);
    expect(turns[0]!.steps[0]).toMatchObject({
      kind: "cli",
      cli: { alias: "generate:model", ok: false, error: "BUDGET_EXCEEDED" },
    });
    expect(turns[0]!.reply?.text).toBe("The budget stopped the run.");
    expect(turns[1]!.steps[0]).toMatchObject({ kind: "note", type: "tool-failure", failed: true });
    expect(openTurnOf(buildFeed(events))).toBeUndefined();
  });

  it("adopts an older line without a session into the chat just before it, and no later than ADOPT_MS", () => {
    const late = new Date(Date.parse(at(1)) + ADOPT_MS + 60_000).toISOString();
    const events: ConsoleEvent[] = [
      hook(0, { type: "turn-end", text: "Started." }),
      ...cli(1, "RUN3", "budget", { ok: true }),
      { ...cli(1, "RUN4", "render", { ok: true })[0]!, at: late },
    ];
    const feed = buildFeed(events);
    expect(feed.narrated).toBe(false);
    const ids = feed.sessions.map((session) => session.id);
    expect(ids).toEqual([undefined, SESSION]);
    expect(feed.sessions[1]!.turns.at(-1)!.steps[0]).toMatchObject({ kind: "cli", cli: { alias: "budget" } });
  });

  it("keeps two chats apart and puts the newest first", () => {
    const events = [
      hook(0, { type: "user-prompt", text: "First chat" }),
      hook(1, { type: "user-prompt", text: "Second chat" }, OTHER),
      hook(2, { type: "turn-end", text: "Done in first" }),
    ];
    const feed = buildFeed(events);
    expect(feed.sessions.map((session) => session.id)).toEqual([SESSION, OTHER]);
    expect(feed.sessions[0]!.turns[0]!.reply?.text).toBe("Done in first");
  });

  it("shows subagents inside the turn that sent them", () => {
    const start: ConsoleEvent = {
      v: 1,
      id: id(),
      at: at(1),
      project: "demo",
      kind: "agent.start",
      agent: { name: "general-purpose", role: "subagent", harness: "claude-code", sessionId: SESSION },
      actor: "agent",
      channel: "hook",
      data: { agentId: "a1", agentType: "general-purpose", scope: "subagent" },
    };
    const events = [
      hook(0, { type: "user-prompt", text: "Fix the console" }),
      start,
      hook(1, { type: "agent-link", text: "Console costs", agentId: "a1", agentType: "general-purpose" }),
      hook(2, { type: "tool", text: "Run the tests", command: "pnpm console:test", agentId: "a1" }),
    ];
    const steps = buildFeed(events).sessions[0]!.turns[0]!.steps;
    expect(steps.map((step) => step.kind)).toEqual(["subagent", "subagent", "tool"]);
    expect(steps[2]).toMatchObject({ agentId: "a1" });
  });
});

describe("activity feed: what is not the user's request", () => {
  it("skips a turn the harness started (a subagent's hand-back) and names a subagent's shell calls", () => {
    const events = [
      hook(0, { type: "user-prompt", text: "Fix the console" }),
      hook(1, { type: "agent-link", text: "Console costs", agentId: "a1", agentType: "general-purpose" }),
      hook(2, { type: "tool", text: "Run the tests", command: "pnpm console:test", agentId: "a1" }),
      hook(3, { type: "user-prompt", text: '<agent-message from="a1"> [Subagent hand-back] The text below…' }),
    ];
    const turns = buildFeed(events).sessions[0]!.turns;
    expect(turns).toHaveLength(1);
    expect(turns[0]!.request?.text).toBe("Fix the console");
    expect(turns[0]!.steps[1]).toMatchObject({ kind: "tool", agentId: "a1", agent: "general-purpose" });
  });
});
