import { clamp, smooth } from "../reel-studies/plan";
import { H, W, box, saved, surface, type Draw, type Picture, type Stage } from "../reel-studies/stage";
import { warpPair } from "./cut-flow";

export const cutProfiles = {
  "optical-flow": {
    title: "Optical flow morph",
    description:
      "Track matching image patches in both directions and warp the moving shots towards a shared pose at the cut. Use closely matched framing and texture.",
    word: "ALIGN",
    matte: false,
  },
  "object-match": {
    title: "Object match cut",
    description:
      "Align the positions and apparent sizes of two tracked features on the cut. Use a visible shape shared by both shots.",
    word: "MATCH",
    matte: false,
  },
  "depth-travel": {
    title: "Depth travel",
    description:
      "Push between a masked foreground and the outgoing room, then resolve into the next live shot. Supply a matching clean background.",
    word: "DEPTH",
    matte: true,
  },
  "whip-pan": {
    title: "Whip pan",
    description:
      "Sample multiple shutter positions during a horizontal pan between two shots. Continue camera direction across the cut.",
    word: "WHIP",
    matte: false,
  },
  "liquid-cut": {
    title: "Liquid cut",
    description: "Reveal the incoming shot along a curved, flowing boundary with refraction at its moving edge.",
    word: "FLOW",
    matte: false,
  },
  "light-leak": {
    title: "Photographic light leak",
    description:
      "Pass the cut under a warm exposure leak and let the actual highlights feed the halo. Use a bright source in at least one shot.",
    word: "LIGHT",
    matte: false,
  },
  "infinite-zoom": {
    title: "Continuous aperture zoom",
    description:
      "Travel through a chosen opening and match the destination detail to its centre. Pick a visible aperture in the outgoing image.",
    word: "ENTER",
    matte: false,
  },
  "foreground-wipe": {
    title: "Foreground wipe",
    description:
      "Lead the incoming shot behind a moving foreground matte and release the foreground when it clears the seam.",
    word: "OCCLUDE",
    matte: true,
  },
} as const;

type CutStage = Stage & { nextFocus?: { x: number; y: number; scale: number } };

export function coverScale(x: number, y: number, targetX: number, targetY: number) {
  return Math.max(targetX / x, (W - targetX) / (W - x), targetY / y, (H - targetY) / (H - y), 1);
}

function anchored(s: Stage, image: Picture, x: number, y: number, targetX: number, targetY: number, scale = 1) {
  const k = Math.max(scale, coverScale(x, y, targetX, targetY));
  saved(s.c, () => {
    s.c.translate(targetX, targetY);
    s.c.scale(k, k);
    s.c.drawImage(image, -x, -y, W, H);
  });
}

const match: Draw = (s: CutStage) => {
  if (s.t <= 0.08 || s.t >= 0.96) return s.image(s.t <= 0.08 ? s.plate : s.next);
  if (s.t < 0.5) {
    s.image(s.plate, 1 + smooth(s.t, 0.08, 0.5) * 0.045);
    return;
  }
  const x = W * Math.max(0.05, Math.min(0.95, s.nextFocus?.x ?? s.p.focusX));
  const y = H * Math.max(0.05, Math.min(0.95, s.nextFocus?.y ?? s.p.focusY));
  const weight = 1 - smooth(s.t, 0.5, 0.96);
  anchored(
    s,
    s.next,
    x,
    y,
    x + (s.x - x) * weight,
    y + (s.y - y) * weight,
    1 + ((s.nextFocus?.scale ?? 1.045) - 1) * weight,
  );
};

const flow: Draw = (s) => {
  const progress = smooth(s.t, 0.28, 0.72);
  if (progress === 0 || progress === 1) return s.image(progress === 0 ? s.plate : s.next);
  const pair = warpPair(s.plate, s.next, progress);
  if (!pair) return match(s);
  s.image(pair[0]);
  s.image(pair[1], 1, 0, 0, 0, progress);
};

const depth: Draw = (s) => {
  if (s.t < 0.1) return s.image(s.plate);
  if (s.t > 0.92) return s.image(s.next);
  const separation = smooth(s.t, 0.1, 0.44);
  const arrival = smooth(s.t, 0.42, 0.81);
  const drift = smooth(s.t, 0.36, 0.89);
  const room = s.room;
  const direction = s.p.focusX >= 0.5 ? 1 : -1;
  s.image(s.plate);
  // The room recedes while the nearer matte leaves the axis more quickly.
  const roomScale = 1 + separation * 0.3;
  const shift = direction * 33 * separation;
  const bgScale = Math.max(roomScale, coverScale(s.x, s.y, s.x - shift, s.y));
  s.image(room, bgScale, -shift, 0, separation * 2.2, separation);
  s.image(s.next, 1 + (1 - arrival) * 0.13, 0, 0, (1 - arrival) * 5, arrival);
  s.image(
    s.subject,
    1 + separation * 0.14 + drift * 0.2,
    direction * drift * 480,
    -55 * drift,
    2 * drift,
    separation * (1 - drift ** 2),
  );
};

