const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { mkdirSync, writeFileSync } = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("@playwright/test");

const phases = [
  ["context-map", 9.8, 15.3, 8],
  ["coupled-cores", 8, 14.1, 6],
  ["gate-corona", 6.8, 20.3, 6],
  ["dispatch-circuit", 6.5, 12.6, 6],
  ["routing-vortex", 7, 14.6, 6],
  ["protocol-crawler", 11.5, 17.7, 6],
];
const output = path.resolve(__dirname, "../../out/data-viz-lab/field-atlas");
const url = pathToFileURL(path.join(output, "index.html")).href;
const previews = path.join(output, "previews");
const hash = (value) => createHash("sha256").update(value).digest("hex");

async function run() {
  mkdirSync(previews, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const results = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1380, height: 1040 } });
    const faults = [];
    const remote = [];
    page.on("pageerror", (error) => faults.push(error.message));
    page.on("request", (request) => {
      if (/^https?:/.test(request.url())) remote.push(request.url());
    });
    const snapshot = () => page.evaluate(() => window.FIELD_ATLAS.snapshot());
    const can = page.locator("#view");
    const digest = () => can.evaluate((canvas) => canvas.toDataURL()).then(hash);
    async function seek(time) {
      await page.evaluate((position) => window.FIELD_ATLAS.seek(position), time);
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    }
    for (const [id, a, b, tiles] of phases) {
      await page.goto(`${url}?scene=${id}&t=${a}`);
      await page.waitForSelector("html[data-ready=true]");
      await seek(a);
      assert.equal((await snapshot()).scene, id);
      assert.equal((await snapshot()).drawing, false);
      assert.equal(await page.locator(".tile").count(), tiles);
      assert.equal(await page.locator("#rails").isVisible(), id === "routing-vortex");
      const first = await digest();
      await seek(a + 1 / 30);
      assert.notEqual(await digest(), first, id + " must move inside a stage");
      if (id === "protocol-crawler") {
        const expected = await page.evaluate(() => {
          const state = window.FIELD_ATLAS.snapshot();
          const route = window.REPO_DATA.routes.find((record) => record.id === state.route);
          const stage = route.stages[state.stage];
          return [stage.tools.length, stage.dependencies.length, stage.outputCount];
        });
        assert.deepEqual(
          await page.locator(".crawl-level meter").evaluateAll((meters) => meters.map((meter) => meter.value)),
          expected,
        );
      }

      await seek(b);
      const next = await digest();
      assert.notEqual(first, next, id + " must move between checkpoints");
      await seek(a);
      assert.equal(await digest(), first, id + " same time must give the same frame");
      await page.locator("#remix").click();
      const remixed = await digest();
      assert.notEqual(remixed, first, id + " must react to a new seed");
      await page.reload();
      await page.waitForSelector("html[data-ready=true]");
      await seek(a);
      assert.equal(await digest(), remixed, id + " must restore its seeded field from the URL");
      await page.goto(`${url}?scene=${id}&t=${a}`);
      await seek(id === "gate-corona" ? b : a);
      await page.locator("#display").screenshot({ path: path.join(previews, id + ".jpg"), type: "jpeg", quality: 88 });

      const before = await snapshot();
      await page.locator("#play").click();
      await page.waitForTimeout(1100);
      const sample = await snapshot();
      assert.ok(sample.frames - before.frames > 10, id + " must be drawing during playback");
      assert.notEqual(sample.time, before.time);
      await page.locator("#play").click();
      const stopped = await snapshot();
      await page.waitForTimeout(110);
      assert.equal((await snapshot()).time, stopped.time);
      results.push({
        scene: id,
        rendered: sample.frames - before.frames,
        intervalMs: 1100,
        p95DrawMs: Math.round(sample.p95DrawMs * 100) / 100,
      });
    }
    await page.goto(url + "?scene=dispatch-circuit&t=2");
    await page.locator("#route").selectOption("replica");
    assert.equal((await snapshot()).route, "replica");
    await can.scrollIntoViewIfNeeded();
    const fieldBox = await can.boundingBox();
    await page.mouse.click(fieldBox.x + (fieldBox.width * 828) / 1080, fieldBox.y + (fieldBox.height * 105) / 936);
    assert.equal(await page.locator("#stage").inputValue(), "2");
    await page.locator("#stage").selectOption("3");
    assert.equal((await snapshot()).stage, 3);
    const actual = await page.evaluate(
      () => window.REPO_DATA.routes.find((route) => route.id === "replica").stages[3].label,
    );
    assert.equal(await page.locator("#current-label").textContent(), actual);
    await page.locator("#scenes [data-scene=context-map]").click();
    assert.equal((await snapshot()).scene, "context-map");

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(url + "?scene=routing-vortex");
    await page.waitForSelector("html[data-ready=true]");
    assert.equal(await page.locator("#play").textContent(), "Play");
    assert.equal(await page.locator("#density").inputValue(), ".58");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.equal(await page.locator("#scenes button").count(), 6);
    assert.ok(
      await page.locator("#scenes button").evaluateAll((buttons) =>
        buttons.every((button) => {
          const box = button.getBoundingClientRect();
          return box.x >= 0 && box.right <= window.innerWidth && box.bottom < 260;
        }),
      ),
    );
    assert.ok((await can.boundingBox()).y < 300);
    await page.screenshot({ path: path.join(previews, "mobile.jpg"), type: "jpeg", quality: 86, fullPage: true });
    for (const [id, count] of [
      ["production-orbits", 4],
      ["build-ledger", 12],
    ]) {
      await page.goto(url);
      await page.locator('a[href="' + id + '.html"]').click();
      await page.waitForSelector("html[data-ready=true]");
      assert.equal(await page.locator("#play").textContent(), "Play");
      assert.equal(await page.locator("button.card").count(), count);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
      const last = page.locator("button.card").last();
      await last.click();
      assert.equal(await last.getAttribute("aria-pressed"), "true");
      assert.equal(
        await page.locator("#sheet").getAttribute("data-active"),
        id === "build-ledger" ? "human" : "critic",
      );
      await page.setViewportSize({ width: 1280, height: 950 });
      await page.goto(pathToFileURL(path.join(output, id + ".html")).href + "?t=9.5");
      await page.waitForSelector("html[data-ready=true]");
      await page.locator("main").screenshot({ path: path.join(previews, id + ".jpg"), type: "jpeg", quality: 88 });
      if (id === "build-ledger") {
        const pointers = page.locator(".agent-pointer");
        const positions = () => pointers.evaluateAll((nodes) => nodes.map((n) => n.style.transform));
        assert.deepEqual(await pointers.evaluateAll((nodes) => nodes.map((n) => n.dataset.action)), [
          "read",
          "link",
          "run",
          "check",
          "write",
        ]);
        const parked = await positions();
        assert.equal(new Set(parked).size, 5);
        await page.locator("#seek").fill("13.2");
        const moved = await positions();
        assert.ok(moved.every((position, i) => position !== parked[i]));
        await page.locator("#seek").fill("9.5");
        assert.deepEqual(await positions(), parked);
        assert.ok((await page.locator(".agent-work:visible").count()) >= 1);
        assert.equal(await page.locator(".cursor-layer").evaluate((n) => getComputedStyle(n).pointerEvents), "none");
        const tail = await page.locator(".registry .card").last().boundingBox();
        const log = await page.locator(".bottom").boundingBox();
        assert.ok(tail.y + tail.height <= log.y, "The stage registry must clear its event log");
      }
      const surface = page.locator("canvas");
      const before = await surface.evaluate((c) => c.toDataURL()).then(hash);
      await page.locator("#play").click();
      await page.waitForTimeout(280);
      await page.locator("#play").click();
      assert.notEqual(await surface.evaluate((c) => c.toDataURL()).then(hash), before);
      await page.locator("#seek").fill("9.5");
      assert.equal(await surface.evaluate((c) => c.toDataURL()).then(hash), before);
      await page.setViewportSize({ width: 390, height: 844 });
    }
    await page.goto(url);
    await page.getByRole("link", { name: "Showcase" }).click();
    assert.equal(await page.locator(".study-grid article").count(), 8);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await page.getByRole("link", { name: /Build ledger/ }).click();
    await page.waitForSelector("html[data-ready=true]");
    assert.equal(await page.locator("#seek").inputValue(), "10.5");
    await page.goto(pathToFileURL(path.join(output, "../event-replay.html")).href);
    const events = [
      { at: "2026-01-01T00:00:00Z", state: "started", action: "run" },
      { at: "2026-01-01T00:00:02Z", state: "unknown", action: "check" },
    ].map((event, i) => ({ ...event, id: "01KAAAAAAAAAAAAAAAAAAAAAA" + i, actor: "run-1", target: "film:render" }));
    await page.locator("#load").setInputFiles({
      name: "trace.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ version: 1, events })),
    });
    await page.waitForFunction(() => document.querySelector("#events").textContent.includes("started"));
    await page.locator("#seek").fill("2000");
    assert.match(await page.locator("#events").textContent(), /unknown/);
    await page.locator("#seek").fill("0");
    assert.doesNotMatch(await page.locator("#events").textContent(), /unknown/);
    assert.deepEqual(faults, []);
    assert.deepEqual(remote, []);
    writeFileSync(
      path.join(output, "browser-results.json"),
      JSON.stringify({ browser: browser.version(), results }, null, 2) + "\n",
    );
    console.log(JSON.stringify({ passed: true, scenes: phases.length, standalonePages: 2, results }));
  } finally {
    await browser.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
