import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { buildProjectView, ProjectorDataSource } from "../src/lib/console/view";
import { projectPaths } from "../src/lib/console/view/files";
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
