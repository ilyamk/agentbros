import { cubicAt, cubicPath, seeded, type Cubic, type Stage } from "./core";
const rng = seeded(42035);
const strands = Array.from({ length: 70 }, () => ({
  x: rng(),
  a: rng(),
  bend: rng(),
  offset: rng(),
  rate: 0.13 + rng() * 0.19,
}));
export function ledgerWire(ctx: CanvasRenderingContext2D, t: number, stages: Stage[], active: number, light: boolean) {
  const w = 125,
    h = 660;
  ctx.fillStyle = "#060806";
  ctx.fillRect(0, 0, w, h);
  const rail = 94;
  for (let i = 0; i < strands.length; i += light ? 2 : 1) {
    const strand = strands[i];
    const target = i % stages.length;
    const y = 23 + (target * (h - 46)) / (stages.length - 1);
    const drift = 3 * Math.sin(t * 0.7 + strand.offset * 6);
    const path: Cubic = [
      { x: 6 + strand.x * 23, y: strand.a * 65 },
      { x: 38 + strand.bend * 48 + drift, y: 170 },
      { x: 32 + strand.x * 56, y: y - 85 },
      { x: rail, y },
    ];
    ctx.beginPath();
    cubicPath(ctx, path);
    ctx.strokeStyle = target === active ? "#b096fbba" : target < active ? "#dfdcef57" : "#82878040";
    ctx.lineWidth = target === active ? 1.65 : 0.8;
    ctx.stroke();
    const u = (t * strand.rate + strand.offset) % 1;
    const packet = cubicAt(path, u);
    ctx.fillStyle = target === active ? "#d3bfff" : "#e2e8dc";
    ctx.fillRect(packet.x - 1.1, packet.y, 2.2, 3);
  }
  ctx.fillStyle = "#283029";
  ctx.fillRect(rail, 10, 2, h - 20);
  stages.forEach((stage, i) => {
    const y = 23 + (i * (h - 46)) / (stages.length - 1);
    ctx.fillStyle = i === active ? "#b394ff" : i < active ? "#d9ddd5" : "#656b66";
    ctx.fillRect(rail - 3, y - 4, i === active ? 31 : 12, 8);
    if (i <= active) {
      ctx.fillRect(33, y - 7, 40, 14);
      ctx.fillStyle = "#111213";
      ctx.font = "bold 10px monospace";
      ctx.fillText(String(stage.outputCount) + " OUT", 35, y + 3);
    }
  });
}
