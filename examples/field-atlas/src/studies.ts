import { clamp, type RepoData, type Stage } from "./core";
import { orbitField } from "./orbit-field";
import { ledgerCursors } from "./ledger-cursors";
import { ledgerWire } from "./ledger-wire";

const data: RepoData = window.REPO_DATA;
const route = data.routes.find((record) => record.id === "motion-graphics")!;
const orbits = document.body.dataset.study === "production-orbits";
const ids = ["reference", "script-variants", "build", "critic"];
const records = orbits ? ids.map((id) => route.stages.find((s) => s.id === id)!) : route.stages.slice(-12);
const duration = orbits ? 20 : 22;
const starts = orbits ? [1.6, 4.6, 7.5, 10.7] : records.map((_, i) => (i * 18.8) / (records.length - 1));
const sheet = document.getElementById("sheet")!;
const play = document.querySelector<HTMLButtonElement>("#play")!;
const seek = document.querySelector<HTMLInputElement>("#seek")!;
const clock = document.querySelector<HTMLOutputElement>("#clock")!;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const initial = new URLSearchParams(location.search).get("t");
let time = clamp(Number(initial) || 0, 0, duration);
let playing = initial === null && !reduced.matches;
let active = -1;
let beat = "";
let frame = 0;
let previous: number | null = null;
const buttons: HTMLButtonElement[] = [];
const labels: HTMLButtonElement[] = [];

function el<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, text = "", cls = "") {
  const item = document.createElement(tag);
  item.textContent = text;
  if (cls) item.className = cls;
  parent.append(item);
  return item;
}
function panel(parent: HTMLElement, title: string) {
  const box = el(parent, "section", "", "panel");
  el(box, "h3", title);
  return box;
}
function bars(parent: HTMLElement, values: number[]) {
  const plot = el(parent, "div", "", "signal");
  plot.setAttribute("aria-hidden", "true");
  const max = Math.max(1, ...values);
  values.forEach((v) => {
    el(plot, "i").style.height = 2 + (10 * v) / max + "px";
  });
}
function btn(parent: HTMLElement, idx: number, cls: string) {
  const b = el(parent, "button", "", cls);
  b.type = "button";
  b.addEventListener("click", () => jump(starts[idx]));
  return b;
}
function card(parent: HTMLElement, record: Stage, i: number) {
  const b = btn(parent, i, "card");
  el(b, "small", String(i + 1).padStart(2, "0") + " / " + record.gate.toUpperCase());
  el(b, "b", record.label);
  el(b, "em", record.agent);
  if (!orbits) el(b, "em", record.tools.length + " tools · " + record.outputCount + " outputs");
  if (!orbits) {
    const instrument = el(b, "div", "", "instrument");
    if (i % 3 === 0) {
      el(instrument, "em", "Declared dependencies");
      const tags = el(instrument, "div", "", "tokens");
      (record.dependencies.length ? record.dependencies : ["Route entry"])
        .slice(0, 5)
        .forEach((id) => el(tags, "span", id));
    } else if (i % 3 === 1) {
      el(instrument, "em", "Owner across route");
      const occupancy = el(instrument, "div", "", "cells");
      route.stages.forEach((s) => {
        const cell = el(occupancy, "i");
        cell.dataset.on = String(s.agent === record.agent);
      });
    } else {
      el(instrument, "em", record.tools.length ? "Command registry" : "Review gate");
      el(instrument, "div", record.tools.slice(0, 2).join(" · ") || record.gate, "alias");
    }
  }
  bars(
    b,
    route.stages.map((s) => (s.dependencies.includes(record.id) ? s.outputCount + 1 : 0)),
  );
  buttons.push(b);
}
const top = el(sheet, "div", "", "ruler");
el(top, "strong", route.label.toUpperCase());
el(top, "span", orbits ? "Production route / four focal stages" : "Assembly sequence / final twelve stages");
el(top, "span", data.snapshot.commit.slice(0, 8));
const field = el(sheet, "div", "", orbits ? "hero" : "ledger");
const rail = orbits ? null : el(field, "aside", "", "rail");
const surface = orbits ? field : el(field, "div", "", "wire-wrap");
const canvas = el(surface, "canvas", "", orbits ? "" : "wiring");
canvas.setAttribute("aria-label", orbits ? "Four connected particle orbits" : "Packet traffic between route stages");
const ctx = canvas.getContext("2d", { alpha: false })!;
const titleBox = orbits ? el(field, "div", "", "hero-title") : null;
const title = titleBox ? el(titleBox, "h2") : null;
const sub = titleBox ? el(titleBox, "small") : null;
const brief = orbits ? el(field, "div", "", "brief") : null;
const owner = brief ? el(brief, "strong") : null;
const detail = brief ? el(brief, "span") : null;
const cardGrid = el(orbits ? sheet : field, "div", "", orbits ? "matrix" : "registry");
records.forEach((rec, i) => card(cardGrid, rec, i));
if (orbits)
  records.forEach((r, i) => {
    const tag = btn(field, i, "orbit-label");
    tag.textContent = r.label;
    labels.push(tag);
  });
