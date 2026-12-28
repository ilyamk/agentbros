import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { retryTimeouts, type CaptureManifest } from "../src/lib/capture-app";
import { captureScriptSchema, planFrames } from "../src/lib/capture-app/steps";

const runBrowser = process.env.RUN_CAPTURE_APP === "1";
const fixtureDir = path.resolve("tests/fixtures/capture-app");

test("capture steps need exactly one of at or time, and known actions", () => {
  assert.equal(captureScriptSchema.safeParse({ steps: [{ action: "click", selector: "#go" }] }).success, false);
  assert.equal(
    captureScriptSchema.safeParse({ steps: [{ at: 1, time: 1, action: "click", selector: "#go" }] }).success,
    false,
  );
  assert.equal(captureScriptSchema.safeParse({ steps: [{ at: 1, action: "drag" }] }).success, false);
  assert.equal(
    captureScriptSchema.safeParse(JSON.parse(readFileSync(path.join(fixtureDir, "steps.json"), "utf8"))).success,
    true,
  );
});

test("plan expands typing per character and scrolling to eased deltas that sum to dy", () => {
  const { steps } = captureScriptSchema.parse({
    steps: [
      { at: 2, action: "type", selector: "#q", text: "abc", framesPerChar: 3 },
      { time: 1, action: "scroll", dy: 500, durationFrames: 10 },
      { at: 99, action: "click", selector: "#late" },
    ],
  });
  const plan = planFrames(steps, 30, 60);
  assert.deepEqual(plan.get(2), [
    { kind: "focus", target: { css: "#q" } },
    { kind: "char", text: "a" },
  ]);
  assert.deepEqual(plan.get(5), [{ kind: "char", text: "b" }]);
  assert.deepEqual(plan.get(8), [{ kind: "char", text: "c" }]);
  const scrolls = [...plan.entries()].filter(([frame]) => frame >= 30).flatMap(([, actions]) => actions);
  assert.equal(
    scrolls.reduce((sum, a) => sum + (a.kind === "scroll" ? a.dy : 0), 0),
    500,
  );
  assert.ok(!plan.has(99), "steps past the end are dropped");
});

test("click and hover take a selector or a target, never both, and a point inside the box", () => {
  const parse = (step: object) => captureScriptSchema.safeParse({ steps: [{ at: 0, ...step }] });
  assert.equal(parse({ action: "click" }).success, false, "no locator");
  assert.equal(parse({ action: "click", selector: "#a", target: { css: "#a" } }).success, false, "both");
  assert.equal(parse({ action: "click", target: { role: "button", name: "Run" }, point: [0.2, 0.5] }).success, true);
  assert.equal(
    parse({ action: "hover", target: { tour: "nav" }, point: [1.2, 0.5] }).success,
    false,
    "point is a fraction",
  );
  assert.equal(parse({ action: "click", target: { tour: "nav", css: "#a" } }).success, false, "one handle per target");
  const { steps } = captureScriptSchema.parse({
    steps: [
      { at: 1, action: "hover", selector: "#a" },
      { at: 2, action: "click", target: { testId: "save" }, point: [0.1, 0.9] },
    ],
  });
  const plan = planFrames(steps, 30, 10);
  assert.deepEqual(plan.get(1), [{ kind: "hover", target: { css: "#a" } }]);
  assert.deepEqual(plan.get(2), [{ kind: "click", target: { testId: "save" }, point: [0.1, 0.9] }]);
});

test("capture:app rejects bad arguments with the JSON contract", () => {
  const result = spawnSync(
    process.execPath,
    ["--import", "tsx", "scripts/capture-app.ts", "--url", "x.html", "--duration", "0", "--output", tmpdir()],
    { encoding: "utf8" },
  );
  const line = JSON.parse(result.stdout.trim().split("\n").at(-1)!) as { ok: boolean; error: string };
  assert.equal(result.status, 1);
  assert.deepEqual([line.ok, line.error], [false, "INVALID_INPUT"]);
});

