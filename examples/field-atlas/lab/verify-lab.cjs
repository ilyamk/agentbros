"use strict";

const assert = require("node:assert/strict");
const { readdirSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } = require("node:fs");
const path = require("node:path");
const { fileURLToPath, pathToFileURL } = require("node:url");
const vm = require("node:vm");
const { chromium } = require("@playwright/test");
const studies = require("./studies.cjs");

const lab = __dirname;
const expected = Object.keys(studies);
const selective = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
const identifiers = selective.length ? selective : expected;
const quick = process.argv.includes("--quick");
const profiles = [
  { id: "desktop", width: 1360, height: 880, ratio: 1, cpu: 1 },
  { id: "narrow", width: 390, height: 844, ratio: 2, cpu: 4 },
];

function verifyData() {
  const scope = { window: {} };
  vm.runInNewContext(readFileSync(path.join(lab, "data.js"), "utf8"), scope);
  const { agents, routes, commands, commandGroups, blocks, blockGroups, playbooks, toolUsage, summary } =
    scope.window.REPO_DATA;
  assert.equal(new Set(agents.map((agent) => agent.id)).size, summary.agents);
  assert.equal(new Set(routes.map((route) => route.id)).size, summary.routes);
  assert.equal(new Set(commands.map((command) => command.id)).size, summary.commands);
  assert.equal(new Set(blocks.map((block) => block.id)).size, summary.blocks);
  assert.equal(new Set(playbooks.map((playbook) => playbook.id)).size, summary.playbooks);
  assert.equal(
    commandGroups.reduce((sum, row) => sum + row.count, 0),
    commands.length,
  );
  assert.equal(
    blockGroups.reduce((sum, row) => sum + row.count, 0),
    blocks.length,
  );
  assert.equal(
    routes.reduce((sum, route) => sum + route.stages.length, 0),
    summary.stages,
  );
  assert.equal(
    toolUsage.reduce((sum, tool) => sum + tool.count, 0),
    routes.flatMap((route) => route.stages.flatMap((stage) => stage.tools)).length,
  );
}

function variant(id) {
  const folder = path.join(lab, "variants", id);
  assert.ok(studies[id], `Unknown experiment: ${id}`);
  assert.ok(existsSync(path.join(folder, "index.html")), `Missing browser entry for ${id}`);
  const meta = JSON.parse(readFileSync(path.join(folder, "meta.json"), "utf8"));
  assert.ok(
    meta.title && meta.subtitle && Array.isArray(meta.libraries) && meta.libraries.length,
    `Missing header metadata for ${id}`,
  );
  assert.ok(meta.scenes.length >= 1 && meta.scenes.length <= 2, `Expected one or two scenes for ${id}`);
  assert.ok(
    meta.scenes.every((scene) => scene.title && scene.claim && scene.source),
    `Missing scene data provenance for ${id}`,
  );
  const files = readdirSync(folder);
  const source =
    meta.source ||
    ["scene.js", "sketch.js", "app.js", "main.js", "index.jsx", "index.html"].find((name) => files.includes(name));
  assert.ok(source && existsSync(path.join(folder, source)), `Missing source for ${id}`);
  return { id, folder, meta, source };
}