export function shutterOffsets(time: number, samples = 11) {
  const centre = smooth(time, 0.19, 0.81);
  const shutter = 0.071;
  return Array.from({ length: samples }, (_, i) => {
    const offset = samples > 1 ? (i / (samples - 1) - 0.5) * shutter : 0;
    return W * (centre * 0.32 + 0.68 * smooth(time + offset, 0.19, 0.81));
  });
}

const whip: Draw = (s) => {
  if (s.t <= 0.15) return s.image(s.plate);
  if (s.t >= 0.85) return s.image(s.next);
  const { c } = s;
  for (const [i, offset] of shutterOffsets(s.t).entries()) {
    saved(c, () => {
      c.globalAlpha = 1 / (i + 1);
      if (offset < W) c.drawImage(s.plate, -offset, 0, W + 0.65, H);
      if (offset > 0) c.drawImage(s.next, W - offset - 0.32, 0, W + 0.65, H);
    });
  }
};

// Build a soft-edged clip along a moving boundary. Displacement falls off in the body of the new shot.
function reveal(s: Stage, edgeAt: (y: number) => number, feather: number, refraction: number) {
  const layer = surface();
  const mask = surface();
  const { next } = s;
  const rowHeight = refraction ? 3 : 4;
  const fill = new Path2D();
  fill.moveTo(0, 0);
  fill.lineTo(edgeAt(0), 0);
  for (let y = rowHeight; y <= H; y += rowHeight) fill.lineTo(edgeAt(y), y);
  fill.lineTo(0, H);
  fill.closePath();
  mask.filter = "blur(" + feather + "px)";
  // Extend the matte outside the stage so the device cannot expose thin transparent bands.
  mask.translate(-8, -32);
  mask.scale((W + 8) / W, (H + 64) / H);
  mask.fill(fill);
  layer.drawImage(next, 0, 0, W, H);
  if (refraction) {
    const wet = surface();
    const strength = 9 + refraction * 22;
    const stripe = new Path2D();
    stripe.moveTo(edgeAt(0) - strength * 2, 0);
    for (let y = rowHeight; y <= H; y += rowHeight) stripe.lineTo(edgeAt(y) - strength * 2, y);
    for (let y = H; y >= 0; y -= rowHeight) stripe.lineTo(edgeAt(y) + strength * 0.7, y);
    stripe.closePath();
    wet.clip(stripe);
    wet.drawImage(next, refraction * 8, refraction * -5, W, H);
    layer.drawImage(wet.canvas, 0, 0);
  }
  layer.globalCompositeOperation = "destination-in";
  layer.drawImage(mask.canvas, 0, 0);
  s.image(layer.canvas);
}

const liquid: Draw = (s) => {
  const { t, p } = s;
  const progress = smooth(t, 0.12, 0.88);
  if (progress === 0 || progress === 1) return s.image(progress === 0 ? s.plate : s.next);
  s.image(s.plate);
  const wet = Math.sin(Math.PI * progress);
  const front = -88 + (W + 176) * progress;
  const edge = (y: number) => {
    const v = y / H;
    return (
      front +
      wet *
        (92 * Math.sin(v * 6.28 + t * 4.8 + p.seed * 0.02) +
          36 * Math.sin(v * 14.3 - t * 5.8) +
          12 * Math.cos(v * 31.4 + t * 11))
    );
  };
  reveal(s, edge, 5, wet);
};

const linear = Float32Array.from({ length: 256 }, (_, i) => {
  const value = i / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
});

function exposed(pixel: number, stops: number) {
  const base = linear[pixel]!;
  const gain = base * (2 ** stops - 1);
  const level = base + ((1 - base) * gain) / (0.65 + gain);
  return 255 * (level <= 0.0031308 ? 12.92 * level : 1.055 * level ** (1 / 2.4) - 0.055);
}

