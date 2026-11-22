/* global echarts, REPO_DATA */
"use strict";

const data = REPO_DATA;
const palette = [
  "#ecc16b",
  "#bf795b",
  "#b2b58b",
  "#758d80",
  "#d2a58d",
  "#8d9386",
  "#dfd2a5",
  "#8a9fa3",
  "#ad897c",
  "#8b7655",
  "#6c8a66",
  "#b6c0ac",
  "#9c9a73",
];
const mono = "Menlo,Consolas,monospace";
const chartElement = document.getElementById("chart");
const chart = echarts.init(chartElement, null, { renderer: "canvas", devicePixelRatio: Math.min(devicePixelRatio, 2) });
const family = /** @type {HTMLSelectElement} */ (document.getElementById("family"));
const search = /** @type {HTMLInputElement} */ (document.getElementById("command-filter"));
const records = document.getElementById("records");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const families = data.commandGroups;
const familyIds = families.map((group) => group.id);
const tops = data.toolUsage.slice(0, 24);
let selected = families[0].id;
let scene = "composition";
let view = "orbit";
let playing = !reduced.matches;
let previousSwitch = performance.now();
let frame = 0;
let pulse = 0;
let chosenCell = [0, 0];
const viewOrder = ["orbit", "bars", "exposure"];
const exposedCounts = new Map(
  families.map((group) => [
    group.id,
    data.commands.filter((command) => command.group === group.id && command.mcp).length,
  ]),
);

echarts.registerCustomSeries("atlasExposure", (_params, api) => {
  const live = Number(api.value(0));
  const total = Number(api.value(1));
  const row = Number(api.value(2));
  const [x, y] = api.coord([0, row]);
  const middle = api.coord([live, row])[0];
  const end = api.coord([total, row])[0];
  const height = Math.min(17, (api.size([0, 1]) ?? [0, 14])[1] * 0.59);
  return {
    type: "group",
    children: [
      { type: "rect", shape: { x, y: y - height / 2, width: middle - x, height }, style: { fill: "#e4ba6a" } },
      {
        type: "rect",
        shape: { x: middle, y: y - height / 2, width: end - middle, height },
        style: { fill: "#5f766c" },
      },
      {
        type: "text",
        style: {
          x: end + 5,
          y,
          text: `${live} / ${total}`,
          fill: "#e8e6d6",
          font: `9px ${mono}`,
          verticalAlign: "middle",
        },
      },
    ],
  };
});

function node(parent, tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  parent.append(element);
  return element;
}

for (const group of families) {
  const option = document.createElement("option");
  option.value = group.id;
  option.textContent = group.label;
  family.append(option);
}

function stats(items) {
  const host = document.getElementById("detail-stats");
  host.replaceChildren();
  for (const [value, label] of items) {
    const cell = node(host, "div", "");
    node(cell, "strong", String(value));
    node(cell, "span", label);
  }
}

function describeFamily(id) {
  selected = id;
  family.value = id;
  const group = families.find((group) => group.id === id);
  const commands = data.commands.filter((command) => command.group === id);
  document.getElementById("detail-type").textContent = "COMMAND FAMILY";
  document.getElementById("detail-title").textContent = group.label;
  document.getElementById("detail-desc").textContent =
    `${commands.length} declared entry points. Their proportion remains constant through the orbit-to-rank morph.`;
  stats([
    [commands.length, "ALIASES"],
    [commands.filter((command) => command.mcp).length, "MCP TOOLS"],
    [commands.filter((command) => command.spend !== "none").length, "SPEND CAPABLE"],
  ]);
  records.replaceChildren();
  const filter = search.value.trim().toLowerCase();
  for (const command of commands.filter((command) => command.id.toLowerCase().includes(filter))) {
    const row = node(records, "li", "");
    node(row, "strong", command.id);
    node(row, "small", command.description);
  }
}

