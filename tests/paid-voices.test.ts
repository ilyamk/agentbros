import { USER_GRANT } from "./helpers/ceiling-grant";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import { OperationStore } from "../src/lib/jobs/store";
import { fishClone, fishQuote, fishTake } from "../src/lib/speech/fish";
import { directLine, directTake } from "../src/lib/speech/tone";
import { loadVoiceCard, registerVoice } from "../src/lib/speech/voice-card";

const root = mkdtempSync(path.join(os.tmpdir(), "paid-voices-"));
after(() => rmSync(root, { recursive: true, force: true }));
process.env.FISH_AUDIO_API_KEY = "offline";
process.env.AGENTBROS_VOICES_DIR = path.join(root, "voices");

const tone = path.join(root, "tone.mp3");
const ffmpeg = (...args: string[]) => {
  const run = spawnSync("ffmpeg", ["-v", "error", "-y", ...args], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
};
ffmpeg("-f", "lavfi", "-i", "sine=frequency=220:duration=8", "-b:a", "128k", tone);

const store = (name: string) => {
  const made = new OperationStore(name, { directory: path.join(root, name) });
  made.configure({ ceilingUsd: 1, maxJobUsd: 1, repairReserveFraction: 0 }, USER_GRANT);
  return made;
};

test("Fish is priced by UTF-8 bytes, so Russian costs about twice English", () => {
  assert.equal(fishQuote("a".repeat(1000)).highUsd, 0.015);
  assert.equal(fishQuote("я".repeat(1000)).highUsd, 0.03);
});

test("a Fish take sends the model in a header, is paid once and is replayed after", async () => {
  const sent: { url: string; init: RequestInit }[] = [];
  const output = path.join(root, "take.mp3");
  const take = () =>
    fishTake({
      text: "[warm] Hello",
      voice: "voice-1",
      language: "en",
      output,
      paid: { store: store("take"), operationId: "take-1", maxCostUsd: 0.1 },
      fetch: async (url, init) => {
        sent.push({ url: String(url), init: init! });
        return new Response(new Uint8Array(readFileSync(tone)), { headers: { "content-type": "audio/mpeg" } });
      },
    });
  await take();
  rmSync(output);
  await take();
  assert.equal(sent.length, 1);
  assert.ok(existsSync(output));
  assert.equal(sent[0]!.url, "https://api.fish.audio/v1/tts");
  assert.equal(new Headers(sent[0]!.init.headers).get("model"), "s3-pro");
  const body = JSON.parse(String(sent[0]!.init.body)) as Record<string, unknown>;
  assert.equal(body.reference_id, "voice-1");
  assert.equal(body.text, "[warm] Hello");
});

test("a refused Fish take stays closed under its id and goes through as a new attempt", async () => {
  let calls = 0;
  const jobs = store("refused");
  const take = (operationId: string) =>
    fishTake({
      text: "Hello",
      voice: "voice-1",
      output: path.join(root, `${operationId}.mp3`),
      paid: { store: jobs, operationId, maxCostUsd: 0.1 },
      fetch: async () =>
        ++calls === 1
          ? Response.json({ status: 429, message: "slow down" }, { status: 429 })
          : new Response(new Uint8Array(readFileSync(tone))),
    });
  await assert.rejects(
    take("refused"),
    (error: Error & { code?: string }) => error.code === "RATE_LIMIT" && /--retake/.test(error.message),
  );
  await assert.rejects(take("refused"), /--retake/);
  assert.equal(calls, 1);
  await take("refused-r1");
  assert.equal(calls, 2);
});

test("a voice needs consent on record, and its recording cannot be swapped afterwards", async () => {
  const speech = path.join(root, "speech.wav");
  ffmpeg("-f", "lavfi", "-i", "sine=frequency=180:duration=9", speech);
  const input = {
    id: "narrator",
    from: speech,
    language: "en",
    speaker: "Test Speaker",
    transcribe: () => "These are the words.",
  };
  assert.throws(() => registerVoice({ ...input, statement: "" }));
  assert.throws(() => loadVoiceCard("narrator"), /register it first/);
  const card = registerVoice({ ...input, statement: "Yes, you may clone my voice for this channel." });
  assert.ok(card.reference.durationSec > 8);
  assert.throws(() => registerVoice({ ...input, statement: "Yes, you may clone my voice." }), /exists/);
  assert.throws(
    () => registerVoice({ ...input, id: "short", window: { end: 2 }, statement: "Yes, you may clone." }),
    /5–30 s/,
  );

  let form: FormData | undefined;
  const options = {
    paid: { store: store("clone"), operationId: "voice-narrator", maxCostUsd: 0.5 },
    fetch: async (_url: unknown, init?: RequestInit) => {
      form = init!.body as FormData;
      return Response.json({ _id: "fish-voice", state: "trained" }, { status: 201 });
    },
  };
  await assert.rejects(
    fishClone(card, { ...options, paid: { ...options.paid, maxCostUsd: undefined } }),
    /Unknown audio price/,
  );
  assert.equal((await fishClone(card, options)).remote.fish, "fish-voice");
  assert.equal(form!.get("visibility"), "private");
  assert.equal(form!.get("texts"), "These are the words.");
  assert.equal(loadVoiceCard("narrator").remote.fish, "fish-voice");

  writeFileSync(path.join(root, "voices/narrator/reference.wav"), "another voice");
  assert.throws(() => loadVoiceCard("narrator"), /not the one the consent/);
});

test("one tone reaches each engine in the form it reads, and says when it cannot", () => {
  assert.equal(directLine("fish", "Hi", "warm").text, "[warm] Hi");
  assert.equal(directLine("voxcpm2", "Hi", "warm").text, "(warm)Hi");
  assert.deepEqual(directLine("minimax", "Hi", "warm"), { text: "Hi", emotion: "happy" });
  assert.equal(directLine("minimax", "Привет", "спокойно").emotion, "neutral");
  assert.equal(directLine("minimax", "Hi", "like a pirate").dropped, true);
  assert.equal(directLine("zonos3", "Hi", "warm").dropped, true);
  const lines = [
    { text: "One.", tone: "warm" },
    { text: "Two.", tone: "sad" },
  ];
  assert.equal(directTake("fish", lines).text, "[warm] One. [sad] Two.");
  assert.deepEqual(directTake("minimax", lines), { text: "One. Two.", dropped: true });
  assert.equal(directTake("minimax", [lines[0]!, { text: "Two.", tone: "warm" }]).emotion, "happy");
});
