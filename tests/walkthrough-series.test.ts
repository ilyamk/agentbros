import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { loudnessFilter, masterFilmLoudness, rawFilm } from "../src/lib/walkthrough/film-loudness";
import { analyzeAudio } from "../src/lib/audio/analysis";
import { lineHash, walkthroughPaths } from "../src/lib/walkthrough/project";
import { LaneLock, startedAt } from "../src/lib/walkthrough/series/lanes";
import type { Envelope, RunCommand } from "../src/lib/walkthrough/series/machine";
import {
  captureStuck,
  pauseFile,
  quoteTakes,
  renderTimedOut,
  runSeries,
  SeriesHalt,
  type SeriesOptions,
} from "../src/lib/walkthrough/series/run";
import { seriesItems, stepStatus } from "../src/lib/walkthrough/series/steps";
import { walkthroughSeriesSchema } from "../src/types/walkthrough-series";

const tmp = (t: TestContext) => {
  const dir = mkdtempSync(path.join(tmpdir(), "series-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};
const put = (file: string, value: unknown) => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, typeof value === "string" ? value : JSON.stringify(value));
};
const script = (over: Record<string, unknown> = {}) => ({
  version: 1,
  product: { name: "Demo" },
  source: { adapter: "web", urlTemplate: "http://127.0.0.1:1/" },
  locales: ["en"],
  formats: ["landscape", "vertical"],
  chapters: [
    {
      id: "intro",
      title: { en: "Intro" },
      url: "http://127.0.0.1:1/",
      beats: [{ id: "one", say: { en: "Open the list" } }],
    },
  ],
  ...over,
});

/** A repository with scripts, and a stand-in for the walkthrough command that writes what the real one would. */
const studio = (t: TestContext, projects: string[], over: Record<string, unknown> = {}) => {
  const root = tmp(t);
  const dir = path.join(root, ".cache", "series");
  for (const project of projects) put(walkthroughPaths(root, project).script, script(over));
  const calls: string[] = [];
  const answers = new Map<string, Envelope[]>();
  let active = { record: 0, film: 0 };
  let together = 0;
  const run: RunCommand = async (args) => {
    const flag = (name: string) => args[args.indexOf(`--${name}`) + 1]!;
    const [action, project] = [flag("action"), flag("project")];
    const format = args.includes("--format") ? flag("format") : undefined;
    const name = [action, project, format].filter(Boolean).join(" ") + (args.includes("--execute") ? " paid" : "");
    calls.push(name);
    const lane = ["render", "package"].includes(action) ? "film" : "record";
    active[lane] += 1;
    assert.equal(active[lane], 1, "one job at a time in a lane");
    if (active.record && active.film) together += 1;
    await new Promise((done) => setTimeout(done, 5));
    active[lane] -= 1;
    const answer = answers.get(name)?.shift();
    if (answer) return { ...answer, log: "log" };
    const paths = walkthroughPaths(root, project);
    const text = JSON.parse(readFileSync(paths.script, "utf8")).chapters[0].beats[0].say.en as string;
    const outputs: string[] = [];
    if (action === "voice") {
      put(paths.take("en", "one"), `audio of ${text}`);
      put(paths.takeWords("en", "one"), { words: [{ text, start: 0, end: 1 }] });
      put(paths.takesIndex("en"), { one: { textHash: lineHash(text, "v"), voice: "v", durationSec: 1 } });
    }
    if (action === "time") put(paths.timeline("intro", "en"), { scriptHash: calls.length, beats: [text] });
    if (action === "capture") put(path.join(paths.captureDir("intro", "en"), "capture.json"), { n: calls.length });
    if (action === "render") put(path.join(root, "out", project, `walkthrough-intro-en-${format}.mp4`), name);
    if (action === "package") {
      outputs.push(path.join(root, "out", "demo", `${project}-${format}.mp4`));
      put(outputs[0]!, name);
    }
    return { ok: true, outputs, metadata: {}, log: "log" };
  };
  const series = walkthroughSeriesSchema.parse({
    version: 1,
    id: "s",
    items: projects.map((project) => ({ project })),
  });
  const go = (options: Partial<SeriesOptions> = {}) => {
    calls.length = 0;
    active = { record: 0, film: 0 };
    return runSeries({
      root,
      dir,
      series,
      items: seriesItems(root, series),
      run,
      machine: { freeGb: () => 100, freeMemory: () => null, stopped: () => false, lastSleep: () => null },
      say: () => undefined,
      pollMs: 5,
      retryPauseMs: 1,
      ...options,
    });
  };
  return { root, dir, run, calls, answers, series, go, together: () => together };
};
const states = (results: Awaited<ReturnType<typeof runSeries>>) =>
  Object.fromEntries(results.map((r) => [`${r.item.split("/")[0]} ${r.step}`, r.state]));

test("a series makes every step once, keeps what is current and records beside the encoder", async (t) => {
  const s = studio(t, ["a", "b"]);
  const first = await s.go();
  assert.ok(first.every((r) => r.state === "done"));
  assert.equal(s.calls.length, 16);
  assert.ok(s.calls.indexOf("capture a") < s.calls.indexOf("capture b"));
  assert.ok(s.together() > 0, "the lanes ran side by side");
  const again = await s.go();
  assert.ok(again.every((r) => r.state === "kept"));
  assert.deepEqual(s.calls, []);
});

test("a step's warnings are told, also when it lists them by chapter", async (t) => {
  const s = studio(t, ["a"]);
  const chapters = [{ chapter: "intro", warnings: ["a sound stands alone"] }, { chapter: "b" }];
  s.answers.set("time a", [{ ok: true, outputs: [], metadata: { warnings: ["slow"], chapters } }]);
  const results = await s.go({ steps: ["verify", "voice", "time"] });
  assert.deepEqual(results.find((r) => r.step === "time")?.warnings, ["slow", "a sound stands alone"]);
});

test("a new title packages again; a new line records again, only when the user allows it, and keeps the old files", async (t) => {
  const s = studio(t, ["a"]);
  await s.go();
  const publish = { topic: "demo", title: { en: "A new title" }, description: { en: "d" } };
  put(walkthroughPaths(s.root, "a").script, script({ publish }));
  const [item] = seriesItems(s.root, s.series);
  assert.equal(stepStatus(s.root, item!, "capture", s.series), "done");
  assert.equal(stepStatus(s.root, item!, "render:landscape", s.series), "done");
  assert.equal(stepStatus(s.root, item!, "package:landscape", s.series), "stale");

  const chapters = [
    {
      id: "intro",
      title: { en: "Intro" },
      url: "http://127.0.0.1:1/",
      beats: [{ id: "one", say: { en: "Open the menu" } }],
    },
  ];
  put(walkthroughPaths(s.root, "a").script, script({ chapters }));
  const held = states(await s.go());
  assert.equal(held["a time"], "done");
  assert.equal(held["a capture"], "waiting");
  assert.equal(held["a render:landscape"], "skipped");
  assert.ok(!s.calls.includes("capture a"));

  const film = path.join("out", "a", "walkthrough-intro-en-landscape.mp4");
  assert.ok((await s.go({ replace: true })).every((r) => ["done", "kept"].includes(r.state)));
  const boxes = readdirSync(path.join(s.root, "out", "a", "replaced"));
  assert.ok(boxes.some((box) => existsSync(path.join(s.root, "out", "a", "replaced", box, film))));
});

test("one failure holds back only what is made from it", async (t) => {
  const s = studio(t, ["a", "b"]);
  s.answers.set("verify a", [{ ok: false, error: "VALIDATION", message: "no target" }]);
  s.answers.set("render b vertical", [{ ok: false, error: "STAGE_INCOMPLETE", message: "approve the framing" }]);
  const got = states(await s.go());
  assert.equal(got["a verify"], "failed");
  assert.equal(got["a capture"], "skipped");
  assert.equal(got["b package:landscape"], "done");
  assert.equal(got["b render:vertical"], "waiting");
  assert.equal(got["b package:vertical"], "skipped");
});

test("a recording is tried again within bounds; sleep does not count; a final code is not retried", async (t) => {
  const s = studio(t, ["a"], { formats: ["landscape"] });
  const broke: Envelope = { ok: false, error: "TIMEOUT", message: "hung" };
  s.answers.set("capture a", [broke, broke]);
  assert.equal(states(await s.go())["a capture"], "done");
  assert.equal(s.calls.filter((c) => c === "capture a").length, 3);

  const failing = studio(t, ["a"]);
  failing.answers.set("capture a", Array<Envelope>(9).fill(broke));
  assert.equal(states(await failing.go())["a capture"], "failed");
  assert.equal(failing.calls.filter((c) => c === "capture a").length, 4);

  const asleep = studio(t, ["a"]);
  asleep.answers.set("capture a", Array<Envelope>(6).fill(broke));
  let naps = 0;
  const machine = {
    freeGb: () => 100,
    freeMemory: () => null,
    stopped: () => false,
    lastSleep: () => String(naps++ < 12 ? naps : 0),
  };
  assert.equal(states(await asleep.go({ machine }))["a capture"], "done");

  const final = studio(t, ["a"]);
  final.answers.set("capture a", [{ ok: false, error: "FFMPEG_MISSING", message: "install it" }]);
  assert.equal(states(await final.go())["a capture"], "failed");
  assert.equal(final.calls.filter((c) => c === "capture a").length, 1);
});

test("a render whose browser opens too late is tried again within bounds; any other fault is told at once", async (t) => {
  const late: Envelope = {
    ok: false,
    error: "INTERNAL",
    message: "Timed out after 30000ms while setting up the headless browser.",
  };
  const s = studio(t, ["a"], { formats: ["landscape"] });
  s.answers.set("render a landscape", [late, late]);
  assert.equal(states(await s.go())["a render:landscape"], "done");
  assert.equal(s.calls.filter((c) => c.startsWith("render")).length, 3);

  const never = studio(t, ["a"], { formats: ["landscape"] });
  never.answers.set("render a landscape", Array<Envelope>(9).fill(late));
  assert.equal(states(await never.go())["a render:landscape"], "failed");
  assert.equal(never.calls.filter((c) => c.startsWith("render")).length, 3);

  const broken = studio(t, ["a"], { formats: ["landscape"] });
  broken.answers.set("render a landscape", [{ ok: false, error: "INTERNAL", message: "x is not a function" }]);
  assert.equal(states(await broken.go())["a render:landscape"], "failed");
  assert.equal(broken.calls.filter((c) => c.startsWith("render")).length, 1);

  const fonts = 'A delayRender() "Inter" was called but not cleared after 28000ms.';
  assert.equal(renderTimedOut({ ok: false, message: fonts }), true);
  assert.equal(renderTimedOut({ ok: false, message: "waiting for page failed: timeout 30000ms exceeded" }), true);
});

test("a queue the user ends tries nothing again and starts nothing else", async (t) => {
  const s = studio(t, ["a", "b"]);
  let stopped = false;
  s.answers.set("capture a", [{ ok: false, error: "STOPPED", message: "ended with SIGTERM" }]);
  const machine = { freeGb: () => 100, freeMemory: () => null, lastSleep: () => null, stopped: () => stopped };
  const say = () => undefined;
  const run: RunCommand = async (args, label, options) => {
    const reply = await s.run(args, label, options);
    if (args.includes("capture")) stopped = true;
    return reply;
  };
  await assert.rejects(s.go({ machine, run, say }), (e) => e instanceof SeriesHalt && e.code === "PAUSED");
  assert.equal(s.calls.filter((c) => c.startsWith("capture")).length, 1);
  assert.equal(s.calls.at(-1), "capture a");
});

test("a changed topic style makes films stale and leaves recordings alone", async (t) => {
  const s = studio(t, ["a"], { style: { use: "house" } });
  const file = path.join(s.root, "public", "shared", "walkthrough-styles", "house.json");
  const [item] = seriesItems(s.root, s.series);
  const style = (outroSec: number) =>
    put(file, { name: "house", style: { vertical: { layout: "short", brand: { name: "Demo" }, outroSec } } });
  style(3);
  await s.go();
  assert.equal(stepStatus(s.root, item!, "render:vertical", s.series), "done");
  style(4);
  assert.equal(stepStatus(s.root, item!, "render:vertical", s.series), "stale");
  assert.equal(stepStatus(s.root, item!, "capture", s.series), "done");
});

test("a step cut short is made again without asking", async (t) => {
  const s = studio(t, ["a"], { formats: ["landscape"] });
  await s.go();
  const file = path.join(walkthroughPaths(s.root, "a").chapterDir("intro", "en"), "series.json");
  const state = JSON.parse(readFileSync(file, "utf8"));
  state["render:landscape"].done = false;
  put(file, state);
  assert.equal(states(await s.go())["a render:landscape"], "done");
});

test("paid takes are only quoted until the user gives both bounds, and never past them", async (t) => {
  const paid = (usd: number): Envelope => ({
    ok: true,
    metadata: { lines: [{ take: "intro", state: "planned", quote: { bounded: true, highUsd: usd } }] },
  });
  const s = studio(t, ["a", "b"], { voice: { engine: "elevenlabs", voice: "x" }, formats: ["landscape"] });
  const quote = () => ["a", "b"].forEach((p) => s.answers.set(`voice ${p}`, [paid(0.06)]));
  quote();
  const quoted = await s.go();
  assert.equal(quoted.find((r) => r.step === "voice")!.quotedUsd, 0.06);
  assert.ok(!s.calls.some((c) => c.endsWith("paid")));
  quote();
  assert.equal(states(await s.go({ spend: { perTakeUsd: 0.05, totalUsd: 1 } }))["a voice"], "waiting");
  quote();
  const got = states(await s.go({ spend: { perTakeUsd: 0.1, totalUsd: 0.1 } }));
  assert.equal(got["a voice"], "done");
  assert.equal(got["b voice"], "waiting");
  assert.deepEqual(
    s.calls.filter((c) => c.endsWith("paid")),
    ["voice a paid"],
  );
  assert.throws(() => quoteTakes({ lines: [{ take: "x", state: "planned" }] }), /no upper bound/);
  assert.deepEqual(quoteTakes({ lines: [{ take: "x", state: "published" }] }), { total: 0, top: 0 });
});

test("the queue stops at the pause file and on a full disk", async (t) => {
  const s = studio(t, ["a"]);
  put(pauseFile(s.dir), "");
  await assert.rejects(s.go(), (e) => e instanceof SeriesHalt && e.code === "PAUSED");
  rmSync(pauseFile(s.dir));
  const machine = { freeGb: () => 3, freeMemory: () => null, stopped: () => false, lastSleep: () => null };
  await assert.rejects(s.go({ machine }), /3 GB free/);
  assert.deepEqual(s.calls, []);
});

test("a lane stays taken while the recording outlives its queue, and frees itself after", async (t) => {
  const dir = tmp(t);
  const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "ignore" });
  t.after(() => child.kill());
  await new Promise((done) => child.once("spawn", done));
  const lock = new LaneLock(dir, "record");
  // The queue's own process is gone (no process has this start time); its recording is not.
  const dead = { pid: process.pid, started: "Thu Jan  1 00:00:00 1970" };
  put(lock.file, {
    token: "x",
    label: "a capture",
    holders: [dead, { pid: child.pid, started: startedAt(child.pid!) }],
  });
  assert.equal(lock.holder(), "a capture");
  let entered = false;
  const waits: string[] = [];
  const held = lock.hold("b", async () => void (entered = true), { pollMs: 10, waiting: (why) => waits.push(why) });
  await new Promise((done) => setTimeout(done, 80));
  assert.equal(entered, false);
  assert.deepEqual(waits, ["a capture"]);
  child.kill();
  await held;
  assert.equal(entered, true);
  assert.equal(lock.holder(), null);
});