test(
  "capture:app repeats the same frames and records the scripted input",
  { skip: runBrowser ? false : "set RUN_CAPTURE_APP=1 (needs Remotion's headless Chromium)", timeout: 180_000 },
  () => {
    const capture = () => {
      const output = mkdtempSync(path.join(tmpdir(), "capture-app-test-"));
      const stdout = execFileSync(
        process.execPath,
        [
          "--import",
          "tsx",
          "scripts/capture-app.ts",
          "--url",
          path.join(fixtureDir, "page.html"),
          "--script",
          path.join(fixtureDir, "steps.json"),
          "--duration",
          "1.6",
          "--output",
          output,
          "--width",
          "900",
          "--height",
          "600",
          "--scale",
          "1",
          "--format",
          "png",
        ],
        { encoding: "utf8" },
      );
      assert.equal(JSON.parse(stdout.trim().split("\n").at(-1)!).ok, true);
      const manifest = JSON.parse(readFileSync(path.join(output, "capture.json"), "utf8")) as {
        frames: number;
        frameHashes: string[];
        events: { frame: number; action: string; x?: number; box?: number[]; cursor?: string }[];
        tracks: Record<string, { from: number; box: number[] | null }[]>;
        route: string;
      };
      rmSync(output, { recursive: true, force: true });
      return manifest;
    };
    const first = capture();
    const second = capture();
    assert.equal(first.frames, 48);
    assert.equal(first.route, "injected-clock");
    assert.deepEqual(
      second.frameHashes,
      first.frameHashes,
      "two captures of the same script are identical frame for frame",
    );
    const hashes = first.frameHashes;
    assert.notEqual(hashes[9], hashes[28], "typing changes the picture");
    assert.notEqual(hashes[4], hashes[16], "the clicked transition moves the button");
    assert.equal(new Set(hashes).size, hashes.length, "the page clock advances every frame");
    assert.deepEqual(
      first.events.filter((e) => e.action === "click").map((e) => e.frame),
      [4],
    );
    assert.equal(first.events.filter((e) => e.action === "char").length, "Find sales leaders".length);
    const click = first.events.find((e) => e.action === "click")!;
    assert.ok(click.box && click.x !== undefined, "a click records the element's box");
    assert.ok(
      Math.abs(click.x! - (click.box![0]! + click.box![2]! * 0.25)) < 0.01,
      "the pointer lands on the step's point",
    );
    assert.equal(typeof click.cursor, "string");
    const run = first.tracks["run"]!;
    assert.equal(run[0]!.from, 0);
    assert.ok(run.length > 2, "the tracked button's box follows its transition");
    assert.ok(run.at(-1)!.box![0]! > run[0]!.box![0]! + 100, "and ends where the transition put it");
  },
);

