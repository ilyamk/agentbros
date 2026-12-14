import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { RECIPE_EDITIONS } from "../src/lib/templates/editorial";
import { materializeRecipe, previewRecipeReplacement } from "../src/lib/templates/materialize";
import { buildRecipe, RECIPES } from "../src/lib/templates/recipes";
import { planProjectRender } from "../src/lib/render-plan";
import type { RecipeRequest } from "../src/types/recipes";
import {
  rankedEvidenceAt,
  rankedEvidenceDefaults,
  rankedEvidenceDuration,
  rankedEvidenceSchema,
  signedEvidenceValue,
} from "../src/motion/library/data/ranked-evidence-plan";

test("all seven briefs have two exact editions and support independent materials", () => {
  for (const recipe of RECIPES) {
    const spec = RECIPE_EDITIONS[recipe.id];
    for (const edition of ["short", "long"] as const) {
      for (const supplied of [
        { source: "projects/test/shore.svg", kind: "image" as const },
        { source: "projects/test/road.mp4", kind: "video" as const },
      ]) {
        const plan = buildRecipe({
          projectId: "study",
          recipeId: recipe.id,
          topic: edition === "short" ? "The northern coast" : "Изменения северного побережья",
          formats: ["vertical", "landscape"],
          editorial: { edition, language: edition === "short" ? "en" : "ru", quiet: edition === "short" },
          media: [{ ...supplied, slot: "opening" }],
          beats: [{ id: recipe.beats[0], mediaSlot: "opening" }],
        });
        assert.equal(plan.durationInFrames, (edition === "short" ? spec.shortSec : spec.longSec) * 30);
        const [first, ...rest] = plan.project.scenes;
        assert.equal(first!.imageUrl, supplied.source);
        assert.equal(first!.visualType, supplied.kind === "video" ? "video" : "photo");
        assert.ok(
          rest.every(({ imageUrl }) => !imageUrl),
          "sources do not repeat to unbound beats",
        );
        assert.ok(plan.editorial?.beats.every((b) => b.endFrame > b.startFrame));
        assert.equal(plan.editorial!.beats.at(-1)!.endFrame, plan.durationInFrames);
        if (edition === "short") assert.ok(plan.project.scenes.every((scene) => scene.transitionToNext === "cut"));
      }
    }
  }
});

test("authored shot lengths and reading holds survive allocation while the target stays exact", () => {
  const request = {
    projectId: "tutorial",
    recipeId: "educational-explainer",
    topic: "Position a bearing",
    editorial: { edition: "short", quiet: false },
    durationSec: 31.2,
    beats: [
      { id: "question", durationSec: 2, readingHoldSec: 1, transition: "fade" },
      { id: "example", readingHoldSec: 7 },
    ],
  } satisfies RecipeRequest;
  const plan = buildRecipe(request);
  assert.equal(plan.durationInFrames, 936);
  assert.equal(plan.project.scenes[0]!.durationInFrames, 60);
  assert.equal(plan.editorial?.beats[0]?.endFrame, 48);
  assert.equal(plan.editorial?.beats[1]?.startFrame, 48);
  const example = plan.editorial?.beats.find((beat) => beat.id === "example")!;
  assert.ok(example.endFrame - example.startFrame >= 210);
  assert.equal(example.readingHoldFrames, 210);
  assert.throws(
    () => buildRecipe({ ...request, beats: [{ id: "question", durationSec: 1, readingHoldSec: 4 }] }),
    /preserve its reading hold/,
  );
});

test("incoming and outgoing overlaps leave the requested hold at full opacity", () => {
  const draft = {
    projectId: "held-shot",
    recipeId: "product-demo",
    topic: "Read the instrument",
    editorial: { edition: "short" },
    beats: [
      { id: "hook", transition: "fade" },
      { id: "context", durationSec: 1, readingHoldSec: 1 },
    ],
  } satisfies RecipeRequest;
  assert.throws(() => buildRecipe(draft), /preserve its reading hold and transition overlaps/);
  assert.throws(
    () =>
      buildRecipe({
        ...draft,
        beats: [draft.beats[0], { ...draft.beats[1], durationSec: 1.4, transition: "fade" }],
      }),
    /preserve its reading hold and transition overlaps/,
  );
  const plan = buildRecipe({
    ...draft,
    beats: [draft.beats[0], { ...draft.beats[1], durationSec: 1.8, transition: "fade" }],
  });
  assert.equal(plan.durationInFrames, 450);
  const context = plan.editorial?.beats[1];
  assert.equal(plan.project.scenes[1]?.durationInFrames, 54);
  assert.equal(context!.endFrame - context!.startFrame - 12, 30);
});

