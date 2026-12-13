import { clamp } from "../reel-studies/plan";
import { H, W, surface, type Picture } from "../reel-studies/stage";

type Point = { x: number; y: number };
type Vector = Point & { confidence: number };

const WIDTH = 72;
const HEIGHT = 128;
const COLUMNS = 9;
const ROWS = 13;
const SEARCH = 6;
const PATCH = [-3, -1, 1, 3];
const still = (): Vector => ({ x: 0, y: 0, confidence: 0 });

function frameLuma(picture: Picture) {
  const c = surface(WIDTH, HEIGHT);
  c.drawImage(picture, 0, 0, WIDTH, HEIGHT);
  const rgba = c.getImageData(0, 0, WIDTH, HEIGHT).data;
  return Float32Array.from({ length: WIDTH * HEIGHT }, (_, i) => {
    const j = i * 4;
    return (rgba[j]! * 0.2126 + rgba[j + 1]! * 0.7152 + rgba[j + 2]! * 0.0722) / 255;
  });
}

export function matchFlowPatch(
  from: Float32Array,
  to: Float32Array,
  width: number,
  height: number,
  x: number,
  y: number,
): Vector {
  const offsets = PATCH.flatMap((dy) => PATCH.map((dx) => dy * width + dx));
  if (x < 3 || x >= width - 3 || y < 3 || y >= height - 3) return still();

  const start = y * width + x;
  const block = offsets.map((offset) => from[start + offset]!);
  const mean = block.reduce((sum, value) => sum + value, 0) / block.length;
  const texture = block.reduce((sum, value) => sum + Math.abs(value - mean), 0) / block.length;
  if (texture < 0.018) return still();

  let bestCost = Number.POSITIVE_INFINITY;
  let bestX = 0;
  let bestY = 0;
  for (let dy = Math.max(-SEARCH, 3 - y); dy <= Math.min(SEARCH, height - 4 - y); dy++) {
    for (let dx = Math.max(-SEARCH, 3 - x); dx <= Math.min(SEARCH, width - 4 - x); dx++) {
      const origin = start + dy * width + dx;
      let bias = 0;
      for (let i = 0; i < offsets.length; i++) bias += to[origin + offsets[i]!]! - block[i]!;
      bias /= offsets.length;
      let difference = 0;
      for (let i = 0; i < offsets.length; i++)
        difference += Math.abs(to[origin + offsets[i]!]! - block[i]! - bias * 0.78);
      const cost = difference / offsets.length + Math.abs(bias) * 0.05 + (dx * dx + dy * dy) * 0.00052;
      if (cost < bestCost) {
        bestCost = cost;
        bestX = dx;
        bestY = dy;
      }
    }
  }
  const confidence = clamp(1 - bestCost / Math.min(0.11, texture * 0.87));
  return { x: bestX, y: bestY, confidence };
}

function flowGrid(from: Float32Array, to: Float32Array) {
  return Array.from({ length: (COLUMNS + 1) * (ROWS + 1) }, (_, i) => {
    const col = i % (COLUMNS + 1);
    const row = Math.floor(i / (COLUMNS + 1));
    if (!col || !row || col === COLUMNS || row === ROWS) return still();
    const x = Math.round((col * (WIDTH - 1)) / COLUMNS);
    const y = Math.round((row * (HEIGHT - 1)) / ROWS);
    return matchFlowPatch(from, to, WIDTH, HEIGHT, x, y);
  });
}

function coherent(own: Vector[], reverse: Vector[]) {
  const stride = COLUMNS + 1;
  return own.map((vector, i) => {
    if (!vector.confidence) return vector;
    const col = i % stride;
    const row = Math.floor(i / stride);
    const backCol = Math.max(1, Math.min(COLUMNS - 1, Math.round(col + (vector.x * COLUMNS) / WIDTH)));
    const backRow = Math.max(1, Math.min(ROWS - 1, Math.round(row + (vector.y * ROWS) / HEIGHT)));
    const back = reverse[backRow * stride + backCol]!;
    const support = back.confidence * clamp(1 - Math.hypot(back.x + vector.x, back.y + vector.y) / 7);
    const confidence = vector.confidence * support;
    return { ...vector, confidence };
  });
}

// Move one triangular patch through an affine transform. Its neighbour shares the same edge.
function triangle(
  output: CanvasRenderingContext2D,
  picture: Picture,
  source: [Point, Point, Point],
  target: [Point, Point, Point],
) {
  const [origin, horizontal, vertical] = source;
  const [corner, along, across] = target;
  const a = (along.x - corner.x) / (horizontal.x - origin.x);
  const b = (along.y - corner.y) / (horizontal.x - origin.x);
  const c = (across.x - corner.x) / (vertical.y - origin.y);
  const d = (across.y - corner.y) / (vertical.y - origin.y);
  if (a * d - b * c < 0.1) return;
  const centreX = (corner.x + along.x + across.x) / 3;
  const centreY = (corner.y + along.y + across.y) / 3;

  output.save();
  output.beginPath();
  for (const [i, { x, y }] of target.entries()) {
    const distance = Math.max(1, Math.hypot(x - centreX, y - centreY));
    const bleed = 0.7 / distance;
    const px = x + (x - centreX) * bleed;
    const py = y + (y - centreY) * bleed;
    if (!i) output.moveTo(px, py);
    else output.lineTo(px, py);
  }
  output.closePath();
  output.clip();
  output.transform(a, b, c, d, corner.x - a * origin.x - c * origin.y, corner.y - b * origin.x - d * origin.y);
  output.drawImage(picture, 0, 0, W, H);
  output.restore();
}

function warp(picture: Picture, field: Vector[], progress: number) {
  const c = surface();
  c.drawImage(picture, 0, 0, W, H);
  const stride = COLUMNS + 1;
  const anchors = field.map((_, i) => ({ x: ((i % stride) * W) / COLUMNS, y: (Math.floor(i / stride) * H) / ROWS }));
  const moved = anchors.map(({ x, y }, i) => {
    const vector = field[i]!;
    const displacement = clamp(vector.confidence * 1.65) * progress;
    return {
      x: x + (vector.x * W * displacement) / WIDTH,
      y: y + (vector.y * H * displacement) / HEIGHT,
    };
  });
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLUMNS; col++) {
      const i = row * stride + col;
      const right = i + 1;
      const lower = i + stride;
      const diagonal = lower + 1;
      if (![i, right, lower, diagonal].some((j) => field[j]!.confidence > 0.06)) continue;
      triangle(c, picture, [anchors[i]!, anchors[right]!, anchors[lower]!], [moved[i]!, moved[right]!, moved[lower]!]);
      triangle(
        c,
        picture,
        [anchors[diagonal]!, anchors[lower]!, anchors[right]!],
        [moved[diagonal]!, moved[lower]!, moved[right]!],
      );
    }
  }
  return c.canvas;
}

export function warpPair(from: Picture, to: Picture, progress: number): [Picture, Picture] | null {
  const a = frameLuma(from);
  const b = frameLuma(to);
  const rawForward = flowGrid(a, b);
  const rawBackward = flowGrid(b, a);
  const forward = coherent(rawForward, rawBackward);
  const backward = coherent(rawBackward, rawForward);
  const supported = forward.filter(({ confidence }) => confidence >= 0.15).length;
  if (supported < (ROWS - 1) * (COLUMNS - 1) * 0.23) return null;
  return [warp(from, forward, progress), warp(to, backward, 1 - progress)];
}
