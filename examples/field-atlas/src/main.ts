import { W, H, clamp, mod, routeFingerprint, type RepoData, type Scene, type State } from "./core";
import { mapScene, crawlerScene } from "./clouds";
import { coupledScene, coronaScene } from "./radial";
import { dispatchScene, vortexScene } from "./flows";

declare global {
  interface Window {
    REPO_DATA: RepoData;
    FIELD_ATLAS: {
      seek(time: number): void;
      snapshot(): {
        scene: string;
        time: number;
        route: string;
        stage: number;
        drawing: boolean;
        frames: number;
        p95DrawMs: number;
      };
    };
  }
}
const data = window.REPO_DATA;
const scenes: Scene[] = [mapScene, coupledScene, coronaScene, dispatchScene, vortexScene, crawlerScene];

function element<T extends HTMLElement>(id: string): T {
  const item = document.getElementById(id);
  if (!item) throw new Error(`Missing atlas control ${id}`);
  return item as T;
}
const display = element("display");
const canvas = element<HTMLCanvasElement>("view");
const ctx = canvas.getContext("2d", { alpha: false });
if (!ctx) throw new Error("Canvas 2D is needed to run the field atlas.");
const context = ctx;
const routeControl = element<HTMLSelectElement>("route");
const stageControl = element<HTMLSelectElement>("stage");
const play = element<HTMLButtonElement>("play");
const seek = element<HTMLInputElement>("seek");
const density = element<HTMLSelectElement>("density");
const speed = element<HTMLSelectElement>("speed");
const clock = element<HTMLOutputElement>("clock");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const params = new URLSearchParams(location.search);
const saved = new URLSearchParams(location.hash.slice(1));
saved.forEach((value, key) => params.set(key, value));
let seed = Number(params.get("seed")) >>> 0;
const initialTime = params.get("t");

let scene = scenes.find((item) => item.id === params.get("scene")) ?? scenes[0];
let route = data.routes.find((item) => item.id === params.get("route")) ?? data.routes[0];
let time =
  initialTime !== null && Number.isFinite(Number(initialTime)) ? clamp(Number(initialTime), 0, scene.duration) : 0;
let playing = !motion.matches && initialTime === null;
let visible = true;
let animation = 0;
let previous: number | null = null;
let lastPaint = -Infinity;
let selected: number | null = null;
let sceneState: State = { index: 0, label: "" };
let cardState = -1;
let cachedTileCount = 0;
let painted = 0;
const drawingSamples: number[] = [];
const fmt = (value: number) => value.toFixed(2).padStart(5, "0");

density.value = matchMedia("(max-width: 650px)").matches ? ".58" : "1";

function node<K extends keyof HTMLElementTagNameMap>(parent: Element, tag: K, text = "", kind = "") {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (kind) item.className = kind;
  parent.append(item);
  return item;
}
function stat(parent: Element, title: string, value: number, detail: string, pattern?: number[]) {
  const tile = node(parent, "section", "", "tile");
  node(tile, "h3", title);
  node(tile, "b", value.toLocaleString("en-GB"));
  node(tile, "p", detail);
  if (pattern) {
    const bars = node(tile, "div", "", "bars");
    bars.setAttribute("aria-hidden", "true");
    const max = Math.max(1, ...pattern);
    pattern.forEach((n) => node(bars, "i").style.setProperty("--bar", `${mixBar(n, max)}%`));
  }
}
const mixBar = (n: number, max: number) => 8 + (92 * n) / max;

function rails() {
  const shown = scene.mode === "mint";
  element("rails").hidden = !shown;
  if (!shown) return;
  const owners = [...new Set(route.stages.map((stage) => stage.agent))].slice(0, 7);
  const routeSize = routeFingerprint(route);
  const ownerRail = element("rail-left");
  const registryRail = element("rail-right");
  const sourceRail = element("rail-source");
  for (const el of [ownerRail, registryRail, sourceRail]) el.replaceChildren();
  node(ownerRail, "strong", "STAGE OWNERS");
  owners.forEach((owner) => node(ownerRail, "p", owner));
  node(registryRail, "strong", "ROUTE INVENTORY");
  node(registryRail, "p", `stages     ${route.stages.length}`);
  node(registryRail, "p", `tool refs  ${routeSize.references}`);
  node(registryRail, "p", `review     ${routeSize.gates}`);
  node(sourceRail, "strong", "COMMAND GROUPS");
  data.commandGroups.slice(0, 6).forEach((group) => node(sourceRail, "p", `${group.id} / ${group.count}`));
}

