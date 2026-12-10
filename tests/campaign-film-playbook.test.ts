import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { buildCampaignPlan } from "../src/lib/campaigns/production/plan";
import { initCampaign } from "../src/lib/campaigns/production/store";
import { approveCampaignPackage, reviewPackage } from "../src/lib/campaigns/production/review";
import { executeCampaignTask } from "../src/lib/campaigns/production/execute";
import { detectRoute } from "../src/lib/pipeline/route";
import { readProjectPlaybook } from "../src/lib/playbooks/project";
import type { CampaignProductionRequest } from "../src/types/campaign-production";

/**
 * RFC 0006 G7: a campaign member made by the bespoke-film adapter binds its child to the adapter's playbook, not only
 * ai-film. Fixture playbooks (AGENTBROS_PLAYBOOKS_ROOT) keep the test independent of the tracked playbooks' wording:
 * "micro-drama" is a film route on ai-video, "localise" a footage route with no film alternative.
 */

const REPO = process.cwd();
const tracked = (id: string) => JSON.parse(readFileSync(path.join(REPO, "playbooks", id, "playbook.json"), "utf8"));

function workspace(t: TestContext) {
  const root = mkdtempSync(path.join(tmpdir(), "campaign-film-playbook-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, "public/projects"), { recursive: true });
  const write = (id: string, playbook: Record<string, unknown>) => {
    mkdirSync(path.join(root, "playbooks", id), { recursive: true });
    writeFileSync(path.join(root, "playbooks", id, "playbook.json"), JSON.stringify({ ...playbook, id }));
  };
  const film = tracked("ai-film");
  write("micro-drama", {
    ...film,
    title: "Micro-drama fixture",
    route: { kind: "film", filmType: "ai-video", start: "pnpm film:init --project <id> --type ai-video" },
    alternatives: [
      {
        when: "a greenlit season",
        route: { kind: "campaign", scenario: "content-series", start: "pnpm campaign:production --project <id>" },
      },
    ],
  });
  write("content-series", tracked("content-series"));
  write("localise", tracked("localise"));
  const prior = process.env.AGENTBROS_PLAYBOOKS_ROOT;
  process.env.AGENTBROS_PLAYBOOKS_ROOT = root;
  t.after(() => {
    if (prior === undefined) delete process.env.AGENTBROS_PLAYBOOKS_ROOT;
    else process.env.AGENTBROS_PLAYBOOKS_ROOT = prior;
  });
  return root;
}

const season = (playbook: string, seasonPlaybook?: string): CampaignProductionRequest => ({
  version: 1,
  revision: 1,
  id: "season",
  scenario: "content-series",
  ...(seasonPlaybook ? { playbook: seasonPlaybook } : {}),
  brief: "A synthetic two-episode series; no creative quality or human approval is asserted.",
  members: ["ep01", "ep02"].map((id) => ({
    id,
    projectId: `season-${id}`,
    language: "en",
    formats: ["vertical" as const],
    variants: ["captioned" as const],
    adapter: { kind: "film" as const, filmType: "ai-video" as const, playbook },
  })),
});

test("a bespoke-film campaign member binds its child film to the micro-drama playbook on ai-video", async (t) => {
  const root = workspace(t);
  const plan = initCampaign(season("micro-drama"), root);
  const { pack } = reviewPackage(root, plan, "creative-plan");
  await approveCampaignPackage(root, plan, pack, pack.packageHash, "Approve this synthetic test plan", "test fixture");
  for (const task of plan.tasks.filter(({ kind }) => kind === "prepare")) {
    const result = await executeCampaignTask(task, { plan, root, inputHash: "a".repeat(64), paid: false });
    assert.equal(result.blocked, undefined, result.message ?? "Preparation succeeded");
  }
  for (const id of ["ep01", "ep02"]) {
    const child = path.join(root, "public/projects", `season-${id}`);
    assert.equal(readProjectPlaybook(child)?.id, "micro-drama");
    assert.equal(readProjectPlaybook(child)?.by, "agent");
    const brief = JSON.parse(readFileSync(path.join(child, "pipeline/brief.json"), "utf8"));
    assert.equal(brief.filmType, "ai-video");
    const route = detectRoute(child);
    assert.equal(route.route, "film");
    assert.equal(route.playbook?.id, "micro-drama");
  }
  // The season itself stays bound to its scenario's playbook.
  assert.equal(readProjectPlaybook(path.join(root, "public/projects/season"))?.id, "content-series");
});

test("a bespoke-film member's playbook needs a film route, as playbook --use requires, and is checked at planning", (t) => {
  const root = workspace(t);
  assert.throws(
    () => buildCampaignPlan(season("localise"), root),
    /playbook localise is a footage route with no film alternative, so it cannot bind a bespoke film child/,
  );
  assert.throws(() => buildCampaignPlan(season("no-such-playbook"), root), /Unknown playbook "no-such-playbook"/);
  assert.equal(buildCampaignPlan(season("micro-drama"), root).members.length, 2);
});

test("a season can carry its own playbook with a campaign route; one without a campaign route is refused", (t) => {
  const root = workspace(t);
  const plan = initCampaign(season("micro-drama", "micro-drama"), root);
  assert.equal(plan.request.playbook, "micro-drama");
  assert.equal(readProjectPlaybook(path.join(root, "public/projects/season"))?.id, "micro-drama");
  assert.throws(
    () => buildCampaignPlan({ ...season("micro-drama", "localise"), id: "season-two" }, root),
    /Campaign playbook localise is a footage route with no campaign alternative/,
  );
});
