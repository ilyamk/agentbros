import {
  W,
  H,
  TAU,
  fieldAngle,
  mix,
  ease,
  keyframes,
  seeded,
  gaussian,
  plate,
  glow,
  circle,
  dot,
  cubicAt,
  cubicPath,
  mod,
  type Point,
  type Scene,
  type Frame,
  type Vec3,
  type Cubic,
} from "./core";

const radialRng = seeded(86639);
const leftBody = Array.from({ length: 2100 }, () => {
  const a = (radialRng() - 0.5) * 1.8;
  const b = (radialRng() - 0.5) * 2.1;
  return { a, b, r: 290 + radialRng() * 316, phase: radialRng() * TAU, dim: radialRng() < 0.72 };
});
const rightCore = Array.from({ length: 2450 }, () => ({
  a: radialRng() * TAU,
  r: Math.abs(gaussian(radialRng)) * 68,
  d: radialRng(),
  b: radialRng() * TAU,
  size: 0.5 + radialRng() ** 3 * 4.9,
  tone: Math.floor(radialRng() * 4),
}));
const rayField = Array.from({ length: 1500 }, (_, i) => ({
  a: (TAU * (i + radialRng() * 0.75)) / 1500,
  size: 12 + radialRng() ** 2.4 * 221,
  b: radialRng() * TAU,
  tone: Math.floor(radialRng() * 3),
}));
const dotMatrix = Array.from({ length: 1400 }, (_, i) => ({
  a: ((i % 210) - 105) * 0.0078,
  radius: 688 + Math.floor(i / 210) * 7 + radialRng() * 4,
  r: 0.4 + radialRng() * 2.1,
  spread: radialRng(),
}));
const polar = (p: Point, r: number, a: number) => ({ x: p.x + r * Math.cos(a), y: p.y + r * Math.sin(a) });

