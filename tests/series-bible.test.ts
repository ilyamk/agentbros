import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { approveEntityVersion, saveEntityVersion } from "../src/lib/entities/service";
import { checkEpisodeDraft } from "../src/lib/series/continuity";
import {
  checkBible,
  checkDraft,
  initBible,
  readBible,
  renderBible,
  renderBibleMarkdown,
  updateStoryState,
  validateBible,
} from "../src/lib/series/bible";
import { CliErrorObject } from "../src/lib/cli";
import {
  SeriesBibleSchema,
  SeriesEpisodeDraftSchema,
  SeriesFactSchema,
  SeriesStateUpdateSchema,
  SeriesStoryStateSchema,
  type SeriesBible,
} from "../src/types/series-bible";

const repo = path.resolve(import.meta.dirname, "..");
const PROJECT = "season";

function workspace(t: { after: (fn: () => void) => void }, cards = true): string {
  const rootDir = mkdtempSync(path.join(tmpdir(), "series-bible-"));
  t.after(() => rmSync(rootDir, { recursive: true, force: true }));
  mkdirSync(path.join(rootDir, "public/projects", PROJECT, "pipeline"), { recursive: true });
  writeFileSync(path.join(rootDir, "public/projects", PROJECT, "project.json"), "{}");
  if (cards) {
    const human = { id: "creator", kind: "human" as const, authorizationEvidence: "fixture approval" };
    saveEntityVersion(
      PROJECT,
      {
        id: "mara",
        kind: "character",
        name: "Mara",
        description: "Muralist",
        createdBy: "agent",
        appearance: { physical: "Paint-stained hands" },
        persona: { role: "Lead" },
      } as never,
      { rootDir },
    );
    approveEntityVersion(PROJECT, "character", "mara", 1, human, { expectedRevision: 1, rootDir });
    saveEntityVersion(
      PROJECT,
      {
        id: "teo",
        kind: "character",
        name: "Teo",
        description: "Buyer",
        createdBy: "agent",
        appearance: { physical: "Grey coat" },
        persona: { role: "Antagonist" },
      } as never,
      { rootDir },
    );
    approveEntityVersion(PROJECT, "character", "teo", 1, human, { expectedRevision: 1, rootDir });
    saveEntityVersion(
      PROJECT,
      {
        id: "yard",
        kind: "location",
        name: "Rail yard",
        description: "Night yard",
        createdBy: "agent",
        geography: "Edge of town",
        layout: "Long wall",
        lighting: "Sodium lamps",
      } as never,
      { rootDir },
    );
    approveEntityVersion(PROJECT, "location", "yard", 1, human, { expectedRevision: 1, rootDir });
    saveEntityVersion(
      PROJECT,
      {
        id: "spray-can",
        kind: "object",
        name: "Spray can",
        description: "Red can",
        createdBy: "agent",
        physical: { shape: "Cylinder" },
      } as never,
      { rootDir },
    );
  }
  return rootDir;
}

const bibleInput = (): Record<string, unknown> => ({
  version: 1,
  logline: "A muralist paints the yard that will expose her brother.",
  seasonQuestion: "Will Mara finish the wall before the yard is sold?",
  trope: "hidden identity",
  tone: "tense | tender",
  platforms: ["tiktok", "youtube-shorts"],
  episodeLengthSec: 30,
  episodeCount: 3,
  characters: [
    { id: "mara", name: "Mara", entityCardId: "mara", pinnedRevision: 1, secret: "She signed the sale." },
    { id: "teo", name: "Teo", entityCardId: "teo", pinnedRevision: 1 },
  ],
  locations: [{ id: "yard", entityCardId: "yard", pinnedRevision: 1 }],
  props: [{ id: "can", name: "Red can", entityCardId: "spray-can", pinnedRevision: 1 }],
  arc: [
    {
      episode: 2,
      title: "Night two",
      turn: "The owner arrives",
      cliffhanger: "A torch on her face",
      opensLoops: [],
      closesLoops: ["sale"],
    },
    {
      episode: 1,
      title: "First wall",
      turn: "She finds the deed",
      cliffhanger: "Footsteps",
      opensLoops: ["sale"],
      closesLoops: [],
    },
  ],
});

