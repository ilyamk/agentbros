import { angle, box, hash, label, line, mono, paperTexture, saved, shadow, surface, W, H, type Draw } from "./stage";
import { splitGraphemes } from "../../../text-split";

const cutout: Draw = (s) => {
  const { p, c, frame } = s;
  const boil = p.mode === "doodle-boil";
  if (boil) {
    s.image(s.plate);
    box(c, 0, 0, W, H, 0, "#08152054");
  } else {
    box(c, 0, 0, W, H, 0, p.paper);
    for (let i = 0; i < 190; i++) {
      const v = hash(i + p.seed);
      const x = i * 3 - 48;
      line(c, x, 60 + v * 35, x + 74, 197 + hash(i * 3.4) * 56, "#5F73D270", 1 + v * 4);
      line(c, x, 321 + v * 57, x + 71, 504 + hash(i + 6) * 151, "#F4D62190", 1 + v * 5);
    }
    paperTexture(c, p.seed);
  }
  const outline = surface();
  const j = boil ? Math.floor(frame / 4) : 0;
  outline.drawImage(s.subject, 0, 0, W, H);
  outline.globalCompositeOperation = "source-in";
  box(outline, 0, 0, W, H, 0, "white");
  const dy = boil ? 0 : 167;
  saved(c, () => {
    if (!boil) shadow(c, 18);
    for (let i = 0; i < 11; i++) {
      const a = i * 0.588,
        r = boil ? 2 + hash(j * 13 + i) * 4 : 9;
      c.drawImage(outline.canvas, r * Math.cos(a), dy + r * Math.sin(a));
    }
  });
  s.image(s.subject, 1, 0, dy);
  if (boil) {
    angle(c, 113, 139, -8, s.land(0.05), () => {
      const colour = p.accent;
      for (let i = 0; i < 3; i++) {
        const jitter = (k: number) => hash(k + 87 * j + i) * 6;
        for (const [ix, [x, y, xx, yy]] of [
          [-69, -32, 69, -32],
          [69, -32, 69, 54],
          [69, 54, -69, 54],
          [-69, 54, -69, -32],
        ].entries()) {
          line(c, x! + jitter(ix), y! + jitter(ix + 1), xx! + jitter(ix + 2), yy! + jitter(ix + 3), p.paper, 1.9);
        }
      }
      angle(c, -65, -34, -24 * (1 - s.land(0.18, 0.41)), 1, () => {
        line(c, 0, -16, 135, -16, p.paper, 18);
        for (let x = 6; x < 125; x += 24) line(c, x, -7, x + 11, -25, p.ink, 10);
      });
      label(c, p.word, 0, 12, 26, colour, 115, mono);
    });
    return;
  }
  const letters = splitGraphemes(p.word),
    w = Math.min(94, 462 / letters.length);
  letters.forEach((ch, i) =>
    angle(
      c,
      270 + w * (i - (letters.length - 1) / 2),
      168 + hash(i + 7) * 15,
      hash(i + p.seed) * 15 - 9,
      s.land(0.04 + (i * 0.35) / letters.length),
      () => {
        shadow(c, 6);
        box(c, -w / 2, -56, w, 112, 0, ["#3448AA", p.paper, p.ink, "#D94B34"][i % 4]!);
        c.shadowColor = "transparent";
        label(c, ch, 0, 2, 91, i % 4 === 1 ? p.ink : p.paper, w * 0.93, i % 2 ? "Georgia" : "Arial");
      },
    ),
  );
};
export const craft = { "paper-cut": cutout, "doodle-boil": cutout };
