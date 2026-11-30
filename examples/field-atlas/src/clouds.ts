import {
  W,
  H,
  TAU,
  fieldAngle,
  clamp,
  mix,
  ease,
  keyframes,
  phase,
  seeded,
  gaussian,
  stageFor,
  plate,
  label,
  glow,
  circle,
  dot,
  cubicAt,
  cubicPath,
  springPath,
  type Point,
  type Scene,
  type Frame,
  type Cubic,
} from "./core";

interface Particle extends Point {
  size: number;
  depth: number;
  phase: number;
  group: number;
  tone: number;
}
interface Cloud {
  nodes: Particle[];
  edges: Path2D[];
  centres: Point[];
}

function softPoint(dark: boolean) {
  const sprite = document.createElement("canvas");
  sprite.width = sprite.height = 56;
  const ctx = sprite.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is needed to cache the cloud particles.");
  glow(
    ctx,
    { x: 28, y: 28 },
    28,
    dark ? "#f0fff1e2" : "#070909e4",
    dark ? "#b5c6b3a8" : "#111611a8",
    dark ? "#89938500" : "#343a3400",
  );
  return sprite;
}
const lightSprite = softPoint(false);
const darkSprite = softPoint(true);

function cloud(seed: number, centres: Point[], spreads: number[], count: number): Cloud {
  const rng = seeded(seed);
  const nodes: Particle[] = [];
  const edges = centres.map(() => new Path2D());
  for (let group = 0; group < centres.length; group++) {
    const centre = centres[group];
    const spread = spreads[group];
    const block: Particle[] = [];
    for (let i = 0; i < count; i++) {
      const x = gaussian(rng) * spread;
      const y = gaussian(rng) * spread * 0.72;
      const particle = {
        x: centre.x + x + 0.42 * y,
        y: centre.y + y - 0.1 * x,
        size: 0.35 + rng() ** 3 * 6.7,
        depth: rng(),
        phase: TAU * rng(),
        group,
        tone: Math.floor(rng() * 5),
      };
      nodes.push(particle);
      if (i > 0 && i % 2 === 0) {
        const limit = Math.min(40, block.length);
        const near = block.slice(-limit).reduce(
          (best, candidate) => {
            const distance = (candidate.x - particle.x) ** 2 + (candidate.y - particle.y) ** 2;
            return !best || distance < best.distance ? { point: candidate, distance } : best;
          },
          null as { point: Point; distance: number } | null,
        );
        if (near && near.distance < spread * spread * 0.44) {
          edges[group].moveTo(particle.x, particle.y);
          edges[group].lineTo(near.point.x, near.point.y);
        }
      }
      block.push(particle);
    }
  }
  return { nodes, edges, centres };
}

function paintCloud(
  ctx: CanvasRenderingContext2D,
  field: Cloud,
  time: number,
  active: number,
  density: number,
  dark: boolean,
) {
  const stride = density < 0.8 ? 2 : 1;
  for (const [group, edges] of field.edges.entries()) {
    ctx.strokeStyle = dark
      ? group === active
        ? "#c3c8c640"
        : "#c3c8c626"
      : group === active
        ? "#191d1d38"
        : "#393d3b20";
    ctx.lineWidth = dark ? 0.53 : 0.5;
    ctx.stroke(edges);
  }
  const colours = dark
    ? ["#abafad18", "#c5cdcb2e", "#e6ecea38", "#e8eeed5c", "#f0f3f182"]
    : ["#30373618", "#343a3830", "#20252438", "#25292953", "#20242280"];
  const animate = time * (dark ? 0.85 : 0.46);
  const sprite = dark ? darkSprite : lightSprite;
  for (let i = 0; i < field.nodes.length; i += density < 0.8 ? 10 : 5) {
    const node = field.nodes[i];
    const focused = node.group === active;
    if (!focused && node.depth < 0.81) continue;
    const p = focused ? (dark ? 0.35 : 0.69) : dark ? 0.13 : 0.32;
    const r = (dark ? 2.1 : 3.9) + node.size * (focused ? 2.5 : 1.65);
    ctx.globalAlpha = p;
    ctx.drawImage(
      sprite,
      node.x - r + Math.sin(time + node.phase) * 3,
      node.y - r + Math.cos(time * 0.78 + node.phase) * 3,
      r * 2,
      r * 2,
    );
  }
  ctx.globalAlpha = 1;
  for (let band = 0; band < colours.length; band++) {
    ctx.fillStyle = colours[band];
    ctx.beginPath();
    for (let i = band; i < field.nodes.length; i += stride) {
      const node = field.nodes[i];
      if (node.tone !== band) continue;
      const x = node.x + Math.sin(animate + node.phase) * node.depth * 5;
      const y = node.y + Math.cos(animate * 0.74 + node.phase) * 4;
      const r = (dark ? 0.47 : 0.67) * node.size;
      ctx.rect(x, y, Math.max(0.45, r), Math.max(0.45, r));
    }
    ctx.fill();
  }
}