function base() {
  return {
    backgroundColor: "transparent",
    color: palette,
    textStyle: { fontFamily: mono },
    animation: !reduced.matches,
    animationDuration: 1100,
    animationDurationUpdate: 1400,
    animationEasingUpdate: "cubicInOut",
    tooltip: {
      confine: true,
      backgroundColor: "#24281f",
      borderColor: "#5d644d",
      textStyle: { color: "#f0efdf", fontSize: 11 },
    },
  };
}

function renderComposition() {
  const common = {
    id: "commands",
    universalTransition: { enabled: true, divideShape: "clone" },
    colorBy: "data",
    selectedMode: "single",
    data: families.map((group, i) => ({
      id: group.id,
      name: group.id,
      value: group.count,
      itemStyle: { color: palette[i] },
      selected: group.id === selected,
    })),
    emphasis: { focus: "self", itemStyle: { shadowBlur: 20, shadowColor: "#ecc16b44" } },
  };
  let option;
  if (view === "orbit") {
    option = {
      ...base(),
      series: [
        {
          ...common,
          type: "pie",
          center: ["48%", "49%"],
          radius: ["31%", "69%"],
          minAngle: 1,
          padAngle: 1.7,
          itemStyle: { borderColor: "#151713", borderWidth: 2 },
          label: {
            color: "#c9ccb9",
            fontSize: 10,
            formatter: (params) => `${params.name.toUpperCase()}\n${params.value}`,
          },
          labelLine: { lineStyle: { color: "#616b50" }, length: 12, length2: 14 },
          select: { itemStyle: { borderColor: "#f3e2bb", borderWidth: 2 } },
        },
      ],
      graphic: [
        {
          id: "total-label",
          type: "text",
          left: "center",
          top: "43%",
          silent: true,
          style: { text: String(data.commands.length), font: "400 50px Arial", fill: "#f0efdf", textAlign: "center" },
        },
        {
          id: "count-label",
          type: "text",
          left: "center",
          top: "57%",
          silent: true,
          style: { text: "DECLARED ALIASES", font: `9px ${mono}`, fill: "#9bA58c" },
        },
      ],
    };
  } else if (view === "bars") {
    option = {
      ...base(),
      grid: { left: 80, right: 40, top: 22, bottom: 28, containLabel: false },
      xAxis: {
        type: "value",
        splitLine: { lineStyle: { color: "#343d2a" } },
        axisLabel: { color: "#8c977d", fontSize: 9 },
        axisLine: { show: false },
        max: Math.ceil(families[0].count / 10) * 10,
      },
      yAxis: {
        type: "category",
        inverse: true,
        data: familyIds,
        axisTick: { show: false },
        axisLine: { show: false },
        axisLabel: { color: "#c5cbb4", fontSize: 9 },
      },
      series: [
        {
          ...common,
          type: "bar",
          barWidth: "59%",
          label: { show: true, position: "right", color: "#dddcc9", fontSize: 10 },
          select: { itemStyle: { borderColor: "#f3e2bb", borderWidth: 1 } },
        },
      ],
    };
  } else {
    option = {
      ...base(),
      grid: { left: 78, right: 55, top: 23, bottom: 27 },
      xAxis: {
        type: "value",
        min: 0,
        max: Math.ceil(families[0].count / 10) * 10,
        splitLine: { lineStyle: { color: "#343d2a" } },
        axisLabel: { color: "#9ba385" },
      },
      yAxis: { type: "category", inverse: true, data: familyIds, axisLabel: { color: "#d2d4bf", fontSize: 9 } },
      graphic: [
        {
          type: "text",
          right: 4,
          top: 2,
          silent: true,
          style: { text: "GOLD    MCP    /    GREEN    CLI ONLY", fill: "#d5c7a0", font: `9px ${mono}` },
        },
      ],
      series: [
        {
          id: "exposure-glyphs",
          type: "custom",
          renderItem: "atlasExposure",
          encode: { x: [0, 1], y: 2 },
          tooltip: { formatter: (item) => `${item.name}: ${item.value[0]} exposed / ${item.value[1]} total` },
          data: families.map((group, i) => ({ name: group.id, value: [exposedCounts.get(group.id), group.count, i] })),
        },
      ],
    };
  }
  chart.setOption(option, true);
}