function coupledCores(ctx: CanvasRenderingContext2D, frame: Frame) {
  const variation = fieldAngle(frame);
  const { time, duration, density, route } = frame;
  const progress = time / duration;
  const index = frame.selected ?? Math.min(route.stages.length - 1, Math.floor(progress * route.stages.length));
  const stage = route.stages[index];
  const beat = mod(progress * route.stages.length, 1);
  const left = { x: -221 + 8 * Math.sin(time * 0.31), y: 452 + 10 * Math.sin(time * 0.33) };
  const right = { x: 847 + 9 * Math.cos(time * 0.37), y: 441 + 13 * Math.sin(time * 0.43 + 0.5) };
  ctx.fillStyle = "#efeee9";
  ctx.fillRect(0, 0, W, H);
  glow(ctx, right, 500, "#d4d6cf38", "#c4c9be18", "#a5aea100");
  circle(ctx, left, 734);
  ctx.fillStyle = "#d3d4cb";
  ctx.fill();
  circle(ctx, left, 681);
  ctx.fillStyle = "#474b45";
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let band = 0; band < 2; band++) {
    ctx.beginPath();
    for (let i = 0; i < leftBody.length; i += density < 0.8 ? 2 : 1) {
      const strand = leftBody[i];
      if (Number(strand.dim) !== band) continue;
      const a = polar(left, 668, strand.a);
      const b = polar(left, strand.r, strand.b + Math.sin(time * 0.42 + strand.phase) * 0.035);
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(
        a.x * 0.56 + b.x * 0.44 + Math.cos(strand.phase) * 78,
        (a.y + b.y) / 2 - 66 * Math.sin(strand.phase),
        b.x,
        b.y,
      );
    }
    ctx.strokeStyle = band === 0 ? "#e1e3d24c" : "#080d0a6d";
    ctx.lineWidth = band === 0 ? 0.73 : 0.64;
    ctx.stroke();
  }
  ctx.restore();
  for (const [r, col, lw] of [
    [598, "#151c15ab", 2],
    [681, "#161d15eb", 2.1],
    [734, "#161d15eb", 2.1],
    [741, "#343a337e", 1],
  ] as const) {
    circle(ctx, left, r);
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
  ctx.fillStyle = "#252b2499";
  ctx.beginPath();
  for (const d of dotMatrix) {
    if (d.spread < 0.29) continue;
    const p = polar(left, d.radius, d.a);
    ctx.rect(p.x, p.y, d.r, d.r * 0.86);
  }
  ctx.fill();
  ctx.beginPath();
  for (let i = 0; i < 230; i++) {
    const a = -0.91 + i * 0.008;
    const p = polar(left, 730, a);
    const q = polar(left, 717 + (i % 7 === 0 ? 4 : 10), a);
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
  }
  ctx.strokeStyle = "#343c2d88";
  ctx.lineWidth = 0.75;
  ctx.stroke();

  for (let tone = 0; tone < 3; tone++) {
    ctx.beginPath();
    for (let i = 0; i < rayField.length; i += density < 0.8 ? 2 : 1) {
      const ray = rayField[i];
      if (ray.tone !== tone) continue;
      const a = ray.a + 0.05 * Math.sin(ray.b + variation + time * 0.34);
      const length = 184 + ray.size * (0.41 + (0.61 * (1 + Math.sin(a * 9 + time * 0.91 + ray.b))) / 2);
      const from = polar(right, 165 + ray.size * 0.05, a);
      const to = polar(right, length, a + Math.sin(ray.b - time * 0.68) * 0.03);
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      if (i % 3 === 0 && from.x < right.x - 30) {
        const base = polar(left, 732, 0.77 * Math.sin(ray.b) + Math.sin(time * 0.46 + ray.b) * 0.04);
        ctx.moveTo(base.x, base.y);
        ctx.quadraticCurveTo((base.x + from.x) * 0.5, (base.y + from.y) * 0.5 + 40 * Math.cos(ray.b), from.x, from.y);
      }
    }
    ctx.strokeStyle = ["#282e246d", "#32382e40", "#171d1566"][tone];
    ctx.lineWidth = [0.64, 0.87, 0.44][tone];
    ctx.stroke();
  }
  for (const [r, fill] of [
    [180, "#e5e5de"],
    [166, "#aeb0a4"],
    [154, "#434a42"],
    [145, "#eaeae2"],
  ] as const) {
    ctx.fillStyle = fill;
    dot(ctx, right, r);
  }
  ctx.save();
  circle(ctx, right, 144);
  ctx.clip();
  for (let tone = 0; tone < 4; tone++) {
    ctx.beginPath();
    for (let i = 0; i < rightCore.length; i += density < 0.8 ? 2 : 1) {
      const p = rightCore[i];
      if (p.tone !== tone) continue;
      const phase = p.a + variation + time * (0.09 + 0.36 * p.d);
      const x = right.x + Math.cos(phase) * p.r * (1 + 0.14 * Math.sin(time * 1.19 + p.b));
      const y = right.y + Math.sin(phase) * p.r * 0.93 + 0.19 * Math.sin(time + p.a) * p.r;
      ctx.rect(x, y, p.size, p.size);
    }
    ctx.fillStyle = ["#1a221b21", "#24292241", "#0b171084", "#151a14b0"][tone];
    ctx.fill();
  }
  glow(ctx, right, 90, "#131810df", "#18211968", "#18211900");
  ctx.restore();
  const wave = 32 * Math.sin(time * 0.74) + 7 * Math.sin(time * 2.15);
  const curve: Cubic = [
    { x: -25, y: left.y + 30 },
    { x: 340, y: 413 + wave },
    { x: 573, y: right.y - 72 },
    { x: right.x - 43, y: right.y + 2 },
  ];
  ctx.beginPath();
  cubicPath(ctx, curve);
  ctx.lineWidth = 8;
  ctx.strokeStyle = "#141e17a8";
  ctx.stroke();
  for (let i = 0; i < 69; i++) {
    const at = (i + 0.55 * mod(time * 5, 1)) / 69;
    const p = cubicAt(curve, at);
    const q = cubicAt(curve, Math.min(1, at + 0.008));
    const a = Math.atan2(q.y - p.y, q.x - p.x);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 12.4, 4.4 + (i % 2) * 1.8, a + Math.sin(i * 0.8 + time * 2) * 0.24, 0, TAU);
    ctx.strokeStyle = (i + Math.floor(time * 22)) % 14 < 3 ? "#e9ece0" : "#080e09";
    ctx.lineWidth = 1.95;
    ctx.stroke();
  }
  // A stage first draws its inputs into the bridge, then discharges into the receiver.
  const charge = Math.sin(Math.PI * beat);
  const carriers = Math.min(9, 2 + stage.dependencies.length + stage.tools.length);
  for (let lane = 0; lane < carriers; lane++) {
    const offset = (lane - (carriers - 1) / 2) * 19;
    const source = polar(left, 681, offset / 205);
    const cable: Cubic = [
      source,
      { x: source.x + 85, y: source.y + offset * charge },
      { x: right.x - 215, y: right.y - offset * 1.7 },
      right,
    ];
    ctx.beginPath();
    cubicPath(ctx, cable);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = "#405f5080";
    ctx.stroke();
    const head = (beat + lane * 0.025) % 1;
    for (let tail = 0; tail < 9; tail++) {
      const u = head - tail * 0.012;
      if (u < 0) break;
      const point = cubicAt(cable, u);
      ctx.fillStyle = tail < 2 ? "#172d21" : "#56695585";
      dot(ctx, point, tail < 2 ? 4.4 : 2.0);
    }
  }
  for (let ring = 0; ring < 3; ring++) {
    const u = (beat + ring / 3) % 1;
    circle(ctx, right, 19 + 125 * u);
    ctx.strokeStyle = `rgba(31,66,44,${0.6 * (1 - u)})`;
    ctx.lineWidth = 1 + 3 * (1 - u);
    ctx.stroke();
  }
  const commands = stage.tools.length ? stage.tools : route.stages.flatMap((s) => s.tools);
  for (let i = 0; i < 15; i++) {
    const at = mod(i / 15 + time * 0.055, 1);
    const a = mix(-0.8, 0.8, at);
    const p = polar(left, i % 3 === 0 ? 663 : 612, a);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.sin(a) * 0.33);
    const text = commands[i % commands.length] || stage.id;
    plate(ctx, text, 0, 0, "#161b16ee", "#e4e7dd", 11);
    ctx.restore();
  }
  const p = cubicAt(curve, beat);
  glow(ctx, p, 38, "#f7faeccf", "#edfade28", "#edfade00");
  plate(ctx, stage.label.toUpperCase(), right.x - 177, right.y - 201, "#151b16", "#f3f5e9", 14);
  plate(ctx, route.label.toUpperCase(), 26, 29, "#edece7e8", "#1b221b", 13);
  return { index, label: stage.label, hits: [{ x: right.x, y: right.y, r: 150, index }] };
}

