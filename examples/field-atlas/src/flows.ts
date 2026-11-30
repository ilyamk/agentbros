import {
  W,
  H,
  TAU,
  fieldAngle,
  clamp,
  mod,
  seeded,
  plate,
  label,
  glow,
  grid,
  dot,
  cubicAt,
  cubicPath,
  type Cubic,
  type Frame,
  type Hit,
  type Point,
  type Route,
  type Scene,
  type Stage,
} from "./core";

interface WorkflowNode {
  stage: Stage;
  index: number;
  x: number;
  y: number;
  row: number;
}
interface WorkflowEdge {
  curve: Cubic;
  kind: "ordered" | "artefact" | "return";
  from: number;
  to: number;
  phase: number;
}
interface Workflow {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  parallel: { x: number; y: number; source: WorkflowNode; lane: number }[];
  rows: number;
  rowGap: number;
}
const workflowCache = new WeakMap<Route, Workflow>();
const capacity = (row: number) => (row % 2 === 0 ? 3 : 2);

function workflow(route: Route): Workflow {
  const memory = workflowCache.get(route);
  if (memory) return memory;
  let rows = 9;
  for (let slots = 23; slots < route.stages.length; rows++) slots += capacity(rows);
  const rowGap = 744 / (rows - 1);
  let ordinal = 0;
  const nodes: WorkflowNode[] = [];
  for (let row = 0; row < rows && ordinal < route.stages.length; row++) {
    const count = Math.min(capacity(row), route.stages.length - ordinal);
    for (let column = 0; column < count; column++) {
      const stage = route.stages[ordinal];
      const x = count === 1 ? 540 : count === 2 ? 340 + column * 383 : 250 + column * 289;
      nodes.push({ stage, index: ordinal, x, y: 105 + row * rowGap, row });
      ordinal++;
    }
  }
  const rng = seeded(16423);
  const edges: WorkflowEdge[] = [];
  const connect = (a: WorkflowNode, b: WorkflowNode, kind: WorkflowEdge["kind"]) => {
    const same = a.row === b.row;
    const direction = b.x >= a.x ? 1 : -1;
    const spread = kind === "return" ? 1020 : a.x + direction * 130;
    const curve: Cubic =
      kind === "return"
        ? [
            { x: a.x + 88, y: a.y },
            { x: spread, y: a.y + 2 },
            { x: spread, y: b.y - 14 },
            { x: b.x + 89, y: b.y },
          ]
        : same
          ? [
              { x: a.x + direction * 88, y: a.y + 4 },
              { x: a.x + direction * 134, y: a.y - 68 },
              { x: b.x - direction * 134, y: b.y - 53 },
              { x: b.x - direction * 88, y: b.y + 4 },
            ]
          : [
              { x: a.x, y: a.y + 25 },
              { x: a.x, y: a.y + 72 + 8 * Math.max(0, b.row - a.row - 1) },
              { x: b.x, y: b.y - 64 },
              { x: b.x, y: b.y - 24 },
            ];
    edges.push({ curve, kind, from: a.index, to: b.index, phase: rng() });
  };
  for (const node of nodes) {
    const next = nodes[node.index + 1];
    if (next) connect(node, next, "ordered");
    for (const id of node.stage.dependencies) {
      const sender = nodes.find((other) => other.stage.id === id);
      if (sender && sender.index !== node.index - 1) connect(sender, node, "artefact");
    }
    const returnNode = nodes.find((other) => other.stage.id === node.stage.returnsTo);
    if (returnNode) connect(node, returnNode, "return");
  }
  const parallel = nodes.flatMap((node) =>
    Array.from({ length: node.stage.fanOutCount }, (_, lane) => ({
      x: 105 + (lane * 836) / Math.max(1, node.stage.fanOutCount - 1),
      y: node.y + 56,
      source: node,
      lane: lane + 1,
    })),
  );
  const result = { nodes, edges, parallel, rows, rowGap };
  workflowCache.set(route, result);
  return result;
}

function strand(curve: Cubic, offset: number): Cubic {
  const [a, b, c, d] = curve;
  return [
    { x: a.x + offset * 0.42, y: a.y },
    { x: b.x + offset * 4, y: b.y + offset },
    { x: c.x - offset * 2, y: c.y - offset },
    { x: d.x + offset * 0.42, y: d.y },
  ];
}

