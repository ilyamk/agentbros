import { H, W, hash, pictureSize, saved, surface, type Stage } from "../reel-studies/stage";
import type { LensMode, LensPose } from "./lens-math";

function bands(s: Stage, pose: LensPose, thermal: boolean) {
  const { c, plate } = s;
  const { width, height } = pictureSize(plate);
  const band = thermal ? 4 : 3;
  const zoom = thermal ? 1 + 0.018 * pose.amount : 1 + 0.112 * pose.amount;
  for (let y = 0; y < H; y += band) {
    const u = y / H;
    const drift = thermal
      ? Math.sin(u * 38 + pose.t * 21 + pose.seed) * Math.cos(u * 13 - pose.t * 11) * u * 21
      : Math.sin((u - s.p.focusY) * Math.PI) * pose.signed * 17;
    const offset = drift * pose.amount;
    const visible = W / Math.max(1 + (2 * Math.abs(offset)) / W, zoom);
    const start = Math.min(W - visible, Math.max(0, (W - visible) * s.p.focusX + offset));
    const row = Math.min(H - band, (H - H / zoom) * s.p.focusY + y / zoom);
    c.drawImage(
      plate,
      (start / W) * width,
      (row / H) * height,
      (visible / W) * width,
      (band / H) * height,
      0,
      y,
      W,
      band,
    );
  }
}

function tintedChannel(canvas: CanvasRenderingContext2D, s: Stage, dx: number, tint: string) {
  const { width, height } = canvas.canvas;
  canvas.globalCompositeOperation = "source-over";
  canvas.fillStyle = "black";
  canvas.fillRect(0, 0, width, height);
  canvas.drawImage(s.plate, dx - 10, -8, width + 20, height + 16);
  canvas.fillStyle = tint;
  canvas.globalCompositeOperation = "multiply";
  canvas.fillRect(0, 0, width, height);
}

function prism(s: Stage, pose: LensPose) {
  const c = s.c;
  const pass = surface(W / 2, H / 2);
  for (const [i, hue] of ["#ff0000", "#00ff00", "#0000ff"].entries()) {
    tintedChannel(pass, s, (i - 1) * pose.amount * 9, hue);
    saved(c, () => {
      c.globalCompositeOperation = i === 0 ? "source-over" : "lighter";
      c.drawImage(pass.canvas, 0, 0, W, H);
    });
  }
}

function light(s: Stage, pose: LensPose, wrap: boolean) {
  const { c } = s;
  const lamp = surface(W / 2, H / 2);
  if (wrap) {
    const outside = surface(W / 2, H / 2);
    outside.drawImage(s.plate, 0, 0, W / 2, H / 2);
    outside.globalCompositeOperation = "destination-out";
    outside.drawImage(s.subject, 0, 0, W / 2, H / 2);
    lamp.filter = "blur(9px) brightness(1.25)";
    lamp.drawImage(outside.canvas, 0, 0);
    lamp.filter = "none";
    lamp.globalCompositeOperation = "destination-in";
    lamp.drawImage(s.subject, 0, 0, W / 2, H / 2);
  } else {
    lamp.filter = "grayscale(.4) contrast(2.5) brightness(.9) blur(4px)";
    lamp.drawImage(s.plate, 0, 0, W / 2, H / 2);
  }
  s.image(s.plate);
  saved(c, () => {
    c.globalCompositeOperation = "screen";
    c.globalAlpha = (wrap ? 0.62 : 0.072) * pose.amount;
    const copies = wrap ? 1 : 12;
    for (let i = 0; i < copies; i++) {
      const span = (i / copies) * 0.76;
      c.drawImage(lamp.canvas, W * pose.lightX * span, H * pose.lightY * span, W * (1 - span), H * (1 - span));
    }
  });
}

function atmosphere(s: Stage, pose: LensPose) {
  const { c } = s;
  s.image(s.plate);
  if (s.depthMap) {
    const distance = surface();
    distance.drawImage(s.depthMap, 0, 0, W, H);
    const map = distance.getImageData(0, 0, W, H);
    for (let i = 0; i < map.data.length; i += 4) {
      map.data[i + 3] = map.data[i]! * pose.amount * 0.62;
      map.data[i] = 190;
      map.data[i + 1] = 212;
      map.data[i + 2] = 222;
    }
    distance.putImageData(map, 0, 0);
    s.image(distance.canvas);
    s.image(s.subject);
    return;
  }
  const gradient = c.createLinearGradient(0, H * 0.16, W * 0.19, H);
  gradient.addColorStop(0, "transparent");
  gradient.addColorStop(0.48 + pose.t * 0.14, "#a5c0cd28");
  gradient.addColorStop(1, "#c5d8deA4");
  saved(c, () => {
    c.globalAlpha = pose.amount;
    c.fillStyle = gradient;
    c.fillRect(0, 0, W, H);
  });
  s.image(s.subject);
}