interface Twig {
  pts: Vec3[];
  width: number;
  tone: number;
}
const R = 256;
const treeRng = seeded(813476);
const twigs: Twig[] = [];
const bark: Vec3[] = [];
const seeds = Array.from({ length: 49 }, (_, i) => ({
  turn: (TAU * (i + treeRng() * 0.42)) / 49,
  density: 0.24 + treeRng() * 0.79,
}));
function branch(start: Vec3, direction: number, length: number, depth: number) {
  let [x, y, z] = start;
  let theta = direction;
  const steps = 5 + Math.floor(treeRng() * 10);
  const points: Vec3[] = [[x, y, z]];
  const tone = Math.floor(treeRng() * 3);
  for (let j = 0; j < steps; j++) {
    theta += (treeRng() - 0.5) * 0.85;
    const step = (length / steps) * (0.66 + treeRng() * 0.7);
    x += Math.cos(theta) * step;
    y += Math.sin(theta) * step;
    z += (treeRng() - 0.5) * step * 1.2;
    points.push([x, y, z]);
    if (depth < 2 && j < steps - 1 && treeRng() < 0.37) {
      branch(
        [x, y, z],
        theta + (treeRng() < 0.5 ? -1 : 1) * (treeRng() * 0.86 + 0.27),
        length * (0.24 + treeRng() * 0.38),
        depth + 1,
      );
    }
  }
  twigs.push({ pts: points, width: depth === 0 ? 1.25 : depth === 1 ? 0.77 : 0.46, tone });
}
for (const { turn, density } of seeds) {
  const start: Vec3 = [Math.cos(turn) * R, Math.sin(turn) * R, (treeRng() - 0.5) * 13];
  for (let i = 0; i < 5; i++) branch(start, turn + (treeRng() - 0.5) * 1.71, 45 + treeRng() * density * 267, 0);
}
for (let i = 0; i < 2350; i++) {
  const t = treeRng() * TAU;
  const radius = R + (treeRng() - 0.5) * (9 + treeRng() * 10);
  bark.push([Math.cos(t) * radius, Math.sin(t) * radius, (treeRng() - 0.5) * 16]);
}
const spores = Array.from({ length: 5270 }, () => ({
  a: treeRng() * TAU,
  r: treeRng() ** 0.64,
  b: treeRng() * TAU,
  z: (treeRng() - 0.5) * 25,
  size: 0.4 + treeRng() ** 2 * 2.4,
}));

