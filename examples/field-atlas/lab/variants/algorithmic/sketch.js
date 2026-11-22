/* global p5 */
"use strict";

const repo = window.REPO_DATA;
const groups = [...repo.commandGroups].sort((a, b) => b.count - a.count);
const palette = [
  "#bcea91",
  "#80d8cf",
  "#77bedf",
  "#c4bcf1",
  "#dfb9db",
  "#eca98a",
  "#e7cf86",
  "#a6c3b2",
  "#81a5cc",
  "#c29e85",
  "#a1c883",
  "#ccc2a3",
  "#cfdbca",
];
const defaults = { seed: 481905, speed: 1, tension: 45 };
const params = { ...defaults };
const state = {
  scene: 0,
  playing: !matchMedia("(prefers-reduced-motion: reduce)").matches,
  time: 0,
  selectedGroup: 0,
  selectedStage: 0,
  route: 0,
};
const holder = document.getElementById("canvas-holder");
const routeSelect = document.getElementById("route");
repo.routes.forEach((route, index) => {
  const option = document.createElement("option");
  option.value = index;
  option.textContent = route.label;
  routeSelect.append(option);
});
document.getElementById("snapshot").textContent = `${repo.summary.commands} commands · ${repo.summary.agents} agents`;

function textElement(parent, tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  parent.append(element);
  return element;
}

function inspect() {
  const details = document.getElementById("details");
  details.replaceChildren();
  if (state.scene === 0) {
    const group = groups[state.selectedGroup];
    textElement(details, "strong", String(group.count));
    textElement(details, "h3", group.label || group.id);
    const commands = repo.commands.filter((command) => command.group === group.id);
    textElement(
      details,
      "p",
      commands
        .slice(0, 7)
        .map((command) => command.id)
        .join(" · "),
    );
    textElement(details, "p", `${((group.count / repo.summary.commands) * 100).toFixed(1)}% of declared commands`);
  } else {
    const stage = repo.routes[state.route].stages[state.selectedStage];
    textElement(details, "strong", String(state.selectedStage + 1).padStart(2, "0"));
    textElement(details, "h3", stage.label);
    textElement(details, "p", `${stage.agent} · ${stage.action} · ${stage.gate} gate`);
    textElement(details, "p", stage.purpose || "Declared stage in the production route.");
    textElement(details, "p", stage.tools.length ? stage.tools.join(" · ") : "No tools declared for this stage.");
  }
  const selector = textElement(details, "select", "");
  selector.setAttribute("aria-label", state.scene === 0 ? "Inspect command group" : "Inspect stage");
  const records = state.scene === 0 ? groups : repo.routes[state.route].stages;
  records.forEach((record, index) => {
    const option = textElement(selector, "option", record.label || record.id);
    option.value = index;
    option.selected = index === (state.scene === 0 ? state.selectedGroup : state.selectedStage);
  });
  selector.addEventListener("change", () => {
    if (state.scene === 0) state.selectedGroup = Number(selector.value);
    else state.selectedStage = Number(selector.value);
    inspect();
    if (!state.playing) window.currents?.redraw();
  });
}