function crawlerInstruments(index: number, tiles: HTMLElement) {
  const stage = route.stages[index];
  const log = node(tiles, "section", "", "tile crawl-log");
  node(log, "h3", "Recent stages");
  route.stages.slice(Math.max(0, index - 3), index + 1).forEach((record) => {
    node(log, "p", (record === stage ? "▸ " : "· ") + record.label);
  });
  const inventory = node(tiles, "section", "", "tile");
  node(inventory, "h3", "Stage inventory");
  for (const [name, count] of [
    ["tools", stage.tools.length],
    ["inputs", stage.dependencies.length],
    ["outputs", stage.outputCount],
  ] as const) {
    const row = node(inventory, "div", "", "crawl-level");
    node(row, "span", name);
    const meter = node(row, "meter");
    meter.max = Math.max(1, ...route.stages.map((s) => Math.max(s.tools.length, s.dependencies.length, s.outputCount)));
    meter.value = count;
    meter.setAttribute("aria-label", name);
    node(row, "span", String(count));
  }
  const owners = node(tiles, "section", "", "tile");
  node(owners, "h3", "Owner across route");
  node(owners, "p", stage.agent);
  const occupancy = node(owners, "div", "", "crawl-cells");
  route.stages.forEach((record) => {
    const cell = node(occupancy, "i");
    cell.dataset.on = String(record.agent === stage.agent);
    cell.title = record.label + " · " + record.agent;
  });
  const timeline = node(tiles, "section", "", "tile");
  node(timeline, "h3", "Tools per stage");
  const plot = node(timeline, "canvas", "", "crawl-trace");
  plot.width = 240;
  plot.height = 68;
  plot.setAttribute("aria-label", "Declared tools at the selected stage: " + stage.tools.length);
  const pen = plot.getContext("2d");
  if (pen) {
    const max = Math.max(1, ...route.stages.map((s) => s.tools.length));
    pen.beginPath();
    route.stages.forEach((s, i) => {
      const x = 4 + (i * 232) / Math.max(1, route.stages.length - 1);
      const y = 58 - (s.tools.length * 49) / max;
      if (i === 0) pen.moveTo(x, y);
      else pen.lineTo(x, y);
      if (i === index) {
        pen.fillStyle = "#effff8";
        pen.fillRect(x - 3, y - 3, 7, 7);
      }
    });
    pen.strokeStyle = "#9dbda9";
    pen.lineWidth = 2.8;
    pen.stroke();
  }
  const position = node(tiles, "section", "", "tile");
  node(position, "h3", "Route position");
  const dial = node(position, "div", "", "crawl-dial");
  dial.style.setProperty("--progress", ((index + 1) / route.stages.length) * 360 + "deg");
  node(dial, "strong", String(index + 1));
  node(position, "p", stage.label);
  const evidence = node(tiles, "section", "", "tile crawl-log");
  node(evidence, "h3", "Declared links");
  const items = [...stage.dependencies.map((name) => "← " + name), ...stage.tools.map((name) => "→ " + name)];
  for (const item of items.length ? items.slice(0, 4) : [stage.agent + " / " + stage.gate]) node(evidence, "p", item);
}

function drawTiles(index: number) {
  const info = routeFingerprint(route);
  const current = route.stages[index];
  const tiles = element("tiles");
  tiles.replaceChildren();
  tiles.dataset.count = String(scene.panels);
  if (scene.id === "protocol-crawler") {
    crawlerInstruments(index, tiles);
    return;
  }
  const stageCounts = route.stages.map((stage) => stage.tools.length);
  stat(tiles, "01 · Route position", index + 1, `${current.label} / ${route.stages.length}`, stageCounts);
  stat(
    tiles,
    "02 · Tools declared",
    info.references,
    `${info.assigned} unique command aliases`,
    stageCounts.slice().sort((a, b) => b - a),
  );
  stat(
    tiles,
    "03 · Stage owners",
    info.owners,
    current.agent,
    data.toolUsage.slice(0, 15).map((tool) => tool.count),
  );
  stat(
    tiles,
    "04 · Artefact outputs",
    info.artefacts,
    `${info.dependencies} resolved dependencies`,
    route.stages.map((stage) => stage.outputCount),
  );
  stat(
    tiles,
    "05 · Decision gates",
    info.gates,
    `${info.human} human gates · ${current.gate}`,
    route.stages.map((stage) => Number(stage.gate !== "none")),
  );
  stat(
    tiles,
    "06 · Motion library",
    data.summary.blocks,
    `${data.blockGroups.length} motion categories`,
    data.blockGroups.map((group) => group.count),
  );
  if (scene.panels === 8) {
    stat(
      tiles,
      "07 · Command inventory",
      data.summary.commands,
      `${data.commandGroups.length} command groups`,
      data.commandGroups.map((group) => group.count),
    );
    stat(tiles, "08 · Registered playbooks", data.summary.playbooks, `${data.summary.routes} film route types`, [
      data.summary.agents,
      data.summary.playbooks,
      data.summary.routes,
    ]);
  }
}

