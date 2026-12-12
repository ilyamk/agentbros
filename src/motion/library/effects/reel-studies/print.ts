import {
  angle,
  box,
  cover,
  dot,
  hash,
  label,
  line,
  mono,
  saved,
  serif,
  shadow,
  surface,
  TAU,
  W,
  H,
  type Brush,
  type Draw,
  type Stage,
} from "./stage";
import { range, smooth } from "./plan";
import { splitGraphemes } from "../../../text-split";

function sample(s: Stage, w: number, h: number, monoInk = false) {
  const c = surface(w, h);
  c.drawImage(s.subject, 0, 0, w, h);
  const { data } = c.getImageData(0, 0, w, h);
  return (x: number, y: number) => {
    const j = (y * w + x) * 4;
    const a = data[j + 3] ?? 0;
    if (a < 96) return -1;
    const v = (data[j]! * 0.27 + data[j + 1]! * 0.63 + data[j + 2]! * 0.1) / 255;
    return monoInk ? Math.round(v * 5) / 5 : v;
  };
}

const code: Draw = (s) => {
  const { c, p, frame } = s;
  box(c, 0, 0, W, H, 0, "#071B19");
  const cols = 69,
    rows = 103,
    get = sample(s, cols, rows);
  const chars = ".:+*0123456789#%@";
  const shift = Math.floor(frame / 3);
  c.font = "bold 10px " + mono;
  c.textAlign = "center";
  c.textBaseline = "middle";
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const v = get(x, y);
      const n = hash(p.seed + shift + x + y * cols);
      if (v < 0 && n < 0.7) continue;
      c.fillStyle = v < 0 ? "#21413B" : v < 0.25 ? "#294537" : v > 0.59 ? p.paper : v > 0.47 ? p.accent : "#DA7555";
      c.fillText(
        chars[Math.floor((v < 0 ? n * 0.4 : v * 0.73 + n * 0.26) * (chars.length - 1))]!,
        ((x + 0.5) * W) / cols,
        ((y + 0.5) * H) / rows,
      );
    }
};
const impact: Draw = (s) => {
  const { p, c, t } = s;
  if (t < 0.3 || t > 0.74) {
    s.image(s.plate);
    return;
  }
  box(c, 0, 0, W, H, 0, p.paper);
  for (let i = 0; i < 276; i++) {
    const angle = hash(i) * TAU,
      r = 190 + hash(i + 106) * 192 + Math.cos(t * 14 + i) * 28;
    line(
      c,
      s.x + r * Math.cos(angle),
      s.y + r * Math.sin(angle),
      s.x + 905 * Math.cos(angle),
      s.y + 905 * Math.sin(angle),
      p.ink,
      1 + hash(i * 5) * 2,
    );
  }
  const w = 270,
    h = 480,
    get = sample(s, w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = get(x, y);
      if (v < 0) continue;
      const edge = Math.abs(get(x + 1, y) - v) + Math.abs(get(x, y + 1) - v);
      c.fillStyle = v < 0.4 || edge > 0.23 ? p.ink : p.paper;
      c.fillRect(x * 2, y * 2, 2, 2);
    }
  angle(c, 270, 619, -4, 1, () => {
    box(c, -290, -66, 580, 132, 0, p.ink);
    label(c, p.word, 0, 2, 103, p.paper, 472);
  });
};
function engraved(s: Stage, c: Brush, x: number, y: number, w: number, h: number) {
  const { p } = s;
  saved(c, () => {
    box(c, x, y, w, h, 0, p.paper);
    c.clip();
    const cols = 156,
      rows = 180;
    const get = sample(s, cols, rows);
    const scale = Math.max(w / W, h / H) * 1.28;
    c.translate(x + w / 2 - s.x * scale, y + h * 0.42 - s.y * scale);
    c.scale(scale, scale);
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const v = get(i, j);
        if (v < 0) continue;
        const px = ((i + 0.5) * W) / cols,
          py = (j * H) / rows;
        line(c, px - 1.4, py + 3, px + 1.4, py - 1, p.ink, 0.25 + (1 - v) ** 1.5 * 5);
      }
  });
}
function newspaper(s: Stage) {
  const { p } = s,
    g = surface();
  box(g, 0, 0, W, H, 0, p.paper);
  label(g, "The Daily Reel", 268, 93, 65, p.ink, 451, serif, 600);
  line(g, 20, 142, 520, 142, p.ink, 4);
  line(g, 20, 149, 520, 149, p.ink, 1);
  label(g, "C U L T U R E     /     F I L M     /     D E S I G N", 270, 171, 13, p.ink, 466, mono);
  line(g, 20, 190, 520, 190, p.ink);
  label(g, p.word, 270, 244, 78, p.ink, 495, serif);
  label(g, p.lines[0]!, 270, 308, 31, p.ink, 470, serif, 400);
  engraved(s, g, 137, 349, 266, 349);
  box(g, 137, 349, 266, 349, 0, undefined, p.ink);
  for (const [i, x] of [22, 418].entries()) {
    label(g, p.lines[i + 1]!, x + 50, 365, 16, p.ink, 91, serif);
    for (let r = 0; r < 38; r++) {
      const w = (r % 8 === 7 ? 41 : 81) + hash(i + r) * 14;
      for (let j = 0; j < w; j += 4)
        line(g, x + j, 388 + 8 * r, x + j + 3, 388 + 8 * r, p.ink, 0.5 + hash(r * 37 + j) * 3);
    }
  }
  line(g, 22, 726, 518, 726, p.ink, 2);
  label(g, p.lines[1]!, 270, 772, 36, p.ink, 460, serif, 500);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 9; j++)
      line(g, 22 + i * 169, 819 + j * 8, 22 + i * 169 + 122 + hash(i * 21 + j) * 30, 819 + j * 8, p.ink, 1.6);
  label(g, "NO. " + p.value + "     /     THE MOTION ISSUE", 270, 922, 13, p.ink, 447, mono);
  paperTexture(g, p.seed, 0.27);
  return g.canvas;
}
function paperTexture(c: Brush, seed: number, alpha: number) {
  saved(c, () => {
    c.globalAlpha = alpha;
    for (let i = 0; i < 8100; i++) {
      c.fillStyle = i % 2 ? "#9B7E51" : "#FFF";
      c.fillRect(hash(seed + i) * W, hash(seed + 8700 + i) * H, 1.4, 0.9);
    }
  });
}
const news: Draw = (s) => {
  const { c, p, t } = s,
    sheet = newspaper(s);
  s.image(s.plate);
  if (p.mode === "press-front") {
    const k = s.land(0, 0.3);
    angle(c, 270, 480, (1 - k) * 6, 1 + 0.17 * (1 - k), () => {
      c.globalAlpha = Math.min(1, k);
      c.drawImage(sheet, -270, -480);
    });
    return;
  }
  const reveal = range(t, 0.1, 0.87);
  if (!reveal) {
    cover(c, sheet);
    return;
  }
  if (reveal === 1) return;
  for (const sign of [-1, 1])
    saved(c, () => {
      const edge = new Path2D();
      for (let j = 0; j <= H; j += 4) {
        const progress = smooth(reveal, (j / H) * 0.49, (j / H) * 0.49 + 0.5);
        const x = 270 + Math.sin(j * 0.014) * 14 + hash(p.seed + j) * 9 + sign * (progress * 355);
        if (j === 0) edge.moveTo(x, j);
        else edge.lineTo(x, j);
      }
      const outer = sign < 0 ? 0 : W;
      edge.lineTo(outer, H);
      edge.lineTo(outer, 0);
      edge.closePath();
      c.strokeStyle = "#FFFCF0";
      c.lineWidth = 12;
      shadow(c, 14);
      c.stroke(edge);
      c.clip(edge);
      c.shadowColor = "transparent";
      c.drawImage(sheet, sign * reveal ** 3 * 231, 0);
      const shade = c.createLinearGradient(270, 0, 270 + sign * 230, 0);
      shade.addColorStop(0, "#503F2C5A");
      shade.addColorStop(1, "#FFFFFF00");
      if (reveal > 0) box(c, 0, 0, W, H, 0, shade);
    });
};
const banknote: Draw = (s) => {
  const { c, p, t } = s;
  box(c, 0, 0, W, H, 0, p.paper);
  for (let i = 0; i < 6; i++)
    box(c, 16 + i * 5, 20 + i * 5, W - 32 - i * 10, H - 40 - i * 10, 10, undefined, p.ink, i === 2 ? 3 : 0.7);
  for (let i = 0; i < 90; i++) {
    c.beginPath();
    for (let x = 44; x < 498; x += 3) {
      const y = 98 + 8.5 * i + Math.sin(x / 23 + i * 0.53) * 11 + 4 * Math.cos(x / 9 - i * 0.2);
      c.lineTo(x, y);
    }
    c.strokeStyle = "#244E4160";
    c.lineWidth = 0.73;
    c.stroke();
  }
  saved(c, () => {
    c.beginPath();
    c.ellipse(270, 341, 157, 205, 0, 0, TAU);
    c.clip();
    engraved(s, c, 105, 129, 330, 424);
  });
  for (let i = 0; i < 25; i++) {
    c.beginPath();
    c.ellipse(270, 341, 159 + i * 1.38, 207 + i * 1.4, Math.sin(i * 1.2 + t) * 0.11, 0, TAU);
    c.strokeStyle = "#1F554A";
    c.lineWidth = 0.82;
    c.stroke();
  }
  box(c, 49, 605, 442, 171, 8, p.paper, p.ink, 2);
  label(c, Math.round(smooth(t, 0.05, 0.65) * p.value).toLocaleString("en-GB"), 270, 669, 88, p.ink, 405, serif, 500);
  label(c, p.word, 270, 745, 25, p.ink, 390, mono);
  label(c, "S T U D I O    /    P R O O F", 270, 80, 15, p.ink, 400, mono);
  dot(c, 270, 846, 48, p.ink);
  label(c, "01", 270, 846, 37, p.paper, 80, serif);
  paperTexture(c, p.seed, 0.22);
};
const coverStory: Draw = (s) => {
  const { c, p } = s;
  s.image(s.plate);
  const chars = splitGraphemes(p.word);
  chars.forEach((ch, i) => {
    const k = s.land((i * 0.17) / chars.length);
    const width = 482 / chars.length;
    label(c, ch, 29 + width * (i + 0.5), 123 - (1 - k) * 226, Math.min(190, width * 1.42), p.paper, width, serif, 500);
  });
  s.image(s.subject);
};
const glass: Draw = (s) => {
  const { p, c } = s;
  s.image(s.plate);
  const m = surface(),
    k = s.land(0.02, 0.42);
  const y = 218 - (1 - k) * 280;
  label(m, p.word, 270, y, 157, "white", 488);
  m.globalCompositeOperation = "source-in";
  m.drawImage(s.plate, -33, -48, 612, 1090);
  m.globalCompositeOperation = "source-atop";
  const g = m.createLinearGradient(0, y - 68, 0, y + 72);
  ["#FFFFFFDB", "#1C273D52", "#FFFFFF44", "#1722308C", "#FFFFFF9A"].forEach((v, i) => g.addColorStop(i * 0.25, v));
  box(m, 0, 0, W, H, 0, g);
  m.globalCompositeOperation = "source-over";
  m.strokeStyle = "#FFFFFFCC";
  m.lineWidth = 2;
  m.strokeText(p.word, 270, y, 488);
  saved(c, () => {
    shadow(c, 13);
    c.drawImage(m.canvas, 0, 0);
  });
  s.image(s.subject);
};
const sketch: Draw = (s) => {
  const { c, p, t } = s;
  box(c, 0, 0, W, H, 0, p.paper);
  paperTexture(c, p.seed, 0.25);
  const draw = surface();
  draw.font = "bold 153px " + serif;
  draw.textAlign = "center";
  draw.textBaseline = "middle";
  draw.strokeStyle = "#632723";
  draw.lineWidth = 2;
  draw.strokeText(p.word, 270, 148, 492);
  const fill = surface();
  label(fill, p.word, 270, 148, 153, "#5B2625", 492, serif);
  const hatch = surface();
  for (let j = 0; j < 320; j++)
    line(hatch, 2 * j, 30, 2 * j - 127, 271, j % 4 ? "#662D26" : "#E2B3A1", 0.5 + hash(j) * 2.3);
  fill.globalCompositeOperation = "source-in";
  fill.drawImage(hatch.canvas, 0, 0);
  const width = W * smooth(t, 0.15, 0.81);
  saved(c, () => {
    box(c, 0, 0, W * smooth(t, 0.01, 0.51), H, 0);
    c.clip();
    c.drawImage(draw.canvas, 0, 0);
  });
  saved(c, () => {
    box(c, 0, 0, width, H, 0);
    c.clip();
    c.drawImage(fill.canvas, 0, 0);
  });
  s.image(s.subject, 1, 0, 100);
};
export const print = {
  "code-body": code,
  "impact-frame": impact,
  "press-front": news,
  "paper-tear": news,
  banknote,
  "cover-story": coverStory,
  "glass-type": glass,
  "sketch-words": sketch,
};