const sketch = new p5((p) => {
  const W = 1200;
  const H = 860;
  let plate;
  let riverTracks = [];
  let stageNodes = [];
  let hits = [];
  let frameSample = 0;
  const colour = (hex, alpha) => {
    const c = p.color(hex);
    c.setAlpha(alpha);
    return c;
  };

  function lineOfPoints(points) {
    p.beginShape();
    points.forEach((point) => p.vertex(point.x, point.y));
    p.endShape();
  }

  function establish() {
    p.randomSeed(params.seed);
    p.noiseSeed(params.seed);
    riverTracks = [];
    hits = [];
    plate?.remove();
    plate = p.createGraphics(W, H);
    plate.pixelDensity(1);
    plate.background("#0c1214");
    plate.textFont("monospace");
    plate.noFill();
    plate.stroke("#1c302f");
    plate.strokeWeight(0.6);
    for (let x = 42; x < W - 25; x += 54) plate.line(x, 65, x, 804);
    for (let y = 80; y < 805; y += 54) plate.line(42, y, W - 25, y);
    if (state.scene === 0) makeRivers();
    else makeAnatomy();
    inspect();
    if (!state.playing) p.redraw();
  }

  function makeRivers() {
    const count = groups.length;
    const total = groups.reduce((sum, group) => sum + group.count, 0);
    let offset = 100;
    const widthScale = 570 / total;
    groups.forEach((group, index) => {
      const height = group.count * widthScale;
      const left = offset + height / 2;
      offset += height + 6;
      const right = 115 + index * (620 / (count - 1));
      const twist = Math.sin(index * 1.9 + 0.3) * 75;
      const build = (strand) => {
        const spread = (strand - (group.count - 1) / 2) * widthScale;
        return Array.from({ length: 101 }, (_, sample) => {
          const u = sample / 100;
          const s = u * u * (3 - 2 * u);
          const envelope = Math.sin(Math.PI * u);
          const x = 105 + u * 850;
          const centre = left * (1 - s) + right * s;
          const undulation = Math.sin(u * Math.PI * 2.1 + index * 0.59) * envelope * (35 + params.tension * 0.4);
          const field = (p.noise(index * 0.4, u * 2.6) - 0.5) * envelope * params.tension * 0.8;
          const y = centre + spread * (1 - 0.82 * s) + undulation + field + twist * envelope;
          return { x, y };
        });
      };
      const tracks = Array.from({ length: group.count }, (_, strand) => build(strand));
      const centre = build((group.count - 1) / 2);
      riverTracks.push({ index, tracks, centre, count: group.count, left, right });
      plate.stroke(colour(palette[index], 69));
      plate.strokeWeight(0.52);
      tracks.forEach((points) => {
        plate.beginShape();
        points.forEach(({ x, y }) => plate.vertex(x, y));
        plate.endShape();
      });
      plate.stroke(colour(palette[index], 145));
      plate.strokeWeight(1);
      plate.line(80, left - height / 2, 80, left + height / 2);
      plate.line(80, left, 105, left);
      plate.line(955, right, 983, right);
      plate.noStroke();
      plate.fill(palette[index]);
      plate.textSize(11);
      plate.textAlign(p.LEFT, p.CENTER);
      plate.text(group.id.toUpperCase(), 997, right - 6);
      plate.fill("#8daba8");
      plate.textSize(9);
      plate.text(`${group.count} COMMAND${group.count === 1 ? "" : "S"}`, 997, right + 10);
      plate.noFill();
      hits.push({ x: 1050, y: right, index });
    });
    plate.noStroke();
    plate.fill("#bcea91");
    plate.textSize(10);
    plate.text("COMMAND VOLUME", 80, 53);
    plate.fill("#8daba8");
    plate.text("ONE STRAND / ONE DECLARED COMMAND", 80, 833);
    plate.text("GROUPED BY COMMAND CATALOGUE", 785, 833);
  }

  function makeAnatomy() {
    const route = repo.routes[state.route];
    const count = route.stages.length;
    const cx = 574;
    const cy = 439;
    stageNodes = route.stages.map((stage, index) => {
      const angle = -Math.PI * 0.88 + (index / Math.max(1, count - 1)) * Math.PI * 1.76;
      const radial = 250 + 28 * Math.sin(index * 0.7) + stage.tools.length * 1.8;
      return { stage, index, angle, x: cx + Math.cos(angle) * radial, y: cy + Math.sin(angle) * radial };
    });
    plate.push();
    plate.translate(cx, cy);
    plate.stroke("#273e3c");
    plate.strokeWeight(0.7);
    [108, 196, 272, 352].forEach((radius) => plate.circle(0, 0, radius * 2));
    for (let i = 0; i < 180; i++) {
      const a = (i / 180) * p.TWO_PI;
      const r = i % 5 === 0 ? 361 : 356;
      plate.line(Math.cos(a) * 352, Math.sin(a) * 352, Math.cos(a) * r, Math.sin(a) * r);
    }
    plate.pop();
    for (let i = 1; i < count; i++) {
      const previous = stageNodes[i - 1];
      const node = stageNodes[i];
      plate.noFill();
      plate.stroke("#7bada069");
      plate.strokeWeight(1);
      plate.bezier(
        previous.x,
        previous.y,
        previous.x * 0.7 + cx * 0.3,
        previous.y * 0.7 + cy * 0.3,
        node.x * 0.7 + cx * 0.3,
        node.y * 0.7 + cy * 0.3,
        node.x,
        node.y,
      );
    }
    stageNodes.forEach(({ x, y, angle, index, stage }) => {
      const ink = palette[index % palette.length];
      const gate = stage.gate !== "none";
      plate.stroke(colour(ink, 75));
      plate.strokeWeight(0.65);
      const toolCount = stage.tools.length;
      for (let tool = 0; tool < toolCount; tool++) {
        const diverge = angle + (tool - (toolCount - 1) / 2) * 0.065;
        const length = 35 + p.random(18, 63) + params.tension * 0.28;
        const tx = x + Math.cos(diverge) * length;
        const ty = y + Math.sin(diverge) * length;
        plate.noFill();
        plate.bezier(
          x,
          y,
          x + Math.cos(diverge - 0.25) * length * 0.5,
          y + Math.sin(diverge - 0.25) * length * 0.5,
          tx - Math.cos(diverge + 0.2) * length * 0.25,
          ty - Math.sin(diverge + 0.2) * length * 0.25,
          tx,
          ty,
        );
        plate.noStroke();
        plate.fill(colour(ink, 155));
        plate.circle(tx, ty, 2.5);
        plate.stroke(colour(ink, 75));
      }
      plate.stroke(colour(ink, 125));
      plate.strokeWeight(0.8);
      plate.fill("#0c1214");
      plate.circle(x, y, gate ? 17 : 10);
      if (gate) plate.circle(x, y, 24);
      plate.noStroke();
      plate.fill(ink);
      plate.circle(x, y, stage.tools.length ? 4 + Math.min(4, stage.tools.length / 4) : 3);
      const labelX = cx + Math.cos(angle) * 414;
      const labelY = cy + Math.sin(angle) * 375;
      plate.stroke("#4a696154");
      plate.line(x, y, cx + Math.cos(angle) * 389, cy + Math.sin(angle) * 352);
      plate.noStroke();
      plate.fill(ink);
      plate.textSize(10);
      plate.textAlign(Math.cos(angle) > 0 ? p.LEFT : p.RIGHT, p.CENTER);
      plate.text(`${String(index + 1).padStart(2, "0")} ${stage.label}`, labelX, labelY);
      hits.push({ x, y, index });
    });
    plate.textAlign(p.CENTER, p.CENTER);
    plate.noStroke();
    plate.fill("#bcea91");
    plate.textSize(13);
    plate.text(route.label.toUpperCase(), cx, cy - 22);
    plate.fill("#d5e3d8");
    plate.textSize(49);
    plate.text(count, cx, cy + 24);
    plate.fill("#8daba8");
    plate.textSize(10);
    plate.text("ORDERED STAGES", cx, cy + 63);
    plate.textAlign(p.LEFT, p.CENTER);
    plate.text("APERTURE = APPROVAL OR CHECK GATE", 80, 833);
    plate.text("BRANCH = DECLARED TOOL", 825, 833);
  }

  p.setup = () => {
    const canvas = p.createCanvas(Math.min(holder.clientWidth, 1200), (Math.min(holder.clientWidth, 1200) * H) / W);
    canvas.parent(holder);
    canvas.attribute("role", "img");
    canvas.attribute("aria-label", "Procedural command rivers. Select a river to inspect source values.");
    p.pixelDensity(Math.min(devicePixelRatio, 1.5));
    p.frameRate(40);
    p.textFont("monospace");
    establish();
    if (!state.playing) p.noLoop();
  };

  p.draw = () => {
    if (state.playing) state.time += (Math.min(p.deltaTime, 80) / 1000) * params.speed;
    p.background("#0c1214");
    p.push();
    p.scale(p.width / W, p.height / H);
    p.image(plate, 0, 0, W, H);
    if (state.scene === 0) {
      riverTracks.forEach(({ index, tracks, centre }) => {
        const selected = index === state.selectedGroup;
        if (selected) {
          p.noFill();
          p.stroke(colour(palette[index], 130));
          p.strokeWeight(1.2);
          lineOfPoints(centre);
        }
        tracks.forEach((points, strand) => {
          const phase = (state.time * (0.035 + index * 0.0012) + strand / tracks.length + index * 0.17) % 1;
          const cursor = phase * (points.length - 1);
          const at = Math.floor(cursor);
          const next = Math.min(at + 1, points.length - 1);
          const x = p.lerp(points[at].x, points[next].x, cursor - at);
          const envelope = Math.sin(Math.PI * phase);
          const fieldBeat = (1 + Math.sin(state.time * 0.89 - phase * 4.8)) * 0.5;
          const drift = (p.noise(index * 0.38, phase * 3.1, state.time * 0.23) - 0.5) * envelope * (selected ? 42 : 19);
          const centreY = centre[at].y;
          const originalY = p.lerp(points[at].y, points[next].y, cursor - at);
          const y = p.lerp(originalY, centreY, fieldBeat ** 4 * envelope * 0.62) + drift;
          p.stroke(colour(palette[index], selected ? 240 : 135));
          p.strokeWeight(selected ? 1.7 : 1.1);
          p.line(x - 4, y, x + 1.5, y);
        });
        if (selected) {
          p.noStroke();
          p.fill(palette[index]);
          p.rect(979, centre[centre.length - 1].y - 17, 3, 34);
        }
      });
      p.noStroke();
      p.fill("#c5dec9");
      p.textSize(57);
      p.textAlign(p.LEFT, p.BOTTOM);
      p.text(repo.summary.commands, 75, 803);
      p.textSize(10);
      p.fill("#8daba8");
      p.text("DECLARED COMMANDS", 210, 790);
    } else {
      const selected = stageNodes[state.selectedStage];
      if (selected) {
        const pulse = 1.8 * Math.sin(state.time * 2.1);
        p.noFill();
        p.stroke(palette[selected.index % palette.length]);
        p.strokeWeight(1.2);
        p.circle(selected.x, selected.y, 36 + pulse);
        p.circle(selected.x, selected.y, 42 + pulse);
      }
      const phase = (state.time * 0.7) % Math.max(1, stageNodes.length - 1);
      const before = stageNodes[Math.floor(phase)];
      const after = stageNodes[Math.min(Math.floor(phase) + 1, stageNodes.length - 1)];
      const t = phase % 1;
      const cx = 574;
      const cy = 439;
      const x = p.bezierPoint(before.x, before.x * 0.7 + cx * 0.3, after.x * 0.7 + cx * 0.3, after.x, t);
      const y = p.bezierPoint(before.y, before.y * 0.7 + cy * 0.3, after.y * 0.7 + cy * 0.3, after.y, t);
      p.noStroke();
      p.fill("#ddf5b7");
      p.circle(x, y, 5);
      p.fill(colour("#bcea91", 40));
      p.circle(x, y, 18);
    }
    p.pop();
    if (++frameSample % 20 === 0) document.getElementById("fps").textContent = p.frameRate().toFixed(0);
  };

  p.mouseClicked = () => {
    const x = (p.mouseX / p.width) * W;
    const y = (p.mouseY / p.height) * H;
    if (x < 0 || x > W || y < 0 || y > H) return;
    if (state.scene === 0) {
      let best = Infinity;
      riverTracks.forEach(({ index, centre, right }) => {
        const at = Math.round(p.constrain((x - 105) / 850, 0, 1) * 100);
        const distance = x > 970 ? Math.abs(right - y) : Math.abs(centre[at].y - y);
        if (distance < best) {
          best = distance;
          state.selectedGroup = index;
        }
      });
    } else {
      const match = hits.reduce(
        (best, hit) =>
          p.dist(hit.x, hit.y, x, y) < best.distance
            ? { index: hit.index, distance: p.dist(hit.x, hit.y, x, y) }
            : best,
        { index: -1, distance: 45 },
      );
      if (match.index >= 0) state.selectedStage = match.index;
    }
    inspect();
    if (!state.playing) p.redraw();
  };

  p.windowResized = () => {
    const w = Math.min(holder.clientWidth, 1200);
    p.resizeCanvas(w, (w * H) / W);
    if (!state.playing) p.redraw();
  };
  window.currents = {
    regenerate: establish,
    redraw: () => p.redraw(),
    play: () => (state.playing ? p.loop() : p.noLoop()),
  };
});