function dissolve(s: Stage, pose: LensPose) {
  const { c, subject } = s;
  const { width, height } = pictureSize(subject);
  const edge = pose.amount * 1.32 - 0.15;
  // Replace only the area behind the moving subject, preserving live background detail.
  s.image(s.plate);
  saved(c, () => {
    c.globalCompositeOperation = "destination-out";
    s.image(subject);
    c.globalCompositeOperation = "destination-over";
    s.image(s.room);
  });
  if (pose.amount >= 0.999) return;
  for (let y = 0; y < H; y += 6)
    for (let x = Math.max(0, Math.floor(((edge - 0.49) * W) / 6) * 6); x < W; x += 6) {
      const p = hash(x + y * 613 + pose.seed);
      const d = x / W + (1 - y / H) * 0.15 + p * 0.12 - edge;
      if (d < -0.19) continue;
      const age = Math.min(1, Math.max(0, -d * 6));
      const opacity = 1 - age;
      const dX = age * (33 + 240 * p);
      const dY = age * (-57 + 75 * p);
      const resize = 1 - age * 0.78;
      c.globalAlpha = opacity;
      c.drawImage(
        subject,
        (x / W) * width,
        (y / H) * height,
        (6 / W) * width,
        (6 / H) * height,
        x + dX,
        y + dY,
        6 * resize,
        6 * resize,
      );
    }
  c.globalAlpha = 1;
}

function material(s: Stage, pose: LensPose) {
  const { c } = s;
  s.image(s.plate);
  const streak = c.createLinearGradient(0, H * pose.t - H * 0.39, W, H * pose.t + H * 0.15);
  for (const [offset, hue] of [
    [0, "#00ac8a00"],
    [0.24, "#00ffe91f"],
    [0.37, "#6bdcff58"],
    [0.51, "#9774ee60"],
    [0.64, "#d890aa42"],
    [0.77, "#ffe4a11f"],
    [1, "#fabb2300"],
  ] as const)
    streak.addColorStop(offset, hue);
  saved(c, () => {
    c.globalCompositeOperation = "soft-light";
    c.globalAlpha = pose.amount;
    c.fillStyle = streak;
    c.fillRect(0, 0, W, H);
  });
}

function film(s: Stage, pose: LensPose) {
  const { c } = s;
  s.image(s.plate);
  saved(c, () => {
    c.globalAlpha = pose.amount;
    c.filter = "sepia(.15) contrast(1.075) saturate(.86)";
    c.drawImage(s.plate, 0, 0, W, H);
    c.filter = "none";
    const edges = c.createRadialGradient(W * 0.48, H * 0.43, W * 0.2, W * 0.48, H * 0.43, H * 0.54);
    edges.addColorStop(0, "transparent");
    edges.addColorStop(1, "#241c324d");
    c.fillStyle = edges;
    c.fillRect(0, 0, W, H);
    const emulsion = surface(W / 2, H / 2);
    const frame = emulsion.createImageData(W / 2, H / 2);
    for (let i = 0; i < frame.data.length; i += 4) {
      const grain = hash(i + pose.frame * 5689 + pose.seed);
      const value = grain < 0.5 ? 0 : 255;
      frame.data[i] = value;
      frame.data[i + 1] = value;
      frame.data[i + 2] = value;
      frame.data[i + 3] = Math.round(Math.abs(grain - 0.5) * 26);
    }
    emulsion.putImageData(frame, 0, 0);
    c.globalCompositeOperation = "soft-light";
    c.drawImage(emulsion.canvas, 0, 0, W, H);
  });
}

export function fallbackLens(s: Stage, mode: LensMode, pose: LensPose) {
  switch (mode) {
    case "optical-distortion":
      return bands(s, pose, false);
    case "chromatic-dispersion":
      return prism(s, pose);
    case "light-wrap":
      return light(s, pose, true);
    case "volumetric-light":
      return light(s, pose, false);
    case "heat-distortion":
      return bands(s, pose, true);
    case "depth-fog":
      return atmosphere(s, pose);
    case "disintegration":
      return dissolve(s, pose);
    case "holographic-material":
      return material(s, pose);
    case "film-emulation":
      return film(s, pose);
    default:
      s.image(s.plate);
  }
}
