/**
 * Generations panel (2026-11-20): one card per paid model job, newest first, with state, the provider's error, money
 * (reserved never shown as free) and the published result in the player; the latest preparation; the panel leads the
 * canvas of a template project holding only generations; the top bar shows reserved beside spent; History folds
 * repeated resume runs into one row.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { cleanup, screen, within } from "@testing-library/react";
import type { ConsoleEvent, ProjectView } from "@contract";
import { dictionaries, LANGUAGES } from "@/i18n";
import { FIXTURES } from "@/lib/fixtures";
import { mediaHref } from "@/media";
import { Canvas } from "@/shell/project";
import { ProjectHeader } from "@/shell/header";
import { renderWith } from "@/test/utils";
import { panelsFor } from "../registry";
import { registerGenericPanels } from "./index";
import { GenerationsPanel } from "./generations";
import { AssetsPanel } from "./assets";
import { MoneyPanel } from "./money";
import { albumCounts, MediaView } from "@/views/media/media-view";
import { projectHref } from "@/lib/router";
import { collapseRepeatedRuns, toTimelineEvent } from "./history";

beforeAll(() => registerGenericPanels());

const view = FIXTURES["view-generations"];
const card = (id: string) => document.querySelector<HTMLElement>(`[data-generation="${id}"]`)!;

const inMedia = async (album?: string) => {
  const user = userEvent.setup();
  const rendered = renderWith(<MediaView view={view} />);
  if (album) await user.click(screen.getByRole("tab", { name: new RegExp(album) }));
  return { user, ...rendered };
};

describe("generations panel", () => {
  it("shows the running jobs and the newest finished one, and links to every job in Media", () => {
    const { container } = renderWith(<GenerationsPanel view={view} />);
    const cards = [...container.querySelectorAll<HTMLElement>("[data-generation]")];
    expect(cards.map((element) => element.dataset.state)).toEqual(["running", "published"]);
    const link = container.querySelector<HTMLAnchorElement>("[data-media-link]")!;
    expect(link.getAttribute("href")).toBe(projectHref(view.project.id, "media"));
    expect(link.textContent).toBe("All generations in Media (3)");

    const published = card("higgsfield:published");
    const video = published.querySelector("video");
    expect(video).toBeTruthy();
    expect(video!.getAttribute("src")).toBe(
      mediaHref(view.project.id, { path: "assets/face-720p.mp4", kind: "video" }),
    );
    expect(within(published).getByText(/\$2\.21 held, not settled yet · quote \$2\.21/)).toBeTruthy();
    expect(within(published).getByText("from stark-cut.mp4")).toBeTruthy();
    expect(within(published).getByRole("button", { name: /Compare with source/ })).toBeTruthy();
    expect(card("higgsfield:running").querySelector("video")).toBeNull();
  });

  it("is the current panel of a template project and the step rail has no current step", () => {
    const placed = panelsFor(view);
    expect(placed[0]!.def.id).toBe("generic.generations");
    expect(placed[0]!.collapsed).toBe(false);
    renderWith(<Canvas view={view} />);
    expect(screen.getByText(/project.json is the project:new template/)).toBeTruthy();
    expect(document.querySelector('[data-generation="higgsfield:published"] video')).toBeTruthy();
  });

  it("is absent without generations and shows an empty state when the section is empty", () => {
    expect(panelsFor(FIXTURES["view-empty"]).some((panel) => panel.def.id === "generic.generations")).toBe(false);
    const empty: ProjectView = { ...view, generations: { jobs: [] } };
    renderWith(<GenerationsPanel view={empty} />);
    expect(screen.getByText("No paid generations yet")).toBeTruthy();
  });

  it("renders in every language", () => {
    for (const language of LANGUAGES) {
      const { unmount } = renderWith(<GenerationsPanel view={view} />, { language });
      expect(screen.getAllByText(dictionaries[language].generations.state.running).length).toBeGreaterThan(0);
      unmount();
    }
  });
});

describe("media tab", () => {
  it("opens on the Generations album with every job, newest first, and a result only when published", async () => {
    await inMedia();
    expect(screen.getByRole("tab", { name: /Generations/, selected: true })).toBeTruthy();
    const cards = [...document.querySelectorAll<HTMLElement>("[data-generation]")];
    expect(cards.map((element) => element.dataset.state)).toEqual(["running", "published", "failed"]);
    expect(card("higgsfield:failed").querySelector("video")).toBeNull();
    expect(card("higgsfield:running").querySelector("video")).toBeNull();
  });

  it("shows the provider's error as written, the no-charge note and the running elapsed time", async () => {
    await inMedia();
    const failed = card("higgsfield:failed");
    expect(within(failed).getByRole("note").textContent).toContain("rejected by content moderation (nsfw)");
    expect(within(failed).getByText(/Not billed: the provider confirmed no charge/)).toBeTruthy();
    expect(within(failed).queryByText(/quote/)).toBeNull();
    expect(within(failed).getByText(/from preparation face-v2/)).toBeTruthy();
    const running = card("higgsfield:running");
    expect(within(running).getByText(/running for/)).toBeTruthy();
    expect(within(running).getByText(/\$1\.47 held while it runs/)).toBeTruthy();
    expect(within(running).getByText(/appears here once the job is published/)).toBeTruthy();
  });

  it("counts each album and hides an empty Not registered album", () => {
    expect(albumCounts(view)).toEqual({ sources: 2, preparation: 2, generations: 3, builds: 0, unregistered: 1 });
    renderWith(<MediaView view={view} />);
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Sources2",
      "Preparation2",
      "Generations3",
      "Builds0",
      "Not registered1",
    ]);
    const clean: ProjectView = {
      ...view,
      gallery: { items: view.gallery!.items.filter((item) => item.registered) },
    };
    cleanup();
    renderWith(<MediaView view={clean} />);
    expect(screen.queryByRole("tab", { name: /Not registered/ })).toBeNull();
  });

  it("shows the latest preparation and the prepared clip beside its source with a compare dialog", async () => {
    const { user } = await inMedia("Preparation");
    const preparation = document.querySelector<HTMLElement>('[data-preparation="face-v2"]')!;
    expect(within(preparation).getByText("Approved")).toBeTruthy();
    expect(within(preparation).getByText(/Yes, approved; for me only/)).toBeTruthy();
    expect(within(preparation).getByText(/study-only/)).toBeTruthy();
    expect(within(preparation).queryByText(/Reference bindings: @Image1/)).toBeNull();
    expect(within(preparation).getByText("Generation prompt")).toBeTruthy();
    expect(within(preparation).getByText("2 preparations")).toBeTruthy();

    const clip = document.querySelector<HTMLElement>('[data-media-item="asset-prepared"]')!;
    expect(clip.querySelector("video")).toBeTruthy();
    expect(within(clip).getByText("from stark-cut.mp4")).toBeTruthy();
    await user.click(within(clip).getByRole("button", { name: /Compare with source/ }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog.querySelectorAll("video").length).toBeGreaterThan(0);
  });

  it("marks a file nobody registered and lists a copy as an alias", async () => {
    await inMedia("Not registered");
    const stray = document.querySelector<HTMLElement>('[data-media-item="file:assets/stray.mp4"]')!;
    expect(within(stray).getByText("not registered")).toBeTruthy();
    expect(stray.querySelector("video")).toBeTruthy();
  });

  it("lists sources with their aliases", async () => {
    await inMedia("Sources");
    const front = document.querySelector<HTMLElement>('[data-media-item="asset-front"]')!;
    expect(within(front).getByText("also at assets/front-copy.jpg")).toBeTruthy();
    expect(within(front).queryByText("not registered")).toBeNull();
  });

  it("shows an empty state for a project without media", () => {
    renderWith(<MediaView view={FIXTURES["view-empty"]} />);
    expect(screen.getByText("No media in this project yet")).toBeTruthy();
  });
});

describe("project header spend", () => {
  const spend = (container: HTMLElement) =>
    [...container.querySelectorAll("[data-header-spend]")].map((node) => node.textContent ?? "");

  it("shows reserved beside spent, never only $0", () => {
    const { container } = renderWith(<ProjectHeader view={view} page="canvas" />);
    const lines = spend(container);
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) expect(line).toMatch(/\$0\.00 spent · \$3\.68 reserved of \$9\.00/);
  });

  it("keeps the plain spend line when nothing is reserved", () => {
    const plain: ProjectView = { ...view, money: { ...view.money, reservedUsd: 0 } };
    const { container } = renderWith(<ProjectHeader view={plain} page="canvas" />);
    const lines = spend(container);
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      expect(line).toMatch(/\$0\.00 of \$9\.00/);
      expect(line).not.toMatch(/reserved/);
    }
  });
});

describe("history", () => {
  const run = (n: number, ok = true, argv = ["--request", "a.json"]): ConsoleEvent[] => {
    const runId = `01M7WCJRY7B00685DGPZYFST${String(n).padStart(2, "0")}`;
    const base = { v: 1 as const, project: "swap-demo", runId, alias: "generate:model", actor: "agent" as const };
    return [
      { ...base, id: `${runId}A`, at: `2026-11-20T11:${String(n).padStart(2, "0")}:00Z`, kind: "cli.start", argv },
      {
        ...base,
        id: `${runId}B`,
        at: `2026-11-20T11:${String(n).padStart(2, "0")}:02Z`,
        kind: "cli.end",
        ok,
        elapsedMs: 2000,
        ...(ok ? {} : { error: "NETWORK" }),
      },
    ] as ConsoleEvent[];
  };
  const i18n = {
    d: dictionaries.en,
    f: (t: string, v: Record<string, unknown> = {}) => t.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? "")),
    locale: "en",
  };

  it("folds consecutive identical successful runs into one row with a count", () => {
    const rows = collapseRepeatedRuns([...run(1), ...run(2), ...run(3)]);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.repeat).toEqual({ count: 3, firstAt: "2026-11-20T11:01:00Z" });
    const row = toTimelineEvent(rows[0]!.event, i18n, rows[0]!.repeat);
    expect(row.title).toBe("generate:model ran 3 times");
  });

  it("keeps a failed run, a different command and the run in progress as their own rows", () => {
    const rows = collapseRepeatedRuns([
      ...run(1),
      ...run(2),
      ...run(3, false),
      ...run(4),
      ...run(5, true, ["--request", "b.json"]),
      run(6)[0]!,
    ]);
    expect(rows.map((row) => [row.event.kind, row.repeat?.count ?? 1])).toEqual([
      ["cli.end", 2],
      ["cli.start", 1],
      ["cli.end", 1],
      ["cli.start", 1],
      ["cli.end", 1],
      ["cli.start", 1],
      ["cli.end", 1],
      ["cli.start", 1],
    ]);
  });
});

describe("cost per video (2026-12-10)", () => {
  const rows = () => [...document.querySelectorAll<HTMLElement>("[data-cost-job]")];
  const stateOf = (row: HTMLElement) => row.querySelector<HTMLElement>("[data-cost-state]")!.dataset.costState;

  it("lists every job on the canvas, not only the shown cards, with its cost in words and a total", () => {
    renderWith(<GenerationsPanel view={view} />);
    // The panel shows two cards (running, newest finished), but the cost list keeps the failed attempt too.
    expect(document.querySelectorAll("[data-generation]").length).toBe(2);
    expect(rows().map((row) => row.dataset.costJob)).toEqual([
      "higgsfield:running",
      "higgsfield:published",
      "higgsfield:failed",
    ]);
    expect(rows().map(stateOf)).toEqual(["held", "awaiting-settlement", "no-charge"]);
    const [running, published, failed] = rows();
    expect(within(published!).getByText("face-720p.mp4")).toBeTruthy();
    expect(within(running!).getByText("part2-720p.mp4")).toBeTruthy();
    expect(failed!.textContent).toMatch(/Not billed/);
    expect(failed!.textContent).not.toMatch(/\$7\.58/);
    const total = document.querySelector<HTMLElement>("[data-cost-total]")!;
    // A reservation is held, never spent: nothing has a receipt yet.
    expect(total.textContent).toBe("$0.00 settled · $3.68 held · quote $3.68");
    expect(screen.getByText(/1 not billed/)).toBeTruthy();
    expect(screen.getByText(/1 video has no receipt yet/)).toBeTruthy();
  });

  it("shows settled money only from a receipt, with refunds already taken off", () => {
    const settled: ProjectView = {
      ...view,
      generations: {
        ...view.generations!,
        jobs: view.generations!.jobs.map((job) =>
          job.id === "higgsfield:published" ? { ...job, costUsd: 1.9, reservedUsd: 0, quotedUsd: undefined } : job,
        ),
      },
    };
    renderWith(<GenerationsPanel view={settled} />);
    expect(stateOf(rows()[1]!)).toBe("settled");
    expect(rows()[1]!.textContent).toMatch(/\$1\.90 settled/);
    expect(document.querySelector("[data-cost-total]")!.textContent).toBe("$1.90 settled · $1.47 held · quote $1.47");
    expect(screen.queryByText(/no receipt yet/)).toBeNull();
  });

  it("names a failure that still holds money, and an unknown price, never as free", () => {
    const held: ProjectView = {
      ...view,
      generations: {
        ...view.generations!,
        jobs: [
          { ...view.generations!.jobs[2]!, noCharge: undefined, reservedUsd: 7.58 },
          { ...view.generations!.jobs[0]!, priceKnown: false, quotedUsd: undefined, reservedUsd: 0 },
        ],
      },
    };
    renderWith(<GenerationsPanel view={held} />);
    expect(rows().map(stateOf)).toEqual(["failed-held", "unknown-price"]);
    expect(rows()[0]!.textContent).toMatch(/Failed: \$7\.58 still held until billing is confirmed/);
    expect(rows()[1]!.textContent).toMatch(/Price unknown \(never free\)/);
  });

  it("is in the Media tab's Generations album too", async () => {
    await inMedia();
    expect(document.querySelector("[data-cost-list]")).toBeTruthy();
    expect(rows().length).toBe(3);
  });

  it("uses the same words in the paid jobs table, where the failed attempt is not billed rather than $0.00 reserved", () => {
    renderWith(<MoneyPanel view={view} />);
    const table = screen.getByRole("region", { name: "Paid jobs" });
    const states = [...table.querySelectorAll<HTMLElement>("[data-cost-state]")].map((cell) => cell.dataset.costState);
    expect(states.sort()).toEqual(["awaiting-settlement", "held", "no-charge"]);
    expect(table.textContent).not.toMatch(/\$0\.00 reserved/);
    expect(within(table).getByText("face-720p.mp4")).toBeTruthy();
    expect(document.querySelector('[data-provider-spend="higgsfield"]')!.textContent).toBe(
      "higgsfield: $0.00 spent · $3.68 held · 3 jobs",
    );
  });

  it("gives a generated asset its job's cost instead of an empty cell", () => {
    renderWith(<AssetsPanel view={view} />);
    const cell = document.querySelector<HTMLElement>("[data-cost-state]")!;
    expect(cell.dataset.costState).toBe("awaiting-settlement");
    expect(cell.textContent).toBe("$2.21 held, not settled yet · quote $2.21");
  });
});
