/* global d3, REPO_DATA */
"use strict";

const data = REPO_DATA;
const routeSelect = document.querySelector("#route");
const recordSelect = document.querySelector("#record");
const pauseButton = document.querySelector("#pause");
const forceButton = document.querySelector("#force");
const sceneButtons = [document.querySelector("#bundle"), document.querySelector("#chord")];
const svg = d3.select("#chart");
const colour = d3
  .scaleOrdinal()
  .domain(data.commandGroups.map((d) => d.id))
  .range([
    "#86b6b9",
    "#e6a570",
    "#b897cb",
    "#f0ce8a",
    "#d3838b",
    "#9fbd7a",
    "#b5cbd9",
    "#cfb599",
    "#c1c282",
    "#a4a0dc",
    "#e89568",
    "#8cbca8",
    "#c2a8ab",
  ]);
const commands = new Map(data.commands.map((command) => [command.id, command]));
const familyLabels = new Map(data.commandGroups.map((group) => [group.id, group.label]));
let scene = "bundle";
let selected = null;
let running = !matchMedia("(prefers-reduced-motion: reduce)").matches;
let visible = true;
let elapsed = 0;
let last = 0;
let pulses = [];
let paths;
let labels;
let ribbonPaths;
let groupPaths;
let routeFamily = [];
let forceLayout = false;
let activeForce = null;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const degrees = (angle) => (angle * 180) / Math.PI;
const fmt = d3.format(",");

routeSelect.innerHTML = '<option value="all">All eight routes</option>';
data.routes.forEach((route) => routeSelect.add(new Option(route.label, route.id)));
document.querySelector("#snapshot").textContent = "Snapshot " + data.snapshot.commit + " · src/lib/film/routes.ts";

function routes() {
  return routeSelect.value === "all" ? data.routes : data.routes.filter((route) => route.id === routeSelect.value);
}
function setText(id, text) {
  document.querySelector(id).textContent = String(text);
}
function choose(commandId) {
  selected = commandId;
  recordSelect.value = commandId;
  const command = commands.get(commandId);
  if (!command) return;
  const occurrences = routes().flatMap((route) =>
    route.stages.filter((stage) => stage.tools.includes(commandId)).map((stage) => ({ route, stage })),
  );
  setText("#record-type", command.group.toUpperCase());
  setText("#record-title", command.id);
  setText("#record-copy", command.description);
  setText(
    "#evidence",
    occurrences.length +
      " stage declarations · " +
      new Set(occurrences.map((item) => item.route.id)).size +
      " routes · " +
      command.spend +
      " provider spend class",
  );
  paths
    .attr("stroke-opacity", (edge) => (edge.a.data.id === commandId || edge.b.data.id === commandId ? 0.95 : 0.055))
    .attr("stroke-width", (edge) => (edge.a.data.id === commandId || edge.b.data.id === commandId ? 1.3 : 0.5));
  labels
    .attr("fill", (leaf) => (leaf.data.id === commandId ? "#fffaf2" : "#c6bdcc"))
    .attr("font-weight", (leaf) => (leaf.data.id === commandId ? 800 : 400));
}
function initialiseRecords(records, callback) {
  recordSelect.replaceChildren(...records.map((record) => new Option(record.label, record.id)));
  recordSelect.onchange = () => callback(recordSelect.value);
}
function drawLegend(groups) {
  const legend = document.querySelector("#legend");
  legend.replaceChildren();
  groups.forEach((group) => {
    const span = document.createElement("span");
    const dot = document.createElement("i");
    dot.style.setProperty("--swatch", colour(group));
    span.append(dot, document.createTextNode(group));
    legend.append(span);
  });
}

