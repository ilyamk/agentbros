import {
  angle,
  box,
  cover,
  dot,
  hash,
  label,
  line,
  mono,
  sans,
  saved,
  serif,
  shadow,
  TAU,
  W,
  H,
  type Draw,
  type Stage,
} from "./stage";
import { clamp, range, smooth } from "./plan";
import { splitGraphemes } from "../../../text-split";

function orbit(s: Stage, letters: boolean) {
  const { c, p, t } = s;
  const chars = splitGraphemes((p.word + "  ").repeat(2));
  const count = letters ? chars.length : 6;
  const positions = Array.from({ length: count }, (_, i) => {
    const a = TAU * (i / count + (letters ? -0.28 : 0.31) * t);
    return { i, a, z: Math.sin(a) };
  }).sort((a, b) => a.z - b.z);
  const arc = (front: boolean) => {
    for (const { i, a, z } of positions) {
      if (front ? z < 0 : z >= 0) continue;
      const x = s.x + 193 * Math.cos(a),
        y = s.y + (letters ? 132 : 210) + 108 * z + Math.cos(a) * 26;
      angle(
        c,
        x,
        y,
        letters ? (Math.atan2(108 * Math.cos(a), -193 * z) * 180) / Math.PI + (front ? 180 : 0) : -7 * Math.cos(a),
        (0.86 + 0.29 * z) * s.land(0.018 * (i % 6)),
        () => {
          shadow(c, 10);
          if (letters) {
            label(c, chars[i]!, 0, 0, 39, z > 0.5 ? p.accent : p.paper, 50, serif, 500);
            return;
          }
          box(c, -49, -75, 98, 150, 9, p.paper);
          c.shadowColor = "transparent";
          cover(c, s.photo(i), -44, -70, 88, 115, 5);
          label(c, "F / 0" + (i + 1), 0, 57, 12, p.ink, 80, mono);
        },
      );
    }
  };
  s.image(s.plate);
  arc(false);
  s.image(s.subject);
  arc(true);
}