function longTies(ctx: CanvasRenderingContext2D, centres: Point[], active: number, t: number, dark: boolean) {
  const origin = centres[active];
  const noise = seeded(333 + active);
  for (let group = 0; group < centres.length; group++) {
    if (group === active) continue;
    const end = centres[group];
    ctx.strokeStyle = dark ? "#a3ada633" : "#343c3a34";
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const target = { x: end.x + (noise() - 0.5) * 95, y: end.y + (noise() - 0.5) * 95 };
      const bend = (noise() - 0.5) * 110;
      ctx.moveTo(origin.x + (noise() - 0.5) * 100, origin.y + (noise() - 0.5) * 65);
      ctx.quadraticCurveTo((target.x + origin.x) / 2 + bend, (target.y + origin.y) / 2 - bend, target.x, target.y);
    }
    ctx.stroke();
    if (!dark) {
      const progress = (t * 0.48 + group * 0.22) % 1;
      ctx.fillStyle = "#0a11138c";
      dot(ctx, { x: mix(origin.x, end.x, progress), y: mix(origin.y, end.y, progress) }, 2.8);
    }
  }
}

const paperCentres = [
  { x: 242, y: 357 },
  { x: 749, y: 235 },
  { x: 471, y: 464 },
  { x: 810, y: 647 },
  { x: 326, y: 755 },
];
const paperCloud = cloud(47205, paperCentres, [94, 112, 103, 126, 86], 1190);
const paperTicks = [0, 4.2, 8.5, 12.4, 16.7];
const cloudCamera = springPath(paperCentres, paperTicks, 21, 33, 10);
const fog = Array.from({ length: 195 }, () => 0).map((_, i) => {
  const rng = seeded(i * 952 + 110);
  return {
    x: rng() * W * 1.25 - 0.125 * W,
    y: rng() * H * 1.25 - 0.125 * H,
    r: 5 + rng() ** 2 * 21,
    phase: rng() * TAU,
  };
});

