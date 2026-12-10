/**
 * The agent's story from the project's journal (2026-12-10), for the Activity panel: chat sessions, each a list of
 * turns (the user's request, the steps the agent took, its closing reply). Pure: the same events give the same feed.
 *
 * Sources, all journal lines: the hooks' `agent.notification` (`user-prompt`, `tool` for a shell call with its
 * description, `turn-end` with the reply, failures, permission prompts, `agent-link`), `agent.start`/`agent.end` of
 * subagents, the CLI's `cli.start`/`cli.end` and the job store's `job.state`. A line names its chat by
 * `agent.sessionId`; an older CLI or job line without one joins the chat that was active just before it, when there
 * was one within {@link ADOPT_MS}. Subagents share their parent's session, so their lines stay in its turns, marked by
 * agent id. A shell call and the `pnpm` command it started are one step.
 */
import type { ConsoleEvent } from "@contract";

/** How long after a chat's last line a CLI or job line without a session still counts as that chat's. */
export const ADOPT_MS = 2 * 60 * 60 * 1000;
/** How long after a shell call its `pnpm <alias>` run can start and still be that call's. */
export const JOIN_MS = 60 * 1000;
/** Bounds per feed (the journal holds up to 50,000 lines). */
export const MAX_SESSIONS = 20;
export const MAX_TURNS = 300;
export const MAX_STEPS = 400;

export type CliResult = { runId: string; alias: string; ok?: boolean; error?: string; elapsedMs?: number };

export type Step =
  | {
      kind: "tool";
      id: string;
      at: string;
      text: string;
      command?: string;
      agentId?: string;
      /** The subagent's type (or short id) when a subagent made the call. */
      agent?: string;
      cli?: CliResult;
    }
  | { kind: "cli"; id: string; at: string; cli: CliResult; argv?: string[]; message?: string; agentId?: string }
  | { kind: "job"; id: string; at: string; jobId: string; state: string }
  | { kind: "subagent"; id: string; at: string; name: string; phase: "start" | "end" | "link"; text?: string }
  | { kind: "note"; id: string; at: string; type: string; text: string; failed: boolean };

export type Said = { at: string; text: string; body?: string };

export type Turn = {
  id: string;
  startedAt: string;
  lastAt: string;
  request?: Said;
  reply?: Said;
  steps: Step[];
  /** Steps dropped from the front of a very long turn. */
  droppedSteps: number;
};

export type Session = {
  /** The harness's chat session id; undefined for lines no chat claims. */
  id?: string;
  harness?: string;
  startedAt: string;
  lastAt: string;
  /** Oldest first. */
  turns: Turn[];
  droppedTurns: number;
};

export type Feed = {
  /** Newest activity first. */
  sessions: Session[];
  /** The journal has hook narrative (requests or shell calls); false means only commands were recorded. */
  narrated: boolean;
};

const ms = (iso: string) => Date.parse(iso);
const str = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : undefined);
const FAILURE_TYPES = new Set(["tool-failure", "stop-failure", "interrupt"]);
/** A turn the harness started itself (a subagent's hand-back, a task notice): not the user's request. */
const HARNESS_PROMPT = /^<(agent-message|task-notification|system-reminder|teammate-message)\b/;