function dispatch(ctx: CanvasRenderingContext2D, frame: Frame) {
  const variation = fieldAngle(frame);
  const { time, duration, density, route } = frame;
  const { nodes, edges, parallel, rows, rowGap } = workflow(route);
  const progress = (time / duration) * nodes.length;
  const index = frame.selected ?? Math.min(nodes.length - 1, Math.floor(progress));
  const wave = mod(progress, 1);
  ctx.fillStyle = "#0d0b11";
  ctx.fillRect(0, 0, W, H);
  grid(ctx, "#44384836", 47);
  glow(ctx, { x: 555, y: 466 }, 485, "#54183343", "#3611272e", "#1e061500");
  label(ctx, "STAGE ORDER    /    ARTEFACT DEPENDENCIES    /    REVIEW RETURNS", 19, 31, "#b3829e", 12);
  for (let row = 0; row < rows; row++) {
    const y = 103 + row * rowGap;
    label(ctx, String(row + 1).padStart(2, "0"), 20, y + 5, "#876778", 12);
    ctx.beginPath();
    ctx.moveTo(55, y);
    ctx.lineTo(W - 25, y);
    ctx.strokeStyle = "#67254b45";
    ctx.lineWidth = 0.85;
    ctx.stroke();
  }
  const count = density < 0.8 ? 5 : 11;
  for (const edge of edges) {
    const incoming = edge.to === index;
    const outgoing = edge.from === index;
    const active = (incoming && wave < 0.48) || (outgoing && wave >= 0.48);
    if (active) {
      const u = incoming ? wave / 0.48 : (wave - 0.48) / 0.52;
      const head = cubicAt(edge.curve, u);
      ctx.beginPath();
      for (let k = 0; k <= 12; k++) {
        const tail = cubicAt(edge.curve, Math.max(0, u - (12 - k) * 0.018));
        if (k === 0) ctx.moveTo(tail.x, tail.y);
        else ctx.lineTo(tail.x, tail.y);
      }
      ctx.strokeStyle = edge.kind === "return" ? "#ffac54" : "#ff8dc8";
      ctx.lineWidth = 4.2;
      ctx.stroke();
      glow(ctx, head, 24, "#fff3ff", "#ff429a98", "#ff429a00");
    }
    ctx.beginPath();
    for (let j = 0; j < count; j++) cubicPath(ctx, strand(edge.curve, (j - (count - 1) / 2) * 2.7));
    ctx.strokeStyle =
      edge.kind === "return"
        ? "#f764af83"
        : active
          ? "#efc7dd8a"
          : edge.kind === "artefact"
            ? "#b495bf38"
            : "#9a84a475";
    ctx.lineWidth = active ? 0.92 : 0.58;
    ctx.stroke();
    if (!active && edge.kind === "artefact" && edge.to % 3 !== 0) continue;
    for (let j = 0; j < (active ? 4 : 2); j++) {
      const progress = mod(time * (active ? 0.91 : 0.52) + edge.phase * (1 + variation) + j * 0.24, 1);
      const route = strand(edge.curve, (j - 1.5) * 3.6);
      const p = cubicAt(route, progress);
      const prev = cubicAt(route, Math.max(0, progress - 0.038));
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(p.x, p.y);
      ctx.strokeStyle = active ? "#fff0fabf" : "#edabd58c";
      ctx.lineWidth = active ? 2.7 : 1.4;
      ctx.stroke();
      if (active) glow(ctx, p, 24, "#ffd1f9e0", "#f84aa685", "#ff1c8f00");
      ctx.fillStyle = active ? "#fff8fe" : "#f8c9e7";
      dot(ctx, p, active ? 3.3 : 1.65);
    }
  }

  for (const lane of parallel) {
    const from = { x: lane.source.x, y: lane.source.y + 21 };
    const to = { x: lane.x + 50, y: lane.y };
    const curve: Cubic = [from, { x: from.x, y: from.y + 34 }, { x: to.x, y: to.y - 30 }, to];
    ctx.beginPath();
    cubicPath(ctx, curve);
    ctx.strokeStyle = "#df8fb094";
    ctx.lineWidth = 0.95;
    ctx.stroke();
    const packet = cubicAt(curve, mod(time * 1.42 + lane.lane * 0.13, 1));
    ctx.fillStyle = "#fed8ec";
    dot(ctx, packet, 2.1);
    plate(ctx, `${lane.source.stage.fanOut} ${lane.lane}`, lane.x + 3, lane.y + 7, "#41243bde", "#e5adc9", 10);
  }
  const hits: Hit[] = [];
  for (const node of nodes) {
    const { x, y, stage } = node;
    const focused = index === node.index;
    const decision = stage.gate !== "none";
    if (focused) glow(ctx, { x, y }, 124, "#ef317495", "#c818682e", "#d22e8000");
    ctx.fillStyle = focused ? "#2b1524" : "#19151f";
    ctx.fillRect(x - 94, y - 28, 188, 56);
    ctx.strokeStyle = focused ? "#ffb4dc" : decision ? "#9b4a76" : "#543c60";
    ctx.lineWidth = focused ? 1.6 : 1;
    ctx.strokeRect(x - 94, y - 28, 188, 56);
    ctx.fillStyle = decision ? "#c92372" : "#614869";
    ctx.fillRect(x - 94, y - 28, 188, 19);
    label(ctx, stage.label.length > 22 ? stage.label.slice(0, 21) + "…" : stage.label, x - 87, y - 14, "#fff8ff", 12);
    label(ctx, stage.agent.length > 22 ? stage.agent.slice(0, 21) + "…" : stage.agent, x - 87, y + 7, "#dbb9d4", 11);
    label(ctx, String(stage.tools.length).padStart(2, "0") + " TOOLS", x - 87, y + 22, "#a98ba6", 10);
    const ports = Math.min(8, stage.outputCount);
    for (let port = 0; port < ports; port++) {
      const fired = focused && wave >= 0.48 + port * 0.045;
      ctx.fillStyle = fired ? "#fff7eb" : "#a25d82";
      ctx.fillRect(x + 84 - port * 6, y + 13, 3.6, fired ? 9 : 5);
    }
    if (focused && decision && wave > 0.33 && wave < 0.83) {
      plate(ctx, `GATE / ${stage.gate.toUpperCase()}`, x - 45, y - 41, "#e92583", "#fff3fc", 11);
    }
    hits.push({ x, y, r: 87, index: node.index });
  }
  const current = nodes[index].stage;
  const counts = [current.dependencies.length, current.tools.length, current.outputCount];
  const titles = ["INPUT LINKS", "TOOL ALIASES", "OUTPUTS"];
  const phase = wave < 0.29 ? 0 : wave < 0.55 ? 1 : 2;
  for (let column = 0; column < counts.length; column++) {
    const x = 109 + column * 303;
    const emphasis = column === phase;
    label(ctx, titles[column] + "  " + counts[column], x, H - 34, emphasis ? "#ffe6f4" : "#b289a4", 13);
    const cells = Math.min(24, counts[column]);
    for (let i = 0; i < cells; i++) {
      const pulse = 0.5 + 0.5 * Math.cos(time * 9 - i * 0.73);
      ctx.fillStyle = emphasis && pulse > 0.5 ? "#ffbfdc" : "#985078";
      ctx.fillRect(x + i * 8, H - 23 - pulse * 4, 5, 5 + pulse * 4);
    }
  }
  return { index, label: current.label, hits };
}