test(
  "capture:app drags a slider, selects text and reads along with the pointer the drawing follows",
  { skip: runBrowser ? false : "set RUN_CAPTURE_APP=1 (needs Remotion's headless Chromium)", timeout: 180_000 },
  () => {
    const output = mkdtempSync(path.join(tmpdir(), "capture-app-drag-"));
    const work = mkdtempSync(path.join(tmpdir(), "capture-app-page-"));
    // The page writes what it received into its own text, so the capture's text runs prove the input arrived.
    writeFileSync(
      path.join(work, "page.html"),
      `<!doctype html><meta charset="utf-8"><body style="margin:0;font:20px/30px Helvetica">
<div id="knob" style="position:absolute;left:100px;top:100px;width:40px;height:40px;background:#36f"></div>
<p id="words" style="position:absolute;left:100px;top:200px;width:320px;margin:0">Select these words across two lines of the page please</p>
<p id="log" style="position:absolute;left:100px;top:400px;margin:0">idle</p>
<script>
const log = document.getElementById("log"), knob = document.getElementById("knob");
let held = false, moves = 0;
knob.onmousedown = (e) => { held = true; e.preventDefault(); };
onmousemove = (e) => { if (held && e.buttons === 1) { moves++; knob.style.left = e.clientX - 20 + "px"; } };
onmouseup = (e) => { if (held) log.textContent = "dropped " + Math.round(e.clientX) + " after " + moves; held = false;
  const s = String(getSelection()).replace(/\\s+/g, " ").trim(); if (s) log.textContent = "selected " + s; };
</script>`,
    );
    writeFileSync(
      path.join(work, "steps.json"),
      JSON.stringify({
        steps: [
          { at: 3, action: "drag", target: { css: "#knob" }, by: [300, 0], durationFrames: 12 },
          { at: 20, action: "select", target: { css: "#words" }, durationFrames: 10 },
          { at: 34, action: "follow", target: { css: "#words" }, durationFrames: 10 },
        ],
        track: { knob: { css: "#knob" }, log: { css: "#log" } },
      }),
    );
    const args = ["--import", "tsx", "scripts/capture-app.ts", "--url", path.join(work, "page.html")];
    args.push("--script", path.join(work, "steps.json"), "--duration", "1.6", "--output", output);
    args.push("--width", "900", "--height", "600", "--scale", "1", "--format", "png");
    execFileSync(process.execPath, args, { encoding: "utf8" });
    const manifest = JSON.parse(readFileSync(path.join(output, "capture.json"), "utf8")) as CaptureManifest;
    rmSync(output, { recursive: true, force: true });
    rmSync(work, { recursive: true, force: true });
    const text = (value: string) =>
      manifest.texts!.some(
        (run) =>
          run.hash ===
          createHash("sha256")
            .update(`Select these words across two lines of the page please\n\n${value}`)
            .digest("hex")
            .slice(0, 16),
      );
    const [drag, select, follow] = manifest.events;
    assert.deepEqual([drag!.action, drag!.x, drag!.to, drag!.until], ["drag", 120, [420, 120], 15]);
    assert.equal(manifest.tracks!.knob!.at(-1)!.box![0], 400, "the page's slider followed the pull to its end");
    assert.ok(manifest.tracks!.knob!.length > 8, "through many positions, not one jump");
    assert.ok(text("dropped 420 after 12"), "every frame of the drag reached the page, then the release");
    assert.ok(text("selected Select these words across two lines of the page please"), "the whole text is selected");
    assert.equal(select!.cursor, "text");
    assert.equal(follow!.lines!.length, 2, "two lines to read");
  },
);

test(
  "a field is found by its own <label> without a select's options, a button by its words before its title",
  { skip: runBrowser ? false : "set RUN_CAPTURE_APP=1 (needs Remotion's headless Chromium)", timeout: 180_000 },
  () => {
    const output = mkdtempSync(path.join(tmpdir(), "capture-app-label-"));
    const work = mkdtempSync(path.join(tmpdir(), "capture-app-page-"));
    writeFileSync(
      path.join(work, "page.html"),
      `<!doctype html><meta charset="utf-8"><body>
<label for="name">Name</label><input id="name">
<label>Step <select><option>Replied</option><option>Meeting</option></select></label>
<label><input type="radio" name="who"><span>Only these agents</span></label>
<button title="A promise once you confirm who spoke">Identify the speaker</button><button title="Close">&nbsp;</button>
<button title="Friends">Friends <b>6</b></button><button title="Remove">×</button>
<label><input type="radio" name="often" value="weekly"> Every week</label>`,
    );
    const field = (role: string, name: string) => ({ role, name });
    writeFileSync(
      path.join(work, "steps.json"),
      JSON.stringify({
        steps: [
          { at: 1, action: "hover", target: field("textbox", "Name") },
          { at: 3, action: "hover", target: field("combobox", "Step") },
          { at: 5, action: "click", target: field("radio", "Only these agents") },
          { at: 6, action: "click", target: field("button", "Identify the speaker") },
          { at: 7, action: "hover", target: field("button", "Close") },
          { at: 8, action: "hover", target: field("button", "Friends") },
          { at: 9, action: "hover", target: field("button", "Remove") },
          { at: 10, action: "hover", target: field("radio", "weekly") },
        ],
      }),
    );
    const args = ["--import", "tsx", "scripts/capture-app.ts", "--url", path.join(work, "page.html")];
    args.push("--script", path.join(work, "steps.json"), "--duration", "0.5", "--output", output);
    args.push("--width", "600", "--height", "300", "--scale", "1", "--format", "png");
    execFileSync(process.execPath, args, { encoding: "utf8" });
    const manifest = JSON.parse(readFileSync(path.join(output, "capture.json"), "utf8")) as CaptureManifest;
    rmSync(output, { recursive: true, force: true });
    rmSync(work, { recursive: true, force: true });
    assert.deepEqual(
      manifest.events.map((event) => event.action),
      ["hover", "hover", "click", "click", "hover", "hover", "hover", "hover"],
    );
  },
);