function drawBundle() {
  const activeRoutes = routes();
  const frequency = d3.rollup(
    activeRoutes.flatMap((route) => route.stages.flatMap((stage) => stage.tools)),
    (entries) => entries.length,
    (id) => id,
  );
  const activeCommands = [...frequency.keys()].map((id) => commands.get(id)).filter(Boolean);
  const hierarchy = {
    name: "commands",
    children: d3
      .groups(activeCommands, (command) => command.group)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, children]) => ({ name, children: children.sort((a, b) => a.id.localeCompare(b.id)) })),
  };
  const root = d3.hierarchy(hierarchy);
  d3
    .cluster()
    .size([2 * Math.PI, 318])
    .separation((a, b) => (a.parent === b.parent ? 1 : 2.7))(root);
  const leaves = root.leaves();
  const byId = new Map(leaves.map((leaf) => [leaf.data.id, leaf]));
  const pairCounts = new Map();
  for (const route of activeRoutes) {
    for (const stage of route.stages) {
      const tools = stage.tools.filter((id) => byId.has(id)).sort();
      for (let i = 0; i < tools.length; i++) {
        for (let j = i + 1; j < tools.length; j++) {
          const key = tools[i] + "|" + tools[j];
          const pair = pairCounts.get(key) || { a: byId.get(tools[i]), b: byId.get(tools[j]), count: 0 };
          pair.count++;
          pairCounts.set(key, pair);
        }
      }
    }
  }
  const edges = [...pairCounts.values()].sort((a, b) => b.count - a.count);
  const shape = d3
    .lineRadial()
    .curve(d3.curveBundle.beta(0.86))
    .radius((node) => node.y)
    .angle((node) => node.x);
  paths = svg
    .append("g")
    .attr("fill", "none")
    .selectAll("path")
    .data(edges)
    .join("path")
    .attr("class", "connection")
    .attr("d", (edge) => shape(edge.a.path(edge.b)))
    .attr("stroke", (edge) => colour(edge.a.data.group))
    .attr("stroke-width", (edge) => 0.4 + Math.sqrt(edge.count) * 0.16)
    .attr("stroke-opacity", 0.27)
    .on("click", (_, edge) => {
      const a = edge.a.data.id;
      const b = edge.b.data.id;
      choose(a);
      const linked = activeRoutes.flatMap((route) =>
        route.stages.filter((stage) => stage.tools.includes(a) && stage.tools.includes(b)).map((stage) => stage.label),
      );
      setText("#record-type", "CO-DECLARED RELATIONSHIP");
      setText("#record-title", a + " ↔ " + b);
      setText("#record-copy", [...new Set(linked)].join(" · "));
      setText("#evidence", linked.length + " shared stage declarations across the selected routes");
      paths
        .attr("stroke-opacity", (item) => (item === edge ? 1 : 0.08))
        .attr("stroke-width", (item) => (item === edge ? 2 : 0.5));
    });
  svg.append("circle").attr("r", 322).attr("fill", "none").attr("stroke", "#665765").attr("stroke-width", 0.7);
  const barLength = d3
    .scaleSqrt()
    .domain([0, d3.max(frequency.values())])
    .range([0, 44]);
  svg
    .append("g")
    .selectAll("line")
    .data(leaves)
    .join("line")
    .attr("class", "leaf")
    .attr("transform", (leaf) => "rotate(" + (degrees(leaf.x) - 90) + ")")
    .attr("x1", 326)
    .attr("x2", (leaf) => 326 + barLength(frequency.get(leaf.data.id)))
    .attr("stroke", (leaf) => colour(leaf.data.group))
    .attr("stroke-width", 2)
    .attr("tabindex", 0)
    .attr("role", "button")
    .attr("aria-label", (leaf) => "Inspect " + leaf.data.id)
    .on("click", (_, leaf) => choose(leaf.data.id))
    .on("keydown", (event, leaf) => {
      if (event.key === "Enter") choose(leaf.data.id);
    });
  labels = svg
    .append("g")
    .selectAll("text")
    .data(leaves)
    .join("text")
    .attr(
      "transform",
      (leaf) => "rotate(" + (degrees(leaf.x) - 90) + ") translate(378,0)" + (leaf.x >= Math.PI ? " rotate(180)" : ""),
    )
    .attr("dy", "0.32em")
    .attr("text-anchor", (leaf) => (leaf.x < Math.PI ? "start" : "end"))
    .attr("font-size", 8)
    .attr("fill", "#c6bdcc")
    .text((leaf) => leaf.data.id)
    .on("click", (_, leaf) => choose(leaf.data.id));
  const sector = d3.arc().innerRadius(306).outerRadius(311);
  const sectors = root.children.map((group) => {
    const sub = group.leaves();
    return { group, startAngle: sub[0].x - 0.012, endAngle: sub.at(-1).x + 0.012 };
  });
  svg
    .append("g")
    .selectAll("path")
    .data(sectors)
    .join("path")
    .attr("d", sector)
    .attr("fill", (item) => colour(item.group.data.name))
    .attr("opacity", 0.8);
  const candidates = [...paths.nodes()]
    .filter((_, i) => i % Math.max(1, Math.floor(edges.length / 34)) === 0)
    .slice(0, 34);
  pulses = candidates.map((path, i) => {
    const dot = svg
      .append("circle")
      .attr("class", "pulse")
      .attr("r", i % 3 ? 1.8 : 2.7)
      .attr("fill", "#fce0ac")
      .attr("pointer-events", "none");
    return { dot, path, length: path.getTotalLength(), offset: i / candidates.length };
  });
  setText("#scene-title", "Commands share a stage.");
  setText(
    "#scene-copy",
    "Each curve joins two commands declared within the same production stage. Bundling gathers related families. The outer bars show how often each command appears in the selected routes.",
  );
  setText("#metric-a", fmt(activeCommands.length));
  setText("#label-a", "DECLARED TOOLS");
  setText("#metric-b", fmt(edges.length));
  setText("#label-b", "CO-DECLARED PAIRS");
  setText("#caption", "Hierarchical edge bundling · bar length = declarations");
  drawLegend(root.children.map((group) => group.data.name));
  initialiseRecords(
    activeCommands.map((command) => ({ id: command.id, label: command.id })),
    choose,
  );
  choose(activeCommands.some((command) => command.id === selected) ? selected : activeCommands[0]?.id);
}