/** True when a shell command line runs `pnpm <alias>` (or `pnpm run <alias>`, `pnpm -s <alias>`). */
export function commandRuns(command: string | undefined, alias: string): boolean {
  if (!command || !alias) return false;
  const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[\\s;&|(])pnpm(\\s+-{1,2}[\\w-]+)*(\\s+run)?\\s+${escaped}(?=$|[\\s;&|)])`).test(command);
}

export function buildFeed(events: readonly ConsoleEvent[]): Feed {
  const sessions = new Map<string, Session>();
  const loose: Session = { startedAt: "", lastAt: "", turns: [], droppedTurns: 0 };
  let narrated = false;
  /** The session the newest session-bearing line belonged to, and when. */
  let recent: Session | undefined;
  const byRun = new Map<string, { step: Step; session: Session }>();
  /** Subagent id → its type, from its start or the link that sent it. */
  const agentTypes = new Map<string, string>();
  const subagentName = (agentId: string | undefined, type: string | undefined) =>
    type ?? (agentId ? agentTypes.get(agentId) : undefined) ?? (agentId ? agentId.slice(0, 8) : "subagent");

  const sessionFor = (event: ConsoleEvent): Session => {
    const id = event.agent?.sessionId;
    if (id) {
      let session = sessions.get(id);
      if (!session) {
        session = {
          id,
          ...(event.agent?.harness ? { harness: event.agent.harness } : {}),
          startedAt: event.at,
          lastAt: event.at,
          turns: [],
          droppedTurns: 0,
        };
        sessions.set(id, session);
      }
      recent = session;
      return session;
    }
    if (recent && ms(event.at) - ms(recent.lastAt) <= ADOPT_MS) return recent;
    return loose;
  };

  const openTurn = (session: Session, at: string, id: string): Turn => {
    const last = session.turns.at(-1);
    if (last && !last.reply) return last;
    const turn: Turn = { id, startedAt: at, lastAt: at, steps: [], droppedSteps: 0 };
    session.turns.push(turn);
    if (session.turns.length > MAX_TURNS) {
      session.turns.shift();
      session.droppedTurns += 1;
    }
    return turn;
  };

  const push = (session: Session, turn: Turn, step: Step) => {
    turn.steps.push(step);
    if (turn.steps.length > MAX_STEPS) {
      turn.steps.shift();
      turn.droppedSteps += 1;
    }
    touch(session, turn, step.at);
  };

  const touch = (session: Session, turn: Turn | undefined, at: string) => {
    if (!session.startedAt) session.startedAt = at;
    if (!session.lastAt || ms(at) >= ms(session.lastAt)) session.lastAt = at;
    if (turn && ms(at) >= ms(turn.lastAt)) turn.lastAt = at;
  };

  for (const event of events) {
    const data = (event.data ?? {}) as Record<string, unknown>;
    switch (event.kind) {
      case "agent.notification": {
        const type = str(data.type) ?? "note";
        const text = str(data.text);
        const body = str(data.body);
        const session = sessionFor(event);
        if (type === "user-prompt") {
          narrated = true;
          if ((!text && !body) || HARNESS_PROMPT.test(text ?? body ?? "")) break;
          const last = session.turns.at(-1);
          // A request starts a new turn unless the open one has nothing yet.
          const turn =
            last && !last.reply && !last.request && !last.steps.length
              ? last
              : (() => {
                  const next: Turn = {
                    id: event.id,
                    startedAt: event.at,
                    lastAt: event.at,
                    steps: [],
                    droppedSteps: 0,
                  };
                  session.turns.push(next);
                  if (session.turns.length > MAX_TURNS) {
                    session.turns.shift();
                    session.droppedTurns += 1;
                  }
                  return next;
                })();
          turn.request = { at: event.at, text: text ?? body!.split("\n")[0]!, ...(body ? { body } : {}) };
          touch(session, turn, event.at);
        } else if (type === "turn-end") {
          if (!text && !body) {
            touch(session, session.turns.at(-1), event.at);
            break;
          }
          const turn = openTurn(session, event.at, event.id);
          turn.reply = { at: event.at, text: text ?? body!.split("\n")[0]!, ...(body ? { body } : {}) };
          touch(session, turn, event.at);
        } else if (type === "tool") {
          narrated = true;
          const turn = openTurn(session, event.at, event.id);
          push(session, turn, {
            kind: "tool",
            id: event.id,
            at: event.at,
            text: text ?? str(data.command) ?? "",
            ...(str(data.command) ? { command: str(data.command) } : {}),
            ...(str(data.agentId)
              ? { agentId: str(data.agentId), agent: subagentName(str(data.agentId), undefined) }
              : {}),
          });
        } else if (type === "agent-link") {
          if (str(data.agentId) && str(data.agentType)) agentTypes.set(str(data.agentId)!, str(data.agentType)!);
          const turn = openTurn(session, event.at, event.id);
          push(session, turn, {
            kind: "subagent",
            id: event.id,
            at: event.at,
            name: subagentName(str(data.agentId), str(data.agentType)),
            phase: "link",
            ...(text ? { text } : {}),
          });
        } else if (text) {
          const turn = openTurn(session, event.at, event.id);
          push(session, turn, {
            kind: "note",
            id: event.id,
            at: event.at,
            type,
            text,
            failed: FAILURE_TYPES.has(type),
          });
        }
        break;
      }
      case "agent.start":
      case "agent.end": {
        if (data.scope !== "subagent") {
          // A chat's own start or end only dates the session.
          if (event.agent?.sessionId) touch(sessionFor(event), undefined, event.at);
          break;
        }
        const session = sessionFor(event);
        const turn = openTurn(session, event.at, event.id);
        const agentId = str(data.agentId);
        if (agentId && str(data.agentType)) agentTypes.set(agentId, str(data.agentType)!);
        const name = subagentName(agentId, str(data.agentType));
        push(session, turn, {
          kind: "subagent",
          id: event.id,
          at: event.at,
          name,
          phase: event.kind === "agent.start" ? "start" : "end",
          ...(str(data.lastMessage) ? { text: str(data.lastMessage) } : {}),
        });
        break;
      }
      case "cli.start": {
        const alias = event.alias ?? "";
        const runId = event.runId ?? event.id;
        const session = sessionFor(event);
        const turn = openTurn(session, event.at, event.id);
        const cli: CliResult = { runId, alias };
        // The shell call that started it: the newest one of this turn naming `pnpm <alias>`, just before, unclaimed.
        const call = [...turn.steps]
          .reverse()
          .find(
            (step): step is Extract<Step, { kind: "tool" }> =>
              step.kind === "tool" &&
              !step.cli &&
              ms(event.at) - ms(step.at) <= JOIN_MS &&
              ms(event.at) >= ms(step.at) - 1000 &&
              commandRuns(step.command, alias),
          );
        if (call) {
          call.cli = cli;
          byRun.set(runId, { step: call, session });
          touch(session, turn, event.at);
        } else {
          const step: Step = {
            kind: "cli",
            id: event.id,
            at: event.at,
            cli,
            ...(event.argv?.length ? { argv: event.argv } : {}),
          };
          push(session, turn, step);
          byRun.set(runId, { step, session });
        }
        break;
      }
      case "cli.end": {
        const found = byRun.get(event.runId ?? "");
        if (!found) break;
        const cli =
          found.step.kind === "tool" ? found.step.cli : found.step.kind === "cli" ? found.step.cli : undefined;
        if (!cli) break;
        cli.ok = event.ok !== false;
        if (event.error) cli.error = event.error;
        if (event.elapsedMs !== undefined) cli.elapsedMs = event.elapsedMs;
        if (found.step.kind === "cli" && event.message && event.ok === false) found.step.message = event.message;
        touch(found.session, found.session.turns.at(-1), event.at);
        break;
      }
      case "job.state": {
        const jobId = str(data.jobId);
        const state = str(data.state);
        if (!jobId || !state) break;
        const session = sessionFor(event);
        const turn = openTurn(session, event.at, event.id);
        // One step per job and turn: its newest state.
        const existing = turn.steps.find(
          (step): step is Extract<Step, { kind: "job" }> => step.kind === "job" && step.jobId === jobId,
        );
        if (existing) {
          existing.state = state;
          existing.at = event.at;
          touch(session, turn, event.at);
        } else push(session, turn, { kind: "job", id: event.id, at: event.at, jobId, state });
        break;
      }
      default:
        break;
    }
  }

  const all = [...sessions.values(), ...(loose.turns.length ? [loose] : [])]
    .filter((session) => session.turns.length)
    .sort((a, b) => ms(b.lastAt) - ms(a.lastAt) || (a.id ?? "").localeCompare(b.id ?? ""))
    .slice(0, MAX_SESSIONS);
  return { sessions: all, narrated };
}

/** The newest turn of a feed that is still open (no reply yet), when it belongs to the newest session. */
export function openTurnOf(feed: Feed): Turn | undefined {
  const turn = feed.sessions[0]?.turns.at(-1);
  return turn && !turn.reply ? turn : undefined;
}