test("a frame that timed out is asked for again, any other failure stops the capture", async () => {
  let calls = 0;
  const picture = await retryTimeouts(3, async () => {
    if (++calls < 3) throw new Error("timeout: Page.captureScreenshot took longer than 30000 ms");
    return "png";
  });
  assert.deepEqual([picture, calls], ["png", 3]);
  await assert.rejects(
    retryTimeouts(2, () => Promise.reject(new Error("timeout: x"))),
    /timeout/,
  );
  calls = 0;
  await assert.rejects(
    retryTimeouts(3, () => (calls++, Promise.reject(new Error("Target closed")))),
    /Target closed/,
  );
  assert.equal(calls, 1);
});

test(
  "a state step hands its name and data to the page's bridge as data, never as code",
  { skip: runBrowser ? false : "set RUN_CAPTURE_APP=1 (needs Remotion's headless Chromium)", timeout: 180_000 },
  () => {
    const output = mkdtempSync(path.join(tmpdir(), "capture-app-state-"));
    const work = mkdtempSync(path.join(tmpdir(), "capture-app-page-"));
    const data = { who: 'Ann "</script>`${1}`  ' };
    writeFileSync(
      path.join(work, "page.html"),
      `<!doctype html><meta charset="utf-8"><p id="log">idle</p><script>
window.__tour = { state: async (name, data) => {
  document.getElementById("log").textContent = name + " " + encodeURIComponent(data.who);
} };
</script>`,
    );
    writeFileSync(
      path.join(work, "steps.json"),
      JSON.stringify({ steps: [{ at: 2, action: "state", name: "upload-error", data }] }),
    );
    const run = (...extra: string[]) =>
      execFileSync(
        process.execPath,
        ["--import", "tsx", "scripts/capture-app.ts", "--url", path.join(work, "page.html")].concat(
          ["--script", path.join(work, "steps.json"), "--duration", "0.2", "--output", output],
          ["--width", "400", "--height", "200", "--scale", "1", "--format", "png"],
          extra,
        ),
        { encoding: "utf8" },
      );
    assert.equal(JSON.parse(run().trim().split("\n").at(-1)!).ok, true);
    const manifest = readFileSync(path.join(output, "capture.json"), "utf8");
    const { texts } = JSON.parse(manifest) as { texts: { from: number; hash: string }[] };
    assert.deepEqual([texts.length, texts[1]!.from], [2, 2], "the page's text changes on the step's frame");
    assert.equal(
      texts[1]!.hash,
      createHash("sha256")
        .update(`upload-error ${encodeURIComponent(data.who)}`)
        .digest("hex")
        .slice(0, 16),
    );
  },
);

test(
  "a page that opens in stages, each awaiting the one before, has settled by frame 0",
  { skip: runBrowser ? false : "set RUN_CAPTURE_APP=1 (needs Remotion's headless Chromium)", timeout: 180_000 },
  () => {
    const output = mkdtempSync(path.join(tmpdir(), "capture-app-stages-"));
    const page = path.join(mkdtempSync(path.join(tmpdir(), "capture-app-page-")), "page.html");
    writeFileSync(
      page,
      `<!doctype html><meta charset="utf-8"><p id="log">stage 0</p><script>
(async () => {
  for (let stage = 1; stage <= 5; stage++) {
    await new Promise((done) => setTimeout(done, 40));
    document.getElementById("log").textContent = "stage " + stage;
  }
})();
</script>`,
    );
    const steps = path.join(path.dirname(page), "steps.json");
    writeFileSync(steps, JSON.stringify({ steps: [] }));
    execFileSync(
      process.execPath,
      ["--import", "tsx", "scripts/capture-app.ts", "--url", page, "--script", steps].concat(
        ["--duration", "0.2", "--output", output],
        ["--width", "400", "--height", "200", "--scale", "1", "--format", "png"],
      ),
      { encoding: "utf8" },
    );
    const { texts } = JSON.parse(readFileSync(path.join(output, "capture.json"), "utf8")) as {
      texts: { from: number; hash: string }[];
    };
    assert.deepEqual(
      texts.map((t) => t.hash),
      [createHash("sha256").update("stage 5").digest("hex").slice(0, 16)],
    );
  },
);
