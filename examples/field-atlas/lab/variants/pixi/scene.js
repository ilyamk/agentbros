/* global PIXI */
"use strict";

(async function initialiseAtlas() {
  const data = window.REPO_DATA;
  const host = /** @type {HTMLElement} */ (document.getElementById("viewport"));
  const loading = /** @type {HTMLElement} */ (document.getElementById("loading"));
  if (!data || !window.PIXI) {
    loading.textContent = "The repository snapshot or local PixiJS bundle is missing.";
    return;
  }

  const { Application, Container, Graphics, Text, Particle, ParticleContainer, Texture, Circle } = PIXI;
  const colours = [
    0xffb060, 0x8de0cf, 0xc0c98c, 0xdf957a, 0x83b9d1, 0xb7a3d3, 0xc6dfbd, 0xe6c172, 0x88baa8, 0x849ed5, 0xcd9da4,
    0xc1b9a4,
  ];
  const world = { width: 1200, height: 800 };
  const app = new Application();
  try {
    await app.init({
      width: host.clientWidth,
      height: host.clientHeight,
      background: "#10191b",
      resolution: Math.min(devicePixelRatio, 1.75),
      autoDensity: true,
      antialias: true,
      preference: "webgl",
      autoStart: false,
    });
  } catch (error) {
    loading.textContent = "WebGL is unavailable in this browser. " + error.message;
    return;
  }
  loading.remove();
  host.append(app.canvas);
  app.canvas.setAttribute("role", "img");
  app.canvas.setAttribute("aria-label", "Interactive motion block atlas. Use the record selector for keyboard access.");
  document.getElementById("renderer").textContent = `PIXIJS ${PIXI.VERSION} / ${app.renderer.name.toUpperCase()}`;

  const root = new Container({ isRenderGroup: true });
  app.stage.addChild(root);
  const scenes = new Map();
  const selector = /** @type {HTMLSelectElement} */ (document.getElementById("record-select"));
  const search = /** @type {HTMLInputElement} */ (document.getElementById("record-search"));
  const play = /** @type {HTMLButtonElement} */ (document.getElementById("play"));
  let activeId = "atlas";
  let selectedId = "";
  let elapsed = 0;
  let playing = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  let disposed = false;
  const radians = Math.PI / 180;

  function label(parent, content, x, y, size = 10, colour = 0x8fa69e, align = 0) {
    const text = new Text({
      text: content,
      style: { fontFamily: "Menlo, Consolas, monospace", fontSize: size, fill: colour, letterSpacing: 1 },
    });
    text.anchor.set(align, 0.5);
    text.position.set(x, y);
    text.resolution = 1.5;
    parent.addChild(text);
    return text;
  }

  function at(cx, cy, radius, angle) {
    return { x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius };
  }

  function pathPoint(edge, t) {
    const inv = 1 - t;
    return {
      x: inv * inv * edge.a.x + 2 * inv * t * edge.c.x + t * t * edge.b.x,
      y: inv * inv * edge.a.y + 2 * inv * t * edge.c.y + t * t * edge.b.y,
    };
  }

  function selectRecord(id) {
    const scene = scenes.get(activeId);
    const record = scene.records.find((item) => item.id === id);
    if (!record) return;
    selectedId = id;
    document.getElementById("selection-kind").textContent = record.kind.toUpperCase();
    document.getElementById("selection-title").textContent = record.title;
    document.getElementById("selection-copy").textContent = record.description;
    const tags = document.getElementById("tags");
    tags.replaceChildren(
      ...record.tags.map((tag) => {
        const item = document.createElement("span");
        item.textContent = tag;
        return item;
      }),
    );
    const found = Array.from(selector.options).find((option) => option.value === id);
    if (found) selector.value = id;
    scene.nodes.forEach((node) => {
      node.marker.alpha = node.record.id === id ? 1 : 0.35;
      node.halo.visible = node.record.id === id;
    });
    scene.links.forEach((edge) => {
      edge.graphic.alpha = edge.a.id === id || edge.b.id === id ? 1 : 0.1;
    });
    for (const { point, edge } of scene.packets) {
      point.alpha = edge.a.id === id || edge.b.id === id ? 0.94 : 0.08;
    }
    app.render();
  }

  function addNode(scene, position, record, colour, size) {
    const group = new Container();
    group.position.set(position.x, position.y);
    const halo = new Graphics().circle(0, 0, size + 8).stroke({ width: 1, color: colour, alpha: 0.9 });
    halo.visible = false;
    halo.eventMode = "none";
    const marker = new Graphics()
      .circle(0, 0, size)
      .fill(colour)
      .circle(0, 0, size + 3)
      .stroke({ color: colour, width: 0.7, alpha: 0.45 });
    group.addChild(halo, marker);
    group.eventMode = "static";
    group.hitArea = new Circle(0, 0, Math.max(size + 6, 11));
    group.cursor = "pointer";
    group.on("pointertap", () => selectRecord(record.id));
    scene.layer.addChild(group);
    const node = { ...position, id: record.id, record, group, halo, marker, colour };
    scene.nodes.push(node);
    return node;
  }

  function addLink(scene, a, b, c, colour, opacity, width = 0.6) {
    const graphic = new Graphics()
      .moveTo(a.x, a.y)
      .quadraticCurveTo(c.x, c.y, b.x, b.y)
      .stroke({ color: colour, alpha: opacity, width });
    graphic.eventMode = "none";
    scene.paths.addChild(graphic);
    const edge = { a, b, c, graphic, colour };
    scene.links.push(edge);
    return edge;
  }

  function packets(scene, count) {
    const texture = Texture.WHITE;
    const layer = new ParticleContainer({
      texture,
      blendMode: "add",
      dynamicProperties: { position: true, color: true, rotation: false, vertex: false },
    });
    layer.eventMode = "none";
    scene.layer.addChild(layer);
    for (let i = 0; i < Math.min(count, scene.links.length); i++) {
      const edge = scene.links[(i * 31) % scene.links.length];
      const size = i % 5 === 0 ? 5 : 2.8;
      const point = new Particle({
        texture,
        anchorX: 0.5,
        anchorY: 0.5,
        scaleX: size / texture.width,
        scaleY: size / texture.height,
        tint: edge.colour,
        alpha: 0.8,
        rotation: Math.PI / 4,
      });
      layer.addParticle(point);
      scene.packets.push({ point, edge, offset: i * 0.618, speed: 0.038 + (i % 7) * 0.008 });
    }
  }

  function sceneBase(id) {
    const layer = new Container();
    const paths = new Container();
    paths.eventMode = "none";
    layer.addChild(paths);
    const scene = { id, layer, paths, nodes: [], links: [], packets: [], records: [], scanner: null };
    root.addChild(layer);
    scenes.set(id, scene);
    return scene;
  }

  function makeAtlas() {
    const scene = sceneBase("atlas");
    const cx = 600;
    const cy = 397;
    const grid = new Graphics();
    for (const radius of [95, 160, 225, 294, 320, 350])
      grid.circle(cx, cy, radius).stroke({ color: 0x738e82, alpha: radius === 294 ? 0.35 : 0.13, width: 0.8 });
    for (let i = 0; i < 120; i++) {
      const angle = (i / 120) * Math.PI * 2;
      const a = at(cx, cy, 345, angle);
      const b = at(cx, cy, i % 5 ? 349 : 357, angle);
      grid.moveTo(a.x, a.y).lineTo(b.x, b.y);
    }
    grid.stroke({ color: 0xa9bca9, alpha: 0.45, width: 0.65 });
    scene.paths.addChild(grid);
    label(scene.layer, "158", cx, cy - 18, 49, 0xf1e7cb, 0.5).text = String(data.blocks.length);
    label(scene.layer, "MOTION BLOCKS", cx, cy + 19, 10, 0xc5bfa6, 0.5);
    label(scene.layer, "SHARED TAG TOPOLOGY", cx, cy + 41, 7.5, 0x728c82, 0.5);

    const groups = data.blockGroups.map((group) => ({
      ...group,
      blocks: data.blocks.filter((block) => block.category === group.id),
    }));
    let start = -Math.PI / 2;
    groups.forEach((group, index) => {
      const colour = colours[index % colours.length];
      const span = (group.blocks.length / data.blocks.length) * Math.PI * 2;
      const middle = start + span / 2;
      const sector = new Graphics()
        .arc(cx, cy, 308, start + 0.017, start + span - 0.017)
        .stroke({ width: 4, color: colour, alpha: 0.88 });
      scene.paths.addChild(sector);
      const textPosition = at(cx, cy, 379, middle);
      label(scene.layer, group.id.toUpperCase(), textPosition.x, textPosition.y - 5, 10, colour, 0.5);
      label(
        scene.layer,
        String(group.blocks.length).padStart(2, "0"),
        textPosition.x,
        textPosition.y + 12,
        10,
        0x718a80,
        0.5,
      );
      group.blocks.forEach((block, i) => {
        const angle = start + ((i + 0.5) / group.blocks.length) * span;
        const distance = 207 + (i % 4) * 20 + Math.min(block.tags.length, 6) * 1.5;
        const position = at(cx, cy, distance, angle);
        const record = {
          id: block.id,
          title: block.name,
          kind: "Motion block",
          tags: [block.category, ...block.tags],
          description: `${block.id}. Category ${block.category}. ${block.tags.length} descriptive tags connect this block to related library material.`,
        };
        scene.records.push(record);
        addNode(scene, position, record, colour, 2.3 + Math.min(4, block.tags.length * 0.3));
      });
      start += span;
    });

    const tagCounts = new Map();
    data.blocks.forEach((block) => block.tags.forEach((tag) => tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1)));
    const records = new Map(data.blocks.map((block) => [block.id, block]));
    for (let a = 0; a < scene.nodes.length; a++) {
      const first = scene.nodes[a];
      const firstRecord = records.get(first.id);
      for (let b = a + 1; b < scene.nodes.length; b++) {
        const second = scene.nodes[b];
        const secondRecord = records.get(second.id);
        const shared = firstRecord.tags.filter((tag) => secondRecord.tags.includes(tag));
        if (!shared.length || (shared.length < 2 && !shared.some((tag) => tagCounts.get(tag) <= 8))) continue;
        const control = {
          x: cx + ((first.x + second.x) / 2 - cx) * 0.13,
          y: cy + ((first.y + second.y) / 2 - cy) * 0.13,
        };
        addLink(
          scene,
          first,
          second,
          control,
          first.colour,
          firstRecord.category === secondRecord.category ? 0.14 : 0.23,
          Math.min(1.2, shared.length * 0.35),
        );
      }
    }
    const scanner = new Container();
    scanner.position.set(cx, cy);
    scanner.addChild(
      new Graphics()
        .moveTo(325, 0)
        .lineTo(342, 0)
        .stroke({ width: 2, color: 0xc2e2b1, alpha: 0.9 })
        .circle(335, 0, 4)
        .stroke({ width: 1, color: 0xc2e2b1 }),
    );
    scene.layer.addChild(scanner);
    scene.scanner = scanner;
    packets(scene, 108);
    return scene;
  }

  function makeLoom() {
    const scene = sceneBase("loom");
    const edges = new Map();
    const agentStages = new Map();
    for (const route of data.routes) {
      for (const stage of route.stages) {
        agentStages.set(stage.agent, (agentStages.get(stage.agent) || 0) + 1);
        for (const tool of stage.tools) {
          const key = `${stage.agent}|${tool}`;
          const existing = edges.get(key) || { agent: stage.agent, tool, count: 0, stages: new Set() };
          existing.count++;
          existing.stages.add(stage.id);
          edges.set(key, existing);
        }
      }
    }
    const usedAgents = data.agents.filter((agent) => agentStages.has(agent.id));
    const tools = [...new Set([...edges.values()].map((edge) => edge.tool))].sort();
    label(scene.layer, "CREATIVE OWNERS", 95, 51, 12, 0xffb060);
    label(scene.layer, "DECLARED STAGE TOOLS", 985, 51, 12, 0x8de0cf, 0.5);
    label(scene.layer, "HAND-OFF FABRIC", 600, 373, 24, 0xa3b3a2, 0.5);
    label(
      scene.layer,
      `${data.routes.length} ROUTES / ${data.summary.stages} STAGE OCCURRENCES`,
      600,
      403,
      9,
      0x5c766c,
      0.5,
    );
    const agentNodes = new Map();
    const toolNodes = new Map();
    usedAgents.forEach((agent, i) => {
      const y = 91 + (i / Math.max(1, usedAgents.length - 1)) * 620;
      const x = 280 - Math.sin((i / Math.max(1, usedAgents.length - 1)) * Math.PI) * 72;
      const occurrences = agentStages.get(agent.id);
      const record = {
        id: `agent:${agent.id}`,
        title: agent.id,
        kind: "Film agent",
        tags: [agent.model, ...agent.tools],
        description: `${agent.description} The snapshot assigns this owner to ${occurrences} stage occurrences across ${data.routes.length} routes.`,
      };
      scene.records.push(record);
      const node = addNode(scene, { x, y }, record, 0xffb060, 3.6 + Math.sqrt(occurrences));
      agentNodes.set(agent.id, node);
      label(scene.layer, agent.id, x - 15, y, 8.5, 0xcdba9f, 1);
    });
    tools.forEach((tool, i) => {
      const t = i / Math.max(1, tools.length - 1);
      const y = 80 + t * 647;
      const x = 926 + Math.sin(t * Math.PI) * 72;
      const count = [...edges.values()].filter((edge) => edge.tool === tool).reduce((sum, edge) => sum + edge.count, 0);
      const record = {
        id: `tool:${tool}`,
        title: tool,
        kind: "Declared CLI tool",
        tags: [tool.split(":")[0], `${count} stage references`],
        description: `${tool} appears ${count} times in stage tool declarations. Connections show the responsible film agent on those stages. Repeated route occurrences are counted separately.`,
      };
      scene.records.push(record);
      const node = addNode(scene, { x, y }, record, 0x8de0cf, 2.0 + Math.sqrt(count) * 0.57);
      toolNodes.set(tool, node);
      if (tools.length < 45 || i % 2 === 0) label(scene.layer, tool, x + 13, y, 7.7, 0x8aa99e);
    });
    const sorted = [...edges.values()].sort((a, b) => a.count - b.count);
    sorted.forEach((edge) => {
      const a = agentNodes.get(edge.agent);
      const b = toolNodes.get(edge.tool);
      if (!a || !b) return;
      addLink(
        scene,
        a,
        b,
        { x: 600, y: 394 + ((a.y + b.y) / 2 - 394) * 0.4 },
        edge.count > 5 ? 0xe2b787 : 0x759f92,
        0.1 + Math.min(0.14, edge.count * 0.011),
        0.55 + Math.sqrt(edge.count) * 0.16,
      );
    });
    packets(scene, 140);
    scene.connections = edges.size;
    return scene;
  }

  const atlas = makeAtlas();
  const loom = makeLoom();
  const descriptions = {
    atlas: {
      title: "Motion is a system.",
      copy: "The outer sectors show library categories. Curves connect blocks with two shared tags, or one tag used by eight blocks or fewer.",
      kind: "LIBRARY / SHARED TAG CONNECTIONS",
      source: "Source — docs/library/catalogue.json",
      one: "BLOCKS",
      count: data.blocks.length,
      two: "TAG LINKS",
      links: atlas.links.length,
      method:
        "Node size encodes tag count. Marks show real blocks and relationships; packets illustrate traversal and do not measure runtime usage.",
    },
    loom: {
      title: "From owner to tool.",
      copy: "The left spine contains film agents. The right spine contains the CLI tools declared on their stages. Line weight encodes repeated stage references across routes.",
      kind: "FILM CHAIN / OWNER–TOOL RELATIONSHIPS",
      source: "Source — src/lib/film/chain.ts + .agents/agents/",
      one: "AGENTS",
      count: loom.nodes.filter((node) => node.record.kind === "Film agent").length,
      two: "LINKS",
      links: loom.links.length,
      method:
        "Every edge joins a declared stage owner and CLI tool. Animated routing is illustrative; weights count repository declarations.",
    },
  };

  function populateSelector() {
    const query = search.value.trim().toLowerCase();
    const records = scenes
      .get(activeId)
      .records.filter((record) => [record.id, record.title, ...record.tags].join(" ").toLowerCase().includes(query));
    selector.replaceChildren(
      ...records.map((record) => {
        const option = document.createElement("option");
        option.value = record.id;
        option.textContent = record.title;
        return option;
      }),
    );
    selector.setAttribute("aria-label", `${records.length} repository records`);
    if (records.some((record) => record.id === selectedId)) selector.value = selectedId;
  }

  function changeScene(id) {
    activeId = id;
    selectedId = "";
    const description = descriptions[id];
    scenes.forEach((scene, key) => {
      scene.layer.visible = id === key;
      scene.nodes.forEach((node) => {
        node.halo.visible = false;
        node.marker.alpha = 1;
      });
      scene.links.forEach((edge) => {
        edge.graphic.alpha = 1;
      });
    });
    document.querySelectorAll("button[data-scene]").forEach((button) => {
      const active = button.getAttribute("data-scene") === id;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    document.getElementById("selection-title").textContent = description.title;
    document.getElementById("selection-kind").textContent = "REPOSITORY SNAPSHOT";
    document.getElementById("selection-copy").textContent = description.copy;
    document.getElementById("chart-name").textContent = description.kind;
    document.getElementById("source").textContent = description.source;
    document.getElementById("metric-one-label").textContent = description.one;
    document.getElementById("metric-one").textContent = description.count;
    document.getElementById("metric-two-label").textContent = description.two;
    document.getElementById("metric-two").textContent = description.links;
    document.getElementById("method").textContent = description.method;
    document.getElementById("tags").replaceChildren();
    app.canvas.setAttribute(
      "aria-label",
      `${description.title} ${description.copy} Use the record selector for keyboard access.`,
    );
    search.value = "";
    populateSelector();
    animateScene(0);
    app.render();
  }

  function animateScene(seconds) {
    const scene = scenes.get(activeId);
    for (const { point, edge, speed, offset } of scene.packets) {
      const position = pathPoint(edge, (seconds * speed + offset) % 1);
      point.x = position.x;
      point.y = position.y;
      const focused = !selectedId || edge.a.id === selectedId || edge.b.id === selectedId;
      point.alpha = (focused ? 1 : 0.1) * (0.25 + 0.7 * Math.sin(((seconds * speed + offset) % 1) * Math.PI));
    }
    if (scene.scanner) scene.scanner.rotation = seconds * 0.16;
    scene.nodes.forEach((node, i) => {
      if (node.halo.visible) node.halo.scale.set(1 + Math.sin(seconds * 2 + i) * 0.08);
    });
  }

  function syncPlayback() {
    play.textContent = playing ? "Pause motion" : "Play motion";
    play.setAttribute("aria-pressed", String(playing));
    if (playing && !document.hidden) app.start();
    else app.stop();
  }

  const onTick = (ticker) => {
    elapsed += ticker.deltaMS / 1000;
    animateScene(elapsed);
  };
  app.ticker.add(onTick);
  app.ticker.maxFPS = 60;
  const onVisibility = () => syncPlayback();
  document.addEventListener("visibilitychange", onVisibility);
  play.addEventListener("click", () => {
    playing = !playing;
    syncPlayback();
  });
  document
    .querySelectorAll("button[data-scene]")
    .forEach((button) => button.addEventListener("click", () => changeScene(button.getAttribute("data-scene"))));
  search.addEventListener("input", populateSelector);
  selector.addEventListener("change", () => selectRecord(selector.value));
  const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
  const onPreference = () => {
    if (motionPreference.matches) {
      playing = false;
      syncPlayback();
    }
  };
  motionPreference.addEventListener("change", onPreference);

  function layout() {
    const width = host.clientWidth;
    const height = host.clientHeight;
    app.renderer.resize(width, height);
    const scale = Math.min(width / world.width, height / world.height);
    root.scale.set(scale);
    root.position.set((width - world.width * scale) / 2, (height - world.height * scale) / 2);
    app.render();
  }
  const observer = new ResizeObserver(layout);
  observer.observe(host);
  changeScene("atlas");
  layout();
  syncPlayback();

  window.__PIXI_LAB__ = {
    app,
    scenes,
    selectRecord,
    changeScene,
    metrics: {
      blocks: data.blocks.length,
      tagLinks: atlas.links.length,
      toolLinks: loom.links.length,
      agents: loom.nodes.filter((node) => node.record.kind === "Film agent").length,
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      motionPreference.removeEventListener("change", onPreference);
      app.ticker.remove(onTick);
      app.destroy({ removeView: true, releaseGlobalResources: true }, { children: true });
    },
  };
  window.addEventListener("pagehide", (event) => {
    if (event.persisted) app.stop();
    else window.__PIXI_LAB__.dispose();
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) syncPlayback();
  });
  document.body.dataset.ready = "true";
})().catch((error) => {
  const loading = /** @type {HTMLElement} */ (document.getElementById("loading"));
  if (loading) loading.textContent = error.message;
  console.error(error);
});