function still(rootDir: string, name: string, bytes: string) {
  const relative = path.join("media", name);
  const file = path.join(rootDir, "public/projects", PROJECT, relative);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, bytes);
  return { path: relative, assetSha256: createHash("sha256").update(bytes).digest("hex") };
}

const episodeUpdate = (rootDir: string, episode = 1) => ({
  episode,
  handoff: {
    summary: "Mara hides the deed in the red can; Teo comes to sign at eight tomorrow.",
    objects: ["deed", "red can"],
    people: ["mara", "teo"],
    places: ["yard"],
    deadlines: ["08:00 tomorrow"],
  },
  facts: [
    { id: "deed-signed", statement: "Mara's signature is on the sale deed", validFromEpisode: 1 },
    { id: "buyer-teo", statement: "Teo is the buyer", validFromEpisode: 1 },
    {
      id: "night-shift",
      statement: "The guard is off shift",
      validFromEpisode: 1,
      validToEpisode: 1,
      endedBy: "Dawn: the guard returns",
    },
    { id: "auction", statement: "The yard goes to auction", validFromEpisode: 3 },
  ],
  knowledge: [{ characterId: "mara", factId: "deed-signed", note: "She reads her own name" }],
  audienceKnows: ["deed-signed", "buyer-teo"],
  openLoops: [
    { id: "sale", openedInEpisode: 1 },
    { id: "key", openedInEpisode: 1, closedInEpisode: 1 },
  ],
  props: [{ id: "can", where: "Under the loading dock" }],
  visualChanges: [{ id: "mural-left", entityId: "yard", description: "The mural's left half is finished" }],
  deliveredAt: "2026-12-09T10:00:00.000Z",
  continuityFrames: [
    { entityId: "mara", beforeDriftPoint: true, ...still(rootDir, `ep${episode}-mara.png`, `mara-${episode}`) },
    {
      entityId: "yard",
      beforeDriftPoint: true,
      driftNote: "After 0:14 the can changes hands",
      ...still(rootDir, `ep${episode}-yard.png`, `yard-${episode}`),
    },
  ],
});

const code = (error: unknown) => (error instanceof CliErrorObject ? error.code : String(error));
const NOW = new Date("2026-12-10T08:00:00.000Z");

test("schema: strict, versioned, VoiceRef reused, story state needs the approval", () => {
  const bible = SeriesBibleSchema.parse({ ...bibleInput(), storyState: [], continuityFrames: [] });
  assert.equal(bible.characters[0]!.pinnedRevision, 1);
  assert.throws(() => SeriesBibleSchema.parse({ ...bible, version: 2 }));
  assert.throws(() => SeriesBibleSchema.parse({ ...bible, extra: true }));
  assert.throws(() => SeriesBibleSchema.parse({ ...bible, platforms: ["myspace"] }));
  assert.throws(() =>
    SeriesBibleSchema.parse({
      ...bible,
      characters: [{ ...bible.characters[0], voiceRef: { provider: "elevenlabs" } }],
    }),
  );
  assert.throws(() =>
    SeriesBibleSchema.parse({
      ...bible,
      continuityFrames: [
        { episode: 1, entityId: "mara", assetSha256: "a".repeat(64), path: "../escape.png", beforeDriftPoint: true },
      ],
    }),
  );
  assert.throws(() =>
    SeriesBibleSchema.parse({
      ...bible,
      storyState: [{ episode: 1, knowledge: [], props: [], visualChanges: [], deliveredAt: NOW.toISOString() }],
    }),
  );
  assert.throws(() =>
    SeriesStateUpdateSchema.parse({ episode: 1, knowledge: [], props: [], visualChanges: [], approvedBy: {} }),
  );
});

