import { loadVariableFont } from "@remotion/google-fonts/RobotoFlex";
import { splitGraphemes } from "../../../text-split";
import { clamp, smooth } from "../reel-studies/plan";
import {
  box,
  dot,
  hash,
  label,
  line,
  saved,
  surface,
  H,
  W,
  mono,
  sans,
  serif,
  type Brush,
  type Draw,
  type Stage,
} from "../reel-studies/stage";
import { calloutPosition, elasticPose, signedTypeDistance, variablePose, type TypeMode } from "./type-plan";

export { typeProfiles } from "./type-plan";

const MID = W / 2;
const TYPE_Y = 641;
const WIDTH = 444;
const TILE_W = 470;
const TILE_H = 188;
const LEFT = (W - TILE_W) / 2;
const FACE = '"Arial", sans-serif';
const FLEX_FACE = '"Roboto Flex", Arial, sans-serif';

export function loadLiveTypeFont() {
  return loadVariableFont("oblique 0deg 10deg", { subsets: ["latin", "cyrillic"] }).waitUntilDone();
}

type Font = { family?: string; size: number; weight?: number; width?: number; italic?: boolean };

function font(c: Brush, text: string, width: number, spec: Font) {
  const style = spec.italic ? "italic " : "";
  const face = spec.family ?? FACE;
  const weight = spec.weight ?? 700;
  const size = spec.size;
  c.font = style + weight + " " + size + "px " + face;
  c.fontKerning = "normal";
  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  const measured = c.measureText(text);
  const ratio = Math.min(1, width / Math.max(1, measured.width * (spec.width ?? 1)));
  c.font = style + weight + " " + size * ratio + "px " + face;
  return {
    size: size * ratio,
    baseline: (measured.actualBoundingBoxAscent - measured.actualBoundingBoxDescent) * 0.5 * ratio,
  };
}

function setTitle(
  c: Brush,
  text: string,
  x: number,
  y: number,
  spec: Font,
  paint: string | CanvasGradient,
  width = WIDTH,
) {
  const { baseline } = font(c, text, width, spec);
  c.fillStyle = paint;
  c.fillText(text, x, y + baseline);
}

function scrim(s: Stage, y: number, opacity = 0.78) {
  const { c } = s;
  const shade = c.createLinearGradient(0, y - 180, 0, y + 170);
  shade.addColorStop(0, "transparent");
  shade.addColorStop(0.36, `rgba(9,15,19,${opacity * 0.6})`);
  shade.addColorStop(0.62, `rgba(9,15,19,${opacity})`);
  shade.addColorStop(1, "transparent");
  c.fillStyle = shade;
  c.fillRect(0, y - 180, W, 350);
}

function runningTitle(s: Stage, y: number, title: string | undefined) {
  const { c, p, t } = s;
  saved(c, () => {
    c.globalAlpha *= smooth(t, 0.12, 0.3);
    line(c, MID - 26, y - 19, MID + 26, y - 19, p.accent, 1.2);
    if (title) label(c, title.toUpperCase(), MID, y, 13, p.paper, 408, mono, 500);
  });
}

type Glyph = {
  mask: HTMLCanvasElement;
  alpha?: Uint8ClampedArray;
  distance?: Float32Array;
  points?: { x: number; y: number; strength: number }[];
  edges?: Edge[];
};
const glyphCache = new Map<string, Glyph>();

function glyph(word: string, spec: Font) {
  const key = JSON.stringify([word, spec]);
  const cached = glyphCache.get(key);
  if (cached) return cached;
  const mask = surface(TILE_W, TILE_H);
  setTitle(mask, word, TILE_W / 2, TILE_H / 2, spec, "#FFFFFF");
  const result: Glyph = { mask: mask.canvas };
  if (glyphCache.size >= 12) {
    const oldest = glyphCache.keys().next().value;
    if (oldest !== undefined) glyphCache.delete(oldest);
  }
  glyphCache.set(key, result);
  return result;
}

