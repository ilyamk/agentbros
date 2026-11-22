import { TAU, cubicAt, gaussian, glow, keyframes, mix, seeded, type Point, type Cubic } from "./core";

const random = seeded(57109);
const grains = Array.from({ length: 2350 }, () => ({
  angle: random() * TAU,
  drift: random(),
  radial: gaussian(random),
  height: gaussian(random),
  spark: random(),
}));
const dust = Array.from({ length: 340 }, () => ({
  x: random() * 1080,
  y: random() * 720,
  r: random() * 2,
  phase: random() * TAU,
}));
const centres = [
  { x: 190, y: 286 },
  { x: 482, y: 211 },
  { x: 756, y: 326 },
  { x: 418, y: 503 },
];
const knots = [
  [0, 2],
  [1, 0],
  [2, 3],
  [3, 1],
  [0, 3],
  [1, 2],
];
const cameraKeys = [
  [0, 1],
  [1.35, 1],
  [2.8, 1.46],
  [4.9, 1.28],
  [7, 1.48],
  [10, 1.26],
  [12.3, 1.5],
  [14.4, 1.68],
  [16.5, 1.04],
  [19.7, 0.98],
] as const;

export function orbitField(ctx: CanvasRenderingContext2D, t: number, active: number, light: boolean): Point[] {
  const scale = keyframes(t, cameraKeys);
  const core = { x: 540 + Math.sin(t * 0.43) * 37, y: 347 + Math.cos(t * 0.52) * 24 };
  const project = (x: number, y: number) => ({
    x: 500 + (x - 500) * scale + Math.sin(t * 0.35) * 28,
    y: 324 + (y - 324) * scale,
  });
  const nexus = project(core.x, core.y);
  const lock = centres.map((_, i) => {
    const start = [1.6, 4.6, 7.5, 10.7][i],
      end = [4.6, 7.5, 10.7, 14.3][i];
    return keyframes(t, [
      [start - 0.7, 0],
      [start + 0.65, 1],
      [end - 0.7, 1],
      [end + 0.6, 0],
    ]);
  });
  const hubs = centres.map((p, i) =>
    project(
      mix(p.x, core.x, lock[i] * 0.73) + 28 * Math.sin(t * 0.43 + i * 1.5),
      mix(p.y, core.y, lock[i] * 0.73) + 24 * Math.sin(t * 0.38 + i),
    ),
  );
  ctx.fillStyle = "#020403";
  ctx.fillRect(0, 0, 1000, 650);
  for (const d of dust) {
    const x = ((d.x + t * (2 + d.r)) % 1040) - 20;
    ctx.fillStyle = d.r > 1.8 ? "#bcc4ba95" : "#cdd7c135";
    ctx.fillRect(x, d.y + Math.sin(t * 0.3 + d.phase) * 6, d.r, d.r);
  }
  // All carriers pass near the same collecting node before spreading towards another ring.
  for (const [edge, [from, to]] of knots.entries()) {
    const a = hubs[from],
      b = hubs[to];
    for (let fibre = 0; fibre < (light ? 10 : 24); fibre++) {
      const n = fibre - (light ? 5 : 12);
      const bend = Math.sin(t * 0.76 + edge + fibre * 0.33) * 19;
      const path: Cubic = [
        a,
        { x: mix(a.x, nexus.x, 0.83) + n * 1.2, y: nexus.y + n * 2 + bend },
        { x: mix(nexus.x, b.x, 0.13) - n * 1.7, y: nexus.y + n * 2 - bend },
        b,
      ];
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.bezierCurveTo(path[1].x, path[1].y, path[2].x, path[2].y, b.x, b.y);
      ctx.strokeStyle = from === active || to === active ? (fibre % 4 === 0 ? "#ff61a055" : "#fdf6f554") : "#c6cfc73e";
      ctx.lineWidth = fibre % 8 === 0 ? 1.5 : 0.65;
      ctx.stroke();
      const packet = cubicAt(path, (t * (0.17 + edge * 0.018) + fibre * 0.147) % 1);
      ctx.fillStyle = fibre % 4 === 0 ? "#ff7bad" : "#fbfff3";
      ctx.fillRect(packet.x, packet.y, 1.8, 1.8);
    }
  }
  // Several winding streams share a crossing, with loose outer fibres shedding particles.
  for (let lane = 0; lane < 3; lane++) {
    for (let strand = 0; strand < (light ? 9 : 22); strand++) {
      ctx.beginPath();
      for (let j = 0; j <= 88; j++) {
        const u = (j - 44) / 44;
        const x = nexus.x + u * 670;
        const envelope = Math.sin(u * Math.PI);
        const y =
          nexus.y +
          envelope * (92 * Math.sin(u * 5 + t * 0.73 + lane * 2.1) + 58 * Math.cos(lane + t * 0.31)) +
          Math.sin(u * 8 + strand * 0.95 + t) * envelope * (12 + 7 * Math.sin(t + lane));
        if (j === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = strand % 5 === 0 ? "#ffc2de62" : "#f6ffea52";
      ctx.lineWidth = strand % 7 === 0 ? 1.4 : 0.73;
      ctx.stroke();
    }
  }
  hubs.forEach((hub, i) => {
    const focus = i === active;
    const pulse = (1 + Math.sin(t * 0.8 + i * 1.7)) * 0.5;
    const r = scale * (73 + 30 * pulse + lock[i] * 155);
    const tilt = 0.23 + lock[i] * 0.23 + 0.46 * (0.5 + 0.5 * Math.sin(i * 1.5 + t * 0.45));
    const spin = i * 0.92 + 0.43 * Math.sin(t * 0.59 + i);
    const c = Math.cos(spin),
      s = Math.sin(spin);
    const point = (a: number, jitter: number, z: number) => {
      const rr = r * (1 + 0.064 * Math.sin(a * 3 + t * 0.61 + i)) + jitter;
      const x = Math.cos(a) * rr * tilt + z,
        y = Math.sin(a) * rr;
      return { x: hub.x + x * c - y * s, y: hub.y + x * s + y * c };
    };
    for (let strand = 0; strand < (light ? 12 : 25); strand++) {
      ctx.beginPath();
      for (let j = 0; j <= 104; j++) {
        const a = (TAU * j) / 104;
        const p = point(
          a,
          Math.sin(a * 5 + strand + t) * 3 + Math.cos(strand * 3.7) * 4,
          Math.sin(a * 3 + strand * 0.8 + t) * 4,
        );
        if (j === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = focus && strand % 3 === 0 ? "#fa689567" : "#d4dcd543";
      ctx.lineWidth = 0.72;
      ctx.stroke();
    }
    for (let tone = 0; tone < 4; tone++) {
      ctx.beginPath();
      for (let j = tone; j < grains.length; j += light ? 8 : 4) {
        const g = grains[j];
        const a = g.angle + t * (0.24 + 0.35 * g.drift) + i;
        const p = point(
          a,
          g.radial * (7 + 11 * pulse + 7 * lock[i]),
          g.height * (6 + 4 * Math.sin(a * 2 + t) + 3 * lock[i]),
        );
        const size = g.spark > 0.97 ? 2.7 : 1.1;
        ctx.rect(p.x, p.y, size, size);
      }
      ctx.fillStyle = focus
        ? ["#f593bda3", "#f16c9c8f", "#ffd4eaaa", "#fffaf6c9"][tone]
        : ["#97a1986a", "#bcc8b96b", "#d1ddcd8c", "#faffedbb"][tone];
      ctx.fill();
    }
  });
  glow(ctx, nexus, 43, "#ffffffab", "#f7cfdf55", "#ffffff00");
  const rad = 12 * scale;
  const metal = ctx.createRadialGradient(nexus.x - rad * 0.35, nexus.y - rad * 0.5, 1, nexus.x, nexus.y, rad);
  metal.addColorStop(0, "#fff");
  metal.addColorStop(0.48, "#e1e3db");
  metal.addColorStop(1, "#444844");
  ctx.fillStyle = metal;
  ctx.beginPath();
  ctx.arc(nexus.x, nexus.y, rad, 0, TAU);
  ctx.fill();
  return hubs;
}
