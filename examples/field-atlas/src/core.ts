export const W = 1080;
export const H = 936;
export const TAU = Math.PI * 2;

export interface Stage {
  id: string;
  label: string;
  agent: string;
  gate: string;
  purpose: string;
  tools: string[];
  outputCount: number;
  dependencies: string[];
  fanOut: "team" | "variant" | null;
  fanOutCount: number;
  returnsTo: string | null;
}

export interface Route {
  id: string;
  label: string;
  stages: Stage[];
}

export interface Count {
  id: string;
  count: number;
  label?: string;
}

export interface RepoData {
  routes: Route[];
  commands: { id: string; group: string; groupLabel: string }[];
  commandGroups: Count[];
  agents: { id: string; description: string }[];
  blocks: { id: string; name: string; category: string; tags: string[] }[];
  blockGroups: Count[];
  playbooks: { id: string; title: string }[];
  toolUsage: Count[];
  summary: { agents: number; commands: number; blocks: number; playbooks: number; stages: number; routes: number };
  snapshot: { commit: string };
}

export interface Point {
  x: number;
  y: number;
}
export interface Hit extends Point {
  index: number;
  r: number;
}
export interface Frame {
  seed?: number;
  time: number;
  duration: number;
  route: Route;
  selected: number | null;
  density: number;
}
export interface State {
  index: number;
  label: string;
  hits?: Hit[];
  immersive?: boolean;
}
export interface Scene {
  id: string;
  title: string;
  subtitle: string;
  duration: number;
  mode: "paper" | "ink" | "pink" | "mint";
  panels: 6 | 8;
  marks: string[];
  description: string;
  render(ctx: CanvasRenderingContext2D, frame: Frame): State;
}
export type Cubic = [Point, Point, Point, Point];
export type Vec3 = [number, number, number];

export const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
export const mix = (a: number, b: number, x: number) => a + (b - a) * x;
export const smooth = (x: number) => {
  const q = clamp(x);
  return q * q * (3 - 2 * q);
};
export const ease = (x: number) => 1 - (1 - clamp(x)) ** 3;
export const mod = (x: number, n: number) => ((x % n) + n) % n;

export function seeded(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function fieldAngle(frame: Frame) {
  const seed = frame.seed ?? 0;
  return seed === 0 ? 0 : TAU * ((Math.imul(seed, 2654435761) >>> 0) / 4294967296);
}

export function gaussian(rng: () => number) {
  return Math.sqrt(-2 * Math.log(Math.max(1e-8, rng()))) * Math.cos(TAU * rng());
}

export function keyframes(t: number, keys: readonly (readonly [number, number])[]) {
  const i = keys.findIndex((key) => key[0] > t);
  if (i === -1) return keys[keys.length - 1][1];
  if (i === 0) return keys[0][1];
  const [a, x] = keys[i - 1];
  const [b, y] = keys[i];
  return mix(x, y, smooth((t - a) / (b - a)));
}

export function phase(t: number, ticks: readonly number[], duration: number) {
  const idx = ticks.findIndex((stamp, i) => i > 0 && t < stamp);
  const group = idx < 0 ? ticks.length - 1 : idx - 1;
  const elapsed = Math.max(0, t - ticks[group]);
  const span = (ticks[group + 1] ?? duration) - ticks[group];
  return { group, elapsed, progress: clamp(elapsed / span) };
}

export function stageFor(group: number, groups: number, frame: Frame) {
  return frame.selected ?? Math.round(((frame.route.stages.length - 1) * group) / Math.max(1, groups - 1));
}

export function label(
  ctx: CanvasRenderingContext2D,
  copy: string,
  x: number,
  y: number,
  colour: string,
  size = 12,
  weight = 600,
) {
  ctx.font = `${weight} ${size}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  ctx.fillStyle = colour;
  ctx.fillText(copy, x, y);
}

export function plate(
  ctx: CanvasRenderingContext2D,
  copy: string,
  x: number,
  y: number,
  bg: string,
  fg: string,
  size = 13,
) {
  ctx.font = `700 ${size}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  const width = ctx.measureText(copy).width + 13;
  const left = clamp(x, 4, W - width - 4);
  ctx.fillStyle = bg;
  ctx.fillRect(left, y - size - 4, width, size + 8);
  ctx.fillStyle = fg;
  ctx.fillText(copy, left + 6, y - 1);
}

export function circle(ctx: CanvasRenderingContext2D, p: Point, r: number) {
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, TAU);
}