function updateInspector(index: number) {
  index = clamp(index, 0, route.stages.length - 1);
  if (cardState === index && cachedTileCount === scene.panels) return;
  cardState = index;
  cachedTileCount = scene.panels;
  const stage = route.stages[index];
  element("current-position").textContent =
    `${String(index + 1).padStart(2, "0")} / ${route.stages.length}  ·  ${stage.gate.toUpperCase()} GATE`;
  element("current-label").textContent = stage.label;
  element("current-owner").textContent = `${stage.agent} · ${stage.outputCount} declared outputs`;
  element("current-purpose").textContent = stage.purpose;
  const list = element("current-tools");
  list.replaceChildren();
  stage.tools.forEach((tool) => node(list, "li", tool));
  if (!stage.tools.length) node(list, "li", "No alias in this stage definition");
  element("ticker").textContent = `> ${stage.id} / ${stage.agent} / ${stage.tools.length} TOOL REFS`;
  if (scene.mode === "mint") {
    const rail = element("rail-record");
    rail.replaceChildren();
    node(rail, "strong", "ACTIVE STAGE");
    node(rail, "p", stage.id);
    node(rail, "p", stage.agent);
    stage.tools.slice(0, 4).forEach((tool) => node(rail, "p", tool));
  }
  drawTiles(index);
}

function draw() {
  const before = performance.now();
  context.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  context.globalAlpha = 1;
  context.globalCompositeOperation = "source-over";
  sceneState = scene.render(context, {
    time,
    duration: scene.duration,
    seed,
    route,
    selected,
    density: Number(density.value),
  });
  display.dataset.immersive = String(Boolean(sceneState.immersive));
  clock.value = `${fmt(time)} / ${fmt(scene.duration)}`;
  seek.value = String(time);
  updateInspector(sceneState.index);
  painted++;
  drawingSamples.push(performance.now() - before);
  if (drawingSamples.length > 150) drawingSamples.shift();
}

function resize() {
  const bounds = canvas.getBoundingClientRect();
  const ratio = Math.min(devicePixelRatio, Number(density.value) < 0.8 ? 1.35 : 1.6);
  const width = Math.max(1, Math.round(bounds.width * ratio));
  const height = Math.max(1, Math.round(bounds.height * ratio));
  if (canvas.width === width && canvas.height === height) return;
  canvas.width = width;
  canvas.height = height;
  draw();
}

function start(t: number) {
  animation = 0;
  if (!playing || !visible || document.hidden) return;
  if (previous !== null) time = mod(time + ((t - previous) / 1000) * Number(speed.value), scene.duration);
  previous = t;
  const interval = Number(density.value) < 0.8 ? 1000 / 30 : 1000 / 60;
  if (t - lastPaint >= interval - 1.2) {
    lastPaint = t;
    draw();
  }
  animation = requestAnimationFrame(start);
}

function sync() {
  cancelAnimationFrame(animation);
  animation = 0;
  previous = null;
  lastPaint = -Infinity;
  play.textContent = playing ? "Pause" : "Play";
  if (playing && visible && !document.hidden) animation = requestAnimationFrame(start);
}

function seekTo(value: number) {
  time = clamp(value, 0, scene.duration);
  selected = null;
  stageControl.value = "";
  draw();
}

function configureRoute() {
  stageControl.replaceChildren();
  stageControl.add(new Option("Follow animation", ""));
  route.stages.forEach((stage, index) => stageControl.add(new Option(`${index + 1}. ${stage.label}`, String(index))));
  selected = null;
  cardState = -1;
  element("screen-route").textContent = route.label.toUpperCase();
  rails();
}

