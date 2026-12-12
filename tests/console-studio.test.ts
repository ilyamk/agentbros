import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, symlinkSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { buildProjectView, ProjectorDataSource } from "../src/lib/console/view";
import { listPlaybookIds, writeProjectPlaybook } from "../src/lib/playbooks/project";
import { projectPaths } from "../src/lib/console/view/files";
import { StudioQuerySchema } from "../src/types/console";
import { readMoney } from "../src/lib/console/view/money";

function studio(t: TestContext) {
  const root = realpathSync(mkdtempSync(path.join(os.tmpdir(), "studio-audit-")));
  const paths = projectPaths(root, "studio-audit");
  function file(name: string, body: unknown, base = paths.projectDir) {
    const file = path.join(base, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, typeof body === "string" ? body : JSON.stringify(body));
  }
  file("project.json", { formats: ["vertical"] });
  const source = new ProjectorDataSource(root);
  t.after(() => {
    source.close();
    rmSync(root, { recursive: true, force: true });
  });
  return { paths, file, source, view: () => buildProjectView(root, paths.id)! };
}

test("C01/C08: partial monthly totals retain actuals, estimates and unknown prices independently", async (t) => {
  const { paths, file, source } = studio(t);
  const row = { ts: new Date().toISOString(), service: "demo" };
  file(
    "pipeline/cost-ledger.jsonl",
    [
      { ...row, actualUsd: 0.004 },
      { ...row, estimatedUsd: 2.3 },
      { ...row, estimatedUsd: null },
    ]
      .map((r) => JSON.stringify(r))
      .join("\n") + "\n{",
  );
  const { money, advisories } = readMoney(paths);
  assert.equal(money.spentUsd, 0.004);
  assert.equal(money.estimatedUsd, 2.3);
  assert.equal(money.unknownPriced, 1);
  assert.match(advisories.join(" "), /ledger/i);
  const home = await source.listProjects();
  assert.equal(home.monthSpentUsd, 0.004);
  assert.equal(home.monthUnknownPriced, 1);
  assert.equal(home.monthEstimatedUsd, 2.3);
  assert.equal(home.unreadableProjects?.length, 1);
});

test("C04: a failed QA needs repair, a manual review appears without an executable approval", async (t) => {
  const { paths, file, view, source } = studio(t);
  assert.equal(view().steps[0]?.status, "ready");
  file("vertical.mp4", "clip", paths.outDir);
  file("vertical.mp4.receipt.json", { partial: false }, paths.outDir);
  file("pipeline/editorial-qa.json", { status: "failed", findings: [{ severity: "error" }] });
  assert.equal(view().steps.find((s) => s.id === "qa")?.status, "failing");
  file("pipeline/editorial-qa.json", { status: "passed" });
  const v = view();
  assert.equal(v.steps.find((s) => s.id === "delivery")?.status, "awaiting-gate");
  assert.equal(v.waiting.length, 0);
  assert.equal((await source.listProjects()).projects[0]?.waiting, 1);
});

test("C06: source files, music and voiceover are discoverable without registration", (t) => {
  const { file, view } = studio(t);
  const paths = ["source/room.mp4", "music/score.mp3", "voiceover/line.mp3", "refs/ref.png"];
  paths.forEach((p) => file(p, p));
  file("music/.scratch.mp3", "hidden");
  assert.deepEqual(
    view()
      .gallery?.items.map((i) => i.media.path)
      .sort(),
    paths.sort(),
  );
});

test("C04: the journal may extend the route without replacing its gates", (t) => {
  const { file, view, paths } = studio(t);
  const base = { v: 1, at: "2026-11-17T10:12:00Z", project: paths.id, step: "pickup" };
  const plan = {
    ...base,
    id: "01KA7Z00000000000000000022",
    kind: "step.planned",
    data: { step: "pickup", title: "Insert", after: "render", reason: "Review insert" },
  };
  const end = {
    ...base,
    id: "01KA7Z00000000000000000023",
    kind: "cli.end",
    alias: "test",
    runId: "job",
    ok: true,
    elapsedMs: 10,
  };
  const fake = { ...plan, id: "01KA7Z00000000000000000024", data: { ...plan.data, step: "delivery" } };
  file("pipeline/events.jsonl", [plan, end, fake].map((r) => JSON.stringify(r)).join("\n") + "\n");
  const v = view();
  assert.equal(v.stepsSource?.kind, "mixed");
  assert.equal(v.current?.step, "render");
  assert.deepEqual(
    v.steps.map((s) => s.id),
    ["render", "pickup", "qa", "delivery", "done"],
  );
  assert.equal(v.steps[1]?.status, "done");
  assert.equal(v.steps.at(-1)?.origin, "template");
});