function glyphAlpha(g: Glyph) {
  if (g.alpha) return g.alpha;
  const rgba = g.mask.getContext("2d")!.getImageData(0, 0, TILE_W, TILE_H).data;
  const alpha = new Uint8ClampedArray(TILE_W * TILE_H);
  for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3]!;
  return (g.alpha = alpha);
}

function coloured(g: Glyph, paint: string | ((c: Brush) => CanvasGradient)) {
  const layer = surface(TILE_W, TILE_H);
  layer.fillStyle = typeof paint === "string" ? paint : paint(layer);
  layer.fillRect(0, 0, TILE_W, TILE_H);
  layer.globalCompositeOperation = "destination-in";
  layer.drawImage(g.mask, 0, 0);
  return layer.canvas;
}

const variable: Draw = (s) => {
  const { c, p, t } = s;
  const sample = t * (p.samples.length - 1);
  const lo = Math.floor(sample);
  const voice = p.samples[lo]! + (p.samples[Math.ceil(sample)]! - p.samples[lo]!) * (sample - lo);
  const pose = variablePose(t, voice);
  s.image(s.plate);
  scrim(s, TYPE_Y, 0.75);
  const visible = smooth(t, 0.02, 0.15);
  saved(c, () => {
    c.globalAlpha = visible;
    const y = TYPE_Y + (1 - visible) * 18;
    c.translate(MID, y);
    c.transform(pose.width, 0, pose.lean, 1, 0, 0);
    const weight = Math.round(pose.weight);
    // The Roboto Flex face provides a real weight axis. Geometric transforms control lean and exact film width.
    setTitle(c, p.word, 0, 0, { family: FLEX_FACE, italic: true, size: 138, weight, width: pose.width }, p.paper);
  });
  runningTitle(s, TYPE_Y + 97, p.lines[0]);
};

const liquid: Draw = (s) => {
  const { c, p, t } = s;
  s.image(s.plate);
  scrim(s, TYPE_Y, 0.72);
  const g = coloured(glyph(p.word, { size: 125, weight: 900, italic: true }), (layer) => {
    const sheen = layer.createLinearGradient(0, 48, 0, 136);
    sheen.addColorStop(0, p.paper);
    sheen.addColorStop(0.41, "#B9D6D4");
    sheen.addColorStop(0.52, "#4D7374");
    sheen.addColorStop(0.65, "#D5E8DE");
    sheen.addColorStop(1, p.paper);
    return sheen;
  });
  const settle = smooth(t, 0.045, 0.62);
  const wave = 0.8 * Math.sin(settle * Math.PI) + (1 - settle) * 0.6;
  saved(c, () => {
    c.globalAlpha = smooth(t, 0.015, 0.15);
    for (let y = 0; y < TILE_H; y += 2) {
      const offset = wave * (31 * Math.sin(y * 0.051 - settle * 11) + 11 * Math.cos(y * 0.11 - settle * 7));
      const scale = 1 + wave * 0.057 * Math.sin(y * 0.071 - settle * 9);
      c.drawImage(g, 0, y, TILE_W, 2, MID + offset - (TILE_W * scale) / 2, TYPE_Y - TILE_H / 2 + y, TILE_W * scale, 2);
    }
  });
  runningTitle(s, TYPE_Y + 101, p.lines[0]);
};

type Edge = { x: number; y: number; dx: number; dy: number; nx: number; ny: number };

function extrusion(g: Glyph) {
  if (g.edges) return g.edges;
  const alpha = glyphAlpha(g);
  const step = 2;
  const inside = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < TILE_W && y < TILE_H && alpha[(y + 1) * TILE_W + x + 1]! >= 128;
  const edges: Edge[] = [];
  for (let y = 0; y < TILE_H; y += step) {
    for (let x = 0; x < TILE_W; x += step) {
      if (!inside(x, y)) continue;
      if (!inside(x - step, y)) edges.push({ x, y, dx: 0, dy: step, nx: -1, ny: 0 });
      if (!inside(x + step, y)) edges.push({ x: x + step, y, dx: 0, dy: step, nx: 1, ny: 0 });
      if (!inside(x, y - step)) edges.push({ x, y, dx: step, dy: 0, nx: 0, ny: -1 });
      if (!inside(x, y + step)) edges.push({ x, y: y + step, dx: step, dy: 0, nx: 0, ny: 1 });
    }
  }
  return (g.edges = edges);
}

