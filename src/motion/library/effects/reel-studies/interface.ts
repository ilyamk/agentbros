import { angle, box, cover, dot, label, line, mono, sans, saved, shadow, W, H, type Draw, type Stage } from "./stage";
import { range, smooth } from "./plan";
import { splitGraphemes } from "../../../text-split";

const cursor: Draw = (s) => {
  const { c, p, x, y, t } = s;
  s.image(s.plate);
  const m = smooth(t, 0.09, 0.52),
    w = 40 + 258 * m,
    h = 39 + 330 * m,
    left = x - 148,
    top = y - 163;
  const px = left + w + 105 * smooth(t, 0.68, 0.94),
    py = top + h + 50 * smooth(t, 0.66, 0.92);
  box(c, left, top, w, h, 0, undefined, p.accent, 2);
  for (let i = 0; i < 9; i++)
    if (i !== 4) box(c, left + (w * (i % 3)) / 2 - 4, top + (h * Math.floor(i / 3)) / 2 - 4, 8, 8, 0, p.paper, p.ink);
  if (t > 0.22) {
    box(c, x - 72, top - 39, 144, 30, 6, p.accent);
    label(
      c,
      Math.round((w * c.canvas.width) / W) + " × " + Math.round((h * c.canvas.height) / H),
      x,
      top - 24,
      16,
      p.ink,
      136,
      mono,
    );
  }
  angle(c, px, py, -8, 1, () => {
    shadow(c, 7);
    c.fillStyle = p.paper;
    c.strokeStyle = p.ink;
    c.lineWidth = 2;
    const arrow = new Path2D("M0 0L5 42L15 31L24 47L32 42L22 26L37 24Z");
    c.fill(arrow);
    c.stroke(arrow);
    box(c, -116, 55, 140, 37, 18, p.ink, p.accent);
    label(c, p.word, -46, 74, 16, p.accent, 118, mono);
  });
};
const keys: Draw = (s) => {
  const { c, p, t } = s;
  s.image(s.plate);
  const chars = splitGraphemes(p.word.toUpperCase()),
    n = Math.ceil(range(t, 0.08, 0.79) * chars.length);
  const cyrillic = /[А-ЯЁ]/iu.test(p.word);
  const rows = cyrillic ? ["ЙЦУКЕНГШЩЗХЪ", "ФЫВАПРОЛДЖЭ", "ЯЧСМИТЬБЮЁ"] : ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];
  const pitch = cyrillic ? 38 : 44;
  const dy = 290 * (1 - s.land(0));
  angle(c, 270, 691 + dy, 0, 0.94, () => {
    shadow(c, 30);
    box(c, -238, -139, 476, 269, 20, p.ink + "F2", "#FFFFFF55");
    c.shadowColor = "transparent";
    label(c, chars.slice(0, n).join("") + "|", -210, -109, 22, p.accent, 210, mono, 700, "left");
    label(c, p.word, 134, -109, 19, p.paper, 145, sans, 500);
    rows.forEach((row, i) =>
      Array.from(row).forEach((key, j) => {
        const x = pitch * (j - (row.length - 1) / 2),
          y = -59 + i * 47,
          active = key === chars[n - 1] && t < 0.84;
        box(c, x - (pitch - 6) / 2, y - 20, pitch - 6, 40, 6, active ? p.accent : p.paper);
        label(c, key, x, y, 21, p.ink, 33, sans, 500);
        if (active) {
          box(c, x - 26, y - 71, 52, 51, 11, p.accent);
          label(c, key, x, y - 45, 30, p.ink);
        }
      }),
    );
    box(c, -122, 66, 244, 35, 8, p.paper);
    label(c, cyrillic ? "пробел" : "space", 0, 84, 15, p.ink, 178, sans, 500);
  });
};
const voice: Draw = (s) => {
  const { c, p, t } = s;
  s.image(s.room);
  s.image(s.subject, 1, 0, 113 * s.pop);
  const played = range(t, 0.14, 0.9);
  angle(c, 270, 108, -3, s.pop, () => {
    shadow(c, 16);
    box(c, -210, -44, 420, 88, 29, p.paper);
    c.shadowColor = "transparent";
    dot(c, -166, 0, 29, p.ink);
    line(c, -171, -9, -171, 9, p.accent, 5);
    line(c, -161, -9, -161, 9, p.accent, 5);
    for (let i = 0; i < 54; i++) {
      const v = p.samples[Math.floor((i * p.samples.length) / 54)]! * 24;
      line(c, -115 + 4 * i, -v, -115 + 4 * i, v, i / 54 < played ? p.ink : "#ADADA2", 2.6);
    }
    dot(c, -115 + 216 * played, 0, 6, "#D75836");
    label(c, Math.floor(played * 100) + "%", 159, 0, 18, p.ink, 64, mono);
  });
  if (t > 0.25) {
    const text = splitGraphemes(p.lines[0]!)
      .slice(0, Math.ceil(played * splitGraphemes(p.lines[0]!).length))
      .join("");
    box(c, 258, 174, 211, 42, 16, p.ink);
    label(c, text, 364, 195, 17, p.paper, 186);
  }
};
const comment: Draw = (s) => {
  const { p, c, t } = s;
  s.image(s.room);
  s.image(s.subject, 1, 0, 99 * s.pop);
  const k = smooth(t, 0.48, 0.69);
  const reply = splitGraphemes(p.word)
    .slice(0, Math.ceil(range(t, 0.1, 0.46) * splitGraphemes(p.word).length))
    .join("");
  angle(c, 270, 88 + 79 * k, 0, s.pop, () => {
    shadow(c, 14);
    box(c, -212, -31, 424, 62, 18, p.paper);
    c.shadowColor = "transparent";
    cover(c, s.plate, -201, -21, 42, 42, 22);
    label(c, reply + (t < 0.48 ? "|" : ""), -139, 0, 24, p.ink, 222, sans, 700, "left");
    box(c, 117, -20, 78, 40, 17, k > 0.7 ? p.accent : "#D4D1C7");
    label(c, k > 0.7 ? "Sent" : "Post", 156, 0, 16, p.ink, 69);
  });
  if (k > 0)
    angle(c, 270, 81 - (1 - k) * 124, 0, 1, () => {
      box(c, -212, -31, 424, 62, 16, p.paper);
      label(c, p.lines[0]!, 0, 0, 21, p.ink, 385);
    });
  if (k > 0.9) s.caption(p.lines[1], p.accent);
};
function tasks(s: Stage, glass: boolean) {
  const { c, p, t } = s;
  const k = s.land(0);
  saved(c, () => {
    shadow(c, 24);
    box(c, 0, 0, 422, 265, 26, glass ? "#0E151DEC" : p.paper, "#FFFFFF70");
    c.shadowColor = "transparent";
    const colour = glass ? p.paper : p.ink;
    label(c, p.word, 28, 34, 20, colour, 278, mono, 600, "left");
    const done = p.lines.slice(0, 3).filter((_, i) => t > 0.24 + 0.21 * i).length;
    label(c, done + "  /  3", 365, 34, 15, colour, 99, mono);
    line(c, 23, 62, 393, 62, colour + "50");
    for (let i = 0; i < 3; i++) {
      const y = 96 + i * 61,
        f = s.land(0.21 + i * 0.21, 0.14);
      dot(c, 45, y, 14, colour + "44");
      if (f > 0) {
        dot(c, 45, y, 15 * f, glass ? p.accent : "#B6D75C");
        line(c, 38, y, 44, y + 6, p.ink, 3);
        line(c, 44, y + 6, 52, y - 7, p.ink, 3);
      }
      label(c, p.lines[i]!, 76, y, 23, f > 0.1 ? colour : colour + "85", 306, sans, 650, "left");
    }
    box(c, 21, 249, 380 * k, 3, 1, colour + "44");
    box(c, 21, 249, 380 * smooth(t, 0.16, 0.82), 3, 1, glass ? p.accent : p.ink);
  });
}
const checklist: Draw = (s) => {
  s.image(s.room);
  angle(s.c, 59, 120 - 390 * (1 - s.pop), -2, 1, () => tasks(s, true));
  s.image(s.subject, 0.83, 0, 277 * s.pop);
};
const green: Draw = (s) => {
  const { c, p } = s;
  const k = s.pop;
  const bg = c.createLinearGradient(0, 0, 475, H);
  bg.addColorStop(0, "#392684");
  bg.addColorStop(1, "#9264F5");
  box(c, 0, 0, W, H, 0, bg);
  angle(c, 40, 102, 0, 1.08, () => tasks(s, false));
  label(c, p.lines[2]!, 270, 440, 41, p.paper, 450);
  s.image(s.subject, 0.89, 0, 395 * k);
};
const phone: Draw = (s) => {
  const { c, p } = s,
    k = s.pop;
  s.image(s.plate, 1 + 0.34 * k, -88 * k, 88 * k);
  angle(c, 540 - 129 * k, 330, 9 - 4 * k, 0.81 * k, () => {
    shadow(c, 24);
    box(c, -127, -252, 254, 504, 42, "#090E0D", "#878780", 4);
    c.shadowColor = "transparent";
    cover(c, s.next, -118, -243, 236, 486, 37);
    box(c, -118, -243, 236, 486, 37, "#0819228C");
    box(c, -41, -232, 82, 19, 12, "#040705");
    label(c, p.word, 0, -133, 33, p.paper, 210);
    const rise = s.land(0.28, 0.27);
    saved(c, () => {
      box(c, -118, -243, 236, 486, 37);
      c.clip();
      c.translate(0, (1 - rise) * 230);
      box(c, -108, 19, 216, 212, 26, p.ink + "EE", "#F1F1E233");
      label(c, p.lines[0]!, 0, 65, 19, p.paper, 192);
      line(c, -90, 107, 90, 107, p.paper + "56");
      box(c, -88, 143, 176, 54, 27, p.accent);
      label(c, p.lines[1]!, 0, 170, 18, p.ink, 157);
    });
  });
};
const uiWorld: Draw = (s) => {
  const { c, p, t } = s;
  s.image(s.room);
  const k = s.land(0);
  box(c, 0, 0, W, 432 * k, 0, p.paper);
  label(c, p.word, 270, 85, 50, p.ink, 380);
  box(c, 34, 158, 472, 219, 21, "#FFFDF7", "#D7D5C8");
  for (let i = 0; i < 5; i++) {
    const v = s.land(0.035 + i * 0.075);
    angle(c, 96 + i * 83, 234 - (1 - v) * 326, (1 - v) * (i - 2) * 18, 1, () => {
      shadow(c, 8);
      cover(c, s.photo(i), -36, -54, 72, 108, 7);
    });
  }
  const query = splitGraphemes(p.lines[0]!);
  label(
    c,
    query.slice(0, Math.ceil(query.length * range(t, 0.5, 0.88))).join("") + "|",
    60,
    332,
    21,
    p.ink,
    365,
    sans,
    500,
    "left",
  );
  dot(c, 463, 330, 21, "#D55E37");
  label(c, "↑", 463, 329, 24, p.paper);
  s.image(s.subject, 0.86, 0, 366 * k);
};
const pullBack: Draw = (s) => {
  const { c, p, t } = s,
    k = smooth(t, 0.05, 0.55),
    scale = 1 - 0.43 * k;
  box(c, 0, 0, W, H, 0, p.paper);
  angle(c, 270 + 48 * k, 480, 0, scale, () => {
    shadow(c, 23);
    box(c, -274, -530, 548, 1080, 24, "#FFFCF2");
    c.shadowColor = "transparent";
    cover(c, s.plate, -270, -475, 540, 885);
    label(c, p.word, 0, -502, 23, p.ink, 355, mono);
    for (let i = 0; i < 11; i++) cover(c, s.photo(i), -249 + i * 45, 443, 43, 69, 3);
    line(c, -245 + 460 * t, 426, -245 + 460 * t, 526, "#D74824", 5);
  });
  angle(c, 30, 360, 0, 0.57 * s.land(0.35), () => tasks(s, false));
};
const chart: Draw = (s) => {
  const { c, p, t } = s;
  s.image(s.room);
  box(c, 0, 0, W, H, 0, "#0E20278C");
  const n = p.samples.length;
  for (let j = 0; j < 6; j++) line(c, 48, 78 + 45 * j, 492, 78 + 45 * j, "#FFFFFF45");
  let last = [48, 300];
  const count = (n - 1) * smooth(t, 0.04, 0.76);
  for (let i = 0; i < n; i++) {
    const x = 48 + (444 * i) / (n - 1),
      y = 307 - 224 * p.samples[i]!;
    if (n < 28) line(c, x, 72, x, 316, "#FFFFFF30");
    if (i === 0) {
      last = [x, y];
      continue;
    }
    if (i - 1 > count) continue;
    const q = Math.min(1, count - i + 1),
      px = last[0]! + (x - last[0]!) * q,
      py = last[1]! + (y - last[1]!) * q;
    line(c, last[0]!, last[1]!, px, py, p.accent, 4);
    last = [px, py];
  }
  const [x, y] = last as [number, number];
  const flare = c.createRadialGradient(x, y, 3, x, y, 45);
  flare.addColorStop(0, p.accent);
  flare.addColorStop(1, p.accent + "00");
  dot(c, x, y, 45, flare);
  dot(c, x, y, 6, "white");
  box(c, 51, 333, 156, 43, 20, p.accent);
  label(c, p.word, 129, 355, 19, p.ink, 137);
  s.image(s.subject, 1, 0, 163 * s.phase);
};
export const interfaces = {
  "live-cursor": cursor,
  "predict-keys": keys,
  "voice-note": voice,
  "comment-drop": comment,
  checklist,
  "green-screen": green,
  "phone-mockup": phone,
  "ui-world": uiWorld,
  "pull-back": pullBack,
  "chart-grow": chart,
};