test("C13: stable pages, filtered totals, no symlinks, both scopes and obsolete cursors", async (t) => {
  const { paths, source, file } = studio(t);
  for (const name of ["one", "two", "three"]) file("source/" + name + ".mp4", name);
  symlinkSync(path.join(paths.projectDir, "source"), path.join(paths.projectDir, "incoming"));
  const home = await source.listProjects();
  const { studioPage } = await import("../src/lib/console/view/catalogue");
  const first = studioPage(paths.rootDir, "materials", { limit: 2 }, home);
  assert.equal(first.total, 3);
  assert.equal(first.items.length, 2);
  const second = studioPage(paths.rootDir, "materials", { limit: 2, cursor: first.next! }, paths.id);
  assert.equal(second.items.length, 1);
  assert.equal(second.next, null);
  assert.equal(new Set([...first.items, ...second.items].map((i) => i.kind === "material" && i.item.id)).size, 3);
  assert.equal(studioPage(paths.rootDir, "materials", { limit: 2, q: "ONE" }, home).total, 1);
  assert.equal(StudioQuerySchema.safeParse({ limit: 201 }).success, false);
  assert.equal(StudioQuerySchema.safeParse({ q: "x", extra: true }).success, false);
  assert.equal(studioPage(paths.rootDir, "materials", { limit: 2, cursor: "0".repeat(64) }, home).reset, true);
});

test("C13: full catalogue includes old renders beyond the preview limit", async (t) => {
  const { studioPage } = await import("../src/lib/console/view/catalogue");
  const { paths, file, view } = studio(t);
  file("vertical.mp4", "final", paths.outDir);
  for (let i = 0; i < 205; i++) file("scenes/" + i + ".mp4", "scene" + i, paths.outDir);
  const preview = view();
  assert.equal(preview.media.latestRender?.path, "vertical.mp4");
  assert.equal(preview.gallery?.truncated, true);
  assert.equal(studioPage(paths.rootDir, "materials", { limit: 50 }, paths.id).total, 206);
});

test("project and studio views preserve the binding of every installed playbook", async (t) => {
  const { paths, view, source } = studio(t);
  const ids = listPlaybookIds();
  assert.ok(ids.length);
  for (const id of ids) {
    writeProjectPlaybook(paths.projectDir, id, "user", undefined, { force: true });
    const project = view();
    assert.equal(project.project.playbook, id);
    assert.equal(project.stepsSource?.playbook, id);
    assert.equal((await source.listProjects()).projects[0]?.playbook, id);
  }
});

test("C13: attention finds the 65th decision and flags projects omitted by the read model", async (t) => {
  const { studioPage } = await import("../src/lib/console/view/catalogue");
  const { file, paths, source, view } = studio(t);
  for (let i = 0; i < 65; i++) {
    const id = "card-" + i;
    file("pipeline/cards/" + id + ".json", {
      v: 1,
      project: paths.id,
      id,
      createdAt: new Date(Date.UTC(2026, 10, 17, 9, i)).toISOString(),
      kind: "choice",
      title: "Review " + id,
      from: { agent: "design-director" },
      options: [
        { id: "a", label: "A" },
        { id: "b", label: "B" },
      ],
      expectsAnswer: true,
    });
  }
  assert.equal(view().waiting.length, 64);
  const home = await source.listProjects();
  assert.equal(home.projects[0]?.waiting, 65);
  const first = studioPage(paths.rootDir, "attention", { limit: 64 }, home);
  assert.equal(first.total, 65);
  assert.ok(first.next);
  const last = studioPage(
    paths.rootDir,
    "attention",
    { limit: 64, cursor: first.next },
    { ...home, unreadableProjects: ["omitted"] },
  );
  assert.deepEqual(last.incomplete, ["omitted"]);
  assert.equal(last.items.length, 1);
  assert.ok(last.items[0]?.kind === "decision");
  assert.equal(last.items[0].decision.cardId, "card-0");
});