const dimensional: Draw = (s) => {
  const { c, p, t } = s;
  s.image(s.plate);
  scrim(s, TYPE_Y, 0.72);
  const g = glyph(p.word, { size: 151, weight: 900 });
  const k = smooth(t, 0.01, 0.69);
  const yaw = -0.86 + k * 1.13;
  const pitch = 0.26 - k * 0.49;
  const a = Math.cos(yaw);
  const b = Math.sin(pitch) * Math.sin(yaw);
  const d = Math.cos(pitch);
  const depthX = -Math.sin(yaw) * 36;
  const depthY = Math.sin(pitch) * a * 36;
  const edgeTones = ["#805033", "#C49053", "#E5B97A", "#4F3028"];
  const edges = extrusion(g);
  const rim = coloured(g, (layer) => {
    const metal = layer.createLinearGradient(0, 33, TILE_W * 0.3, 149);
    metal.addColorStop(0, "#9F7043");
    metal.addColorStop(0.27 + k * 0.22, "#FAE6B9");
    metal.addColorStop(0.57 + k * 0.22, "#C69761");
    metal.addColorStop(1, "#F0D092");
    return metal;
  });
  saved(c, () => {
    c.globalAlpha = smooth(t, 0.02, 0.16);
    c.translate(MID - depthX / 2, TYPE_Y - depthY / 2);
    c.transform(a, b, 0, d, 0, 0);
    c.translate(-TILE_W / 2, -TILE_H / 2);
    const xOffset = depthX / a;
    const yOffset = (depthY - b * xOffset) / d;
    for (const { x, y, dx, dy, nx, ny } of edges) {
      if (nx * xOffset + ny * yOffset <= 0) continue;
      c.fillStyle = edgeTones[nx < 0 ? 0 : nx > 0 ? 1 : ny < 0 ? 2 : 3]!;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + dx, y + dy);
      c.lineTo(x + dx + xOffset, y + dy + yOffset);
      c.lineTo(x + xOffset, y + yOffset);
      c.closePath();
      c.fill();
    }
    c.drawImage(rim, 0, 0);
  });
  runningTitle(s, TYPE_Y + 109, p.lines[0]);
};

const glass: Draw = (s) => {
  const { c, p, t } = s;
  s.image(s.plate);
  const open = smooth(t, 0.02, 0.22);
  const y = TYPE_Y + (1 - open) * 20;
  const top = y - TILE_H / 2;
  scrim(s, y, 0.57);
  const g = glyph(p.word, { size: 122, weight: 900 });
  const layer = surface(TILE_W, TILE_H);
  const strip = surface(W, TILE_H + 30);
  // This strip uses the same moment as the background, displaced horizontally only inside each glyph.
  strip.drawImage(s.plate, 0, 14 - top, W, H);
  for (let row = 0; row < TILE_H; row += 2) {
    const n = row / TILE_H;
    const dx = Math.sin(n * 6 - t * 8) * 13 + Math.cos(n * 14 + t * 6) * 3;
    const dy = Math.cos(n * 8 + t * 2) * 12;
    layer.drawImage(strip.canvas, LEFT + dx, row + 14 + dy, TILE_W, 2, 0, row, TILE_W, 2);
  }
  const highlight = layer.createLinearGradient(0, 39, TILE_W, 129);
  const position = 0.12 + t * 0.68;
  highlight.addColorStop(0, "#B6F4EF28");
  highlight.addColorStop(position, "#D4FFF923");
  highlight.addColorStop(Math.min(0.94, position + 0.04), "#F1FFFAA1");
  highlight.addColorStop(Math.min(0.98, position + 0.12), "#B6E2E326");
  highlight.addColorStop(1, "#73BBDB4C");
  layer.fillStyle = highlight;
  layer.fillRect(0, 0, TILE_W, TILE_H);
  layer.globalCompositeOperation = "destination-in";
  layer.drawImage(g.mask, 0, 0);
  saved(c, () => {
    c.globalAlpha = open;
    const { baseline } = font(c, p.word, WIDTH, { size: 122, weight: 900 });
    c.strokeStyle = "#05131994";
    c.lineWidth = 7;
    c.strokeText(p.word, MID, y + baseline);
    c.strokeStyle = "#DDFFF9F5";
    c.lineWidth = 3;
    c.strokeText(p.word, MID, y + baseline);
    c.drawImage(layer.canvas, LEFT, top);
    c.lineWidth = 1;
    c.strokeStyle = "#E9FFFBBD";
    c.strokeText(p.word, MID, y + baseline);
  });
  runningTitle(s, y + 100, p.lines[0]);
};

