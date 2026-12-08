import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { LineLink } from "../src/types/line-picture";
import { CritiqueSchema, MotionPlanSchema } from "../src/types/creative";
import { ReferenceEditSchema } from "../src/types/reference";
import { ScriptSchema } from "../src/types/pipeline";
import { checkLinePictures, lineStats, MAX_UNSHOWN_RUN, MIN_SHOWN_SHARE } from "../src/lib/film/line-picture";
import { checkLinePicture } from "../src/lib/film/plan-check";
import { referenceMetrics } from "../src/lib/reference/corpus";
import { DONE_CHECKS } from "../src/lib/film/state";

// Link sequences of the four analysed references the gates are calibrated on, one string per panel, no words:
// O object, A action, N number or document, S state change, P speaker, T type, M metaphor, D mood, - no line.
const CALIBRATION: Record<string, string[]> = {
  "narrated documentary": ["NANODOOANOOMDODNNADODDDDDNDNDMMT"],
  "interface launch": ["OTOOSSSS-SSSNN-ODO"],
  "split-screen montage": ["MOADDATTTMOATT-OOTTM", "OM-ODOMOTOT-OOO-PTNP", "-O-DP--NMO-OMT", "TM-TANDNTT-PTDMAT-"],
  "interface launch with a parody opening": ["TDDDTSTSSSSSSSTDSSSSPMMT"],
};
const LINKS: Record<string, LineLink> = {
  O: "literal-object",
  A: "literal-action",
  N: "number-or-document",
  S: "state-change",
  P: "speaker",
  T: "type-only",
  M: "metaphor",
  D: "mood",
  "-": "no-line",
};
const links = (sequence: string) => [...sequence].map((letter) => LINKS[letter]!);
const picture = (link: LineLink) => ({ shows: "what the line names", link, source: ["stock"] });

test("every calibration reference passes the gate it calibrates", () => {
  for (const [kind, panels] of Object.entries(CALIBRATION)) {
    const all = lineStats(panels.flatMap(links));
    assert.ok(all.shownShare >= MIN_SHOWN_SHARE, `${kind} shows ${all.shownShare}`);
    for (const panel of panels)
      assert.ok(lineStats(links(panel)).longestUnshownRun <= MAX_UNSHOWN_RUN, `${kind} runs too long on mood`);
  }
});

test("lineStats counts shown, literal and type lines and skips pictures without words", () => {
  const stats = lineStats(links("OTDD-DMS"));
  assert.equal(stats.lines, 7);
  assert.equal(stats.shown, 3);
  assert.equal(stats.literal, 2);
  assert.equal(stats.typeOnly, 1);
  assert.equal(stats.longestUnshownRun, 4, "a no-line row does not break a run");
});

test("checkLinePictures names beats without a typed picture and fails a mood film", () => {
  const missing = checkLinePictures([
    { id: "b1", text: "Forty-six messages.", picture: "a man at a laptop" },
    { id: "b2", text: "", picture: undefined },
    { id: "b3", text: "Zero replies.", picture: picture("number-or-document") },
  ]);
  assert.deepEqual(missing.missing, ["b1"], "free text is not a picture; a beat without words needs none");
  const moody = checkLinePictures(
    [..."DDDDDDO"].map((letter, index) => ({ id: `b${index}`, text: "line", picture: picture(LINKS[letter]!) })),
  );
  assert.equal(moody.problems.length, 2, "under half shown and six moods in a row");
  const shown = checkLinePictures(
    [..."OTSDN"].map((letter, index) => ({ id: `b${index}`, text: "line", picture: picture(LINKS[letter]!) })),
  );
  assert.deepEqual(shown.problems, []);
});

test("script beats keep onScreen, claim and a typed or legacy picture", () => {
  const script = ScriptSchema.parse({
    narratorVoice: "custom",
    voiceoverEnabled: false,
    language: "en",
    beats: [
      {
        id: "b1",
        kind: "hook",
        text: "",
        durationSec: 2,
        onScreen: [{ text: "Zero replies.", kind: "read" }],
        claim: "none",
        picture: picture("number-or-document"),
      },
      { id: "b2", kind: "cta", text: "Download", durationSec: 2, picture: "legacy free text" },
    ],
  });
  assert.equal(script.beats[0]!.onScreen?.[0]?.text, "Zero replies.");
  assert.equal(typeof script.beats[0]!.picture, "object");
  assert.equal(script.beats[1]!.picture, "legacy free text");
});