const light: Draw = (s) => {
  const { t } = s;
  if (t <= 0.15 || t >= 0.85) return s.image(t <= 0.15 ? s.plate : s.next);
  const glow = Math.exp(-(((t - 0.5) / 0.127) ** 2));
  const amount = smooth(t, 0.454, 0.546);
  s.image(s.plate);
  if (amount) s.image(s.next, 1, 0, 0, 0, amount);
  if (glow < 0.045) return;

  const width = 135;
  const height = 240;
  const pixels = surface(width, height);
  pixels.drawImage(s.plate, 0, 0, width, height);
  pixels.globalAlpha = amount;
  pixels.drawImage(s.next, 0, 0, width, height);
  const field = pixels.getImageData(0, 0, width, height);
  const x0 = width * (1.05 - t * 1.55);
  const y0 = height * 0.19;
  for (let y = 0; y < height; y++) {
    const dy = (y - y0) / height;
    for (let x = 0; x < width; x++) {
      const j = (y * width + x) * 4;
      const dx = (x - x0) / width + dy * 0.6;
      const beam = glow * Math.exp(-(4.7 * dx * dx + 15 * dy * dy));
      const red = field.data[j]!;
      const green = field.data[j + 1]!;
      const blue = field.data[j + 2]!;
      const luminance = linear[red]! * 0.2126 + linear[green]! * 0.7152 + linear[blue]! * 0.0722;
      const bloom = Math.max(0, luminance - 0.17) ** 1.2;
      const leak = beam * (0.16 + bloom * 1.1);
      for (const [channel, value] of [red, green, blue].entries()) {
        const tint = [255, 164, 83][channel]!;
        const lift = Math.max(0, exposed(value, beam * 3.4) - value);
        field.data[j + channel] = Math.min(255, lift + leak * tint);
      }
    }
  }
  pixels.putImageData(field, 0, 0);
  saved(s.c, () => {
    s.c.globalCompositeOperation = "screen";
    s.image(pixels.canvas, 1, 0, 0, 4 + glow * 3, glow);
  });
};

const infinite: Draw = (s: CutStage) => {
  const travel = smooth(s.t, 0.06, 0.85);
  if (!travel || travel === 1) return s.image(travel === 1 ? s.next : s.plate);
  const opening = smooth(s.t, 0.19, 0.81);
  s.image(s.plate, 1 + 9 * travel ** 2.2, 0, 0, 3 * opening);
  if (!opening) return;

  const x = W * Math.max(0.05, Math.min(0.95, s.nextFocus?.x ?? s.p.focusX));
  const y = H * Math.max(0.05, Math.min(0.95, s.nextFocus?.y ?? s.p.focusY));
  const settle = smooth(s.t, 0.49, 0.85);
  const targetX = s.x + (x - s.x) * settle;
  const targetY = s.y + (y - s.y) * settle;
  const magnification = 1 + ((s.nextFocus?.scale ?? 1.25) - 1) * (1 - settle);
  if (opening === 1) return anchored(s, s.next, x, y, targetX, targetY, magnification);

  const image = surface();
  const k = Math.max(magnification, coverScale(x, y, targetX, targetY));
  image.drawImage(s.next, targetX - x * k, targetY - y * k, W * k, H * k);
  image.globalCompositeOperation = "destination-in";
  const width = Math.max(s.x, W - s.x);
  const height = Math.max(s.y, H - s.y);
  const radius = Math.sqrt(2) * opening * 1.26;
  saved(image, () => {
    image.translate(s.x, s.y);
    image.scale(width * radius, height * radius);
    const mask = image.createRadialGradient(0, 0, 0.64, 0, 0, 1);
    mask.addColorStop(0, "white");
    mask.addColorStop(0.86, "rgba(255,255,255,.94)");
    mask.addColorStop(1, "transparent");
    box(image, -W, -H, W * 2, H * 2, 0, mask);
  });
  s.image(image.canvas);
};

const foreground: Draw = (s) => {
  const progress = smooth(s.t, 0.2, 0.8);
  if (progress === 0) return s.image(s.plate);
  if (s.t >= 0.96) return s.image(s.next);
  s.image(s.plate);
  const occlude = Math.sin(Math.PI * progress);
  if (progress === 1) s.image(s.next);
  else {
    const edge = (y: number) => -56 + (W + 112) * progress + occlude * (s.x - W / 2 + (y - s.y) * 0.24);
    reveal(s, edge, 11, 0);
  }
  s.image(
    s.subject,
    1 + 0.12 * smooth(s.t, 0.62, 0.96),
    W * 0.8 * smooth(s.t, 0.6, 0.96),
    0,
    0,
    1 - smooth(s.t, 0.7, 0.91),
  );
};

export const cutDraw: Record<keyof typeof cutProfiles, Draw> = {
  "optical-flow": flow,
  "object-match": match,
  "depth-travel": depth,
  "whip-pan": whip,
  "liquid-cut": liquid,
  "light-leak": light,
  "infinite-zoom": infinite,
  "foreground-wipe": foreground,
};