const morph: Draw = (s) => {
  const { c, p, t } = s;
  s.image(s.plate);
  scrim(s, TYPE_Y, 0.85);
  const spec = { size: 120, weight: 900 };
  const from = glyph(p.word, spec);
  const to = glyph(p.lines[0] ?? p.word, spec);
  const m = smooth(t, 0.24, 0.65);
  const top = TYPE_Y - TILE_H / 2;
  const visible = smooth(t, 0.01, 0.15);
  saved(c, () => {
    c.globalAlpha = visible;
    if (m === 0 || m === 1) {
      c.drawImage(coloured(m === 0 ? from : to, p.paper), LEFT, top);
      return;
    }
    const a = (from.distance ??= signedTypeDistance(glyphAlpha(from), TILE_W, TILE_H));
    const b = (to.distance ??= signedTypeDistance(glyphAlpha(to), TILE_W, TILE_H));
    const artwork = surface(TILE_W, TILE_H);
    const shape = artwork.createImageData(TILE_W, TILE_H);
    const middle = 4 * m * (1 - m);
    const ink = Number.parseInt(p.paper.slice(1), 16);
    const amber = Number.parseInt(p.accent.slice(1), 16);
    const tint = middle * 0.76;
    const red = Math.round((ink >> 16) * (1 - tint) + (amber >> 16) * tint);
    const green = Math.round(((ink >> 8) & 255) * (1 - tint) + ((amber >> 8) & 255) * tint);
    const blue = Math.round((ink & 255) * (1 - tint) + (amber & 255) * tint);
    for (let i = 0; i < a.length; i++) {
      const bias = 10 * middle;
      const distance = a[i]! * (1 - m) + b[i]! * m + bias;
      if (distance < -1) continue;
      const at = i * 4;
      shape.data[at] = red;
      shape.data[at + 1] = green;
      shape.data[at + 2] = blue;
      shape.data[at + 3] = Math.round(clamp((distance + 1) / 2) * 255);
    }
    artwork.putImageData(shape, 0, 0);
    c.drawImage(artwork.canvas, LEFT, top);
  });
  runningTitle(s, TYPE_Y + 97, p.lines[1]);
};

const depth: Draw = (s) => {
  const { c, p, t } = s;
  s.image(s.plate);
  const emerge = smooth(t, 0.04, 0.59);
  const entry = Math.max(110, Math.min(540, s.y - 42));
  const y = entry + (94 - entry) * emerge;
  scrim(s, y, 0.48);
  saved(c, () => {
    c.globalAlpha = smooth(t, 0.02, 0.18);
    c.shadowColor = "#1C232C65";
    c.shadowBlur = 14;
    setTitle(c, p.word, MID, y, { size: 114, weight: 800 }, p.paper);
  });
  s.image(s.subject);
  // After the overlap, let the letter faces catch the light in front of the silhouette.
  saved(c, () => {
    c.globalAlpha = smooth(t, 0.38, 0.59);
    c.shadowColor = "#061019C0";
    c.shadowBlur = 12;
    setTitle(c, p.word, MID, y, { size: 114, weight: 800 }, p.paper);
  });
  saved(c, () => {
    c.globalAlpha = smooth(t, 0.27, 0.5);
    const length = 42 + 18 * emerge;
    const left = 40;
    const yMark = y + 61;
    line(c, left, yMark, left + length, yMark, p.accent, 1.2);
    label(c, p.lines[0] ?? "", left, yMark + 14, 12, p.paper, 230, mono, 500, "left");
  });
};

