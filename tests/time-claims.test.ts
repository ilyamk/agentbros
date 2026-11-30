import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import test from "node:test";
import {
  measureActiveTime,
  readJournal,
  scriptTimeProblems,
  statedDurationSec,
  statesAgentTime,
  truthTimeProblems,
} from "../src/lib/film/time-claims";

// On a real product film the screen said "about 6 h" of agent work: the journal's span, 10:42 to 16:26, with waits in it.
const repo = path.resolve(import.meta.dirname, "..");
const journal = path.join(repo, "tests/fixtures/time-claims/events.jsonl");

test("active time is the journal's activity with short gaps bridged, apart from the wall-clock span", () => {
  const measured = measureActiveTime(readJournal(journal));
  assert.equal(measured.spanSec, (16 * 60 + 26 - (10 * 60 + 42)) * 60, "10:42 to 16:26");
  // 10:42-11:30 (48 min) + 13:00-14:00 (60 min) + 16:25-16:26 (1 min); 11:30-13:00 and 14:00-16:25 are idle.
  assert.equal(measured.activeSec, (48 + 60 + 1) * 60);
  assert.equal(measured.idleGaps.length, 2);
  assert.equal(measured.commands, 6);
  assert.match(measured.method, /300 s or less/);
});

test("a time stated in English or Russian reads as seconds; a timecode in seconds is not a work claim", () => {
  assert.equal(statedDurationSec("About 6 h of agent work"), 21600);
  assert.equal(statedDurationSec("агент работал 2 часа"), 7200);
  assert.equal(statedDurationSec("за 40 мин"), 2400);
  assert.equal(statedDurationSec("the 12.4 s cut"), undefined);
  assert.equal(statesAgentTime("About 6 h of agent work, 10:42 to 16:26"), true);
  assert.equal(statesAgentTime("3 people on the team"), false);
  assert.equal(statesAgentTime("3 человека в команде"), false);
});

const claim = (text: string, measuredTime?: object) => ({
  schemaVersion: 1,
  sources: ["events.jsonl"],
  claims: [{ text, status: "working", source: "journal", ...(measuredTime ? { measuredTime } : {}) }],
});

test("a product-truth claim of agent time must cite measured active time, and may not present the span as work", () => {
  const measured = measureActiveTime(readJournal(journal));
  const measuredTime = { activeSec: measured.activeSec, spanSec: measured.spanSec, source: journal };
  assert.match(truthTimeProblems(claim("About 6 h of agent work, 10:42 to 16:26"))[0]!, /no measured active time/);
  assert.match(
    truthTimeProblems(claim("About 6 h of agent work, 10:42 to 16:26", measuredTime))[0]!,
    /presents a wall-clock span as work: 6 h is the 5\.7 h span, the measured active time is 1\.8 h/,
  );
  assert.deepEqual(truthTimeProblems(claim("About 2 h of agent work over one day", measuredTime)), []);
  assert.match(truthTimeProblems(claim("The agent worked 10:42 to 16:26", measuredTime))[0]!, /clock span as the work/);
  assert.deepEqual(truthTimeProblems(claim("Renders 4K in the browser")), [], "no time stated, nothing asked");
});

test("a duration on screen must be a measured claim's active figure, not its span", () => {
  const measured = measureActiveTime(readJournal(journal));
  const truth = claim("About 2 h of agent work", {
    activeSec: measured.activeSec,
    spanSec: measured.spanSec,
    source: journal,
  });
  const script = (text: string) => ({
    beats: [{ id: "b26", text: "proof", onScreen: [{ text }, { text: "10:42–16:26" }] }],
  });
  assert.match(scriptTimeProblems(script("about 6 h"), truth)[0]!, /wall-clock span .* not its measured active time/);
  assert.deepEqual(scriptTimeProblems(script("about 2 h"), truth), []);
  assert.match(
    scriptTimeProblems(script("the agent built it in 2 h"), claim("Renders 4K"))[0]!,
    /no working product-truth claim measures/,
  );
  assert.match(
    scriptTimeProblems(script("about 6 h"), claim("About 6 h of agent work"))[0]!,
    /no working product-truth claim measures/,
    "a bare figure echoing an unmeasured agent-time claim is that claim",
  );
});

test("a product's own times are not agent time: battery, setup and build claims pass both steps", () => {
  for (const text of [
    "8 h of working time on one charge",
    "работает 10 ч без подзарядки",
    "built in 2 weeks by a team of three",
    "Setup in 5 min",
    "AI transcribes 1 h of audio in 2 min",
  ]) {
    assert.equal(statesAgentTime(text), false, text);
    assert.deepEqual(truthTimeProblems(claim(text)), [], text);
  }
  const script = { beats: [{ id: "b1", text: "Setup in 5 min", onScreen: [{ text: "12 h battery" }] }] };
  assert.deepEqual(scriptTimeProblems(script, claim("8 h of working time on one charge")), []);
  assert.deepEqual(scriptTimeProblems(script, undefined), [], "a film with no agent-time claim");
  assert.equal(statesAgentTime("агент работал 2 часа"), true);
});

test("journal:active prints the measure to cite on one JSON line", () => {
  const child = spawnSync(
    process.execPath,
    [path.join(repo, "node_modules/tsx/dist/cli.mjs"), "scripts/journal-active.ts", "--journal", journal],
    {
      cwd: repo,
      encoding: "utf8",
      env: { ...process.env, AGENTBROS_NO_DOTENV: "1", AGENTBROS_EVENTS: "off" },
    },
  );
  assert.equal(child.status, 0, child.stderr);
  const result = JSON.parse(child.stdout.trim());
  assert.equal(result.metadata.measuredTime.activeSec, (48 + 60 + 1) * 60);
  assert.equal(result.metadata.measuredTime.spanSec, 20640);
});
