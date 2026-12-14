import { angle, box, cover, hash, label, line, saved, serif, surface, W, H, type Draw } from "./stage";
import { clamp, range, smooth } from "./plan";
const zoom: Draw = (s) => {
  const { t, c } = s;
  const v = Math.exp(-(((t - 0.5) / 0.135) ** 2));
  const image = t < 0.5 ? s.plate : s.next;
  for (let i = 0; i < 10; i++) {
    const k = t < 0.5 ? 1 + 0.85 * v : 1 + 0.28 * v;
    s.image(image, k + i * 0.047 * v, 0, 0, 0, i === 0 ? 1 : v * 0.21);
  }
  box(c, 0, 0, W, H, 0, `rgba(251,218,162,${v * 0.09})`);
};
const dive: Draw = (s) => {
  const { p, t, c } = s;
  const k = smooth(t, 0.26, 0.88);
  s.image(s.next, 1.16 - 0.16 * k);
  const paper = surface();
  box(paper, 0, 0, W, H, 0, p.paper);
  paper.globalCompositeOperation = "destination-out";
  const scale = Math.exp(k * 4.1);
  const x = 270 + (1 - smooth(t, 0.02, 0.34)) * 270;
  angle(paper, x, 480, 0, scale, () => label(paper, p.word, 0, 0, 197, "black", 478, serif, 500));
  saved(c, () => {
    c.globalAlpha = 1 - smooth(t, 0.66, 0.84);
    cover(c, paper.canvas);
  });
};
const slice: Draw = (s) => {
  const { c, p, t } = s;
  const split = smooth(t, 0.18, 0.48) * (1 - smooth(t, 0.48, 0.75));
  box(c, 0, 0, W, H, 0, p.ink);
  for (const side of [-1, 1])
    saved(c, () => {
      c.translate(0, side * split * 17);
      c.beginPath();
      c.moveTo(0, 322);
      c.lineTo(W, 535);
      c.lineTo(W, H * (side > 0 ? 1 : 0));
      c.lineTo(0, H * (side > 0 ? 1 : 0));
      c.closePath();
      c.clip();
      s.image(s.plate, 1, side * split * 132, side * split * 52);
      line(c, 0, 322, W, 535, p.accent, split * 6 + 0.01);
    });
};
const dust: Draw = (s) => {
  const { p, c, t } = s;
  const v = smooth(t, 0.09, 0.9);
  if (v <= 0) {
    s.image(s.plate);
    return;
  }
  // Remove the outgoing background before the first fragments reveal it.
  const clear = smooth(t, 0.09, 0.24);
  if (clear < 1) s.image(s.plate);
  s.image(s.room, 1, 0, 0, 0, clear);
  if (p.next) s.image(s.next, 1, 0, 0, 0, smooth(t, 0.33, 0.74));
  if (v >= 1) return;
  const size = 7;
  for (let y = 0; y < H; y += size)
    for (let x = 0; x < W; x += size) {
      const id = p.seed + y * 617 + x;
      const start = 0.42 * (x / W) + 0.12 * Math.sin(y / 76) + 0.1 * hash(id) + 0.085;
      const age = clamp((v - start) * 2.75);
      if (age >= 1) continue;
      const xx = age ** 1.5 * (130 + 560 * hash(id + 3)),
        yy = age * (hash(id + 6) - 0.62) * 329 + Math.sin(age * 11 + y * 0.05) * age * 97;
      const w = size * (1 - age ** 2);
      c.globalAlpha = 1 - age ** 1.8;
      c.drawImage(
        s.subject,
        (x / W) * s.subject.width,
        (y / H) * s.subject.height,
        (size / W) * s.subject.width,
        (size / H) * s.subject.height,
        x + xx,
        y + yy,
        w,
        w,
      );
    }
  c.globalAlpha = 1;
};
export const transitions = { "zoom-through": zoom, "letter-dive": dive, "blade-slice": slice, "blow-away": dust };