const matrix = tops.flatMap((tool, x) =>
  data.routes.map((route, y) => [x, y, route.stages.filter((stage) => stage.tools.includes(tool.id)).length]),
);
const maximum = Math.max(...matrix.map((cell) => cell[2]));

function renderMatrix() {
  const narrow = chartElement.clientWidth < 500;
  chart.setOption(
    {
      ...base(),
      animationDurationUpdate: 450,
      grid: { left: narrow ? 64 : 112, right: 25, top: 20, bottom: 92 },
      xAxis: {
        type: "category",
        data: tops.map((tool) => tool.id),
        axisLabel: {
          color: "#9ca88e",
          fontSize: narrow ? 7 : 9,
          rotate: 55,
          interval: 0,
          formatter: (value) => (value.length > 15 ? value.slice(0, 14) + "…" : value),
        },
        axisLine: { lineStyle: { color: "#48513c" } },
        axisTick: { show: false },
        splitArea: { show: false },
      },
      yAxis: {
        type: "category",
        data: data.routes.map((route) => route.id),
        axisLabel: { color: "#c3ccb4", fontSize: narrow ? 7 : 10 },
        axisTick: { show: false },
        axisLine: { show: false },
      },
      visualMap: {
        show: false,
        min: 0,
        max: maximum,
        inRange: { color: ["#20271e", "#586343", "#a5a871", "#efd18b"] },
      },
      tooltip: {
        ...base().tooltip,
        formatter: (params) => {
          if (params.seriesType !== "heatmap") return "";
          const [x, y, count] = params.value;
          return `${data.routes[y].id}<br>${tops[x].id}<br>${count} stage declarations`;
        },
      },
      series: [
        {
          id: "reference-matrix",
          type: "heatmap",
          data: matrix,
          itemStyle: { borderWidth: 2, borderColor: "#151713" },
          label: { show: !narrow, color: "#e3e7d7", fontSize: 9, formatter: (params) => params.value[2] || "" },
          emphasis: { itemStyle: { borderColor: "#e9d79b", borderWidth: 2 } },
        },
        {
          id: "focus-cell",
          type: "scatter",
          symbol: "rect",
          symbolSize: [narrow ? 8 : 13, narrow ? 12 : 18],
          data: [chosenCell],
          itemStyle: { color: "transparent", borderWidth: 1.5, borderColor: "#fff1c8" },
          silent: true,
          z: 10,
        },
      ],
    },
    true,
  );
}

function describeCell(x, y) {
  chosenCell = [x, y];
  const tool = tops[x];
  const route = data.routes[y];
  const stages = route.stages.filter((stage) => stage.tools.includes(tool.id));
  document.getElementById("detail-type").textContent = "DECLARED ROUTE REFERENCES";
  document.getElementById("detail-title").textContent = tool.id;
  document.getElementById("detail-desc").textContent =
    `${route.label}. Each cell counts stages declaring this tool. Select another cell to trace its source.`;
  stats([
    [stages.length, "STAGES"],
    [new Set(stages.map((stage) => stage.agent)).size, "OWNERS"],
    [tool.count, "ALL ROUTES"],
  ]);
  records.replaceChildren();
  for (const stage of stages) {
    const row = node(records, "li", "");
    node(row, "strong", stage.label);
    node(row, "small", `${stage.agent} · ${stage.gate} gate`);
  }
  if (!stages.length) node(records, "li", "No declared stage references in this route.");
}

