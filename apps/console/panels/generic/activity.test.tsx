/**
 * Activity panel (2026-12-10): the chat's request, steps and reply from the journal, the newest turn open and marked
 * in progress until the reply arrives; the Agents panel shows the active run's newest line; hooks-off journals say so.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import type { AgentRun, ConsoleEvent, ProjectView } from "@contract";
import { FixtureApiClient } from "@/api/fixture";
import { FIXTURES } from "@/lib/fixtures";
import { fixtureStore, FIXTURE_NOW, renderWith } from "@/test/utils";
import { ActivityPanel } from "./activity";
import { AgentsPanel } from "./agents";
import { latestNote, registerGenericPanels } from "./index";

beforeAll(() => registerGenericPanels());

const view = FIXTURES["view-generations"];
const project = view.project.id;
const SESSION = "5f0c2a1e-8d3b-4c6a-9e7f-2b1d0c9a8e71";
const at = (minute: number) => new Date(FIXTURE_NOW - (60 - minute) * 60_000).toISOString();
let seq = 0;
const line = (minute: number, kind: ConsoleEvent["kind"], fields: Partial<ConsoleEvent>): ConsoleEvent =>
  ({
    v: 1,
    id: `01M9F0TVF4F1H9G0D728RX${String(seq++).padStart(4, "0")}`,
    at: at(minute),
    project,
    kind,
    actor: "agent",
    channel: "hook",
    agent: { name: "main", role: "orchestrator", harness: "claude-code", sessionId: SESSION },
    ...fields,
  }) as ConsoleEvent;

function storeWith(events: ConsoleEvent[]) {
  const client = new FixtureApiClient({ fixture: "cards", now: () => FIXTURE_NOW });
  client.events = async () => ({ v: 1, events, next: null });
  return fixtureStore(client);
}

describe("activity panel", () => {
  it("tells the chat: the newest turn open with its steps, older turns folded to their request", async () => {
    const events = [
      line(0, "agent.notification", {
        data: { type: "user-prompt", text: "Make episode one", body: "Make episode one\nin 720p" },
      }),
      line(1, "agent.notification", {
        data: { type: "turn-end", text: "Episode one is ready.", body: "Episode one is **ready**." },
      }),
      line(2, "agent.notification", { data: { type: "user-prompt", text: "Now episode two" } }),
      line(3, "agent.notification", {
        data: { type: "tool", text: "Generate episode two", command: "pnpm generate:model --project demo" },
      }),
      line(3, "cli.start", {
        channel: "cli",
        runId: "RUN1",
        alias: "generate:model",
        agent: { harness: "claude-code", sessionId: SESSION },
      }),
      line(4, "job.state", {
        channel: "cli",
        agent: { harness: "claude-code", sessionId: SESSION },
        data: { jobId: "higgsfield:running", state: "running" },
      }),
    ];
    renderWith(<ActivityPanel view={view} />, { store: storeWith(events) });
    const session = await screen.findByText(/Chat session 5f0c2a1e/);
    const block = session.closest("details")!;
    expect(block.open).toBe(true);
    const turns = [...block.querySelectorAll<HTMLElement>("[data-activity-turn]")];
    expect(turns).toHaveLength(2);
    // Newest first: the open turn shows its request, the shell call with its description, the job and "In progress".
    const current = turns[0]!;
    expect(within(current).getByText("Now episode two")).toBeTruthy();
    expect(within(current).getByText("Generate episode two")).toBeTruthy();
    expect(within(current).getByText("pnpm generate:model --project demo")).toBeTruthy();
    expect(within(current).getByText(/Paid job higgsfield:running: Running/)).toBeTruthy();
    expect(within(current).getByText("In progress")).toBeTruthy();
    // The earlier turn folds to its request and keeps the reply, rendered as Markdown.
    const earlier = turns[1]!;
    expect(earlier.tagName).toBe("DETAILS");
    expect(earlier.querySelector("summary")!.textContent).toContain("Make episode one");
    expect(earlier.querySelector("strong")!.textContent).toBe("ready");
    expect(screen.queryByText(/hooks are off or out of date/)).toBeNull();
  });

  it("says when the journal has only commands (no hook narrative)", async () => {
    const events = [
      line(0, "cli.start", { channel: "cli", runId: "RUN9", alias: "budget", agent: { harness: "claude-code" } }),
    ];
    renderWith(<ActivityPanel view={view} />, { store: storeWith(events) });
    await waitFor(() => expect(screen.getByText(/hooks are off or out of date/)).toBeTruthy());
    expect(screen.getByText("Commands outside a known chat session")).toBeTruthy();
  });

  it("shows an empty state when nothing happened", async () => {
    renderWith(<ActivityPanel view={view} />, { store: storeWith([]) });
    await waitFor(() => expect(screen.getByText("No agent activity yet")).toBeTruthy());
  });
});

describe("agents panel and the activity summary", () => {
  const run: AgentRun = {
    id: SESSION,
    name: "main",
    role: "orchestrator",
    startedAt: at(0),
    status: "running",
    source: "hook",
    lastNote: "Generate episode two",
    lastNoteAt: at(3),
  };
  const active: ProjectView = { ...view, agents: { active: run, today: [run] } };

  it("shows what the active run is doing in its own words", () => {
    renderWith(<AgentsPanel view={active} />);
    expect(document.querySelector("[data-agent-note]")!.textContent).toBe("Generate episode two");
    expect(latestNote(active)).toBe("Generate episode two");
  });

  it("summarises the newest line of today's runs when nobody is working", () => {
    const done = { ...run, status: "done" as const, lastNote: "Episode two is ready.", lastNoteAt: at(9) };
    const older = { ...run, id: "older", lastNote: "Old", lastNoteAt: at(1), status: "done" as const };
    expect(latestNote({ ...view, agents: { today: [done, older] } })).toBe("Episode two is ready.");
  });
});

describe("history keeps to what happened", () => {
  it("leaves shell-call lines to the Activity panel in All, and shows them under Agents or a search", async () => {
    const { filterEvents } = await import("./history");
    const events = [
      line(0, "agent.notification", { data: { type: "tool", text: "Generate episode two" } }),
      line(1, "agent.notification", { data: { type: "turn-end", text: "Done." } }),
    ];
    expect(filterEvents(events, "all", false, "").map((event) => event.data?.type)).toEqual(["turn-end"]);
    expect(filterEvents(events, "agents", false, "")).toHaveLength(2);
    expect(filterEvents(events, "all", false, "episode")).toHaveLength(1);
  });
});
