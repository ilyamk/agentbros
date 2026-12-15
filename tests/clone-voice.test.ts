import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import {
  CLONE_MODELS,
  CLONE_MODEL_IDS,
  prepareCloneVoice,
  runCloneVoice,
  takeProblem,
} from "../src/lib/speech/clone-voice";
import { registerVoice } from "../src/lib/speech/voice-card";

const root = mkdtempSync(path.join(os.tmpdir(), "clone-voice-"));
after(() => rmSync(root, { recursive: true, force: true }));
process.env.AGENTBROS_VOICES_DIR = path.join(root, "voices");
process.env.AGENTBROS_MODEL_CACHE = path.join(root, "cache");

const speech = path.join(root, "speech.wav");
assert.equal(
  spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=180:duration=9", speech]).status,
  0,
);
registerVoice({
  id: "narrator",
  from: speech,
  language: "en",
  speaker: "Test Speaker",
  statement: "Yes, you may clone my voice.",
  transcribe: () => "These are the words.",
});
const input = path.join(root, "request.json");
writeFileSync(
  input,
  JSON.stringify({
    version: 1,
    sourceLanguage: "ru",
    units: [
      { id: "one", text: "Открываем проект.", tone: "warm" },
      { id: "two", text: "Готово." },
    ],
  }),
);
const run = (extra: Partial<Parameters<typeof runCloneVoice>[0]> = {}) =>
  runCloneVoice({
    input,
    output: path.join(root, "out.json"),
    voice: "narrator",
    acceptLicence: false,
    dryRun: true,
    force: false,
    ...extra,
  });

test("every cloning model is pinned to a commit, with the aligner beside it", () => {
  assert.deepEqual(CLONE_MODELS.map((model) => model.id).sort(), [...CLONE_MODEL_IDS, "aligner"].sort());
  for (const model of CLONE_MODELS)
    for (const repo of model.repos)
      assert.ok(repo.files.some((file) => file.path.endsWith(".safetensors") && file.sha256));
});

test("nothing is downloaded by a plan, which names the size, the licence and the command", () => {
  const { metadata } = run() as { metadata: Record<string, unknown> };
  assert.equal(metadata.model, "voxcpm2");
  assert.ok(Number(metadata.downloadBytes) > 4e9);
  assert.match(String(metadata.prepare), /--engine clone --model voxcpm2 --prepare/);
  assert.match(String(metadata.warnings), /expect an accent/);
  const plan = prepareCloneVoice({ model: "zonos3", dryRun: true, acceptLicence: false });
  assert.equal(plan.metadata.commercial, "allowed");
});

test("a tone the model cannot read is reported, not lost", () => {
  assert.match(String((run({ model: "zonos3" }).metadata as { warnings: string[] }).warnings), /tone of one/);
});

test("no card, no clone", () => {
  assert.throws(() => run({ voice: "stranger" }), /register it first/);
});

const mac = process.platform === "darwin" && process.arch === "arm64";
test("missing weights and an unaccepted licence stop the take", { skip: !mac }, () => {
  assert.throws(
    () => run({ dryRun: false }),
    (error: Error & { code?: string }) => error.code === "ASSET_MISSING",
  );
  assert.throws(() => run({ dryRun: false, model: "higgs3" }), /Higgs Audio.*--accept-licence/s);
  assert.throws(() => prepareCloneVoice({ model: "higgs3", dryRun: false, acceptLicence: false }), /--accept-licence/);
});

test("a take that skips, rushes or rambles is flagged", () => {
  const words = (lengths: number[]) =>
    lengths.map((length, i) => ({ text: `w${i}`, start: i * 0.5, end: i * 0.5 + length }));
  const text = "one two three four five six";
  assert.equal(takeProblem(text, { durationSec: 3, words: words([0.4, 0.4, 0.4, 0.4, 0.4, 0.4]) }), undefined);
  assert.match(takeProblem(text, { durationSec: 3, words: words([0.4, 0.4, 0.4, 0, 0, 0]) })!, /skipped/);
  assert.match(takeProblem(text, { durationSec: 30, words: words([0.4, 0.4, 0.4, 0.4, 0.4, 0.4]) })!, /rambled/);
  const fast = Array.from({ length: 6 }, (_, i) => ({ text: "w", start: i * 0.1, end: i * 0.1 + 0.09 }));
  assert.match(takeProblem(text, { durationSec: 1, words: fast })!, /words a second/);
});