test("plan:check line-picture reads shots with copy", () => {
  const shot = (id: string, startFrame: number, link?: LineLink) => ({
    id,
    startFrame,
    durationFrames: 30,
    intent: "i",
    subject: "s",
    framing: "f",
    camera: "locked",
    composition: "c",
    entrance: "cut",
    exit: "cut",
    curve: "power2.out",
    route: "remotion",
    ...(link ? { picture: picture(link) } : {}),
  });
  const plan = (pictured: boolean) =>
    MotionPlanSchema.parse({
      schemaVersion: 1,
      projectId: "p",
      fps: 30,
      shots: [shot("s1", 0, pictured ? "state-change" : undefined), shot("s2", 30, "type-only"), shot("s3", 60)],
      onScreenCopy: [
        { shotId: "s1", text: "Your agent asks theirs." },
        { shotId: "s2", text: "Decide." },
      ],
    });
  const failing = checkLinePicture(plan(false));
  assert.equal(failing.status, "fail");
  assert.deepEqual(failing.shotIds, ["s1"]);
  assert.equal(checkLinePicture(plan(true)).status, "pass");
});

test("a critique under the lineMatch floor cannot approve; old critiques still parse", () => {
  const score = { score: 4, note: "n", evidence: ["f"] };
  const critique = {
    schemaVersion: 1,
    round: 1,
    renderSha256: "a".repeat(64),
    framesReviewed: [{ path: "x.png", note: "n" }],
    scores: {
      idea: score,
      hook: score,
      motion: score,
      rhythm: score,
      typography: score,
      composition: score,
      ending: score,
    },
    verdict: "approve-for-human",
  };
  assert.ok(CritiqueSchema.safeParse(critique).success, "no lineMatch: an older critique");
  assert.ok(!CritiqueSchema.safeParse({ ...critique, lineMatch: { ...score, score: 3 } }).success);
  assert.ok(CritiqueSchema.safeParse({ ...critique, verdict: "revise", lineMatch: { ...score, score: 2 } }).success);
});

test("ref:corpus measures the shown share from edit.json lineToPicture", () => {
  const rows = [..."OTDDS-"].map((letter, index) => ({
    startSec: index,
    endSec: index + 1,
    phrase: "role",
    picture: "p",
    link: LINKS[letter]!,
  }));
  const edit = ReferenceEditSchema.parse({
    schemaVersion: 1,
    referenceId: "fixture",
    rhythm: { value: "r", basis: "observed", confidence: 1 },
    shots: [],
    lineToPicture: { rows },
  });
  const { metrics } = referenceMetrics({
    source: { probe: { durationSec: 6, fps: 30 } },
    edit,
  } as unknown as Parameters<typeof referenceMetrics>[0]);
  assert.equal(metrics.lineShownShare, 0.6);
  assert.equal(metrics.lineTypeShare, 0.2);
  assert.equal(metrics.longestUnshownRun, 2);
});

test("lines-pictured fails new work and only advises on sealed, unchanged work", () => {
  const root = mkdtempSync(path.join(tmpdir(), "line-picture-"));
  mkdirSync(path.join(root, "proj", "pipeline"), { recursive: true });
  writeFileSync(
    path.join(root, "proj", "pipeline", "script.json"),
    JSON.stringify({ beats: [{ id: "b1", text: "Zero replies.", picture: "a man smiling at a laptop" }] }),
  );
  const context = (sealedAsIs: boolean) => ({
    project: { rootDir: root, projectDir: path.join(root, "proj") },
    tokens: { dir: "proj" },
    silence: false,
    advisories: [] as string[],
    step: "script",
    sealedAsIs,
  });
  const fresh = context(false);
  assert.equal(DONE_CHECKS["lines-pictured"](fresh as never).length, 1);
  const sealed = context(true);
  assert.deepEqual(DONE_CHECKS["lines-pictured"](sealed as never), []);
  assert.equal(sealed.advisories.length, 1);
});