function corona(ctx: CanvasRenderingContext2D, frame: Frame) {
  const variation = fieldAngle(frame);
  const { time, route, density } = frame;
  const stageIndex =
    frame.selected ?? Math.min(route.stages.length - 1, Math.floor((time / frame.duration) * route.stages.length));
  const tilt = keyframes(time, [
    [0, 0.56],
    [2.6, 0.75],
    [4.55, 1.04],
    [6.8, 1.566],
    [8.4, 1.14],
    [10.6, 0.12],
    [12, 0.08],
    [14, 0.65],
    [17.3, 1.558],
    [18.6, 1.1],
    [21, 0.77],
    [23.4, 0.83],
    [25, 0.69],
  ]);
  const pitch = keyframes(time, [
    [0, 0.49],
    [3, 0.21],
    [6.8, 0.025],
    [10.7, 0.09],
    [14, -0.14],
    [17.3, 0.015],
    [20, -0.26],
    [25, 0.51],
  ]);
  const roll = keyframes(time, [
    [0, -0.48],
    [3, 0.41],
    [6.8, 0.04],
    [11, 0.115],
    [14, -0.38],
    [17.5, 0.22],
    [20.4, -1.06],
    [23.3, -0.14],
    [25, 0.56],
  ]);
  const zoom = keyframes(time, [
    [0, 0.81],
    [3, 1.12],
    [5, 1.67],
    [6.8, 1.54],
    [8.5, 0.95],
    [10.5, 1.48],
    [12, 1.45],
    [14, 1.05],
    [17.4, 1.87],
    [19.6, 1.52],
    [22, 1.35],
    [25, 0.88],
  ]);
  const panX = keyframes(time, [
    [0, 0],
    [5, 36],
    [7, 100],
    [9, 23],
    [12, -11],
    [17, 77],
    [20, -36],
    [25, 0],
  ]);
  const panY = keyframes(time, [
    [0, -49],
    [5, -62],
    [8, -32],
    [12, 15],
    [17, -75],
    [21, 7],
    [25, -36],
  ]);
  const c = Math.cos(tilt),
    s = Math.sin(tilt),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    cr = Math.cos(roll),
    sr = Math.sin(roll);
  const project = ([x, y, z]: Vec3): Point & { z: number } => {
    const ax = x * c + z * s;
    const az = z * c - x * s;
    const by = y * cp - az * sp;
    const bz = y * sp + az * cp;
    const scale = (zoom * 900) / (900 + bz);
    return { x: W * 0.5 + panX + (ax * cr - by * sr) * scale, y: H * 0.5 + panY + (ax * sr + by * cr) * scale, z: bz };
  };
  ctx.fillStyle = "#e8e7e0";
  ctx.fillRect(0, 0, W, H);
  glow(ctx, { x: W * 0.51, y: H * 0.44 }, 648, "#f8f7ed65", "#f2efdf37", "#f3eeca00");
  for (let orbit = 0; orbit < 6; orbit++) {
    ctx.beginPath();
    for (let i = 0; i <= 165; i++) {
      const a = (i / 165) * TAU;
      const r = R + 37 + orbit * 57;
      const p = project([Math.cos(a) * r, Math.sin(a) * (r + 16 - orbit * 6), Math.cos(a) * orbit * 12]);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.strokeStyle = orbit % 2 === 0 ? "#2b2b241d" : "#312f2715";
    ctx.lineWidth = 0.75;
    ctx.stroke();
  }
  for (let depth = 0; depth < 3; depth++) {
    ctx.beginPath();
    for (let i = 0; i < twigs.length; i += density < 0.8 ? 2 : 1) {
      const twig = twigs[i];
      const layer = twig.width > 1 ? 2 : twig.width > 0.5 ? 1 : 0;
      if (layer !== depth) continue;
      for (let j = 0; j < twig.pts.length; j++) {
        const [x, y, z] = twig.pts[j];
        const shift = Math.sin(time * 1.13 + i * 0.704 + j * 0.39) * Math.min(j, 0.3 * j * j);
        const p = project([x + 0.6 * shift, y + shift, z + shift * 0.57]);
        if (j === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
    }
    ctx.lineWidth = [0.41, 0.78, 1.24][depth];
    ctx.strokeStyle = ["#34332937", "#24272062", "#14181096"][depth];
    ctx.stroke();
  }
  for (let i = 0; i < 45; i++) {
    const a = (i * TAU) / 45;
    const p = project([Math.cos(a) * R, Math.sin(a) * R, 0]);
    glow(ctx, p, 10, "#181e1580", "#33352a29", "#34352900");
  }
  ctx.beginPath();
  for (let i = 0; i < bark.length; i += density < 0.8 ? 2 : 1) {
    const p = project(bark[i]);
    const r = 0.9 + (1.5 * (i % 9)) / 9;
    ctx.rect(p.x, p.y, r, r);
  }
  ctx.fillStyle = "#1a1d16a2";
  ctx.fill();
  ctx.beginPath();
  for (let i = 0; i <= 225; i++) {
    const a = (i * TAU) / 225;
    const p = project([R * Math.cos(a), R * Math.sin(a), 0]);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.strokeStyle = "#1d211bd4";
  ctx.lineWidth = 1.6;
  ctx.stroke();

  const reveal = ease((time - 18.9) / 1.26);
  if (reveal > 0) {
    ctx.beginPath();
    for (let i = 0; i < spores.length; i += density < 0.8 ? 2 : 1) {
      const item = spores[i];
      if (i / spores.length > reveal) break;
      const a = item.a + time * (0.12 + 0.9 * (1 - item.r)) + item.r * 12;
      const r = item.r * 121 * (0.74 + 0.23 * reveal);
      const p = project([r * Math.cos(a), r * Math.sin(a), item.z + 8 * Math.sin(time + item.b)]);
      ctx.rect(p.x, p.y, item.size, item.size);
    }
    ctx.fillStyle = "#10180ee0";
    ctx.fill();
    const center = project([0, 0, 0]);
    ctx.fillStyle = "#171d14";
    dot(ctx, center, 11 + reveal * 8);
  }
  const current = route.stages[stageIndex];
  const sector = ((stageIndex + 0.5) * TAU) / route.stages.length;
  const sweep = time * 2.15;
  const spread = 0.28 + Math.min(0.8, current.tools.length * 0.08);
  // A travelling front makes the active stage visible even when the ring is edge-on.
  for (let lane = 0; lane < (density < 0.8 ? 16 : 32); lane++) {
    const angle = sector + Math.sin(lane * (2.4 + variation * 0.2)) * spread;
    const u = mod(time * 0.72 + lane * (0.137 + variation * 0.016), 1);
    const r = R + u * (80 + (lane % 7) * 17);
    const turn = angle + 0.11 * Math.sin(5 * u + lane);
    const lead = project([r * Math.cos(turn), r * Math.sin(turn), 31 * Math.sin(lane + sweep) * u]);
    ctx.fillStyle = "#183825";
    dot(ctx, lead, 2.7);
  }
  const gates = route.stages.filter((stage) => stage.gate !== "none");
  gates.forEach((gate, i) => {
    const angle = (TAU * route.stages.indexOf(gate)) / route.stages.length;
    const active = gate === current;
    const puck = project([R * Math.cos(angle), R * Math.sin(angle), 6]);
    ctx.strokeStyle = active ? "#1b5138" : "#47504799";
    ctx.lineWidth = active ? 3 : 1;
    circle(ctx, puck, active ? 11 + 4 * Math.sin(sweep * 2) : 3 + (i % 2));
    ctx.stroke();
  });
  const hits = [];
  for (let group = 0; group < 7; group++) {
    const index = Math.round((group * (route.stages.length - 1)) / 6);
    const stage = route.stages[index];
    const n = (group * TAU) / 7 + 0.22;
    const p = project([Math.cos(n) * (R + 40), Math.sin(n) * (R + 42), 0]);
    if (p.x < 10 || p.x > W - 15 || p.y < 24 || p.y > H - 10) continue;
    plate(
      ctx,
      stage.label.toUpperCase(),
      p.x + 10,
      p.y,
      index === stageIndex ? "#111711" : "#343831e6",
      "#f3f2e7",
      index === stageIndex ? 14 : 11,
    );
    hits.push({ ...p, index, r: 35 });
  }
  return { index: stageIndex, label: route.stages[stageIndex].label, hits, immersive: zoom > 1.42 };
}

export const coupledScene: Scene = {
  id: "coupled-cores",
  title: "Coupled cores",
  subtitle: "A command disc feeds a live production core",
  duration: 19.95,
  mode: "paper",
  panels: 6,
  marks: ["00.00", "05.00", "10.00", "15.00"],
  description:
    "A cropped catalogue disc is coupled to a particle core. Tool IDs are drawn from the active stage; ray fibres and the braid are simulated.",
  render: coupledCores,
};
export const coronaScene: Scene = {
  id: "gate-corona",
  title: "Gate corona",
  subtitle: "An orbiting annulus, organic branches and a late vortex",
  duration: 25.05,
  mode: "paper",
  panels: 6,
  marks: ["00.00", "06.80", "10.60", "17.30", "18.90"],
  description:
    "Stable radial branches sit in three dimensions. The camera swings through edge-on and front views. A seeded point vortex appears close to nineteen seconds.",
  render: corona,
};