function particlePoints(g: Glyph) {
  if (g.points) return g.points;
  const alpha = glyphAlpha(g);
  const points = [];
  for (let y = 1; y < TILE_H; y += 2) {
    for (let x = 1; x < TILE_W; x += 2) {
      const strength = alpha[y * TILE_W + x]! / 255;
      if (strength > 0.44) points.push({ x, y, strength });
    }
  }
  return (g.points = points);
}

const particles = (s: Stage & { particleSeeds?: Uint32Array }) => {
  const { c, p, t } = s;
  s.image(s.plate);
  scrim(s, TYPE_Y, 0.86);
  const g = glyph(p.word, { size: 120, weight: 900 });
  const points = particlePoints(g);
  const set = smooth(t, 0.34, 0.52);
  const leave = smooth(t, 0.78, 0.99);
  const settled = set * (1 - leave);
  const top = TYPE_Y - TILE_H / 2;
  saved(c, () => {
    c.globalAlpha = settled;
    c.drawImage(coloured(g, p.paper), LEFT, top);
  });
  saved(c, () => {
    for (let i = 0; i < points.length; i++) {
      const { x, y, strength } = points[i]!;
      const id = i + p.seed * 617;
      const sample = (offset: number, fallback: number) =>
        s.particleSeeds ? s.particleSeeds[4 * i + offset]! / 4294967296 : hash(fallback);
      const speed = sample(0, id) * 0.14;
      const pull = smooth(t, 0.02 + speed, 0.42 + speed);
      const release = smooth(t, 0.76 + speed * 0.64, 0.99);
      if (pull >= 1 && !release) continue;
      const rx = sample(1, id + 2341) - 0.5;
      const ry = sample(2, id + 1789) - 0.5;
      const shift = (1 - pull) ** 1.5;
      const dx = rx * 490 * shift + release * (105 + 260 * rx) + Math.sin(ry * 38 + shift * 4) * shift * 37;
      const dy = ry * 290 * shift - release * (103 + ry * 168);
      const opacity = smooth(t, 0, 0.12) * strength * (1 - release) * (1 - settled);
      c.globalAlpha = opacity * (0.5 + sample(3, id + 17) * 0.5);
      c.fillStyle = i % 5 ? p.paper : p.accent;
      const size = 1.45 + 1.9 * hash(id + 409) * (shift + release);
      c.fillRect(LEFT + x + dx, top + y + dy, size, size * 0.76);
    }
  });
  runningTitle(s, TYPE_Y + 101, p.lines[0]);
};

const elastic: Draw = (s) => {
  const { c, p, t } = s;
  s.image(s.plate);
  scrim(s, TYPE_Y, 0.78);
  const letters = splitGraphemes(p.word);
  // Shaped and right-to-left scripts stay in one run, so their joins and bidi order are preserved.
  const separate = /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{M}\p{P}\d\s]+$/u.test(p.word);
  const units = separate ? letters : [p.word];
  saved(c, () => {
    const { baseline } = font(c, p.word, WIDTH, { size: 143, weight: 900 });
    const total = c.measureText(p.word).width;
    let prefix = "";
    for (const [i, word] of units.entries()) {
      const before = c.measureText(prefix).width;
      prefix += word;
      const width = c.measureText(prefix).width - before;
      const centre = MID - total / 2 + before + width / 2;
      const pose = elasticPose((t - 0.04 - (i / units.length) * 0.22) / 0.36);
      if (pose.opacity <= 0) continue;
      saved(c, () => {
        c.globalAlpha = pose.opacity;
        c.translate(centre, TYPE_Y + (1 - pose.rise) * (84 - i * 0.5));
        c.scale(1 + (1 - pose.squeeze) * 0.32, pose.squeeze);
        c.fillStyle = t < 0.47 && i === 0 ? p.accent : p.paper;
        c.fillText(word, 0, baseline);
      });
    }
  });
  runningTitle(s, TYPE_Y + 102, p.lines[0]);
};