async function measure(browser, experiment, profile) {
  const { id, folder, meta } = experiment;
  const page = await browser.newPage({
    viewport: { width: profile.width, height: profile.height },
    deviceScaleFactor: profile.ratio,
    hasTouch: profile.id === "narrow",
  });
  const errors = [];
  const requests = [];
  const localCode = new Set();
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.protocol === "http:" || url.protocol === "https:") requests.push(url.href);
    if (url.protocol === "file:" && /\.(?:m?js|wasm)$/.test(url.pathname)) {
      const file = fileURLToPath(url);
      if (file.startsWith(folder + path.sep)) localCode.add(file);
    }
  });
  try {
    const client = await page.context().newCDPSession(page);
    await client.send("Emulation.setCPUThrottlingRate", { rate: profile.cpu });
    await page.goto(pathToFileURL(path.join(folder, "index.html")).href, { waitUntil: "load" });
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll("canvas, svg")].some((node) => {
          const rect = node.getBoundingClientRect();
          return rect.width > 50 && rect.height > 30;
        }),
      undefined,
      { timeout: 10_000 },
    );
    if (meta.readySelector)
      await page.locator(meta.readySelector).first().waitFor({ state: "visible", timeout: 10_000 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(850);
    if (profile.id === "desktop") {
      await page.screenshot({ path: path.join(lab, "previews", id + ".jpg"), type: "jpeg", quality: 84 });
    }
    const metrics = await page.evaluate(
      (duration) =>
        new Promise((resolve) => {
          const intervals = [];
          let start;
          let previous;
          function sample(now) {
            if (start === undefined) start = now;
            if (previous !== undefined) intervals.push(now - previous);
            previous = now;
            if (now - start < duration) return requestAnimationFrame(sample);
            const sorted = [...intervals].sort((a, b) => a - b);
            const p95 = sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)];
            resolve({
              fps: Math.round((intervals.length * 10000) / (now - start)) / 10,
              p95Ms: Math.round(p95 * 10) / 10,
              horizontalOverflow: document.documentElement.scrollWidth - innerWidth,
              svgNodes: document.querySelectorAll("svg *").length,
              canvases: document.querySelectorAll("canvas").length,
            });
          }
          requestAnimationFrame(sample);
        }),
      quick ? 450 : 2500,
    );
    assert.deepEqual(errors, [], `${id}/${profile.id}: uncaught page exceptions`);
    assert.deepEqual(requests, [], `${id}/${profile.id}: remote requests`);
    assert.ok(
      metrics.horizontalOverflow <= 2,
      `${id}/${profile.id}: horizontal overflow ${metrics.horizontalOverflow}px`,
    );
    const loadedKiB = Math.round([...localCode].reduce((sum, file) => sum + statSync(file).size, 0) / 1024);
    return { ...metrics, loadedKiB };
  } finally {
    await page.close();
  }
}

async function verifyGallery(browser, count) {
  const page = await browser.newPage({ viewport: { width: 1360, height: 880 } });
  try {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(pathToFileURL(path.join(lab, "index.html")).href);
    assert.equal(await page.locator(".cards article").count(), count);
    assert.equal(await page.locator("tbody tr").count(), count);
    await page.getByRole("button", { name: "Graphs" }).click();
    assert.ok((await page.locator(".cards article:visible").count()) < count);
    await page.getByRole("button", { name: "All", exact: true }).click();
    assert.equal(await page.locator(".cards article:visible").count(), count);
    const imageLinks = await page
      .locator(".visual img")
      .evaluateAll((imgs) => imgs.map((img) => img.getAttribute("src")));
    assert.ok(imageLinks.every((link) => existsSync(path.join(lab, link))));
    await page.screenshot({ path: path.join(lab, "previews", "gallery.jpg"), type: "jpeg", quality: 87 });
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await page.getByRole("link", { name: /Field Atlas/ }).click();
    await page.waitForSelector(".study-grid");
    assert.equal(await page.locator(".study-grid article").count(), 8);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

async function main() {
  verifyData();
  mkdirSync(path.join(lab, "previews"), { recursive: true });
  const experiments = identifiers.map(variant);
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const results = [];
    for (const experiment of experiments) {
      const record = { id: experiment.id };
      for (const profile of profiles) record[profile.id] = await measure(browser, experiment, profile);
      results.push(record);
      console.log(JSON.stringify(record));
    }
    if (selective.length) return;
    const resultFile = {
      browser: await browser.version(),
      methodology: {
        sampleMs: quick ? 450 : 2500,
        profiles,
        scope: "First scene, default playback. Measured requestAnimationFrame cadence on one machine.",
      },
      experiments: results,
    };
    writeFileSync(path.join(lab, "results.json"), JSON.stringify(resultFile, null, 2) + "\n");
    const catalogue = experiments.map(({ id, meta, source }, index) => ({
      ...meta,
      ...results[index],
      libraries: meta.libraries.map((library) =>
        typeof library === "string" ? library : [library.name, library.version].filter(Boolean).join(" "),
      ),
      tradeoffs: Array.isArray(meta.tradeoffs) ? meta.tradeoffs[0] : meta.tradeoffs,
      categories: studies[id],
      preview: `previews/${id}.jpg`,
      url: `variants/${id}/index.html`,
      source: `variants/${id}/${source}`,
      metadata: `variants/${id}/meta.json`,
    }));
    writeFileSync(path.join(lab, "catalogue.js"), `window.LAB_CATALOGUE = ${JSON.stringify(catalogue, null, 2)};\n`);
    await verifyGallery(browser, experiments.length);
    console.log(`Verified ${experiments.length} experiments and the gallery.`);
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