const windRng = seeded(479341);
const wind = Array.from({ length: 7600 }, (_, i) => ({
  height: windRng(),
  theta: windRng() * TAU,
  rate: 0.064 + windRng() * 0.112,
  phase: windRng() * TAU,
  radius: 0.52 + windRng() * 0.49,
  tone: i % 6,
  dot: windRng() < 0.22,
  lane: Math.floor(windRng() * 8),
}));
const sparks = Array.from({ length: 960 }, () => ({
  age: windRng(),
  v: 75 + windRng() ** 1.4 * 472,
  phase: windRng() * TAU,
  vertical: windRng() * 85 + 18,
  size: 0.75 + windRng() * 2.1,
}));
const luminousBands = Array.from({ length: 3400 }, (_, i) => ({
  lane: i % 6,
  offset: windRng(),
  spread: windRng() + windRng() - 1,
  local: windRng(),
  speed: 0.36 + windRng() * 0.46,
  tone: i % 4,
}));

function profile(height: number) {
  const b = clamp(height);
  return {
    x: 568 + 198 * b ** 1.6 - 217 * Math.sin(Math.PI * b) ** 2,
    y: H * 0.947 - H * 1.03 * b,
    r: 7 + 436 * b ** 1.24,
  };
}

function windPoint(height: number, theta: number, width: number): Point {
  const mid = profile(height);
  return { x: mid.x + Math.cos(theta) * mid.r * width, y: mid.y + Math.sin(theta) * mid.r * 0.287 * width };
}

