/* global Vizzu, REPO_DATA */
"use strict";

const data = window.REPO_DATA;
const commands = [...data.commands].sort((a, b) => a.group.localeCompare(b.group) || a.id.localeCompare(b.id));
const families = [...data.commandGroups].sort((a, b) => a.id.localeCompare(b.id));
const shortLabels = {
  project: "PROJECT",
  film: "FILM",
  footage: "FOOTAGE",
  reference: "REFERENCE",
  audio: "AUDIO",
  library: "MOTION",
  render: "RENDER",
  qa: "QA",
  template: "RECIPES",
  assets: "ASSETS",
  generation: "GENERATION",
  dev: "DEVELOPMENT",
  legacy: "LEGACY",
};
const palette = [
  "#b95638",
  "#d88b48",
  "#8f9467",
  "#427f76",
  "#5a758f",
  "#81799c",
  "#af7b7e",
  "#c3a26f",
  "#6d8f64",
  "#41625b",
  "#8c6252",
  "#7d8b8a",
  "#5d6960",
];
const spendLabels = { none: "No provider spend", "may-spend": "May dispatch paid work", paid: "Provider operation" };
const rows = {
  series: [
    { name: "Family", type: "dimension", values: commands.map((c) => shortLabels[c.group] ?? c.group) },
    { name: "Spend class", type: "dimension", values: commands.map((c) => spendLabels[c.spend]) },
    { name: "MCP exposure", type: "dimension", values: commands.map((c) => (c.mcp ? "MCP exposed" : "CLI only")) },
    { name: "Command", type: "dimension", values: commands.map((c) => c.id) },
    { name: "Aliases", type: "measure", values: commands.map(() => 1) },
  ],
};
const states = [
  {
    title: "Families of the command catalogue",
    text: "Bar length counts declared CLI aliases. Each colour remains attached to its catalogue family through the story.",
    config: {
      geometry: "rectangle",
      coordSystem: "cartesian",
      legend: null,
      channels: {
        x: { set: ["Aliases"], title: null },
        y: { set: ["Family"], title: null, sort: "none" },
        color: { set: ["Family"] },
        label: { set: ["Aliases"] },
        size: { set: null },
      },
    },
  },
  {
    title: "The same catalogue, wrapped into an orbit",
    text: "Every family keeps its total. Vizzu interpolates the coordinate system from bars into polar segments.",
    config: {
      geometry: "rectangle",
      coordSystem: "polar",
      legend: null,
      channels: {
        x: { set: ["Family", "Aliases"], title: null, labels: false },
        y: { set: null, range: { min: "-55%" }, labels: false },
        color: { set: ["Family"] },
        label: { set: null },
        size: { set: null },
      },
    },
  },
  {
    title: "Which commands can dispatch paid work?",
    text: "The spend class is defined in the command registry. It describes the command contract, not observed spending.",
    config: {
      geometry: "rectangle",
      coordSystem: "cartesian",
      legend: null,
      channels: {
        x: { set: ["Aliases", "Family"], title: null },
        y: { set: ["Spend class"], title: null },
        color: { set: ["Family"] },
        label: { set: null },
        size: { set: null },
      },
    },
  },
  {
    title: "How much of the catalogue is exposed to agents?",
    text: "MCP exposed counts named bridge tools. CLI-only aliases include local operations, approvals and development commands.",
    config: {
      geometry: "rectangle",
      coordSystem: "cartesian",
      legend: null,
      channels: {
        x: { set: ["Aliases", "Family"], title: null },
        y: { set: ["MCP exposure"], title: null },
        color: { set: ["Family"] },
        label: { set: null },
        size: { set: null },
      },
    },
  },
];
const legend = document.querySelector("#legend");
families.forEach((family, i) => {
  const item = document.createElement("span");
  const dot = document.createElement("i");
  dot.style.background = palette[i];
  item.append(dot, document.createTextNode(shortLabels[family.id] ?? family.id));
  legend.append(item);
});

for (const state of states) {
  for (const axis of ["x", "y"]) {
    state.config.channels[axis] = {
      labels: true,
      range: { min: "auto", max: "auto" },
      ...state.config.channels[axis],
    };
  }
}
const chartHost = document.querySelector("#chart");
const chart = new window.Vizzu(chartHost);
const chapter = document.querySelector("#chapter");
const description = document.querySelector("#description");
const fraction = document.querySelector("#fraction");
const play = /** @type {HTMLButtonElement} */ (document.querySelector("#autoplay"));
const previous = /** @type {HTMLButtonElement} */ (document.querySelector("#previous"));
const next = /** @type {HTMLButtonElement} */ (document.querySelector("#next"));
const speed = /** @type {HTMLSelectElement} */ (document.querySelector("#speed"));
const familySelect = /** @type {HTMLSelectElement} */ (document.querySelector("#family"));
const familyFilter = /** @type {HTMLButtonElement} */ (document.querySelector("#limit-family"));
const familyNote = document.querySelector("#family-note");
const list = document.querySelector("#record-list");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let index = 0;
let busy = true;
let autoplay = false;
let timer = 0;
let familyOnly = false;
const readingHoldMs = 3500;
const buttons = states.map((state, i) => {
  const button = document.createElement("button");
  button.textContent = ["Families", "Orbit", "Spend class", "MCP exposure"][i];
  button.type = "button";
  button.addEventListener("click", () => {
    setAutoplay(false);
    transition(i);
  });
  document.querySelector(".steps").append(button);
  return button;
});