function chooseChord(index) {
  const item = routeFamily[index];
  if (!item) return;
  selected = item.id;
  recordSelect.value = String(index);
  const activeRoutes = routes();
  const references =
    item.kind === "route"
      ? activeRoutes
          .filter((route) => route.id === item.id)
          .flatMap((route) => route.stages.flatMap((stage) => stage.tools))
      : activeRoutes.flatMap((route) =>
          route.stages.flatMap((stage) => stage.tools.filter((id) => commands.get(id)?.group === item.id)),
        );
  setText("#record-type", item.kind.toUpperCase());
  setText("#record-title", item.label);
  setText(
    "#record-copy",
    item.kind === "route"
      ? "The outgoing ribbon width records every declared command reference along this route. Repeated command appearances in different stages count separately."
      : familyLabels.get(item.id),
  );
  setText("#evidence", references.length + " stage declarations · " + new Set(references).size + " distinct commands");
  ribbonPaths.attr("opacity", (chord) => (chord.source.index === index || chord.target.index === index ? 0.88 : 0.08));
  groupPaths.attr("opacity", (group) => (group.index === index ? 1 : 0.72));
}

function drawChord() {
  const activeRoutes = routes();
  const families = [
    ...new Set(
      activeRoutes.flatMap((route) =>
        route.stages.flatMap((stage) => stage.tools.map((id) => commands.get(id)?.group).filter(Boolean)),
      ),
    ),
  ].sort();
  routeFamily = [
    ...activeRoutes.map((route) => ({ id: route.id, label: route.label, kind: "route" })),
    ...families.map((id) => ({ id, label: id, kind: "family" })),
  ];
  const matrix = Array.from({ length: routeFamily.length }, () => Array(routeFamily.length).fill(0));
  activeRoutes.forEach((route, index) =>
    route.stages.forEach((stage) =>
      stage.tools.forEach((id) => {
        const family = commands.get(id)?.group;
        const col = families.indexOf(family);
        if (col >= 0) matrix[index][activeRoutes.length + col]++;
      }),
    ),
  );
  const chords = d3.chordDirected().padAngle(0.033).sortSubgroups(d3.descending).sortChords(d3.descending)(matrix);
  const arc = d3.arc().innerRadius(313).outerRadius(332);
  const ribbon = d3.ribbonArrow().radius(303).padAngle(0.003).headRadius(7);
  const chordColour = (index) => {
    const record = routeFamily[index];
    return record.kind === "route"
      ? d3.interpolateRgb("#9e8ab9", "#f1b56e")(index / Math.max(1, activeRoutes.length - 1))
      : colour(record.id);
  };
  ribbonPaths = svg
    .append("g")
    .selectAll("path")
    .data(chords)
    .join("path")
    .attr("class", "ribbon")
    .attr("d", ribbon)
    .attr("fill", (chord) => chordColour(chord.target.index))
    .attr("stroke", (chord) => chordColour(chord.target.index))
    .attr("stroke-width", 0.5)
    .attr("opacity", 0.5)
    .attr("tabindex", 0)
    .attr("role", "button")
    .attr(
      "aria-label",
      (chord) =>
        routeFamily[chord.source.index].label +
        " to " +
        routeFamily[chord.target.index].label +
        ", " +
        chord.source.value +
        " declarations",
    )
    .on("click", (_, chord) => {
      chooseChord(chord.source.index);
      setText(
        "#evidence",
        chord.source.value + " declared command references → " + routeFamily[chord.target.index].label,
      );
    })
    .on("keydown", (event, chord) => {
      if (event.key === "Enter") chooseChord(chord.source.index);
    });
  groupPaths = svg
    .append("g")
    .selectAll("path")
    .data(chords.groups)
    .join("path")
    .attr("class", "sector")
    .attr("d", arc)
    .attr("fill", (group) => chordColour(group.index))
    .attr("tabindex", 0)
    .attr("role", "button")
    .attr("aria-label", (group) => "Inspect " + routeFamily[group.index].label)
    .on("click", (_, group) => chooseChord(group.index))
    .on("keydown", (event, group) => {
      if (event.key === "Enter") chooseChord(group.index);
    });
  svg
    .append("g")
    .selectAll("text")
    .data(chords.groups)
    .join("text")
    .each((group) => {
      group.angle = (group.startAngle + group.endAngle) / 2;
    })
    .attr(
      "transform",
      (group) =>
        "rotate(" + (degrees(group.angle) - 90) + ") translate(350,0)" + (group.angle > Math.PI ? " rotate(180)" : ""),
    )
    .attr("dy", "0.32em")
    .attr("text-anchor", (group) => (group.angle > Math.PI ? "end" : "start"))
    .attr("font-size", 11)
    .attr("fill", "#e4d8e4")
    .text((group) => routeFamily[group.index].label)
    .on("click", (_, group) => chooseChord(group.index));
  const centre = svg.append("g").attr("pointer-events", "none");
  centre.append("circle").attr("r", 84).attr("fill", "#17161ce8").attr("stroke", "#65566a").attr("stroke-width", 0.8);
  centre
    .append("text")
    .attr("text-anchor", "middle")
    .attr("y", -4)
    .attr("font-size", 37)
    .attr("fill", "#f5cc92")
    .text(fmt(d3.sum(matrix, (row) => d3.sum(row))));
  centre
    .append("text")
    .attr("text-anchor", "middle")
    .attr("y", 18)
    .attr("font-size", 9)
    .attr("fill", "#b7afbf")
    .text("DECLARATIONS");
  pulses = chords.map((chord, i) => {
    const start = (chord.source.startAngle + chord.source.endAngle) / 2 - Math.PI / 2;
    const end = (chord.target.startAngle + chord.target.endAngle) / 2 - Math.PI / 2;
    const a = [Math.cos(start) * 297, Math.sin(start) * 297];
    const b = [Math.cos(end) * 297, Math.sin(end) * 297];
    const path = svg
      .append("path")
      .attr("d", "M" + a + " Q0,0 " + b)
      .attr("fill", "none")
      .attr("stroke", "none")
      .node();
    const dot = svg
      .append("circle")
      .attr("class", "pulse")
      .attr("r", 2.1)
      .attr("fill", "#fff1c8")
      .attr("pointer-events", "none");
    return { dot, path, length: path.getTotalLength(), offset: i / chords.length };
  });
  setText("#scene-title", "Routes exchange tools.");
  setText(
    "#scene-copy",
    "A directed chord layout connects production routes to command families. The arc and ribbon widths encode declared command references across each route’s stages.",
  );
  setText("#metric-a", activeRoutes.length);
  setText("#label-a", "PRODUCTION ROUTES");
  setText("#metric-b", families.length);
  setText("#label-b", "COMMAND FAMILIES");
  setText("#caption", "Directed chord · width = stage command declarations");
  drawLegend(families);
  initialiseRecords(
    routeFamily.map((record, index) => ({ id: String(index), label: record.label })),
    (id) => chooseChord(Number(id)),
  );
  chooseChord(0);
}