function paperMap(ctx: CanvasRenderingContext2D, frame: Frame) {
  const variation = fieldAngle(frame);
  const { time, duration, density } = frame;
  const cue = phase(time, paperTicks, duration);
  const index = stageFor(cue.group, paperCentres.length, frame);
  const active =
    frame.selected === null
      ? cue.group
      : Math.round((index * (paperCentres.length - 1)) / Math.max(1, frame.route.stages.length - 1));
  const centre = paperCentres[active];
  const target = frame.selected === null ? cloudCamera(time) : centre;
  const scale = keyframes(time, [
    [0, 1.03],
    [3, 1.26],
    [6.7, 1.13],
    [9.4, 1.4],
    [12.2, 1.18],
    [15.8, 1.42],
    [18, 1.12],
    [20.9, 0.87],
  ]);
  const pivot = { x: mix(W / 2, target.x, 0.63), y: mix(H / 2, target.y, 0.53) };
  const project = (p: Point) => ({ x: (p.x - pivot.x) * scale + W * 0.5, y: (p.y - pivot.y) * scale + H * 0.5 });
  const focus = project(centre);
  ctx.fillStyle = "#ececea";
  ctx.fillRect(0, 0, W, H);
  glow(ctx, { x: W * 0.63, y: H * 0.39 }, 680, "#ffffff50", "#ffffff16", "#ffffff00");
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(scale, scale);
  ctx.translate(-pivot.x, -pivot.y);
  for (const point of fog) {
    if (density < 0.8 && point.r < 8) continue;
    const p = {
      x: point.x + Math.sin(time * 0.26 + point.phase) * 10,
      y: point.y + Math.cos(time * 0.34 + point.phase) * 8,
    };
    glow(ctx, p, point.r, "#242a2945", "#222c2719", "#29373500");
  }
  for (let i = 0; i < paperCentres.length; i++) {
    glow(ctx, paperCentres[i], 99, i === active ? "#15181763" : "#242b253d", "#30353324", "#11131100");
  }
  longTies(ctx, paperCentres, active, time, false);
  paintCloud(ctx, paperCloud, time, active, density, false);
  ctx.restore();

  const entry = frame.route.stages[index];
  const records = [...entry.dependencies.map((id) => "FROM " + id), ...entry.tools];
  const petals = records.slice(0, 5);
  petals.forEach((record, i) => {
    const angle = variation - 2.55 + (i * TAU) / petals.length + 0.15 * Math.sin(time * 0.93);
    const reach = (92 + (i % 2) * 62) * (0.35 + 0.65 * ease(cue.elapsed / 0.65));
    const end = { x: focus.x + reach * Math.cos(angle), y: focus.y + reach * Math.sin(angle) };
    const path: Cubic = [
      focus,
      { x: focus.x + 42 * Math.cos(angle + 1), y: focus.y + 42 * Math.sin(angle + 1) },
      { x: end.x, y: end.y - 24 },
      end,
    ];
    ctx.beginPath();
    cubicPath(ctx, path);
    ctx.strokeStyle = "#385b55ab";
    ctx.lineWidth = 1.7;
    ctx.stroke();
    for (let j = 0; j < 5; j++) {
      const point = cubicAt(path, (time * 0.65 + j / 5 + i * 0.17) % 1);
      ctx.fillStyle = "#133d36";
      ctx.fillRect(point.x - 2, point.y - 2, 4.5, 4.5);
    }
    if (i < 3) plate(ctx, record, end.x + 3, end.y, "#e2ece6ed", "#163b31", 12);
  });

  ctx.strokeStyle = "#272b2a50";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(0, focus.y);
  ctx.lineTo(W, focus.y);
  ctx.moveTo(focus.x, 0);
  ctx.lineTo(focus.x, H);
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const progress = (cue.elapsed * 0.59 + i * 0.24) % 1;
    ctx.strokeStyle = `rgba(14,29,27,${0.6 * (1 - progress)})`;
    ctx.lineWidth = 1.05;
    circle(ctx, focus, 15 + progress * 145);
    ctx.stroke();
  }
  ctx.fillStyle = "#171b1a";
  dot(ctx, focus, 7.5);
  paperCentres.forEach((p, group) => {
    if (group === active) return;
    const projected = project(p);
    const node = frame.route.stages[Math.round(((frame.route.stages.length - 1) * group) / (paperCentres.length - 1))];
    plate(ctx, node.label, projected.x + 7, projected.y - 8, "#e9eae7e0", "#242925", 14);
  });
  plate(ctx, entry.label.toUpperCase(), focus.x + 16, focus.y - 17, "#1b2220", "#f4f4ed", 16);
  plate(ctx, entry.agent + " / " + entry.gate, focus.x + 17, focus.y + 10, "#eeede6ef", "#17221e", 13);
  label(ctx, "ROUTE CONTEXT / " + frame.route.label.toUpperCase(), 24, 30, "#535955", 12);
  return {
    index,
    label: entry.label,
    hits: paperCentres.map((p, i) => ({
      ...project(p),
      r: 44,
      index: Math.round(((frame.route.stages.length - 1) * i) / 4),
    })),
  };
}

const nightCentres = [
  { x: 510, y: 185 },
  { x: 748, y: 272 },
  { x: 888, y: 473 },
  { x: 600, y: 535 },
  { x: 352, y: 611 },
  { x: 198, y: 426 },
  { x: 493, y: 378 },
  { x: 757, y: 624 },
];
const nightCloud = cloud(85223, nightCentres, [104, 91, 108, 90, 105, 93, 88, 87], 805);
const nightTicks = [0, 2, 4.5, 7.5, 10.5, 13, 16, 18.5];
const nightCore = springPath(nightCentres, nightTicks, 19.853168, 66, 12);
const nightPointer = seeded(492);
const feelers = Array.from({ length: 23 }, (_, i) => ({
  theta: (TAU * i) / 23 + (nightPointer() - 0.5) * 0.35,
  length: 85 + nightPointer() * 245,
  wave: nightPointer() * TAU,
}));