const cinema: Draw = (s) => {
  const { c, p, t } = s;
  s.image(s.plate);
  const y = TYPE_Y - 6;
  scrim(s, y + 7, 0.87);
  const show = smooth(t, 0.04, 0.42);
  const exit = smooth(t, 0.86, 1);
  const end = 1 - exit;
  saved(c, () => {
    c.globalAlpha = end;
    c.beginPath();
    c.rect(35, y - 66, W - 70, 134);
    c.clip();
    const sheen = c.createLinearGradient(0, y - 46, 0, y + 46);
    sheen.addColorStop(0, "#FFFFFF");
    sheen.addColorStop(1, p.paper);
    c.globalAlpha *= smooth(show, 0, 0.52);
    setTitle(c, p.word, MID, y + 52 * (1 - show), { family: serif, size: 103, weight: 500 }, sheen, 450);
  });
  saved(c, () => {
    c.globalAlpha = smooth(t, 0.24, 0.43) * end;
    label(c, (p.lines[0] ?? "").toUpperCase(), MID, y - 82, 13, p.paper, 413, mono, 500);
    const rule = 37 * smooth(t, 0.3, 0.58);
    line(c, MID - rule, y + 71, MID + rule, y + 71, p.accent, 1.2);
    c.globalAlpha = smooth(t, 0.41, 0.63) * end;
    label(c, p.lines[1] ?? "", MID, y + 102, 17, p.paper, 413, sans, 500);
  });
};

const callout: Draw = (s) => {
  const { c, p, t, x, y } = s;
  s.image(s.plate);
  const inAt = smooth(t, 0.06, 0.28);
  const panel = smooth(t, 0.19, 0.37);
  const { left, top, labelWidth } = calloutPosition(x, y, W, H);
  const labelY = top + 25;
  const anchorX = Math.min(left + labelWidth - 10, Math.max(left + 10, x));
  const elbowY = y * 0.56 + labelY * 0.44;
  const destX = x + (anchorX - x) * inAt;
  const destY = y + (elbowY - y) * inAt;
  saved(c, () => {
    c.globalAlpha = inAt;
    c.strokeStyle = "#081317AB";
    c.lineWidth = 2.9;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(destX, destY);
    c.lineTo(destX, destY + (labelY - elbowY) * panel);
    c.stroke();
    c.strokeStyle = p.accent;
    c.lineWidth = 1.05;
    c.stroke();
    const pulse = 1 - smooth(t, 0.09, 0.57);
    c.beginPath();
    c.arc(x, y, 7 + 13 * pulse, 0, Math.PI * 2);
    c.stroke();
    dot(c, x, y, 2.4, p.accent);
    c.globalAlpha = panel;
    box(c, left, top, labelWidth, 68, 4, "#101A1DDE", "#E2ECE34D", 1);
    box(c, left + 1, top + 1, 2, 66, 1, p.accent);
    setTitle(c, p.word, left + labelWidth / 2, top + 23, { size: 22, weight: 700 }, p.paper, labelWidth - 24);
    if (p.lines[0]) label(c, p.lines[0], left + labelWidth / 2, top + 48, 13, "#D5E6DD", labelWidth - 25, mono, 500);
  });
};

export const typeDraw = {
  "variable-type": variable,
  "liquid-type": liquid,
  "dimensional-type": dimensional,
  "glass-type": glass,
  "type-morph": morph,
  "depth-type": depth,
  "particle-type": particles,
  "elastic-type": elastic,
  "cinematic-title": cinema,
  "tracked-callout": callout,
} satisfies Record<TypeMode, Draw>;