function drawForce() {
  const nodes = new Map();
  const ties = new Map();
  for (const route of routes())
    for (const stage of route.stages) {
      for (const tool of stage.tools) {
        if (!commands.has(tool)) continue;
        const owner = "owner:" + stage.agent;
        nodes.set(owner, { id: owner, label: stage.agent, owner: true, r: 9 });
        nodes.set(tool, { id: tool, label: tool, owner: false, r: 4.5 });
        const id = owner + "|" + tool;
        const relation = ties.get(id) || { source: owner, target: tool, count: 0 };
        relation.count++;
        ties.set(id, relation);
      }
    }
  const records = [...nodes.values()];
  const links = [...ties.values()];
  const simulation = d3
    .forceSimulation(records)
    .randomSource(d3.randomLcg(0.41))
    .force(
      "links",
      d3
        .forceLink(links)
        .id((item) => item.id)
        .distance((link) => 62 + 36 / Math.sqrt(link.count)),
    )
    .force("charge", d3.forceManyBody().strength(-260))
    .force("collision", d3.forceCollide((item) => item.r + 4).iterations(2))
    .force("x", d3.forceX(0).strength(0.041))
    .force("y", d3.forceY(0).strength(0.041))
    .stop();
  simulation.tick(reduced.matches ? 300 : 64);
  const lines = svg
    .append("g")
    .selectAll("line")
    .data(links)
    .join("line")
    .attr("stroke", "#d1aa9c")
    .attr("stroke-opacity", 0.28);
  const points = svg
    .append("g")
    .selectAll("circle")
    .data(records)
    .join("circle")
    .attr("class", "force-node")
    .attr("r", (item) => item.r)
    .attr("fill", (item) => (item.owner ? "#f1bf8c" : colour(commands.get(item.id).group)))
    .attr("tabindex", 0)
    .attr("role", "button")
    .attr("aria-label", (item) => "Inspect " + item.label);
  const labels = svg
    .append("g")
    .selectAll("text")
    .data(records.filter((item) => item.owner))
    .join("text")
    .attr("fill", "#eadbc7")
    .attr("font-size", 10)
    .attr("pointer-events", "none")
    .text((item) => item.label);
  const inspect = (id) => {
    const record = nodes.get(id);
    if (!record) return;
    const related = links.filter((link) => link.source.id === id || link.target.id === id);
    recordSelect.value = id;
    setText("#record-type", record.owner ? "STAGE OWNER" : "DECLARED COMMAND");
    setText("#record-title", record.label);
    setText(
      "#record-copy",
      related.map((link) => (link.source.id === id ? link.target.label : link.source.label)).join(" · "),
    );
    setText("#evidence", related.reduce((sum, link) => sum + link.count, 0) + " declared links");
    lines.attr("stroke-opacity", (link) => (related.includes(link) ? 0.85 : 0.09));
    points.attr("opacity", (item) => (item.id === id ? 1 : 0.62));
  };
  points
    .on("click", (_, item) => inspect(item.id))
    .on("keydown", (event, item) => {
      if (event.key === "Enter") inspect(item.id);
    });
  const repaint = () => {
    lines
      .attr("x1", (link) => link.source.x)
      .attr("y1", (link) => link.source.y)
      .attr("x2", (link) => link.target.x)
      .attr("y2", (link) => link.target.y);
    points.attr("cx", (item) => item.x).attr("cy", (item) => item.y);
    labels.attr("x", (item) => item.x + 11).attr("y", (item) => item.y + 4);
  };
  activeForce = () => {
    if (simulation.alpha() <= simulation.alphaMin()) return;
    simulation.tick(2);
    repaint();
  };
  repaint();
  setText("#scene-title", "Owners settle around their tools.");
  setText(
    "#scene-copy",
    "A seeded system of springs and collisions positions the same declared owner-to-tool network.",
  );
  setText("#metric-a", records.length);
  setText("#label-a", "VISIBLE RECORDS");
  setText("#metric-b", links.length);
  setText("#label-b", "DISTINCT LINKS");
  setText("#caption", "D3 force · weighted links · seeded collision solver");
  drawLegend([...new Set(records.filter((item) => !item.owner).map((item) => commands.get(item.id).group))]);
  initialiseRecords(records, inspect);
  if (records.length) inspect(records[0].id);
}