function configureScene() {
  display.dataset.mode = scene.mode;
  display.dataset.immersive = "false";
  element("scene-title").textContent = scene.title;
  element("scene-subtitle").textContent = scene.subtitle;
  element("scene-note").textContent = scene.description;
  element("screen-duration").textContent = `${scene.duration.toFixed(2)} SECONDS`;
  seek.max = String(scene.duration);
  const markers = element("markers");
  markers.replaceChildren();
  scene.marks.forEach((mark) => {
    const button = node(markers, "button", mark);
    button.type = "button";
    button.setAttribute("aria-label", `Seek to ${mark} seconds`);
    button.addEventListener("click", () => {
      playing = false;
      seekTo(Number(mark));
      sync();
    });
  });
  [...element("scenes").querySelectorAll("button")].forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.scene === scene.id));
  });
  configureRoute();
  painted = 0;
  drawingSamples.length = 0;
  draw();
}

for (const study of scenes) {
  const button = node(element("scenes"), "button", study.title);
  button.type = "button";
  button.dataset.scene = study.id;
  button.addEventListener("click", () => {
    scene = study;
    time = 0;
    configureScene();
    sync();
  });
}
data.routes.forEach((item) => routeControl.add(new Option(item.label, item.id)));
routeControl.value = route.id;
routeControl.addEventListener("change", () => {
  route = data.routes.find((item) => item.id === routeControl.value) ?? data.routes[0];
  configureRoute();
  draw();
});
stageControl.addEventListener("change", () => {
  selected = stageControl.value === "" ? null : Number(stageControl.value);
  if (selected !== null) playing = false;
  draw();
  sync();
});
canvas.addEventListener("click", (event) => {
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) * W) / rect.width;
  const y = ((event.clientY - rect.top) * H) / rect.height;
  let closest = Infinity;
  let target: number | null = null;
  for (const hit of sceneState.hits ?? []) {
    const d = Math.hypot(hit.x - x, hit.y - y);
    if (d < hit.r && d < closest) {
      closest = d;
      target = hit.index;
    }
  }
  if (target === null) return;
  selected = target;
  stageControl.value = String(target);
  playing = false;
  draw();
  sync();
});
seek.addEventListener("input", () => {
  playing = false;
  seekTo(Number(seek.value));
  sync();
});
element("remix").addEventListener("click", () => {
  seed = (seed + 1 + (crypto.getRandomValues(new Uint32Array(1))[0] % 0x7fffffff)) >>> 0;
  const variation = new URLSearchParams({
    scene: scene.id,
    route: route.id,
    seed: String(seed),
    t: String(time),
    detail: density.value,
  });
  if (selected !== null) variation.set("stage", String(selected));
  history.replaceState(null, "", "#" + variation.toString());
  draw();
});
play.addEventListener("click", () => {
  playing = !playing;
  if (playing) {
    selected = null;
    stageControl.value = "";
  }
  sync();
});
density.addEventListener("change", () => {
  resize();
  draw();
});
motion.addEventListener("change", (event) => {
  if (event.matches) {
    playing = false;
    sync();
  }
});
document.addEventListener("visibilitychange", sync);
new ResizeObserver(resize).observe(canvas);
new IntersectionObserver(
  (entries) => {
    visible = entries[0].isIntersecting;
    sync();
  },
  { threshold: 0.06 },
).observe(display);
element("snapshot").textContent = `Snapshot ${data.snapshot.commit}`;

window.FIELD_ATLAS = {
  seek: seekTo,
  snapshot: () => {
    const timings = drawingSamples.slice().sort((a, b) => a - b);
    return {
      scene: scene.id,
      time,
      route: route.id,
      stage: sceneState.index,
      drawing: playing && visible && !document.hidden,
      frames: painted,
      p95DrawMs: timings[Math.max(0, Math.ceil(timings.length * 0.95) - 1)] ?? 0,
    };
  },
};
configureScene();
const savedStage = params.get("stage");
if (savedStage !== null && route.stages[Number(savedStage)]) {
  selected = Number(savedStage);
  stageControl.value = String(selected);
  playing = false;
}
if (params.get("detail") === ".58" || params.get("detail") === "1") density.value = params.get("detail")!;
resize();
sync();
document.documentElement.dataset.ready = "true";