export function dot(ctx: CanvasRenderingContext2D, p: Point, r: number) {
  circle(ctx, p, r);
  ctx.fill();
}

export function line(ctx: CanvasRenderingContext2D, a: Point, b: Point) {
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
}

export function grid(ctx: CanvasRenderingContext2D, colour: string, spacing: number) {
  ctx.beginPath();
  for (let x = 0; x <= W; x += spacing) line(ctx, { x, y: 0 }, { x, y: H });
  for (let y = 0; y <= H; y += spacing) line(ctx, { x: 0, y }, { x: W, y });
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function glow(ctx: CanvasRenderingContext2D, p: Point, r: number, core: string, mid: string, edge: string) {
  const gradient = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
  gradient.addColorStop(0, core);
  gradient.addColorStop(0.3, mid);
  gradient.addColorStop(1, edge);
  ctx.fillStyle = gradient;
  ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
}

export function cubicAt(curve: Cubic, t: number): Point {
  const q = 1 - t;
  const a = q * q * q;
  const b = 3 * q * q * t;
  const c = 3 * q * t * t;
  const d = t * t * t;
  return {
    x: a * curve[0].x + b * curve[1].x + c * curve[2].x + d * curve[3].x,
    y: a * curve[0].y + b * curve[1].y + c * curve[2].y + d * curve[3].y,
  };
}
export function cubicPath(ctx: CanvasRenderingContext2D, curve: Cubic) {
  const [a, b, c, d] = curve;
  ctx.moveTo(a.x, a.y);
  ctx.bezierCurveTo(b.x, b.y, c.x, c.y, d.x, d.y);
}

// Fixed 120 Hz integration. Seeking samples this tape without carrying state from the previous draw.
export function springPath(points: Point[], ticks: number[], duration: number, stiffness = 54, damping = 12) {
  const hz = 120;
  const dt = 1 / hz;
  const tape: Point[] = [{ ...points[0] }];
  let vx = 0;
  let vy = 0;
  const friction = Math.exp(-damping * dt);
  for (let i = 1; i <= Math.ceil(duration * hz); i++) {
    const old = tape[i - 1];
    const target = points[phase(i * dt, ticks, duration).group];
    vx = (vx + (target.x - old.x) * stiffness * dt) * friction;
    vy = (vy + (target.y - old.y) * stiffness * dt) * friction;
    tape.push({ x: old.x + vx * dt, y: old.y + vy * dt });
  }
  return (time: number) => {
    const i = clamp(time * hz, 0, tape.length - 1);
    const a = Math.floor(i);
    const b = Math.min(a + 1, tape.length - 1);
    return { x: mix(tape[a].x, tape[b].x, i - a), y: mix(tape[a].y, tape[b].y, i - a) };
  };
}

export function routeFingerprint(route: Route) {
  return {
    owners: new Set(route.stages.map((stage) => stage.agent)).size,
    gates: route.stages.filter((stage) => stage.gate !== "none").length,
    human: route.stages.filter((stage) => stage.gate === "user").length,
    references: route.stages.reduce((sum, stage) => sum + stage.tools.length, 0),
    assigned: new Set(route.stages.flatMap((stage) => stage.tools)).size,
    artefacts: route.stages.reduce((sum, stage) => sum + stage.outputCount, 0),
    dependencies: route.stages.reduce((sum, stage) => sum + stage.dependencies.length, 0),
  };
}
