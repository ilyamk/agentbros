/* global G6, G2, AntVInfographic */
"use strict";

(async () => {
  const data = window.REPO_DATA;
  if (!data) throw new Error("Repository metadata is missing. Open the lab after data.js has been generated.");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const palette = ["#c5ed78", "#e7a37e", "#89b8a1", "#a3adfa", "#d4c783", "#749c75", "#d49eac", "#8cbbcb"];
  const query = (selector) => document.querySelector(selector);
  const graphBox = query("#graph");
  const agents = data.agents.filter((agent) => agent.tools.length);
  const toolNames = [...new Set(agents.flatMap((agent) => agent.tools))].sort((a, b) => {
    const use = (name) => agents.filter((agent) => agent.tools.includes(name)).length;
    return use(b) - use(a);
  });
  const positions = new Map();
  const graphNodes = [
    ...agents.map((agent, index) => ({
      id: `agent:${agent.id}`,
      data: { ...agent, kind: "agent", order: index },
      style: { x: 0, y: 0 },
    })),
    ...toolNames.map((tool, index) => ({
      id: `tool:${tool}`,
      data: { id: tool, kind: "tool", order: index },
      style: { x: 0, y: 0 },
    })),
  ];
  const graphEdges = agents.flatMap((agent) =>
    [...new Set(agent.tools)].map((tool) => ({
      id: `${agent.id}→${tool}`,
      source: `agent:${agent.id}`,
      target: `tool:${tool}`,
    })),
  );

  function positionNodes(width, height) {
    for (const node of graphNodes) {
      const tool = node.data.kind === "tool";
      const count = tool ? toolNames.length : agents.length;
      const angle = (node.data.order / count) * Math.PI * 2 - Math.PI / 2;
      const rx = tool ? Math.min(width * 0.18, 122) : Math.min(width * 0.4, 310);
      const ry = tool ? height * 0.17 : height * 0.37;
      positions.set(node.id, [width / 2 + Math.cos(angle) * rx, height / 2 + Math.sin(angle) * ry]);
      const [x, y] = positions.get(node.id);
      node.style = { x, y };
    }
  }

  positionNodes(graphBox.clientWidth, graphBox.clientHeight);
  const { Graph } = G6;
  const graph = new Graph({
    container: graphBox,
    width: graphBox.clientWidth,
    height: graphBox.clientHeight,
    animation: reduced ? false : { duration: 750 },
    data: { nodes: graphNodes, edges: graphEdges },
    node: {
      type: "circle",
      style: {
        size: (node) =>
          node.data.kind === "tool"
            ? 14 + agents.filter((agent) => agent.tools.includes(node.data.id)).length * 0.45
            : 7 + Math.sqrt(node.data.tools.length) * 3.1,
        fill: (node) => (node.data.kind === "tool" ? "#e7a37e" : "#9dc85c"),
        fillOpacity: 0.9,
        stroke: "#142019",
        lineWidth: 2,
        labelText: (node) => (node.data.kind === "tool" ? node.data.id : node.data.id.replaceAll("-", " ")),
        labelPlacement: "bottom",
        labelOffsetY: 5,
        labelFill: (node) => (node.data.kind === "tool" ? "#e9b99b" : "#8fa681"),
        labelFontFamily: "Arial",
        labelFontSize: graphBox.clientWidth < 500 ? 6.8 : 9,
        labelWordWrap: true,
        labelMaxWidth: 88,
        labelMaxLines: 2,
        cursor: "pointer",
      },
      state: {
        active: {
          fill: "#e9ffc6",
          halo: true,
          haloFill: "#bbef75",
          haloOpacity: 0.2,
          haloLineWidth: 12,
          labelFill: "#e7f4d8",
          labelFontWeight: 700,
        },
        neighbour: { fillOpacity: 1, stroke: "#b4d98a", labelFill: "#d4e6c8" },
        dim: { fillOpacity: 0.38, labelOpacity: 0.56 },
      },
    },
    edge: {
      type: "quadratic",
      style: { stroke: "#5c7550", strokeOpacity: 0.17, lineWidth: 0.75, curveOffset: 22 },
      state: {
        active: { stroke: "#c5ed78", strokeOpacity: 0.9, lineWidth: 1.5, shadowColor: "#c5ed78", shadowBlur: 6 },
        dim: { strokeOpacity: 0.13 },
      },
    },
    behaviors: ["drag-canvas", "zoom-canvas", "drag-element"],
  });
  await graph.render();
  window.antvGraph = graph;
  query("#graph-count").textContent = `${agents.length} agents · ${graphEdges.length} declarations`;

  let playing = !reduced;
  let scene = "network";
  let selectedId = graphNodes[0]?.id;
  let agentIndex = 0;
  let tick = 0;
  let timer;
  let destroyed = false;
  let updateBusy = false;

  async function focus(id, animate = true) {
    const node = graphNodes.find((item) => item.id === id);
    if (!node) return;
    selectedId = id;
    const incident = graphEdges.filter((edge) => edge.source === id || edge.target === id);
    const neighbours = new Set(incident.flatMap((edge) => [edge.source, edge.target]));
    const states = {};
    graphNodes.forEach(
      (item) => (states[item.id] = item.id === id ? ["active"] : neighbours.has(item.id) ? ["neighbour"] : ["dim"]),
    );
    graphEdges.forEach((edge) => (states[edge.id] = incident.includes(edge) ? ["active"] : ["dim"]));
    await graph.setElementState(states, animate && !reduced);
    query("#focus-title").textContent = node.data.id.replaceAll("-", " ");
    query("#focus-value").textContent = incident.length;
    query("#focus-unit").textContent = node.data.kind === "agent" ? "declared tools" : "agents with access";
    query("#focus-desc").textContent =
      node.data.kind === "agent"
        ? node.data.description
        : `This capability is explicitly listed in ${incident.length} agent definitions. Select another node to inspect its connections.`;
    const tags = node.data.kind === "agent" ? node.data.tools : incident.map((edge) => edge.source.slice(6));
    query("#focus-tags").replaceChildren(
      ...tags.map((tag) => {
        const span = document.createElement("span");
        span.textContent = tag;
        return span;
      }),
    );
  }

  function syncPlay() {
    query("#play").textContent = playing ? "Pause" : "Play";
    query("#play").setAttribute("aria-pressed", String(!playing));
    query("#run-label").textContent = playing ? "Guided tour" : "Paused";
  }

  graph.on("node:click", async (event) => {
    playing = false;
    syncPlay();
    await focus(event.target.id);
  });
  query("#play").addEventListener("click", () => {
    playing = !playing;
    syncPlay();
  });
  await focus(selectedId, false);
  syncPlay();

  const scopes = {
    commands: {
      title: "Commands by family",
      description:
        "Each petal is a command family. Radius follows its registered command count. Families are sorted by count.",
      unit: "commands",
      source: "Source · package.json scripts",
      records: data.commandGroups,
    },
    blocks: {
      title: "A library of motion",
      description:
        "Each petal is a motion-library category. Radius follows the number of catalogued blocks available to compose.",
      unit: "motion blocks",
      source: "Source · docs/library/catalogue.json",
      records: data.blockGroups,
    },
    tools: {
      title: "The production toolkit",
      description:
        "Each petal is a production command. Radius follows how many route stages declare that command in their toolset.",
      unit: "stage tool references",
      source: "Source · src/lib/film/chain.ts · route stage toolsets",
      records: data.toolUsage,
    },
  };
  let scope = "commands";
  let rose;
  let infographic;
  let compositionReady = false;
  let chartBusy = false;

  function chartData(name) {
    return scopes[name].records
      .map((item) => ({ name: item.id, count: item.count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }

  async function updateChart(name) {
    if (chartBusy) return;
    chartBusy = true;
    try {
      scope = name;
      const options = scopes[name];
      const rows = chartData(name);
      const visible = rows.slice(0, 24);
      const total = rows.reduce((sum, item) => sum + item.count, 0);
      query("#total-value").textContent = total.toLocaleString("en-GB");
      query("#total-unit").textContent = options.unit;
      query("#inventory-title").textContent = options.title;
      query("#inventory-desc").textContent = options.description;
      query("#inventory-source").textContent = options.source;
      /** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll("[data-scope]")).forEach((button) =>
        button.classList.toggle("active", button.dataset.scope === name),
      );
      query("#ranking").replaceChildren(
        ...rows.slice(0, 7).map((row) => {
          const li = document.createElement("li");
          const label = document.createElement("span");
          const value = document.createElement("strong");
          label.textContent = row.name;
          value.textContent = row.count;
          li.append(label, value);
          return li;
        }),
      );
      rose.options({
        type: "interval",
        data: visible,
        paddingTop: 75,
        paddingBottom: 35,
        paddingLeft: 16,
        paddingRight: 16,
        inset: 0,
        coordinate: { type: "polar", innerRadius: 0.43, outerRadius: 0.97 },
        encode: { x: "name", y: "count", color: "name" },
        scale: { x: { padding: 0.16 }, color: { range: palette }, y: { nice: true } },
        axis: {
          x: { title: false, label: false, tick: false, line: false },
          y: {
            title: false,
            label: false,
            line: false,
            tick: false,
            grid: true,
            gridStroke: "#3b4c3b",
            gridStrokeOpacity: 0.6,
          },
        },
        legend: false,
        style: { fillOpacity: 0.88, stroke: "#15231a", lineWidth: 1.3 },
        interaction: { elementHighlight: true },
        tooltip: { title: "name", items: [{ field: "count", name: options.unit }] },
        animate: reduced ? false : { enter: { type: "waveIn", duration: 1300 }, update: { duration: 1200 } },
      });
      await rose.render();
    } finally {
      chartBusy = false;
    }
  }

  function renderRoute(id) {
    const route = data.routes.find((item) => item.id === id) || data.routes[0];
    if (!route) return;
    const stages = route.stages.slice(0, 8);
    query("#route-note").textContent =
      `${route.label} · first ${stages.length} of ${route.stages.length} ordered stages. Bars show the declared tool count at each stage.`;
    const syntax = [
      "infographic chart-bar-plain-text",
      "data",
      "  title Stage tool footprint",
      "  values",
      ...stages.flatMap((stage, index) => [
        `    - label ${String(index + 1).padStart(2, "0")} ${stage.label || stage.id}`,
        `      value ${stage.tools?.length || 0}`,
      ]),
      "theme",
      "  palette #2f5c3d #7b9f4b #b5c88a #ba8661",
      "  colorBg #e8ecdf",
      "  colorPrimary #3d683a",
    ].join("\n");
    infographic.render(syntax);
    window.antvInfographicSyntax = syntax;
  }

  async function initComposition() {
    if (compositionReady) return;
    compositionReady = true;
    const { Chart } = G2;
    rose = new Chart({ container: query("#rose"), autoFit: true, theme: "classicDark" });
    window.antvRose = rose;
    await updateChart(scope);
    const infographicContainer = query("#infographic");
    const { Infographic, getFonts, registerFont, setDefaultFont } = window.AntVInfographic;
    if (!Infographic) throw new Error("AntV Infographic failed to load.");
    for (const font of getFonts()) {
      registerFont({ ...font, fontFamily: font.fontFamily.replace(/^['"]|['"]$/g, ""), fontWeight: {} });
    }
    setDefaultFont("Arial");
    infographic = new Infographic({ container: infographicContainer, width: "100%", height: 290, editable: true });
    window.antvInfographic = infographic;
    const select = query("#route-select");
    data.routes.forEach((route) => {
      const option = document.createElement("option");
      option.value = route.id;
      option.textContent = route.label;
      select.append(option);
    });
    select.addEventListener("change", () => renderRoute(select.value));
    renderRoute(data.routes[0]?.id);
  }

  /** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll("[data-scene]")).forEach((button) =>
    button.addEventListener("click", async () => {
      scene = button.dataset.scene;
      /** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll("[data-scene]")).forEach((tab) =>
        tab.setAttribute("aria-selected", String(tab === button)),
      );
      /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll(".scene")).forEach((section) => {
        section.hidden = section.id !== scene;
        section.classList.toggle("active", section.id === scene);
      });
      if (scene === "composition") await initComposition();
      else graph.resize(graphBox.clientWidth, graphBox.clientHeight);
    }),
  );
  /** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll("[data-scope]")).forEach((button) =>
    button.addEventListener("click", async () => {
      playing = false;
      syncPlay();
      await updateChart(button.dataset.scope);
    }),
  );

  timer = setInterval(async () => {
    if (!playing || document.hidden || destroyed || updateBusy) return;
    updateBusy = true;
    try {
      tick += 1;
      if (scene === "network") {
        agentIndex = (agentIndex + 1) % agents.length;
        await focus(`agent:${agents[agentIndex].id}`);
      } else if (tick % 3 === 0) {
        const names = Object.keys(scopes);
        await updateChart(names[(names.indexOf(scope) + 1) % names.length]);
      }
    } finally {
      updateBusy = false;
    }
  }, 1800);

  let resizeTimer;
  new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(async () => {
      if (scene !== "network" || destroyed) return;
      const width = graphBox.clientWidth;
      const height = graphBox.clientHeight;
      positionNodes(width, height);
      graph.setSize(width, height);
      graph.updateNodeData(graphNodes.map(({ id, style }) => ({ id, style })));
      await graph.draw();
    }, 160);
  }).observe(graphBox);
  window.addEventListener("pagehide", () => {
    destroyed = true;
    clearInterval(timer);
    clearTimeout(resizeTimer);
    graph.destroy();
    rose?.destroy();
    infographic?.destroy();
  });
  window.ANTV_READY = true;
})().catch((error) => {
  console.error(error);
  const message = document.createElement("p");
  message.textContent = `Unable to open this experiment. ${error.message}`;
  message.style.cssText = "padding:20px;color:#ffb29a";
  document.querySelector("main").append(message);
});
