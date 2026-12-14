import { modes, profiles, type Study } from "./plan";
import { box, cover, label, mono, saved, shadow, surface, W, H, type Stage } from "./stage";

/** Framing around the study is optional. It never changes the effect's own coordinate system. */
export function drawGuide(s: Stage, study: Study) {
  const { p, c } = s;
  if (!p.guide) return;
  const active = profiles[study].source,
    series = active[0]!;
  const list = modes.filter((mode) => profiles[mode].source.startsWith(series));
  const compact = series === "A";
  const width = compact ? 139 : 160;
  function entry(mode: Study, x: number, y: number) {
    const { source, title } = profiles[mode];
    const highlight = mode === p.mode;
    if (highlight && !compact) box(c, x - 3, y - 9, width - 8, 18, 4, p.paper);
    const col = highlight ? (compact ? p.accent : p.ink) : "#FFFFFFB0";
    label(c, source.slice(1), x + 10, y, 11, col, 19, mono);
    label(c, title, x + 25, y, 14, col, width - 36, "Arial", highlight ? 800 : 500, "left");
  }
  if (compact) {
    const panel = surface(c.canvas.width, c.canvas.height);
    panel.drawImage(c.canvas, 0, 0);
    cover(c, s.plate);
    box(c, 0, 0, W, H, 0, "#0413113F");
    saved(c, () => {
      shadow(c, 14);
      label(c, p.guide!, 270, 120, 32, p.paper, 484);
    });
    for (const x of [11, 390]) box(c, x, 170, width, x === 11 ? 179 : 199, 11, "#081112BC");
    list.forEach((mode, i) => entry(mode, i < 8 ? 17 : 396, 190 + (i < 8 ? i : i - 8) * 20));
    saved(c, () => {
      shadow(c);
      box(c, 168, 416, 204, 360, 16, p.paper);
    });
    cover(c, panel.canvas, 170, 418, 200, 356, 14);
    box(c, 179, 427, 62, 20, 10, "#0C1617CA");
    label(c, active.slice(1) + " / 17", 210, 438, 11, p.paper, 54, mono);
  } else {
    box(c, 8, 115, width, 483, 14, p.ink + "EB", p.paper + "44");
    label(c, p.guide, 87, 143, 14, p.accent, 137, mono);
    list.forEach((mode, i) => entry(mode, 16, 175 + i * 20));
  }
}