function wall(s: Stage, news: boolean) {
  const { c, p } = s;
  s.image(s.plate);
  box(c, 0, 0, W, H, 0, "#11242F45");
  for (let i = 0; i < 10; i++) {
    const side = i % 2 ? 1 : -1,
      row = Math.floor(i / 2);
    const k = s.land(i * 0.036);
    angle(
      c,
      270 + side * (row % 2 ? 175 : 213),
      90 + row * 127 + (1 - k) * 70,
      (hash(i + p.seed) - 0.5) * 19,
      k,
      () => {
        const reverse = news && i % 3 === 0,
          ink = reverse ? p.paper : p.ink;
        shadow(c, 14);
        box(c, -82, -59, 164, 118, news ? 1 : 5, reverse ? p.ink : p.paper);
        c.shadowColor = "transparent";
        if (news) {
          label(c, "FIELD NOTES   /   " + (i + 1), 0, -40, 10, ink, 138, mono);
          line(c, -69, -28, 69, -28, ink);
          const terms = p.lines[i % p.lines.length]!.split(" "),
            mid = Math.ceil(terms.length / 2);
          label(c, terms.slice(0, mid).join(" "), 0, -5, 22, ink, 145, serif);
          label(c, terms.slice(mid).join(" "), 0, 19, 22, ink, 145, serif);
          line(c, -40, 41, 40, 41, "#CC5033", 3);
        } else {
          cover(c, s.photo(i), -76, -53, 152, 78, 3);
          label(c, p.lines[i % p.lines.length]!, 0, 41, 13, ink, 145);
          box(c, -25, -65, 50, 14, 1, "#EDE1B1BF");
        }
      },
    );
  }
  s.image(s.subject);
}
const clones: Draw = (s) => {
  s.image(s.room);
  for (const i of [-2, 2, -1, 1]) {
    const k = s.land(0.075 * Math.abs(i), 0.34);
    s.image(
      s.photos[i + 2] ?? s.subject,
      1 - 0.13 * Math.abs(i),
      i * 129 * k,
      37 * Math.abs(i),
      Math.abs(i) * 0.7,
      0.84 * k,
    );
  }
  s.image(s.subject);
};
const dial: Draw = (s) => {
  const { c, p, t } = s;
  s.image(s.plate);
  box(c, 0, 0, W, H, 0, p.paper);
  const turn = 1 - smooth(t, 0.05, 0.72);
  angle(c, s.x, s.y + 9, -138 * turn, 1, () => {
    for (const r of [173, 222, 240]) {
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      c.strokeStyle = p.ink;
      c.lineWidth = r === 222 ? 2 : 0.7;
      c.stroke();
    }
    for (let i = 0; i < 84; i++)
      angle(c, 0, 0, (360 * i) / 84, 1, () => line(c, 0, -240, 0, -(i % 3 ? 234 : 227), p.ink, 1));
    for (let i = 0; i < 7; i++)
      angle(c, 0, 0, (360 * i) / 7, 1, () => {
        if (!i) {
          c.beginPath();
          c.arc(0, 0, 255, -Math.PI / 2 - Math.PI / 7, -Math.PI / 2 + Math.PI / 7);
          c.lineTo(0, 0);
          c.fillStyle = p.ink;
          c.fill();
        }
        label(
          c,
          i ? ["SAT", "SUN", "MON", "TUE", "WED", "THU"][i - 1]! : p.word,
          0,
          -200,
          i ? 20 : 30,
          i ? p.ink : p.accent,
          130,
          serif,
          500,
        );
      });
  });
  s.image(s.subject);
};
const stack: Draw = (s) => {
  const { p, c, t } = s;
  s.image(s.room);
  s.image(s.subject, 1, 0, Math.min(5, p.lines.length) * 38 * s.phase);
  for (let i = 0; i < Math.min(5, p.lines.length); i++) {
    const k = s.land(i * 0.097, 0.21),
      out = smooth(t, 0.74 + i * 0.014, 0.96 + i * 0.01);
    const y = Math.max(50 + 46 * (Math.min(5, p.lines.length) - 1), s.y - 110) - i * 46;
    angle(
      c,
      s.x + (i % 2 ? -1 : 1) * (18 + 330 * out),
      y - (1 - k) * 120 - out * 164,
      (i % 2 ? 5 : -4) + out * (i % 2 ? 60 : -76),
      k,
      () => {
        shadow(c, 9);
        box(c, -106, -22, 212, 45, 3, i === 1 ? p.accent : p.paper);
        c.shadowColor = "transparent";
        label(c, p.lines[i]!, 0, 0, 24, p.ink, 192, serif, 500);
      },
    );
  }
};
const posts: Draw = (s) => {
  const { p, c, t } = s;
  s.image(s.plate);
  box(c, 0, 0, W, H, 0, p.ink + "DB");
  const cols = 23,
    total = cols * 22,
    count = Math.floor(total * smooth(t, 0.02, 0.84));
  for (let n = 0; n < count; n++) {
    const x = n % cols,
      y = Math.floor(n / cols);
    const k = clamp((count - n) / 23);
    cover(c, s.photo(n), x * 24 - 6, 164 + y * 25 + 16 * (1 - k), 22, 23, 1);
    if (n % 5 === 0) box(c, x * 24 - 6, 164 + y * 25, 22, 23, 0, p.accent + "47");
  }
  label(c, String(count), 270, 90, 72, p.accent, 310, mono, 700);
  label(c, p.word, 270, 139, 16, p.paper, 228, mono);
  s.image(s.subject);
};
const layers: Draw = (s) => {
  const { p, c, phase: k } = s;
  box(c, 0, 0, W, H, 0, p.ink);
  for (let i = 0; i < 5; i++)
    saved(c, () => {
      const shift = (i - 2) * 52 * k;
      c.translate(270 + shift, 480 + shift * 0.22);
      c.transform(1 - 0.46 * k, 0.1 * k, 0, 1 - 0.28 * k, 0, 0);
      c.translate(-270, -480);
      box(c, 0, 0, W, H, 2, i === 0 ? "#071E1B" : undefined, `rgba(252,249,231,${0.5 * k})`, 1.5);
      if (i === 0) s.image(s.room, 1, 0, 0, 0, 1 - k * 0.45);
      if (i === 1) s.image(s.subject);
      if (i === 2) label(c, p.word, 270, 152, 88, p.paper, 480, serif, 500);
      if (i === 3)
        for (let j = 0; j < 102; j++) {
          const h = p.samples[Math.floor((j / 102) * p.samples.length)]! * 72;
          line(c, 64 + j * 4, 731 - h, 64 + j * 4, 731 + h, j < s.t * 102 ? p.accent : "#E8E1CF", 2);
        }
      if (i === 4) {
        line(c, 64 + s.t * 407, 630, 64 + s.t * 407, 835, p.accent, 3);
        dot(c, 64 + s.t * 407, 630, 7, p.accent);
      }
      c.globalAlpha = k;
      label(c, ["01  PLATE", "02  MATTE", "03  TYPE", "04  AUDIO", "05  TIME"][i]!, 460, 25, 15, p.paper, 128, mono);
    });
};
const frameBreak: Draw = (s) => {
  const { c, p } = s,
    k = smooth(s.t, 0.04, 0.54);
  s.image(s.room, 1.1, 0, 0, 20);
  box(c, 0, 0, W, H, 0, "#09191F9C");
  const x = 78 * k,
    y = 284 * k,
    w = W - 2 * x,
    h = H - 409 * k;
  saved(c, () => {
    shadow(c, 23);
    box(c, x, y, w, h, 27 * k, p.ink, p.paper + "99");
    c.shadowColor = "transparent";
    c.clip();
    s.image(s.room, 1 - 0.26 * k, 0, 54 * k);
  });
  saved(c, () => {
    box(c, x, 0, w, y + h, 24 * k);
    c.clip();
    s.image(s.subject, 1 - 0.26 * k, 0, -3 * k);
  });
  saved(c, () => {
    c.globalAlpha = k;
    dot(c, x + 44, y + h - 55, 19, p.accent);
    label(c, p.word, x + 76, y + h - 55, 21, p.paper, w - 130, sans, 800, "left");
    for (let i = 0; i < 3; i++) dot(c, x + w - 34, y + h - 95 - i * 38, 7, p.paper);
  });
};
const camera: Draw = (s) => {
  const { mode } = s.p,
    k = s.phase;
  if (mode === "digital-zoom") {
    s.image(s.plate, 1 + 0.28 * s.land(0.14, 0.31));
    if (s.t > 0.19) s.caption();
    return;
  }
  if (mode === "rack-focus") {
    const pull = smooth(s.t, 0.14, 0.48) * (1 - smooth(s.t, 0.64, 0.94));
    s.image(s.room, 1.07, 0, 0, 11 * (1 - pull));
    s.image(s.subject, 1, 0, 0, 12 * pull);
    return;
  }
  if (mode === "vertigo") {
    s.image(s.room, 1.58 - 0.56 * k);
    s.image(s.subject, 1 + 0.19 * k, 0, -22 * k);
  } else {
    s.image(s.room, 1 + 0.86 * k);
    s.image(s.subject);
  }
};
export const depth = {
  orbit: (s: Stage) => orbit(s, false),
  "orbit-ring": (s: Stage) => orbit(s, true),
  "couch-wall": (s: Stage) => wall(s, false),
  "headline-wall": (s: Stage) => wall(s, true),
  "frame-break": frameBreak,
  "layer-explode": layers,
  "clone-row": clones,
  "head-stack": stack,
  "post-wall": posts,
  "day-dial": dial,
  "digital-zoom": camera,
  "dolly-zoom": camera,
  vertigo: camera,
  "rack-focus": camera,
};