function crawler(ctx: CanvasRenderingContext2D, frame: Frame) {
  const variation = fieldAngle(frame);
  const { time, duration, density } = frame;
  const cue = phase(time, nightTicks, duration);
  const index = stageFor(cue.group, nightCentres.length, frame);
  const active =
    frame.selected === null
      ? cue.group
      : Math.round((index * (nightCentres.length - 1)) / Math.max(1, frame.route.stages.length - 1));
  const hub = frame.selected === null ? nightCore(time) : nightCentres[active];
  const focus = nightCentres[active];
  const amount = ease(cue.elapsed / 0.88);
  const zoom = keyframes(time, [
    [0, 1.08],
    [3, 1.25],
    [8, 1.05],
    [11.4, 1.32],
    [15, 1.11],
    [19.7, 0.89],
  ]);
  const pivot = { x: mix(W / 2, hub.x, 0.55), y: mix(H / 2, hub.y, 0.39) };
  const project = (p: Point) => ({ x: (p.x - pivot.x) * zoom + W / 2, y: (p.y - pivot.y) * zoom + H / 2 });
  ctx.fillStyle = "#090a0a";
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-pivot.x, -pivot.y);
  for (const p of nightCentres) {
    glow(ctx, p, 145, "#d9e0dd19", "#e7edea0a", "#bfcac400");
  }
  paintCloud(ctx, nightCloud, time, active, density, true);
  // Each island has its own folded surface. The leading scan exposes one band of its mesh.
  nightCentres.forEach((island, islandIndex) => {
    const locked = islandIndex === active;
    const scan = (time * 0.37 + islandIndex * 0.33) % 1;
    const rings = density < 0.8 ? 9 : 16;
    for (let row = 1; row <= rings; row++) {
      const radius = row / rings;
      const signal = Math.max(0, 1 - Math.abs(radius - scan) * 7);
      ctx.beginPath();
      for (let j = 0; j <= 72; j++) {
        const a = (j * TAU) / 72;
        const bend =
          1 +
          0.21 * Math.sin(a * 3 + variation + islandIndex + radius * 3 + time * 0.42) +
          0.12 * Math.cos(a * 5 - radius * 4 + time * 0.29);
        const r = (100 + 13 * (islandIndex % 4)) * radius * bend;
        const x = island.x + r * Math.cos(a);
        const y = island.y + r * (0.68 * Math.sin(a) + 0.32 * Math.cos(a));
        if (j === 0 || (j + row) % 17 === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        if ((j + islandIndex) % 6 === 0) {
          ctx.lineTo(x - (x - island.x) / row, y - (y - island.y) / row);
          ctx.moveTo(x, y);
        }
      }
      ctx.strokeStyle = `rgba(199,226,213,${(locked ? 0.18 : 0.065) + signal * (locked ? 0.48 : 0.16)})`;
      ctx.lineWidth = locked ? 1.35 : 0.85;
      ctx.stroke();
    }
  });
  const previous = nightCentres[(active + nightCentres.length - 1) % nightCentres.length];
  for (let i = 0; i < (density < 0.8 ? 5 : 11); i++) {
    const sag = (i - 5) * 15 + 38 * Math.sin(time * 0.83 + i * 0.3);
    const path: Cubic = [previous, { x: previous.x + 50, y: previous.y + sag }, { x: hub.x - 70, y: hub.y - sag }, hub];
    ctx.beginPath();
    cubicPath(ctx, path);
    ctx.strokeStyle = "#bbddcf39";
    ctx.lineWidth = 0.95;
    ctx.stroke();
    const bead = cubicAt(path, (time * 0.8 + i * 0.19) % 1);
    ctx.fillStyle = "#d5f3e5bd";
    ctx.fillRect(bead.x, bead.y, 3.6, 3.6);
  }
  if (time > 10.25 && time < 13.3) {
    const burstAge = time - 10.25;
    ctx.fillStyle = "#edf4ef99";
    for (let i = 0; i < 190; i++) {
      const n = nightCloud.nodes[(i * 43 + Math.floor(variation * 100)) % nightCloud.nodes.length];
      const flight = clamp((burstAge - (i % 8) * 0.19) / 1.45);
      if (flight === 0 || flight === 1) continue;
      const x = mix(nightCentres[4].x, n.x, ease(flight));
      const y = mix(nightCentres[4].y, n.y, ease(flight)) - 40 * Math.sin(flight * Math.PI);
      ctx.fillRect(x, y, 2 + (i % 7 === 0 ? 4 : 0), 2 + (i % 7 === 0 ? 4 : 0));
    }
  }
  const stage = frame.route.stages[index];
  const contacts = [...stage.tools, ...stage.dependencies.map((id) => "← " + id), stage.agent];
  const callouts: { text: string; point: Point }[] = [];
  feelers.forEach(({ theta, length, wave }, i) => {
    const angle = theta + variation * Math.sin(i + 1) + Math.sin(time * 0.81 + wave) * 0.19;
    const lengthNow = (i % 6 === 0 ? 1.45 : 1) * length * mix(0.26, 1, amount);
    const end = { x: focus.x + Math.cos(angle) * lengthNow, y: focus.y + Math.sin(angle) * lengthNow * 0.7 };
    const twist = Math.cos(time * 1.17 + wave) * 57;
    const path: Cubic = [
      hub,
      { x: hub.x + Math.cos(angle + 0.85) * 62, y: hub.y + Math.sin(angle + 0.85) * 65 },
      { x: mix(hub.x, end.x, 0.58) + twist, y: mix(hub.y, end.y, 0.76) - twist },
      end,
    ];
    ctx.beginPath();
    cubicPath(ctx, path);
    ctx.strokeStyle = i % 4 === 0 ? "#e9f0eb8c" : "#a8b2ad61";
    ctx.lineWidth = i % 4 === 0 ? 1.7 : 0.92;
    ctx.stroke();
    for (let j = 0; j < 3; j++) {
      const p = (time * (0.28 + i * 0.004) + wave * 0.54 + j * 0.18) % 1;
      const at = cubicAt(path, p);
      ctx.fillStyle = j === 1 ? "#f3fbf4db" : "#d0ded58c";
      ctx.fillRect(at.x, at.y, j === 1 ? 4.5 : 2.1, j === 1 ? 4.5 : 2.1);
    }
    // Space consecutive records around the shell to keep text out of the moving core.
    if (i % 4 === 0 && contacts[i / 4] && amount > 0.72) {
      callouts.push({ text: contacts[i / 4], point: project(end) });
    }
  });
  glow(ctx, hub, 85, "#cfd9d774", "#d6dedc20", "#b5cebb00");
  ctx.fillStyle = "#07100e";
  dot(ctx, hub, 24);
  for (let blade = 0; blade < 13; blade++) {
    const angle = (blade * TAU) / 13 + time * 1.65;
    ctx.beginPath();
    ctx.arc(hub.x, hub.y, 29 + 3 * Math.sin(time * 4), angle, angle + 0.28);
    ctx.strokeStyle = blade % 3 === 0 ? "#f4fff5" : "#9eafa3";
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  for (const r of [13, 23, 39]) {
    ctx.strokeStyle = r === 39 ? "#9faca678" : "#e6f2e9b0";
    ctx.lineWidth = 1.1;
    circle(ctx, hub, r);
    ctx.stroke();
  }
  ctx.fillStyle = "#e7f3ea";
  dot(ctx, hub, 4);
  ctx.restore();
  for (const { text, point } of callouts) {
    if (point.x < 8 || point.x > W - 12 || point.y < 38 || point.y > H - 15) continue;
    plate(ctx, text, point.x + 4, point.y + 5, "#151f1cf2", "#d6eadd", 13);
  }
  const selected = project(hub);
  plate(ctx, frame.route.stages[index].label.toUpperCase(), selected.x + 48, selected.y - 18, "#d1ded5", "#141918", 15);
  label(ctx, "ANALYSIS CRAWLER / DECLARED ROUTE", 22, 35, "#b9c4ba", 13);
  return {
    index,
    label: frame.route.stages[index].label,
    hits: nightCentres.map((p, i) => ({
      ...project(p),
      r: 37,
      index: Math.round(((frame.route.stages.length - 1) * i) / 7),
    })),
  };
}

export const mapScene: Scene = {
  id: "context-map",
  title: "Context map",
  subtitle: "Clusters, camera focus and evidence hand-offs",
  duration: 21,
  mode: "paper",
  panels: 8,
  marks: ["00.00", "04.20", "08.50", "12.40", "16.70"],
  description:
    "Five focus stations map the selected production route. Dense seeded points make the structure visible; the selected stage and its command references are sourced.",
  render: paperMap,
};

export const crawlerScene: Scene = {
  id: "protocol-crawler",
  title: "Protocol crawler",
  subtitle: "Spring-driven traversal through an atlas of stages",
  duration: 19.853168,
  mode: "ink",
  panels: 6,
  marks: ["00.00", "02.00", "04.50", "07.50", "10.50", "13.00", "16.00", "18.50"],
  description:
    "A damped spring moves the hub between evidence islands. Each bright fan scans a stage and exposes its declared tool references.",
  render: crawler,
};