function render() {
  svg.selectAll(":not(title)").remove();
  pulses = [];
  activeForce = null;
  forceButton.hidden = scene !== "bundle";
  if (scene === "bundle") forceLayout ? drawForce() : drawBundle();
  else drawChord();
  svg
    .append("circle")
    .attr("r", 468)
    .attr("fill", "none")
    .attr("stroke", "#463d49")
    .attr("stroke-dasharray", "1 8")
    .attr("stroke-width", 1);
}
sceneButtons.forEach((button, i) =>
  button.addEventListener("click", () => {
    scene = i ? "chord" : "bundle";
    sceneButtons.forEach((item, index) => item.setAttribute("aria-pressed", String(index === i)));
    render();
  }),
);
routeSelect.addEventListener("change", render);
forceButton.addEventListener("click", () => {
  forceLayout = !forceLayout;
  forceButton.setAttribute("aria-pressed", String(forceLayout));
  forceButton.textContent = forceLayout ? "Show radial layout" : "Physics layout";
  render();
});
function updatePlayback() {
  pauseButton.textContent = running ? "Pause" : "Play";
}
pauseButton.addEventListener("click", () => {
  running = !running;
  updatePlayback();
});
document.addEventListener("visibilitychange", () => {
  visible = !document.hidden;
  last = 0;
});
reduced.addEventListener("change", (event) => {
  if (event.matches) {
    running = false;
    updatePlayback();
  }
});
d3.timer((now) => {
  if (last && running && visible) elapsed += Math.min(60, now - last);
  last = now;
  if (!running || !visible) return;
  activeForce?.();
  for (const { path, dot, length, offset } of pulses) {
    const progress = (elapsed / 5700 + offset) % 1;
    const location = path.getPointAtLength(progress * length);
    dot
      .attr("cx", location.x)
      .attr("cy", location.y)
      .attr("opacity", 0.2 + Math.sin(Math.PI * progress) * 0.7);
  }
});
render();
updatePlayback();
