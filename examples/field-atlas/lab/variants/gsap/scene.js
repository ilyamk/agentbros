"use strict";

(() => {
  const data = window.REPO_DATA;
  const gsap = window.gsap;
  const app = /** @type {HTMLElement} */ (document.querySelector("#app"));
  const errors = /** @type {HTMLElement} */ (document.querySelector("#error"));
  if (!data?.routes?.length || !gsap) {
    errors.hidden = false;
    errors.textContent = "The repository snapshot or the local GSAP library could not be loaded.";
    return;
  }

  const namespace = "http://www.w3.org/2000/svg";
  const controls = {
    play: /** @type {HTMLButtonElement} */ (document.querySelector("#play")),
    restart: /** @type {HTMLButtonElement} */ (document.querySelector("#restart")),
    scrub: /** @type {HTMLInputElement} */ (document.querySelector("#scrub")),
    elapsed: /** @type {HTMLOutputElement} */ (document.querySelector("#elapsed")),
    speed: /** @type {HTMLSelectElement} */ (document.querySelector("#speed")),
    route: /** @type {HTMLSelectElement} */ (document.querySelector("#route")),
  };
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const relaySvg = document.querySelector("#relay svg");
  const matrixSvg = document.querySelector("#handoff svg");
  const actorById = new Map(data.agents.map((agent) => [agent.id, agent]));
  const state = { position: 0 };
  let timeline;
  let activeRoute;
  let activeIndex = -1;
  let nodes = [];
  let matrixNodes = [];
  let relayPoints = [];
  let matrixPoints = [];
  let relayMarker;
  let matrixMarker;
  let trace;
  let traceDistances = [];
  let scan;
  let currentScene = "relay";
  let visibilityPaused = false;
  let lastReadout = -1;
  gsap.registerEffect({
    name: "atlasHandoff",
    defaults: { duration: 0.52 },
    effect: (targets, config) =>
      gsap
        .timeline({ defaults: { ease: "power2.out" } })
        .fromTo(targets, { opacity: 1 }, { opacity: 0.24, duration: config.duration * 0.28 })
        .to(targets, { opacity: 1, duration: config.duration * 0.72 }),
  });

  function svg(parent, tag, attributes = {}, text) {
    const element = document.createElementNS(namespace, tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
    if (text !== undefined) element.textContent = text;
    parent.append(element);
    return element;
  }

  function pad(value) {
    return String(Math.floor(value)).padStart(2, "0");
  }

  function isGate(stage) {
    return Boolean(stage.gate && stage.gate !== "none");
  }

  function splitLabel(text, limit = 16) {
    const words = text.split(" ");
    const lines = [""];
    for (const word of words) {
      const last = lines.length - 1;
      if (lines[last] && lines[last].length + word.length + 1 > limit) lines.push(word);
      else lines[last] += `${lines[last] ? " " : ""}${word}`;
    }
    return lines;
  }

  function marker(parent, id) {
    const group = svg(parent, "g", { class: "packet", id, transform: "translate(0 0)" });
    svg(group, "circle", { class: "travel-halo", r: 17 });
    svg(group, "circle", { class: "travel-core", r: 7 });
    svg(group, "circle", { r: 1.5, fill: "#fff" });
    return group;
  }

  function connect(group, points, className) {
    let path = `M${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const next = points[i];
      if (prev.y === next.y) path += ` L${next.x} ${next.y}`;
      else {
        const side = next.x > 470 ? 70 : -70;
        path += ` C${prev.x + side} ${prev.y},${next.x + side} ${next.y},${next.x} ${next.y}`;
      }
    }
    return svg(group, "path", { class: className, d: path });
  }

  function makeRelay(route) {
    relaySvg.replaceChildren();
    const columns = Math.min(7, route.stages.length);
    const rows = Math.ceil(route.stages.length / columns);
    const rowGap = rows > 1 ? Math.min(170, 400 / (rows - 1)) : 0;
    const left = 58;
    const colGap = 126;
    relayPoints = route.stages.map((stage, i) => {
      const row = Math.floor(i / columns);
      const column = row % 2 ? columns - 1 - (i % columns) : i % columns;
      return { x: left + column * colGap, y: 92 + row * rowGap, stage };
    });
    const tracks = svg(relaySvg, "g", { "aria-hidden": "true" });
    connect(tracks, relayPoints, "path-shadow");
    connect(tracks, relayPoints, "path-background");
    trace = connect(tracks, relayPoints, "path-background");
    trace.setAttribute("stroke", "#bf422e");
    trace.setAttribute("style", "stroke:#bf422e;stroke-width:1.5;opacity:.5");
    traceDistances = [0];
    for (let i = 0; i < relayPoints.length - 1; i++) {
      let length = 0;
      let before = pointAt(relayPoints, i, true);
      for (let sample = 1; sample <= 40; sample++) {
        const next = pointAt(relayPoints, i + sample / 40, true);
        length += Math.hypot(next.x - before.x, next.y - before.y);
        before = next;
      }
      traceDistances.push(traceDistances.at(-1) + length);
    }
    trace.setAttribute("stroke-dasharray", String(traceDistances.at(-1)));
    trace.setAttribute("stroke-dashoffset", String(traceDistances.at(-1)));

    for (let row = 0; row < rows; row++) {
      svg(
        relaySvg,
        "text",
        { x: 58, y: 50 + row * rowGap, class: "phase-label" },
        `SEQUENCE ${pad(row * columns + 1)} — ${pad(Math.min((row + 1) * columns, route.stages.length))}`,
      );
      svg(relaySvg, "line", {
        x1: 375,
        x2: 814,
        y1: 47 + row * rowGap,
        y2: 47 + row * rowGap,
        stroke: "#e1e6d9",
        "stroke-width": 0.8,
      });
    }
    nodes = relayPoints.map(({ x, y, stage }, index) => {
      const group = svg(relaySvg, "g", {
        class: "map-node",
        transform: `translate(${x} ${y})`,
        role: "button",
        tabindex: 0,
        "aria-label": `${index + 1}. ${stage.label}. ${stage.agent}${isGate(stage) ? `. ${stage.gate} gate` : ""}`,
        "data-stage": stage.id,
      });
      if (isGate(stage)) group.setAttribute("data-gate", "");
      svg(group, "circle", { class: "node-ring", r: 13.5 });
      if (isGate(stage))
        svg(group, "rect", { class: "node-dot", x: -4, y: -4, width: 8, height: 8, transform: "rotate(45)" });
      else svg(group, "circle", { class: "node-dot", r: 3.9 });
      const label = svg(group, "text", { class: "node-label", x: 0, y: 35, "text-anchor": "middle" });
      splitLabel(stage.label).forEach((text, line) => svg(label, "tspan", { x: 0, dy: line ? 15 : 0 }, text));
      svg(
        group,
        "text",
        { class: "node-id", x: 0, y: -24, "text-anchor": "middle" },
        `${pad(index + 1)} / ${stage.outputCount || 0} OUT`,
      );
      group.addEventListener("click", () => selectStage(index));
      group.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          selectStage(index);
        }
      });
      return group;
    });
    relayMarker = marker(relaySvg, "relay-packet");
  }

  function makeMatrix(route) {
    matrixSvg.replaceChildren();
    const owners = [...new Set(route.stages.map((stage) => stage.agent))];
    const left = 195;
    const right = 887;
    const top = 60;
    const bottom = 478;
    const stepX = (right - left) / Math.max(1, route.stages.length - 1);
    const stepY = (bottom - top) / Math.max(1, owners.length - 1);
    owners.forEach((owner, i) => {
      const y = top + i * stepY;
      svg(matrixSvg, "line", { x1: left - 10, x2: right + 19, y1: y, y2: y, stroke: "#dce3d3", "stroke-width": 0.7 });
      svg(matrixSvg, "text", { x: left - 24, y: y + 3, "text-anchor": "end", class: "axis-label" }, owner);
    });
    matrixPoints = route.stages.map((stage, index) => ({
      x: left + index * stepX,
      y: top + owners.indexOf(stage.agent) * stepY,
      stage,
    }));
    const track = svg(matrixSvg, "g", { "aria-hidden": "true", fill: "none" });
    matrixPoints.forEach((point, index) => {
      svg(track, "line", {
        x1: point.x,
        x2: point.x,
        y1: top - 18,
        y2: bottom + 21,
        stroke: "#e2e7db",
        "stroke-width": 0.6,
      });
      const label = svg(
        matrixSvg,
        "text",
        { class: "axis-label", x: point.x, y: bottom + 39, transform: `rotate(54 ${point.x} ${bottom + 39})` },
        `${pad(index + 1)} ${point.stage.id}`,
      );
      label.setAttribute("font-size", 8);
      if (index < 1) return;
      const before = matrixPoints[index - 1];
      const mid = (point.x + before.x) / 2;
      svg(track, "path", {
        d: `M${before.x} ${before.y} C${mid} ${before.y},${mid} ${point.y},${point.x} ${point.y}`,
        stroke: isGate(point.stage) ? "#d4ac98" : "#9cac91",
        "stroke-width": 1.2,
      });
    });
    scan = svg(matrixSvg, "g", { "aria-hidden": "true" });
    svg(scan, "rect", { x: -10, y: top - 18, width: 20, height: bottom - top + 39, fill: "#bf422e", opacity: 0.06 });
    svg(scan, "line", {
      x1: 0,
      x2: 0,
      y1: top - 18,
      y2: bottom + 21,
      stroke: "#bf422e",
      "stroke-width": 0.8,
      opacity: 0.4,
    });
    matrixNodes = matrixPoints.map(({ x, y, stage }, index) => {
      const group = svg(matrixSvg, "g", {
        class: "map-node",
        transform: `translate(${x} ${y})`,
        tabindex: 0,
        role: "button",
        "aria-label": `${index + 1}. ${stage.label}. ${stage.agent}`,
        "data-stage": stage.id,
      });
      if (isGate(stage)) group.setAttribute("data-gate", "");
      svg(group, "circle", { class: "node-ring", r: 7.7 });
      if (isGate(stage))
        svg(group, "rect", { class: "node-dot", x: -2.5, y: -2.5, width: 5, height: 5, transform: "rotate(45)" });
      else svg(group, "circle", { class: "node-dot", r: 2.4 });
      group.addEventListener("click", () => selectStage(index));
      group.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          selectStage(index);
        }
      });
      return group;
    });
    matrixMarker = marker(matrixSvg, "matrix-packet");
    svg(matrixSvg, "text", { class: "phase-label", x: 195, y: 22 }, "ACTOR OWNERSHIP / SOURCE ORDER →");
  }

  function inspect(index) {
    const stage = activeRoute.stages[index];
    const agent = actorById.get(stage.agent);
    document.querySelector("#stage-number").textContent = pad(index + 1);
    document.querySelector("#stage-total").textContent = `/ ${pad(activeRoute.stages.length)}`;
    document.querySelector("#stage-title").textContent = stage.label;
    document.querySelector("#stage-purpose").textContent =
      stage.purpose || `The ${stage.id} step is owned by ${stage.agent}.`;
    document.querySelector("#stage-agent").textContent = stage.agent;
    document.querySelector("#stage-evidence").textContent =
      `${stage.outputCount} outputs · ${stage.dependencies.length} dependencies` +
      (stage.fanOutCount ? ` · ${stage.fanOutCount} parallel lanes` : "") +
      (stage.returnsTo ? ` · review returns to ${stage.returnsTo}` : "");
    document.querySelector("#agent-model").textContent = agent?.model
      ? `${agent.model} / ${stage.action}`
      : stage.action;
    const gate = /** @type {HTMLElement} */ (document.querySelector("#gate-tag"));
    gate.hidden = !isGate(stage);
    gate.textContent = `${stage.gate} decision gate`;
    const tools = document.querySelector("#stage-tools");
    tools.replaceChildren();
    const names = stage.tools?.length ? stage.tools : agent?.tools || [];
    names.forEach((name) => {
      const tool = document.createElement("code");
      tool.textContent = name;
      tools.append(tool);
    });
    if (!names.length) {
      const label = document.createElement("span");
      label.style.font = "10px var(--mono)";
      label.textContent = "Human review";
      tools.append(label);
    }
  }

  function pointAt(points, position, curve) {
    const index = Math.min(points.length - 1, Math.floor(position));
    const next = points[Math.min(points.length - 1, index + 1)];
    const current = points[index];
    const fraction = position - index;
    let x = current.x + (next.x - current.x) * fraction;
    let y = current.y + (next.y - current.y) * fraction;
    if (curve && current.y !== next.y) {
      const side = current.x > 470 ? 70 : -70;
      x += 3 * (1 - fraction) * fraction * side;
      const cubic = fraction * fraction * (3 - 2 * fraction);
      y = current.y + (next.y - current.y) * cubic;
    }
    return { x, y };
  }

  function update() {
    const p = state.position;
    const index = Math.min(activeRoute.stages.length - 1, Math.round(p));
    const a = pointAt(relayPoints, p, true);
    const b = pointAt(matrixPoints, p, false);
    gsap.set(relayMarker, { x: a.x, y: a.y });
    gsap.set(matrixMarker, { x: b.x, y: b.y });
    gsap.set(scan, { x: b.x });
    const lower = Math.floor(p);
    const upper = Math.min(traceDistances.length - 1, lower + 1);
    const travelled = traceDistances[lower] + (traceDistances[upper] - traceDistances[lower]) * (p - lower);
    trace.setAttribute("stroke-dashoffset", String(traceDistances.at(-1) - travelled));
    if (index !== activeIndex) {
      activeIndex = index;
      [nodes, matrixNodes].forEach((list) =>
        list.forEach((node, i) => {
          node.toggleAttribute("data-active", i === index);
          node.toggleAttribute("data-past", i < index);
        }),
      );
      inspect(index);
    }
    if (timeline) {
      const frame = Math.floor(timeline.time() * 20);
      if (frame !== lastReadout) {
        lastReadout = frame;
        controls.scrub.value = String(Math.round(timeline.progress() * 1000));
        controls.elapsed.value = `${pad(timeline.time())} / ${pad(timeline.duration())}`;
      }
    }
  }

  function syncPlay() {
    const paused = timeline.paused();
    controls.play.innerHTML = paused
      ? 'Play <span aria-hidden="true">▶</span>'
      : 'Pause <span aria-hidden="true">Ⅱ</span>';
    controls.play.setAttribute("aria-label", paused ? "Play animation" : "Pause animation");
    app.dataset.playing = String(!paused);
  }

  function selectStage(index) {
    timeline.pause();
    timeline.seek(`stage-${index}`, false);
    update();
    inspect(index);
    syncPlay();
  }

  function build(routeId) {
    timeline?.kill();
    activeRoute = data.routes.find((route) => route.id === routeId) || data.routes[0];
    activeIndex = -1;
    lastReadout = -1;
    state.position = 0;
    makeRelay(activeRoute);
    makeMatrix(activeRoute);
    const stages = activeRoute.stages;
    const actorCount = new Set(stages.map((stage) => stage.agent)).size;
    const gateCount = stages.filter(isGate).length;
    const handoffs = stages.slice(1).filter((stage, index) => stage.agent !== stages[index].agent).length;
    document.querySelector("#order-count").textContent = `${pad(stages.length)} STAGES / ${pad(gateCount)} GATES`;
    document.querySelector("#facts").textContent =
      `${actorCount} owners · ${handoffs} actor handoffs · ${gateCount} decision gates · ${activeRoute.label}`;

    timeline = gsap.timeline({
      paused: true,
      repeat: -1,
      repeatDelay: 0.7,
      defaults: { ease: "power2.inOut" },
      onUpdate: update,
    });
    let start = 0;
    stages.forEach((stage, index) => {
      const hold = stage.gate === "user" ? 0.98 : stage.gate === "critic" ? 0.71 : 0.35;
      const travel = stage.fanOutCount ? 0.96 : 0.74;
      timeline.addLabel(`stage-${index}`, start);
      if (index < stages.length - 1) timeline.to(state, { position: index + 1, duration: travel }, start + hold);
      const pulse = nodes[index].querySelector(".node-ring");
      timeline.add(gsap.effects.atlasHandoff(pulse, { duration: isGate(stage) ? 0.61 : 0.39 }), start);
      start += hold + travel;
    });
    timeline.to({}, { duration: 0.66 }, start);
    timeline.timeScale(Number(controls.speed.value));
    update();
    if (!reduced.matches && !document.hidden) timeline.play();
    syncPlay();
  }

  data.routes.forEach((route) => {
    const option = document.createElement("option");
    option.value = route.id;
    option.textContent = route.label;
    controls.route.append(option);
  });
  controls.route.addEventListener("change", () => build(controls.route.value));
  controls.play.addEventListener("click", () => {
    timeline.paused(!timeline.paused());
    syncPlay();
  });
  controls.restart.addEventListener("click", () => {
    timeline.restart();
    syncPlay();
  });
  controls.scrub.addEventListener("input", () => {
    timeline.pause();
    timeline.progress(Number(controls.scrub.value) / 1000, false);
    update();
    syncPlay();
  });
  controls.speed.addEventListener("change", () => timeline.timeScale(Number(controls.speed.value)));
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  tabs.forEach((tab) =>
    tab.addEventListener("click", () => {
      currentScene = tab.getAttribute("aria-controls");
      tabs.forEach((item) => item.setAttribute("aria-selected", String(item === tab)));
      document.querySelectorAll('[role="tabpanel"]').forEach((panel) => {
        if (panel instanceof HTMLElement) panel.hidden = panel.id !== currentScene;
      });
      document.querySelector("#scene-label").textContent =
        currentScene === "relay" ? "ONE ROUTE. EVERY HANDOFF." : "EVERY STAGE HAS AN OWNER.";
    }),
  );
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      visibilityPaused = !timeline.paused();
      timeline.pause();
    } else if (visibilityPaused) timeline.play();
    syncPlay();
  });
  reduced.addEventListener("change", (event) => {
    if (event.matches) {
      timeline.pause();
      syncPlay();
    }
  });
  window.addEventListener("pagehide", () => timeline.kill());
  build(data.routes[0].id);
  window.__GSAP_STUDY__ = {
    get route() {
      return activeRoute;
    },
    get timeline() {
      return timeline;
    },
    get index() {
      return activeIndex;
    },
    get scene() {
      return currentScene;
    },
    version: gsap.version,
  };
})();