test("a lane is first come, first served", async (t) => {
  const dir = tmp(t);
  const order: number[] = [];
  const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
  const jobs: Promise<void>[] = [];
  for (const n of [1, 2, 3]) {
    jobs.push(new LaneLock(dir, "film").hold(`job ${n}`, async () => (await pause(20), void order.push(n)), { pollMs: 5 })); // prettier-ignore
    await pause(4);
  }
  await Promise.all(jobs);
  assert.deepEqual(order, [1, 2, 3]);
});

test("a hung recording is one that keeps asking or has gone quiet", () => {
  assert.equal(captureStuck("[progress] frame 9: no picture yet, asking again (3)\n", 0), true);
  assert.equal(captureStuck("asking again (3)\n[progress] frame 30/600\n", 0), false);
  assert.equal(captureStuck("", 16 * 60_000), true);
});

test("a film is brought to its loudness with the picture copied and the render kept", (t) => {
  const film = path.join(tmp(t), "film.mp4");
  // prettier-ignore
  const made = spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc=s=160x90:d=4", "-f", "lavfi", "-i", "sine=f=330:d=4", "-af", "volume=-18dB", "-pix_fmt", "yuv420p", "-c:a", "aac", film]);
  assert.equal(made.status, 0, String(made.stderr));
  const picture = (file: string) =>
    spawnSync("ffmpeg", ["-v", "error", "-i", file, "-map", "0:v", "-c", "copy", "-f", "md5", "-"], {
      encoding: "utf8",
    }).stdout;
  const before = picture(film);
  const level = masterFilmLoudness(film, { lufs: -14, peakDb: -1.5 })!;
  assert.ok(Math.abs(level.after! + 14) < 1, `${level.after}`);
  assert.ok(level.peakDb! <= -1, `${level.peakDb}`);
  assert.equal(picture(film), before);
  assert.ok(analyzeAudio(rawFilm(film)).integratedLufs! < -25);
  assert.throws(() => masterFilmLoudness(film, { lufs: -14, peakDb: -1.5 }), /has been mastered/);
  assert.match(loudnessFilter(-20, { lufs: -14, peakDb: -1.5 }), /^volume=6\.40dB,/);
});