function updateScene(next) {
  scene = next;
  document
    .querySelectorAll("button[data-scene]")
    .forEach((button) => button.setAttribute("aria-pressed", String(button.getAttribute("data-scene") === scene)));
  document
    .querySelectorAll("button[data-view]")
    .forEach((button) => button.toggleAttribute("hidden", scene !== "composition"));
  family.disabled = scene !== "composition";
  search.disabled = scene !== "composition";
  previousSwitch = performance.now();
  if (scene === "composition") {
    document.getElementById("plot-label").textContent = "DECLARED CLI ALIASES / FAMILY";
    document.getElementById("total").textContent = `${data.commands.length} commands / ${families.length} families`;
    document.getElementById("hint").textContent = "Select a family to inspect its commands";
    describeFamily(selected);
    renderComposition();
  } else {
    document.getElementById("plot-label").textContent = "ROUTE × TOOL / STAGE DECLARATIONS";
    document.getElementById("total").textContent = `${data.routes.length} routes / top ${tops.length} tools`;
    document.getElementById("hint").textContent = "Select a cell to inspect declaring stages";
    describeCell(...chosenCell);
    renderMatrix();
  }
}

function updateView(next) {
  view = next;
  document
    .querySelectorAll("button[data-view]")
    .forEach((button) => button.setAttribute("aria-pressed", String(button.getAttribute("data-view") === view)));
  previousSwitch = performance.now();
  document.getElementById("plot-label").textContent =
    view === "exposure" ? "MCP EXPOSURE / DECLARED ALIASES" : "DECLARED CLI ALIASES / FAMILY";
  renderComposition();
}

chart.on("click", (params) => {
  playing = false;
  document.getElementById("play").textContent = "Play tour";
  if (scene === "composition" && params.name) describeFamily(params.name);
  if (scene === "matrix" && params.seriesType === "heatmap") {
    describeCell(params.value[0], params.value[1]);
    chart.setOption({ series: [{ id: "reference-matrix" }, { id: "focus-cell", data: [chosenCell] }] });
  }
});
family.addEventListener("change", () => {
  playing = false;
  document.getElementById("play").textContent = "Play tour";
  describeFamily(family.value);
  chart.dispatchAction({ type: "select", seriesIndex: 0, dataIndex: familyIds.indexOf(selected) });
});
search.addEventListener("input", () => describeFamily(selected));
document
  .querySelectorAll("button[data-scene]")
  .forEach((button) => button.addEventListener("click", () => updateScene(button.getAttribute("data-scene"))));
document
  .querySelectorAll("button[data-view]")
  .forEach((button) => button.addEventListener("click", () => updateView(button.getAttribute("data-view"))));
document.getElementById("play").addEventListener("click", () => {
  playing = !playing;
  previousSwitch = performance.now();
  document.getElementById("play").textContent = playing ? "Pause tour" : "Play tour";
});
function animate(now) {
  frame = requestAnimationFrame(animate);
  if (!playing || document.hidden || now - previousSwitch < 4200) return;
  previousSwitch = now;
  if (scene === "composition") updateView(viewOrder[(viewOrder.indexOf(view) + 1) % viewOrder.length]);
  else {
    pulse = (pulse + 1) % matrix.length;
    const nonzero = matrix.filter((cell) => cell[2] > 0);
    const cell = nonzero[pulse % nonzero.length];
    describeCell(cell[0], cell[1]);
    chart.setOption({ series: [{ id: "reference-matrix" }, { id: "focus-cell", data: [chosenCell] }] });
  }
}
let wasNarrow = chartElement.clientWidth < 500;
new ResizeObserver(() => {
  chart.resize();
  const isNarrow = chartElement.clientWidth < 500;
  if (isNarrow !== wasNarrow) {
    wasNarrow = isNarrow;
    if (scene === "matrix") renderMatrix();
  }
  chart.dispatchAction({ type: "hideTip" });
}).observe(chartElement);
reduced.addEventListener("change", () => {
  playing = false;
  document.getElementById("play").textContent = "Play tour";
});
window.addEventListener("pagehide", () => {
  cancelAnimationFrame(frame);
  chart.dispose();
});
updateScene("composition");
if (!playing) document.getElementById("play").textContent = "Play tour";
frame = requestAnimationFrame(animate);