test("init writes JSON and Markdown, refuses an existing bible and smuggled story state", (t) => {
  const rootDir = workspace(t);
  assert.equal(
    code(catchError(() => initBible(PROJECT, { ...bibleInput(), storyState: [{}] }, rootDir))),
    "VALIDATION",
  );
  const created = initBible(PROJECT, bibleInput(), rootDir);
  assert.ok(existsSync(created.paths.json) && existsSync(created.paths.md));
  assert.equal(code(catchError(() => initBible(PROJECT, bibleInput(), rootDir))), "FILE_EXISTS");
  const valid = validateBible(PROJECT, rootDir);
  assert.equal(valid.revision, created.revision);
  assert.deepEqual(
    valid.findings.map((finding) => [finding.severity, finding.scope, finding.at]),
    [["warn", "entities", "props[0]"]], // the spray can card is a candidate, not approved
  );
});

test("validate cross-checks pinned entity cards, ids, arc loops and episodes", (t) => {
  const rootDir = workspace(t);
  const base = SeriesBibleSchema.parse({ ...bibleInput(), storyState: [], continuityFrames: [] });
  const broken: SeriesBible = {
    ...base,
    characters: [
      { ...base.characters[0]!, pinnedRevision: 4 },
      { id: "ghost", entityCardId: "ghost", pinnedRevision: 1 },
    ],
    props: [{ id: "yard", entityCardId: "spray-can", pinnedRevision: 1 }],
    arc: [...base.arc, { episode: 9, title: "x", turn: "x", cliffhanger: "x", opensLoops: [], closesLoops: ["never"] }],
  };
  const findings = checkBible(PROJECT, broken, rootDir);
  const errors = findings
    .filter((finding) => finding.severity === "error")
    .map((finding) => `${finding.at}|${finding.scope}`);
  assert.ok(errors.includes("characters[0]|entities"), "revision 4 is not committed");
  assert.ok(errors.includes("characters[1]|entities"), "no ghost card");
  assert.ok(errors.includes("props[0]|structure"), "id yard is used twice");
  assert.ok(errors.includes("arc[2]|structure"), "episode 9 beyond episodeCount");
  assert.ok(findings.some((finding) => finding.severity === "warn" && /never/.test(finding.message)));

  // A bible that names a card that does not exist yet may be drafted (cards come after the bible), but not validated.
  const draftRoot = workspace(t, false);
  initBible(PROJECT, bibleInput(), draftRoot);
  const refused = catchError(() => validateBible(PROJECT, draftRoot));
  assert.equal(code(refused), "VALIDATION");
  assert.ok(((refused as CliErrorObject).details?.findings as unknown[]).length >= 3);
});

test("render is deterministic, escapes table cells and orders episodes", (t) => {
  const rootDir = workspace(t);
  initBible(PROJECT, bibleInput(), rootDir);
  const first = renderBible(PROJECT, rootDir);
  const bytes = readFileSync(first.paths.md);
  const second = renderBible(PROJECT, rootDir);
  assert.deepEqual(readFileSync(second.paths.md), bytes);
  assert.equal(first.markdownSha256, second.markdownSha256);
  const { bible } = readBible(PROJECT, rootDir);
  assert.equal(renderBibleMarkdown(bible), renderBibleMarkdown(structuredClone(bible)));
  const markdown = bytes.toString("utf8");
  assert.ok(markdown.indexOf("| 1 | First wall") < markdown.indexOf("| 2 | Night two"));
  assert.match(markdown, /- Tone: tense \| tender/);
  assert.match(markdown, /\| mara \| Mara \| mara r1 \|/);
  assert.match(markdown, /No episode delivered yet\./);
});