function vortex(ctx: CanvasRenderingContext2D, frame: Frame) {
  const variation = fieldAngle(frame);
  const { time, duration, density, route } = frame;
  const index =
    frame.selected ?? Math.min(route.stages.length - 1, Math.floor((time / duration) * route.stages.length));
  const selected = route.stages[index];
  const rate = 0.89 + route.stages.length * 0.006;
  const base = { x: 568, y: H * 0.947 };
  ctx.fillStyle = "#03100d";
  ctx.fillRect(0, 0, W, H);
  grid(ctx, "#3b8a651d", 47);
  glow(ctx, { x: 508, y: 502 }, 775, "#062e262a", "#124a352d", "#02110e00");
  ctx.globalCompositeOperation = "screen";

  const colours = ["#53d2a02a", "#4ff4bb37", "#99ffd13f", "#c1fae150", "#88f8cb63", "#c9ffe980"];
  const stride = density < 0.8 ? 2 : 1;
  for (let band = 0; band < 6; band++) {
    ctx.beginPath();
    for (let i = band; i < wind.length; i += 6 * stride) {
      const spot = wind[i];
      const h = mod(spot.height + time * spot.rate * rate, 1.045);
      const lane = (spot.lane + index) % 8;
      const angle =
        spot.theta +
        variation * Math.sin(spot.phase) +
        time * (3.5 + (lane + 1) * 0.021) +
        h * 21 +
        Math.sin(spot.phase + time * 1.76 + h * 9) * 0.17;
      const radius = spot.radius * (1 + 0.047 * Math.cos(h * 11 + time * 0.74 + spot.phase));
      const p = windPoint(h, angle, radius);
      const q = windPoint(Math.max(0, h - 0.007), angle - 0.135, radius);
      if (spot.dot) ctx.rect(p.x, p.y, 1 + (band % 3) * 0.57, 1 + (band % 3) * 0.57);
      else {
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
      }
    }
    ctx.strokeStyle = colours[band];
    ctx.fillStyle = colours[band];
    ctx.lineWidth = 0.6 + (band % 3) * 0.52;
    ctx.stroke();
    ctx.fill();
  }
  const bandColours = ["#58e2a940", "#72f7be55", "#b2f6cf7d", "#d8ffe6ad"];
  for (let tone = 0; tone < bandColours.length; tone++) {
    ctx.beginPath();
    for (let i = tone; i < luminousBands.length; i += 4 * stride) {
      const p = luminousBands[i];
      const a = mod(p.offset + time * p.speed, 1);
      const wobble = Math.sin(time * 0.74 + p.lane * 0.54) * 0.031;
      const h = clamp(0.115 + p.lane * 0.157 + 0.132 * (a - 0.5) + p.spread * 0.036 + wobble);
      const theta = 0.24 + p.lane * 0.51 + variation + a * TAU;
      const at = windPoint(h, theta, 0.76 + p.local * 0.26);
      const tail = windPoint(Math.max(0, h - 0.004), theta - 0.22, 0.76 + p.local * 0.26);
      ctx.moveTo(tail.x, tail.y);
      ctx.lineTo(at.x, at.y);
    }
    ctx.strokeStyle = bandColours[tone];
    ctx.lineWidth = 0.78 + tone * 0.48;
    ctx.stroke();
  }
  for (let band = 0; band < 6; band++) {
    for (let edge = 0; edge < 8; edge++) {
      ctx.beginPath();
      for (let j = 0; j <= 78; j++) {
        const h = clamp((j / 78 + 0.1 * band - 0.16) / 1.27);
        const phase = band * 1.09 + edge * 0.026 + 1.9 * time + h * 20.7;
        const p = windPoint(h, phase, 0.89 + edge * 0.014);
        if (j === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = edge < 2 ? "#9dffe36a" : "#4cdca53a";
      ctx.lineWidth = edge < 2 ? 1.1 : 2.05;
      ctx.stroke();
    }
  }
  // Parallel variants release separate filaments within a shared rising front.
  const releases = Math.max(1, selected.fanOutCount);
  const lift = mod(time * 0.42 + variation / TAU, 1);
  for (let lane = 0; lane < releases; lane++) {
    const height = mod(lift + lane * 0.043, 1);
    for (let ribbon = 0; ribbon < (density < 0.8 ? 3 : 7); ribbon++) {
      ctx.beginPath();
      for (let j = 0; j <= 90; j++) {
        const u = j / 90;
        const h = clamp(height - 0.17 * (1 - u) + ribbon * 0.0025);
        const angle = h * 19 - time * 2 + (lane * TAU) / releases + u * 3.3;
        const at = windPoint(h, angle, 0.96 + ribbon * 0.003);
        if (j === 0) ctx.moveTo(at.x, at.y);
        else ctx.lineTo(at.x, at.y);
      }
      ctx.lineWidth = ribbon === 0 ? 3.3 : 1.25;
      ctx.strokeStyle = ribbon === 0 ? "#e4fff6e0" : "#79ffcba8";
      ctx.stroke();
    }
  }
  const inflows = Math.min(10, 2 + selected.dependencies.length);
  for (let stream = 0; stream < inflows; stream++) {
    const side = stream % 2 === 0 ? -1 : 1;
    const y = base.y - 6 - stream * 11;
    const path: Cubic = [
      { x: base.x + side * 495, y: y - 54 },
      { x: base.x + side * 370, y: y - 78 },
      { x: base.x + side * 157, y: base.y + 28 },
      base,
    ];
    ctx.beginPath();
    cubicPath(ctx, path);
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = "#70eab86b";
    ctx.stroke();
    for (let j = 0; j < 13; j++) {
      const at = cubicAt(path, mod(time * 0.53 + stream * 0.27 + j / 13, 1));
      ctx.fillStyle = j % 4 === 0 ? "#d2ffec" : "#79dabb";
      ctx.fillRect(at.x, at.y, j % 4 === 0 ? 7 : 3, 2.5);
    }
  }
  const groundPulse = 0.78 + 0.22 * Math.sin(time * 4.2);
  ctx.beginPath();
  for (let i = 0; i < sparks.length; i += stride) {
    const s = sparks[i];
    const t = mod(s.age + time * 0.78, 1);
    const radial = ((1 - Math.exp(-2.7 * t)) / 2.7) * s.v;
    const x = base.x + radial * Math.cos(s.phase);
    const y = base.y + radial * Math.sin(s.phase) * 0.28 - s.vertical * t + 37 * t * t;
    if (i % 7 === 0) ctx.rect(x, y, s.size, s.size);
    else {
      ctx.moveTo(x, y);
      ctx.lineTo(x - Math.cos(s.phase) * (9 + s.size * 7) * (1 - t), y - Math.sin(s.phase) * 3);
    }
  }
  ctx.lineWidth = 1;
  ctx.strokeStyle = "#97ffd75b";
  ctx.fillStyle = "#a6ffd375";
  ctx.stroke();
  ctx.fill();
  glow(ctx, base, 204 * groundPulse, "#e7fff4", "#55fdb58c", "#2bc58400");

  const heads: Array<{ x: number; y: number; index: number }> = [];
  for (let i = 0; i < 6; i++) {
    const h = 0.23 + i * 0.13;
    const at = windPoint(h, time * 1.17 + i * 1.81 + 3, 0.94);
    glow(ctx, at, 61, "#e4fffad9", "#4cf9bb5b", "#95ffc800");
    ctx.fillStyle = "#dcffec";
    dot(ctx, at, 3 + (i % 3));
    const j = Math.min(route.stages.length - 1, Math.floor((i / 5) * (route.stages.length - 1)));
    heads.push({ ...at, index: j });
  }
  ctx.globalCompositeOperation = "source-over";
  heads.forEach((p, i) => {
    if (i % 2 === 1 && p.x > 190 && p.x < 870)
      plate(ctx, route.stages[p.index].label.toUpperCase(), p.x + 10, p.y - 8, "#06271fe8", "#caffdf", 12);
  });
  const target = heads[Math.round((index / Math.max(1, route.stages.length - 1)) * 5)];
  plate(ctx, selected.label.toUpperCase(), target.x + 18, target.y + 19, "#c0ffe1", "#102721", 15);
  return { index, label: selected.label, hits: heads.map((p) => ({ ...p, r: 42 })) };
}

export const dispatchScene: Scene = {
  id: "dispatch-circuit",
  title: "Dispatch circuit",
  subtitle: "Stage cards, parallel lanes and review returns",
  duration: 22.375,
  mode: "pink",
  panels: 6,
  marks: ["00.00", "07.00", "14.00", "20.00"],
  description:
    "The centre follows the selected route. Fainter links are artefact dependencies and magenta return arcs come from review configuration. Moving packets illustrate hand-offs.",
  render: dispatch,
};
export const vortexScene: Scene = {
  id: "routing-vortex",
  title: "Routing vortex",
  subtitle: "Helical advection and ballistic sparks",
  duration: 24.5245,
  mode: "mint",
  panels: 6,
  marks: ["00.00", "06.00", "12.00", "18.00"],
  description:
    "A tapered helix carries thousands of seeded particles around an illuminated root. Ground sparks use gravity and drag. Route counts are sourced; particle motion is illustrative.",
  render: vortex,
};