function renderSelection() {
  const selected = familySelect.value;
  const rows = commands.filter((command) => command.group === selected);
  const mcp = rows.filter((command) => command.mcp).length;
  const paid = rows.filter((command) => command.spend !== "none").length;
  familyNote.textContent = `${rows.length} declared aliases · ${mcp} MCP tools · ${paid} can invoke provider work`;
  const activeRows = familyOnly ? rows : commands;
  document.querySelector("#count").textContent = familyOnly
    ? `${activeRows.length} aliases / ${shortLabels[selected] ?? selected}`
    : `${commands.length} aliases / ${families.length} families`;
  document.querySelector("#source-note").textContent =
    `${activeRows.length} aliases in the current cohort, from src/lib/cli/commands.ts at snapshot ${data.snapshot.commit}.`;
  list.replaceChildren(
    ...rows.map((command) => {
      const line = document.createElement("div");
      line.className = "record";
      for (const text of [command.id, spendLabels[command.spend], command.description]) {
        const span = document.createElement("span");
        span.textContent = text;
        line.append(span);
      }
      return line;
    }),
  );
}

for (const family of families) {
  const option = document.createElement("option");
  option.value = family.id;
  option.textContent = `${shortLabels[family.id] ?? family.id} · ${family.count} aliases`;
  familySelect.append(option);
}
familySelect.value = "dev";
familySelect.addEventListener("change", () => {
  renderSelection();
  if (familyOnly) void transition(index);
});
familyFilter.addEventListener("click", () => {
  setAutoplay(false);
  familyOnly = !familyOnly;
  renderSelection();
  void transition(index);
});
renderSelection();

function controls() {
  buttons.forEach((button, i) => {
    button.disabled = busy;
    button.setAttribute("aria-pressed", String(i === index));
  });
  previous.disabled = next.disabled = busy;
  familyFilter.disabled = busy;
  familySelect.disabled = busy && familyOnly;
  familyFilter.textContent = familyOnly ? "Restore all families" : "Focus chart on family";
  familyFilter.setAttribute("aria-pressed", String(familyOnly));
  play.textContent = autoplay ? "Pause story" : "Play story";
  play.toggleAttribute("data-active", autoplay);
}

function setAutoplay(value) {
  autoplay = value;
  clearTimeout(timer);
  controls();
  if (value && !busy) timer = setTimeout(() => transition((index + 1) % states.length), readingHoldMs);
}

async function transition(target) {
  if (busy) return;
  index = (target + states.length) % states.length;
  busy = true;
  const state = states[index];
  chapter.textContent = state.title;
  description.textContent = state.text;
  fraction.textContent = `${String(index + 1).padStart(2, "0")} / 04`;
  controls();
  try {
    const family = shortLabels[familySelect.value] ?? familySelect.value;
    await chart.animate(
      {
        data: { filter: familyOnly ? (row) => row.Family === family : null },
        config: state.config,
        style: { plot: { paddingLeft: index >= 2 ? (innerWidth < 760 ? 132 : 170) : index === 1 ? 10 : 95 } },
      },
      reducedMotion.matches ? 0 : Number(speed.value),
    );
  } catch (error) {
    showError(error);
  } finally {
    busy = false;
    controls();
    if (autoplay) timer = setTimeout(() => transition((index + 1) % states.length), readingHoldMs);
  }
}

function showError(error) {
  const message = /** @type {HTMLElement} */ (document.querySelector("#error"));
  message.hidden = false;
  message.textContent = error instanceof Error ? error.message : String(error);
}

previous.addEventListener("click", () => {
  setAutoplay(false);
  transition(index - 1);
});
next.addEventListener("click", () => {
  setAutoplay(false);
  transition(index + 1);
});
play.addEventListener("click", () => setAutoplay(!autoplay));
document.addEventListener("visibilitychange", () => {
  if (document.hidden) setAutoplay(false);
});
reducedMotion.addEventListener("change", (event) => {
  if (event.matches) setAutoplay(false);
});

chart.initializing
  .then(async () => {
    chart.feature("tooltip", true);
    await chart.animate(
      {
        data: rows,
        config: states[0].config,
        style: {
          backgroundColor: "#f9faf5",
          fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif",
          fontSize: 12,
          paddingLeft: 10,
          paddingRight: 18,
          paddingTop: 14,
          paddingBottom: 12,
          plot: {
            paddingLeft: 95,
            paddingTop: 8,
            paddingRight: 20,
            marker: { colorPalette: palette.join(" "), label: { fontSize: 11, color: "#343a32" } },
          },
          legend: { paddingLeft: 20, width: 130, label: { fontSize: 10 } },
        },
      },
      0,
    );
    busy = false;
    chapter.textContent = states[0].title;
    description.textContent = states[0].text;
    document.documentElement.dataset.ready = "true";
    controls();
    if (!reducedMotion.matches) setAutoplay(true);
  })
  .catch(showError);

window.__VIZZU_LAB__ = {
  chart,
  states,
  transition,
  get index() {
    return index;
  },
  get busy() {
    return busy;
  },
  setAutoplay,
};