const counters: HTMLElement[] = [];
for (const [label, value] of orbits
  ? [
      ["Route stages", route.stages.length],
      ["Agent definitions", data.agents.length],
      ["Command aliases", data.commands.length],
      ["Motion blocks", data.blocks.length],
    ]
  : [
      ["Stage in sequence", 1],
      ["Outputs traced", 0],
      ["Links traced", 0],
      ["Current owner", ""],
    ]) {
  const box = panel(rail ?? cardGrid, String(label));
  counters.push(el(box, "b", String(value), orbits ? "" : "big"));
}
if (rail) {
  const scope = panel(rail, "Route manifest");
  [
    route.label,
    route.stages.length + " configured stages",
    new Set(records.map((s) => s.agent)).size + " owners in view",
  ].forEach((value) => el(scope, "p", value));
  const gates = panel(rail, "Decision gates");
  for (const kind of [...new Set(records.map((s) => s.gate))]) {
    if (kind !== "none") el(gates, "p", kind + "  × " + records.filter((s) => s.gate === kind).length);
  }
}
const bottom = el(sheet, "div", "", "bottom");
const activity = el(panel(bottom, "Stage trace"), "pre", "", "log");
const command = el(panel(bottom, "Declared commands"), "p");
const score = panel(bottom, orbits ? "Artefacts at this stage" : "Declared outputs remaining");
const total = el(score, "b", "", "big");
const track = el(el(score, "div", "", "progress"), "i");
const maxOutput = records.reduce((sum, s) => sum + s.outputCount, 0);
const cursors = orbits
  ? null
  : ledgerCursors({
      sheet,
      cards: buttons,
      records,
      wire: surface,
      counters,
      log: activity,
      commands: command,
      output: total,
    });
function syncEvidence(index: number) {
  const r = records[index];
  const group = time < starts[0] ? "intro" : orbits && time >= 14 ? "end" : "stage";
  if (index === active && beat === group) return;
  active = index;
  beat = group;
  buttons.forEach((b, i) => {
    b.setAttribute("aria-pressed", String(i === index));
    b.dataset.state = i <= index ? "traced" : "pending";
  });
  labels.forEach((b, i) => b.setAttribute("aria-pressed", String(i === index)));
  if (orbits && title && titleBox && sub && owner && detail) {
    titleBox.classList.toggle("intro", group === "intro");
    title.textContent =
      group === "intro" ? String(route.stages.length) + " stages" : group === "end" ? "One production route" : r.label;
    sub.textContent = group === "stage" ? r.agent + "  /  " + r.gate + " gate" : "Agent Bros. Pictures";
    owner.textContent = r.id.toUpperCase();
    detail.textContent = r.purpose || r.agent;
  }
  const traced = records.slice(0, index + 1);
  const outputs = traced.reduce((n, s) => n + s.outputCount, 0);
  if (!orbits) {
    counters[0].textContent = index + 1 + " / " + records.length;
    counters[1].textContent = String(outputs);
    counters[2].textContent = String(traced.reduce((n, s) => n + s.dependencies.length, 0));
    counters[3].textContent = r.agent;
    counters[3].classList.remove("big");
  }
  activity.textContent = traced
    .slice(-4)
    .map((s) => "› " + s.label + " / " + s.agent)
    .join("\n");
  command.textContent = r.tools.join("  ·  ") || "No command alias declared";
  total.textContent = String(orbits ? r.outputCount : maxOutput - outputs);
  track.style.width =
    100 *
      (orbits ? r.outputCount / Math.max(1, ...records.map((s) => s.outputCount)) : outputs / Math.max(1, maxOutput)) +
    "%";
}
function draw() {
  const index = Math.max(0, starts.filter((t) => t <= time).length - 1);
  const changed = index !== active;
  syncEvidence(index);
  if (changed) cursors?.measure();
  const w = orbits ? 1000 : 125,
    h = orbits ? 650 : 660;
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  if (orbits) {
    const hubs = orbitField(ctx, time, index, innerWidth < 600);
    hubs.forEach((p, i) => {
      const b = labels[i];
      b.style.left = clamp(p.x / 10, 9, 90) + "%";
      b.style.top = clamp((p.y - 18) / 6.5, 22, 86) + "%";
    });
  } else {
    ledgerWire(ctx, time, records, index, innerWidth < 600);
    cursors?.draw(time, duration);
  }
  clock.value = time.toFixed(2) + " / " + duration + " s";
  seek.value = String(time);
  sheet.dataset.active = records[index].id;
}
function tick(stamp: number) {
  if (previous !== null) time = (time + (stamp - previous) / 1000) % duration;
  previous = stamp;
  draw();
  frame = requestAnimationFrame(tick);
}
function playback() {
  cancelAnimationFrame(frame);
  previous = null;
  play.textContent = playing ? "Pause" : "Play";
  if (playing && !document.hidden) frame = requestAnimationFrame(tick);
}
function jump(t: number) {
  time = t;
  playing = false;
  playback();
  draw();
}
function resize() {
  const box = canvas.getBoundingClientRect();
  const dpr = Math.min(devicePixelRatio, 1.5);
  canvas.width = Math.max(1, Math.round(box.width * dpr));
  canvas.height = Math.max(1, Math.round(box.height * dpr));
  cursors?.measure();
  draw();
}
seek.max = String(duration);
seek.addEventListener("input", () => jump(Number(seek.value)));
play.addEventListener("click", () => {
  playing = !playing;
  playback();
});
document.addEventListener("visibilitychange", playback);
reduced.addEventListener("change", () => {
  if (reduced.matches) {
    playing = false;
    playback();
  }
});
new ResizeObserver(resize).observe(canvas);
resize();
playback();
document.documentElement.dataset.ready = "true";
