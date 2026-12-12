import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { cutProgress, invalidCutProps, isCutPresentation } from "../src/lib/fx/cut-transitions";
import { seeds } from "../src/motion/library/effects/optical/seeds";
import { kinds, lightAt, motionAt, opticalPhase, opticalStock } from "../src/motion/library/effects/optical/plan";
import { TemplateInstanceSchema } from "../src/types/templates";
import { DirectionBriefSchema } from "../src/types/playbook-plan";
import { loadPlaybook } from "../src/lib/playbooks/project";
import { craftPlan } from "../src/lib/playbooks/craft";
import { materializeRecipe } from "../src/lib/templates/materialize";
import { planProjectRender } from "../src/lib/render-plan";
import { needsForSource, needsForComposition } from "../src/lib/shared-assets/needs";

test("optical presets travel through the strict template schema and repeat on a seek", () => {
  for (const kind of kinds) {
    const props = opticalStock(kind);
    const template = { id: "scene.optical", version: 1, props };
    assert.deepEqual(TemplateInstanceSchema.parse(template), template);
    for (const bad of [
      { cycles: 0.4 },
      { energy: 2 },
      { body: "red" },
      { kick: [1.1] },
      { label: "  " },
      { holdFrames: -1 },
    ]) {
      assert.equal(TemplateInstanceSchema.safeParse({ ...template, props: { ...props, ...bad } }).success, false);
    }
  }
  assert.equal(opticalPhase(-1, 100, -2), opticalPhase(99, 100, -2));
  assert.equal(opticalPhase(17, 100, 3), opticalPhase(117, 100, 3));
  assert.deepEqual(motionAt(99, 100, 15), motionAt(84, 100, 15));
  assert.deepEqual(motionAt(40, 100, 100), { sample: 0, movingFrames: 1 });
  const p = { ...opticalStock("type"), push: 0.45, scale: 1.8, focus: 0.7, beatDrive: 1 };
  assert.equal(lightAt(p, Math.PI, 0).energy, p.energy);
  const high = lightAt(p, Math.PI, 1);
  assert.equal(high.energy, 1);
  assert.ok(high.scale * 0.79 + 0.58 * p.focus <= 0.941);
  assert.deepEqual(seeds(88, 2), seeds(88, 4).slice(0, 8));
  assert.notDeepEqual(seeds(99, 2), seeds(88, 2));
});

test("the agent reserves the hold, respects locked shots and uses approved copy and measured sound", () => {
  const book = loadPlaybook("motion-design");
  const shot = {
    family: "type",
    size: "graphic",
    entry: [0.5, 0.5],
    exit: [0.5, 0.5],
    subject: "Name of the instrument",
  };
  const art = {
    palette: { background: "#130c05", text: "#fff6fa", accent: "#f8a754" },
    typography: "One word",
    lens: "50 mm",
    light: "Spot",
    material: "Lacquer",
    sound: "score",
    motion: "kinetic",
    avoid: [],
  };
  const select = (details: object, hold = 10, motion = "kinetic") =>
    craftPlan(
      book,
      DirectionBriefSchema.parse({
        objective: "Reveal a name",
        platform: "youtube",
        format: "landscape",
        exclusions: [],
        motif: "Arc of light",
        art: { ...art, motion },
        beats: [
          {
            id: "resolve",
            block: "optical-type",
            start: 2,
            end: 42,
            hold,
            focus: "Name",
            claim: "Title",
            source: "brief.md",
            sound: "A beat",
            fallback: "Clean cut",
            shot: { ...shot, ...details },
          },
        ],
      }),
    ).shots[0]!;
  assert.match(select({}).rejected[0]!.reason, /headline/);
  const details = { headline: "LUMEN", kick: [0, 1, 0] };
  assert.match(select(details, 23).rejected[0]!.reason, /18/);
  assert.match(select(details, 10, "still").rejected[0]!.reason, /locked/);
  const choice = select(details).options[0]!;
  const scene = TemplateInstanceSchema.parse(choice.template);
  assert.equal(scene.id, "scene.optical");
  assert.equal(scene.props.holdFrames, 10);
  assert.equal(scene.props.label, "LUMEN");
  assert.equal(scene.props.ground, art.palette.background);
  assert.deepEqual(scene.props.kick, details.kick);
  assert.ok(scene.props.beatDrive > 0);
});

test("Crystal Gate crosses the seam once and glass fetches only its selected environment", () => {
  assert.ok(isCutPresentation("crystal-gate"));
  assert.deepEqual(invalidCutProps("crystal-gate", { facets: 5, direction: "left" }), []);
  assert.ok(invalidCutProps("crystal-gate", { facets: 13 }).length);
  assert.equal(cutProgress("crystal-gate", 25, 13), 0.5);
  assert.deepEqual(needsForComposition("Lib-optical-glass-L"), []);
  assert.deepEqual(needsForComposition("Lib-optical-glass-V", { hdri: "loft" }), ["hdri:loft"]);
  assert.deepEqual(
    needsForSource(JSON.stringify({ id: "scene.optical", props: { kind: "glass", hdri: "warm" } }), new Map()),
    ["hdri:warm"],
  );
});

test("Lumen materialises five editable scenes over 360 frames in all three formats", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "optical-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const request = JSON.parse(readFileSync("examples/optical-lab/lumen.json", "utf8"));
  const draft = materializeRecipe(request, root);
  assert.equal(draft.productionReady, false);
  const jobs = planProjectRender(request.projectId, undefined, root).jobs;
  assert.equal(jobs.length, 3);
  for (const job of jobs) {
    assert.equal(job.durationInFrames, 360);
    assert.equal(job.props.scenes.length, 5);
    assert.ok(job.props.scenes.every((s) => s.template?.id === "scene.optical" && !s.imageUrl));
  }
});