test("music edition uses real bar and beat counts without cumulative rounding", () => {
  const { editorial, durationInFrames } = buildRecipe({
    projectId: "music-draft",
    recipeId: "music-motion",
    topic: "Motive",
    editorial: { edition: "short", tempo: { bpm: 119.4, beatsPerBar: 5 } },
  });
  const grid = editorial!.beatGrid!;
  assert.equal(grid.length, 41);
  assert.equal(grid.at(-1)?.frame, durationInFrames);
  assert.equal(grid[17]!.frame, Math.round((17 * 30 * 60) / 119.4));
  assert.equal(grid[15]!.downbeat, true);
  assert.ok(editorial!.beats.every((beat) => grid.some((mark) => mark.frame === beat.startFrame)));
});

test("missing material leaves an explicit fallback and crop permissions and evidence are enforced", () => {
  const request = {
    projectId: "proof",
    recipeId: "product-demo",
    topic: "Waveform trim",
    formats: ["landscape", "vertical"],
    editorial: { edition: "short" },
    beats: [{ id: "workflow", mediaSlot: "capture" }],
  } satisfies RecipeRequest;
  const absent = buildRecipe(request);
  assert.equal(absent.editorial?.bindings[0]?.source, undefined);
  assert.match(absent.findings[0]!, /Supply media for workflow in slot capture/);
  assert.throws(
    () => buildRecipe({ ...request, beats: [{ ...request.beats[0], evidence: { label: "Receipt" } }] }),
    /needs a bound media slot/,
  );
  assert.throws(
    () =>
      buildRecipe({
        ...request,
        media: [
          { source: "projects/approved/plate.png", kind: "image", slot: "capture", allowedFormats: ["landscape"] },
        ],
      }),
    /cleared for all requested formats/,
  );
});

test("local replacement preview preserves custom edits and cannot detach locked evidence", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "editorial-editions-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, "public/shared"), { recursive: true });
  const media = (file: string) => `shared/study/${file}`;
  mkdirSync(path.join(root, "public", "shared", "study"), { recursive: true });
  for (const file of ["opening.svg", "second.svg", "source.svg"])
    writeFileSync(path.join(root, "public", media(file)), `<svg>${file}</svg>`);
  const brassy = Buffer.from("fixture for a prepared soundtrack");
  writeFileSync(path.join(root, "public", media("score.mp3")), brassy);
  const plan = materializeRecipe(
    {
      projectId: "draft",
      recipeId: "documentary-story",
      topic: "The station archive",
      editorial: { edition: "long", soundtrack: { source: media("score.mp3"), volume: 0.18 } },
      media: [
        { source: media("opening.svg"), kind: "image", slot: "opening" },
        { source: media("source.svg"), kind: "image", slot: "archive" },
      ],
      beats: [
        { id: "question", mediaSlot: "opening" },
        {
          id: "evidence",
          mediaSlot: "archive",
          evidence: { label: "Ledger 14", limitation: "Only winter arrivals were logged." },
        },
      ],
    },
    root,
  );
  assert.equal(plan.project.musicVolume, 0.18);
  assert.deepEqual(readFileSync(path.join(root, "public/projects/draft/music/bg.mp3")), brassy);
  assert.match(plan.editorial!.bindings[1]!.sourceSha256!, /^[a-f0-9]{64}$/);
  assert.equal(planProjectRender("draft", "landscape", root).jobs.length, 1);
  const configPath = path.join(root, plan.outputs[0]!);
  const update = JSON.parse(readFileSync(configPath, "utf8"));
  update.scenes[0].headline = "The last train";
  update.scenes[0].durationInFrames = 51;
  update.scenes[0].transitionToNext = "cut";
  writeFileSync(configPath, JSON.stringify(update));
  const request = { projectId: "draft", slot: "opening", media: { source: media("second.svg"), kind: "image" } };
  const preview = previewRecipeReplacement(request, root);
  assert.equal(preview.dryRun, true);
  assert.equal(preview.project.scenes[0]!.headline, "The last train");
  assert.equal(preview.project.scenes[0]!.durationInFrames, 51);
  assert.equal(preview.project.scenes[0]!.transitionToNext, "cut");
  assert.equal(preview.project.scenes[0]!.imageUrl, media("second.svg"));
  assert.equal(JSON.parse(readFileSync(configPath, "utf8")).scenes[0].imageUrl, media("opening.svg"));
  assert.throws(() => previewRecipeReplacement({ ...request, slot: "archive" }, root), /locked evidence/);
  for (const source of ["https://example.test/asset.svg", "HTTP://example.test/asset.svg", "//example.test/asset.svg"])
    assert.throws(
      () => previewRecipeReplacement({ ...request, media: { ...request.media, source } }, root),
      /Use a local public asset/,
    );
  update.scenes[0].imageUrl = media("source.svg");
  writeFileSync(configPath, JSON.stringify(update));
  assert.throws(() => previewRecipeReplacement(request, root), /independently edited source/);
  update.scenes[2].imageUrl = media("second.svg");
  writeFileSync(configPath, JSON.stringify(update));
  assert.throws(() => planProjectRender("draft", "landscape", root), /Locked evidence changed on evidence/);
  update.scenes[2].imageUrl = media("source.svg");
  writeFileSync(configPath, JSON.stringify(update));
  writeFileSync(path.join(root, "public", media("source.svg")), "<svg>mutated archive</svg>");
  assert.throws(() => previewRecipeReplacement(request, root), /Locked evidence changed/);
  assert.throws(() => planProjectRender("draft", "landscape", root), /Locked evidence changed on evidence/);
});

