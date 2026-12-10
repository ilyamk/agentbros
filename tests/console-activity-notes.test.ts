/**
 * The agent's story in the projector (2026-12-10): each run's newest narrative line (`lastNote`), a chat whose
 * `agent.start` never reached the project still listed from its lines, and CLI lines carrying the chat's session id
 * from the harness's environment, so the console can group a command with the hooks' lines of the same chat.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { ConsoleEventSchema, type ConsoleEvent } from "../src/types/console";
import { agentRuns } from "../src/lib/console/view/activity";
import { harnessOf } from "../src/lib/console/journal";

const SESSION = "5f0c2a1e-8d3b-4c6a-9e7f-2b1d0c9a8e71";
const at = (minute: number) => new Date(Date.UTC(2026, 11, 10, 3, minute)).toISOString();
let seq = 0;
const line = (minute: number, kind: ConsoleEvent["kind"], fields: Partial<ConsoleEvent>): ConsoleEvent =>
  ConsoleEventSchema.parse({
    v: 1,
    id: `01M9F0TVF4F1H9G0D728RX${String(seq++).padStart(4, "0")}`,
    at: at(minute),
    project: "demo",
    kind,
    actor: "agent",
    channel: "hook",
    agent: { name: "main", role: "orchestrator", harness: "claude-code", sessionId: SESSION },
    ...fields,
  });

test("lastNote: the chat's newest request, shell call or reply; a subagent's own shell calls and its last message", () => {
  const events = [
    line(0, "agent.start", { data: { agentId: SESSION, scope: "session" } }),
    line(1, "agent.notification", { data: { type: "user-prompt", text: "Make episode two" } }),
    line(2, "agent.notification", { data: { type: "tool", text: "Generate episode two" } }),
    line(3, "agent.start", {
      agent: { name: "general-purpose", role: "subagent", harness: "claude-code", sessionId: SESSION },
      data: { agentId: "sub-1", agentType: "general-purpose", scope: "subagent" },
    }),
    line(4, "agent.notification", { data: { type: "tool", text: "Run the console tests", agentId: "sub-1" } }),
    line(5, "agent.notification", { data: { type: "permission-prompt", text: "Claude needs permission" } }),
  ];
  const runs = agentRuns(events, { now: Date.parse(at(6)) });
  const chat = runs.find((run) => run.id === SESSION)!;
  const sub = runs.find((run) => run.id === "sub-1")!;
  assert.equal(chat.lastNote, "Generate episode two", "a permission prompt is not narrative");
  assert.equal(chat.lastNoteAt, at(2));
  assert.equal(sub.lastNote, "Run the console tests");
  const ended = agentRuns(
    [
      ...events,
      line(7, "agent.end", {
        data: { agentId: "sub-1", scope: "subagent", outcome: "done", lastMessage: "All 52 tests pass." },
      }),
    ],
    { now: Date.parse(at(8)) },
  );
  assert.equal(ended.find((run) => run.id === "sub-1")!.lastNote, "All 52 tests pass.");
});

test("a chat known only from its lines (the project was made mid-session) is a finished run with its newest line", () => {
  const long = `Episode one is ready.\n\n${"word ".repeat(200)}`;
  const runs = agentRuns(
    [
      line(0, "agent.notification", { data: { type: "turn-end", text: "Started the generation." } }),
      line(9, "agent.notification", { data: { type: "turn-end", text: long.slice(0, 512), body: long } }),
    ],
    { now: Date.parse(at(10)) },
  );
  assert.equal(runs.length, 1);
  const [chat] = runs;
  assert.equal(chat!.id, SESSION);
  assert.equal(chat!.name, "main");
  assert.equal(chat!.status, "done", "never shown as working: nothing says it still runs");
  assert.equal(chat!.startedAt, at(0));
  assert.equal(chat!.endedAt, at(9));
  assert.equal(chat!.durationMs, 9 * 60_000);
  assert.ok(chat!.lastNote!.startsWith("Episode one is ready. word"), "one line");
  assert.ok(chat!.lastNote!.length <= 512);
});

test("CLI lines carry the harness's chat session id when its environment names one", () => {
  assert.deepEqual(harnessOf({ CLAUDECODE: "1", CLAUDE_CODE_SESSION_ID: SESSION }), {
    harness: "claude-code",
    sessionId: SESSION,
  });
  assert.deepEqual(harnessOf({ CODEX_THREAD_ID: "thread_01abc" }), { harness: "codex", sessionId: "thread_01abc" });
  assert.deepEqual(harnessOf({ CLAUDECODE: "1" }), { harness: "claude-code" });
  assert.deepEqual(harnessOf({ CLAUDECODE: "1", CLAUDE_CODE_SESSION_ID: "../../etc passwd" }), {
    harness: "claude-code",
  });
  assert.equal(harnessOf({}), undefined);
});