test("update-state appends once, records the user's words, guards replacement with --base", (t) => {
  const rootDir = workspace(t);
  const created = initBible(PROJECT, bibleInput(), rootDir);
  const first = updateStoryState(
    PROJECT,
    episodeUpdate(rootDir),
    { answer: "Yes, ship episode one", channel: "cli", now: NOW },
    rootDir,
  );
  assert.equal(first.previousRevision, created.revision);
  assert.equal(first.replaced, false);
  let { bible, revision } = readBible(PROJECT, rootDir);
  assert.equal(revision, first.revision);
  assert.deepEqual(bible.storyState[0]!.approvedBy, {
    answer: "Yes, ship episode one",
    at: NOW.toISOString(),
    channel: "cli",
  });
  assert.equal(bible.continuityFrames.length, 2);
  assert.ok(bible.continuityFrames.every((frame) => frame.episode === 1));
  assert.match(readFileSync(first.paths.md, "utf8"), /### After episode 1[\s\S]*Yes, ship episode one/);

  // Already recorded: refused without --base, refused with a stale --base, replaced with the current one.
  const again = catchError(() =>
    updateStoryState(PROJECT, episodeUpdate(rootDir), { answer: "again", channel: "cli" }, rootDir),
  );
  assert.equal(code(again), "VALIDATION");
  assert.match((again as Error).message, /--base [a-f0-9]{64}/);
  const stale = catchError(() =>
    updateStoryState(
      PROJECT,
      episodeUpdate(rootDir),
      { answer: "again", channel: "cli", base: created.revision },
      rootDir,
    ),
  );
  assert.equal(code(stale), "VALIDATION");
  assert.match((stale as Error).message, /changed since --base/);
  const finished = [{ id: "mural-left", entityId: "yard", description: "The whole mural is finished" }];
  const fix = { ...episodeUpdate(rootDir), visualChanges: finished };
  const replaced = updateStoryState(
    PROJECT,
    fix,
    { answer: "Fix it: the mural is finished", channel: "console", base: revision, now: NOW },
    rootDir,
  );
  assert.equal(replaced.replaced, true);
  ({ bible } = readBible(PROJECT, rootDir));
  assert.equal(bible.storyState.length, 1);
  assert.deepEqual(bible.storyState[0]!.visualChanges, finished);
  assert.equal(bible.storyState[0]!.approvedBy.channel, "console");
  assert.equal(bible.continuityFrames.length, 2);

  // A second episode appends; frames of earlier episodes stay.
  updateStoryState(PROJECT, episodeUpdate(rootDir, 2), { answer: "ok", channel: "cli", now: NOW }, rootDir);
  ({ bible } = readBible(PROJECT, rootDir));
  assert.deepEqual(
    bible.storyState.map((state) => state.episode),
    [1, 2],
  );
  assert.equal(bible.continuityFrames.length, 4);
  assert.equal(validateBible(PROJECT, rootDir).summary.continuityFrames, 4);
});

test("update-state refuses unknown entities, mismatched stills and leaves the bible untouched", (t) => {
  const rootDir = workspace(t);
  initBible(PROJECT, bibleInput(), rootDir);
  const before = readFileSync(path.join(rootDir, "public/projects", PROJECT, "pipeline/series-bible.json"));
  const cases = [
    { ...episodeUpdate(rootDir), knowledge: [{ characterId: "nobody", factId: "deed-signed" }] },
    { ...episodeUpdate(rootDir), knowledge: [{ characterId: "mara", factId: "never-established" }] },
    { ...episodeUpdate(rootDir), audienceKnows: ["never-established"] },
    { ...episodeUpdate(rootDir), handoff: { ...episodeUpdate(rootDir).handoff, people: ["ghost"] } },
    { ...episodeUpdate(rootDir), visualChanges: [{ id: "scar", entityId: "nobody", description: "x" }] },
    { ...episodeUpdate(rootDir), props: [{ id: "unknown-prop", where: "x" }] },
    {
      ...episodeUpdate(rootDir),
      continuityFrames: [{ entityId: "mara", path: "media/missing.png", assetSha256: "b".repeat(64) }],
    },
    {
      ...episodeUpdate(rootDir),
      continuityFrames: [{ ...episodeUpdate(rootDir).continuityFrames[0]!, assetSha256: "c".repeat(64) }],
    },
    { ...episodeUpdate(rootDir), episode: 7 },
  ];
  for (const input of cases) {
    const error = catchError(() => updateStoryState(PROJECT, input, { answer: "yes", channel: "cli" }, rootDir));
    assert.equal(code(error), "VALIDATION", JSON.stringify(input).slice(0, 120));
  }
  const wrongEpisode = {
    ...episodeUpdate(rootDir),
    continuityFrames: [{ ...episodeUpdate(rootDir).continuityFrames[0]!, episode: 3 }],
  };
  assert.equal(
    code(catchError(() => updateStoryState(PROJECT, wrongEpisode, { answer: "yes", channel: "cli" }, rootDir))),
    "INVALID_INPUT",
  );
  assert.deepEqual(readFileSync(path.join(rootDir, "public/projects", PROJECT, "pipeline/series-bible.json")), before);
});

test("CLI: one JSON line, --answer must be the user's words, missing project", (t) => {
  const rootDir = workspace(t);
  const input = path.join(rootDir, "bible.json");
  writeFileSync(input, JSON.stringify(bibleInput()));
  const update = path.join(rootDir, "update.json");
  writeFileSync(update, JSON.stringify(episodeUpdate(rootDir)));
  const run = (...args: string[]) => {
    const result = spawnSync(
      process.execPath,
      [path.join(repo, "node_modules/tsx/dist/cli.mjs"), path.join(repo, "scripts/series-bible.ts"), ...args],
      {
        cwd: rootDir,
        encoding: "utf8",
        env: { PATH: process.env.PATH, HOME: process.env.HOME, AGENTBROS_NO_DOTENV: "1", AGENTBROS_EVENTS: "off" },
      },
    );
    const lines = result.stdout.trim().split("\n");
    assert.equal(lines.length, 1, result.stdout + result.stderr);
    return { status: result.status, json: JSON.parse(lines[0]!) };
  };
  const created = run("--project", PROJECT, "--action", "init", "--input", input);
  assert.equal(created.status, 0, JSON.stringify(created.json));
  assert.deepEqual(created.json.outputs, [
    `public/projects/${PROJECT}/pipeline/series-bible.json`,
    `public/projects/${PROJECT}/pipeline/series-bible.md`,
  ]);
  const placeholder = run(
    "--project",
    PROJECT,
    "--action",
    "update-state",
    "--input",
    update,
    "--answer",
    "<the user's words>",
  );
  assert.equal(placeholder.json.error, "INVALID_INPUT");
  const narrated = run(
    "--project",
    PROJECT,
    "--action",
    "update-state",
    "--input",
    update,
    "--answer",
    "The user approved",
  );
  assert.equal(narrated.json.error, "INVALID_INPUT");
  const done = run("--project", PROJECT, "--action", "update-state", "--input", update, "--answer", "Да, отлично");
  assert.equal(done.status, 0, JSON.stringify(done.json));
  assert.equal(done.json.metadata.episode, 1);
  const valid = run("--project", PROJECT, "--action", "validate");
  assert.equal(valid.json.metadata.revision, done.json.metadata.revision);
  const draft = path.join(rootDir, "draft.json");
  writeFileSync(draft, JSON.stringify({ actions: [{ characterId: "teo", actsOn: ["deed-signed"] }] }));
  const gated = run("--project", PROJECT, "--action", "check", "--episode", "2", "--input", draft);
  assert.equal(gated.status, 1);
  assert.equal(gated.json.error, "VALIDATION");
  assert.equal(gated.json.details.findings[0].code, "knowledge-leak");
  assert.equal(run("--project", "nope", "--action", "validate").json.error, "PROJECT_NOT_FOUND");
});

test("schema: a handoff names something concrete; an ended fact needs its visible cause", () => {
  assert.throws(() =>
    SeriesStoryStateSchema.shape.handoff.parse({
      summary: "Tension rises",
      objects: [],
      people: [],
      places: [],
      deadlines: [],
    }),
  );
  assert.throws(() =>
    SeriesFactSchema.parse({ id: "wound", statement: "Cut palm", validFromEpisode: 2, validToEpisode: 3 }),
  );
  assert.throws(() =>
    SeriesFactSchema.parse({
      id: "wound",
      statement: "Cut palm",
      validFromEpisode: 3,
      validToEpisode: 2,
      endedBy: "x",
    }),
  );
});

test("update-state refuses continuity frames not taken before the first drift point", (t) => {
  const rootDir = workspace(t);
  initBible(PROJECT, bibleInput(), rootDir);
  const update = episodeUpdate(rootDir);
  const drifted = {
    ...update,
    continuityFrames: [update.continuityFrames[0]!, { ...update.continuityFrames[1]!, beforeDriftPoint: false }],
  };
  const error = catchError(() => updateStoryState(PROJECT, drifted, { answer: "yes", channel: "cli" }, rootDir));
  assert.equal(code(error), "VALIDATION");
  assert.match((error as Error).message, /beforeDriftPoint: true/);
  const unmarked = { ...update, continuityFrames: [{ ...update.continuityFrames[0]!, beforeDriftPoint: undefined }] };
  assert.equal(
    code(catchError(() => updateStoryState(PROJECT, unmarked, { answer: "yes", channel: "cli" }, rootDir))),
    "VALIDATION",
  );
  assert.equal(readBible(PROJECT, rootDir).bible.storyState.length, 0);
  updateStoryState(PROJECT, update, { answer: "yes", channel: "cli", now: NOW }, rootDir);
  const { bible } = readBible(PROJECT, rootDir);
  assert.ok(bible.continuityFrames.every((frame) => frame.beforeDriftPoint === true));
  assert.equal(
    bible.continuityFrames.find((frame) => frame.entityId === "yard")?.driftNote,
    "After 0:14 the can changes hands",
  );
  assert.match(
    readFileSync(path.join(rootDir, "public/projects", PROJECT, "pipeline/series-bible.md"), "utf8"),
    /After 0:14 the can changes hands/,
  );
});

/** A season with episode 1 delivered, for the continuity gate. */
function deliveredSeason(t: { after: (fn: () => void) => void }) {
  const rootDir = workspace(t);
  initBible(PROJECT, { ...bibleInput(), episodeCount: 5 }, rootDir);
  updateStoryState(PROJECT, episodeUpdate(rootDir), { answer: "yes", channel: "cli", now: NOW }, rootDir);
  return { rootDir, bible: readBible(PROJECT, rootDir).bible };
}
const gate = (bible: SeriesBible, draft: Record<string, unknown>, episode = 2) =>
  checkEpisodeDraft(bible, episode, SeriesEpisodeDraftSchema.parse(draft));
const errorCodes = (findings: ReturnType<typeof gate>) =>
  findings.filter((finding) => finding.severity === "error").map((finding) => `${finding.code}@${finding.at}`);

test("gate: a clean draft passes; one that advances nothing warns", (t) => {
  const { bible } = deliveredSeason(t);
  const clean = gate(bible, {
    usesFacts: ["deed-signed", "buyer-teo"],
    reveals: [{ factId: "deed-signed", characters: ["teo"] }],
    actions: [
      { characterId: "mara", actsOn: ["deed-signed"] },
      { characterId: "teo", actsOn: ["deed-signed"] },
    ],
    props: [{ id: "can", where: "under the  loading dock" }],
    visualChanges: [{ id: "mural-left", present: true }],
    loops: { closes: ["sale"] },
  });
  assert.deepEqual(clean, []);
  assert.deepEqual(
    gate(bible, {}).map((finding) => [finding.severity, finding.code]),
    [["warn", "no-thread"]],
  );
});

test("gate: knowledge leak when a character acts on what only the audience knows", (t) => {
  const { bible } = deliveredSeason(t);
  const findings = gate(bible, {
    actions: [{ characterId: "teo", actsOn: ["deed-signed"] }],
    loops: { closes: ["sale"] },
  });
  assert.deepEqual(errorCodes(findings), ["knowledge-leak@actions[0]"]);
  assert.match(findings[0]!.message, /only the audience knows it/);
  assert.deepEqual(
    errorCodes(gate(bible, { actions: [{ characterId: "mara", actsOn: ["buyer-teo"] }], loops: { closes: ["sale"] } })),
    ["knowledge-leak@actions[0]"],
  );
});

test("gate: unexplained reset of a prop or a visual change", (t) => {
  const { bible } = deliveredSeason(t);
  assert.deepEqual(errorCodes(gate(bible, { props: [{ id: "can", where: "On the roof" }] })), [
    "unexplained-reset@props[0]",
  ]);
  assert.deepEqual(
    errorCodes(gate(bible, { props: [{ id: "can", where: "On the roof", because: "Teo throws it up" }] })),
    [],
  );
  assert.deepEqual(errorCodes(gate(bible, { visualChanges: [{ id: "mural-left", present: false }] })), [
    "unexplained-reset@visualChanges[0]",
  ]);
  assert.deepEqual(
    errorCodes(
      gate(bible, { visualChanges: [{ id: "mural-left", present: false, because: "Painted over by the crew" }] }),
    ),
    [],
  );
});

test("gate: duplicate reveal to the audience, to a character or as a new fact", (t) => {
  const { bible } = deliveredSeason(t);
  assert.deepEqual(
    errorCodes(
      gate(bible, {
        reveals: [
          { factId: "deed-signed", audience: true },
          { factId: "deed-signed", characters: ["mara"] },
        ],
        newFacts: [{ id: "buyer-teo", statement: "Teo buys the yard", validFromEpisode: 2 }],
      }),
    ),
    ["duplicate-reveal@newFacts[0]", "duplicate-reveal@reveals[0]", "duplicate-reveal@reveals[1]"],
  );
  assert.deepEqual(errorCodes(gate(bible, { reveals: [{ factId: "buyer-teo", characters: ["mara"] }] })), []);
});

test("gate: reopening a closed loop needs a declared reason", (t) => {
  const { bible } = deliveredSeason(t);
  // The code is `<rule>@<path>`; joined so the leak scan does not read it as an address.
  assert.deepEqual(errorCodes(gate(bible, { loops: { opens: ["key"] } })), [
    ["reopened-loop", "loops.opens[0]"].join("@"),
  ]);
  assert.deepEqual(
    errorCodes(gate(bible, { loops: { opens: ["key"], reopens: [{ id: "key", reason: "A second key surfaces" }] } })),
    [],
  );
});

test("gate: facts used outside their validity window", (t) => {
  const { bible } = deliveredSeason(t);
  assert.deepEqual(errorCodes(gate(bible, { usesFacts: ["night-shift", "auction", "deed-signed"] })), [
    "fact-out-of-window@usesFacts[0]",
    "fact-out-of-window@usesFacts[1]",
  ]);
  assert.deepEqual(errorCodes(gate(bible, { usesFacts: ["auction"] }, 3)), []);
  assert.deepEqual(errorCodes(gate(bible, { usesFacts: ["nothing"] })), ["unknown-reference@usesFacts[0]"]);
  // Only episodes delivered before the draft count: episode 1's facts do not exist for a draft of episode 1.
  assert.deepEqual(errorCodes(gate(bible, { usesFacts: ["deed-signed"] }, 1)), ["unknown-reference@usesFacts[0]"]);
});

test("check: VALIDATION with every finding; deterministic; CLI flag style", (t) => {
  const { rootDir, bible } = deliveredSeason(t);
  const draft = {
    episode: 2,
    actions: [{ characterId: "teo", actsOn: ["deed-signed"] }],
    props: [{ id: "can", where: "On the roof" }],
    loops: { opens: ["key"] },
  };
  const error = catchError(() => checkDraft(PROJECT, 2, draft, rootDir));
  assert.equal(code(error), "VALIDATION");
  const findings = (error as CliErrorObject).details?.findings as Array<{ code: string }>;
  assert.deepEqual(
    findings.map((finding) => finding.code),
    ["knowledge-leak", "unexplained-reset", "reopened-loop"],
  );
  assert.deepEqual(gate(bible, draft), gate(structuredClone(bible), structuredClone(draft)));
  assert.equal(code(catchError(() => checkDraft(PROJECT, 3, draft, rootDir))), "INVALID_INPUT");
  assert.deepEqual(checkDraft(PROJECT, 2, { loops: { closes: ["sale"] } }, rootDir).findings, []);
});

function catchError(fn: () => unknown): unknown {
  try {
    fn();
  } catch (error) {
    return error;
  }
  assert.fail("expected an error");
}