test("only the generated placeholder of an originally unbound slot can be replaced", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "editorial-placeholder-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const publicRoot = path.join(root, "public");
  const manual = "shared/animatic/hook.svg";
  const replacement = "shared/animatic/replacement.svg";
  mkdirSync(path.join(publicRoot, "shared", "animatic"), { recursive: true });
  writeFileSync(path.join(publicRoot, manual), "<svg>manual</svg>");
  writeFileSync(path.join(publicRoot, replacement), "<svg>replacement</svg>");
  const request = {
    projectId: "placeholder-draft",
    recipeId: "product-demo",
    topic: "Consider the original",
    editorial: { edition: "short" },
    beats: [{ id: "hook", mediaSlot: "opening" }],
  } satisfies RecipeRequest;
  const draft = materializeRecipe(request, root);
  const expected = "projects/placeholder-draft/assets/animatic/hook.svg";
  assert.equal(draft.editorial?.bindings[0]?.placeholder, expected);
  const replace = { projectId: request.projectId, slot: "opening", media: { source: replacement, kind: "image" } };
  assert.equal(previewRecipeReplacement(replace, root).project.scenes[0]?.imageUrl, replacement);

  const receipt = path.join(root, draft.outputs[1]!);
  const earlier = JSON.parse(readFileSync(receipt, "utf8"));
  delete earlier.editorial.bindings[0].placeholder;
  writeFileSync(receipt, JSON.stringify(earlier));
  assert.equal(previewRecipeReplacement(replace, root).project.scenes[0]?.imageUrl, replacement);

  const config = path.join(root, draft.outputs[0]!);
  const styled = JSON.parse(readFileSync(config, "utf8"));
  styled.scenes[0].imageUrl = manual;
  writeFileSync(config, JSON.stringify(styled));
  assert.throws(() => previewRecipeReplacement(replace, root), /independently edited source/);
  delete styled.scenes[0].imageUrl;
  writeFileSync(config, JSON.stringify(styled));
  assert.throws(() => previewRecipeReplacement(replace, root), /independently edited source/);

  const other = materializeRecipe(
    {
      ...request,
      projectId: "bound-draft",
      media: [{ source: replacement, kind: "image", slot: "opening" }],
    },
    root,
  );
  const boundConfig = path.join(root, other.outputs[0]!);
  const bound = JSON.parse(readFileSync(boundConfig, "utf8"));
  bound.scenes[0].imageUrl = "projects/bound-draft/assets/animatic/hook.svg";
  writeFileSync(boundConfig, JSON.stringify(bound));
  assert.throws(
    () => previewRecipeReplacement({ ...replace, projectId: "bound-draft" }, root),
    /independently edited source/,
  );
});

test("signed comparisons preserve observed numbers, a fixed baseline and exact stable identities", () => {
  const p = rankedEvidenceSchema.parse(rankedEvidenceDefaults);
  const before = rankedEvidenceAt(p.start - 1, p);
  const midway = rankedEvidenceAt(p.start + 6, p);
  const end = rankedEvidenceAt(rankedEvidenceDuration(p), p);
  assert.equal(before.extent, midway.extent);
  assert.equal(end.extent, before.extent);
  assert.deepEqual(
    end.rows.map(({ id }) => id),
    p.rows.map(({ id }) => id),
  );
  assert.deepEqual(
    end.rows.map(({ measured }) => measured),
    p.rows.map(({ after }) => after),
  );
  assert.ok(midway.rows.every(({ measured }) => measured === undefined));
  assert.equal(end.rows.find(({ id }) => id === "quay")?.plotted, -10);
  assert.equal(signedEvidenceValue(-0, p), "0");
  assert.equal(signedEvidenceValue(2, p), "+2");
  assert.match(signedEvidenceValue(3.5, { locale: "ru-RU", decimals: 1 }), /3,5/);
  assert.equal(rankedEvidenceSchema.safeParse({ ...p, rows: [p.rows[0], p.rows[0]] }).success, false);
  const tied = {
    ...p,
    rows: [
      { id: "z", name: "Zulu", before: 0, after: 0 },
      { id: "a", name: "Alpha", before: 0, after: 0 },
    ],
  };
  const cancelled = rankedEvidenceAt(p.start + 100, tied);
  assert.equal(cancelled.extent, 1);
  assert.equal(cancelled.rows[1]?.rank, 0);
});