function regenerate() {
  const input = document.getElementById("seed");
  params.seed = Math.max(1, Math.min(999999, Math.round(Number(input.value) || defaults.seed)));
  input.value = params.seed;
  state.time = 0;
  window.currents?.regenerate();
}

document.querySelectorAll("[data-scene]").forEach((button) =>
  button.addEventListener("click", () => {
    state.scene = Number(button.dataset.scene);
    document
      .querySelectorAll("[data-scene]")
      .forEach((tab) => tab.setAttribute("aria-pressed", String(tab === button)));
    document.getElementById("route-label").hidden = state.scene === 0;
    document.getElementById("scene-title").textContent =
      state.scene === 0 ? "The command watershed" : "A branching production specimen";
    document.getElementById("source-path").textContent =
      state.scene === 0 ? "src/lib/cli/commands.ts" : "src/lib/film/chain.ts + routes";
    document.getElementById("encoding").textContent =
      state.scene === 0
        ? "Band width encodes command count. Select a river to inspect its commands."
        : "Stages retain route order. Apertures mark gates; branches represent declared tools. Select a stage.";
    regenerate();
  }),
);
routeSelect.addEventListener("change", () => {
  state.route = Number(routeSelect.value);
  state.selectedStage = 0;
  regenerate();
});
document.getElementById("seed").addEventListener("change", regenerate);
document.getElementById("previous").addEventListener("click", () => {
  document.getElementById("seed").value = Math.max(1, params.seed - 1);
  regenerate();
});
document.getElementById("next").addEventListener("click", () => {
  document.getElementById("seed").value = Math.min(999999, params.seed + 1);
  regenerate();
});
document.getElementById("random").addEventListener("click", () => {
  const array = new Uint32Array(1);
  crypto.getRandomValues(array);
  document.getElementById("seed").value = 1 + (array[0] % 999999);
  regenerate();
});
document.getElementById("tension").addEventListener("input", (event) => {
  params.tension = Number(event.target.value);
  document.getElementById("tension-output").textContent = `${params.tension}%`;
  regenerate();
});
document.getElementById("speed").addEventListener("input", (event) => {
  params.speed = Number(event.target.value);
  document.getElementById("speed-output").textContent = `${params.speed.toFixed(1)}×`;
});
document.getElementById("play").addEventListener("click", () => {
  state.playing = !state.playing;
  document.getElementById("play").textContent = state.playing ? "Pause" : "Play";
  window.currents.play();
});
document.getElementById("play").textContent = state.playing ? "Pause" : "Play";
document.getElementById("reset").addEventListener("click", () => {
  Object.assign(params, defaults);
  document.getElementById("seed").value = defaults.seed;
  document.getElementById("tension").value = defaults.tension;
  document.getElementById("tension-output").textContent = `${defaults.tension}%`;
  document.getElementById("speed").value = defaults.speed;
  document.getElementById("speed-output").textContent = "1.0×";
  regenerate();
});
document
  .getElementById("export")
  .addEventListener("click", () => sketch.saveCanvas(`agentbros-currents-${params.seed}`, "png"));
document.addEventListener("visibilitychange", () => (document.hidden ? sketch.noLoop() : window.currents.play()));
