import { clamp, range, smooth, type StudyProps } from "./plan";

export type Brush = CanvasRenderingContext2D;
export type Picture = HTMLImageElement | HTMLCanvasElement;
// A hidden source image can occupy a single CSS pixel in Studio.
export function pictureSize(
  image: Pick<Picture, "width" | "height"> & Partial<Pick<HTMLImageElement, "naturalWidth" | "naturalHeight">>,
) {
  return { width: image.naturalWidth ?? image.width, height: image.naturalHeight ?? image.height };
}
export type Draw = (s: Stage) => void;
export const W = 540,
  H = 960,
  TAU = 2 * Math.PI;
export const serif = "Georgia, serif",
  sans = "Arial, sans-serif",
  mono = "Menlo, monospace";
/** Use the same centre crop for the picture, alpha, clean room and destination shot. */
export function portraitCrop(width: number, height: number) {
  const scale = Math.min(width / W, height / H);
  const w = W * scale,
    h = H * scale;
  return { x: (width - w) / 2, y: (height - h) / 2, w, h };
}

export function fullFrame(image: HTMLImageElement): Picture {
  const { naturalWidth: width, naturalHeight: height } = image;
  if (width * H === height * W) return image;
  const crop = portraitCrop(width, height);
  const ctx = surface(Math.max(1, Math.round(crop.w)), Math.max(1, Math.round(crop.h)));
  ctx.drawImage(image, crop.x, crop.y, crop.w, crop.h, 0, 0, ctx.canvas.width, ctx.canvas.height);
  return ctx.canvas;
}

export function surface(w = W, h = H) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c.getContext("2d")!;
}
export function saved(c: Brush, run: () => void) {
  c.save();
  try {
    run();
  } finally {
    c.restore();
  }
}
export function box(
  c: Brush,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill?: string | CanvasGradient,
  stroke?: string,
  lw = 1,
) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    c.stroke();
  }
}
export function line(c: Brush, x: number, y: number, x2: number, y2: number, colour: string, weight = 1) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x2, y2);
  c.strokeStyle = colour;
  c.lineWidth = weight;
  c.stroke();
}
export function dot(c: Brush, x: number, y: number, r: number, colour: string | CanvasGradient) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fillStyle = colour;
  c.fill();
}
export function label(
  c: Brush,
  word: string,
  x: number,
  y: number,
  size: number,
  colour: string,
  width = 460,
  font = sans,
  weight = 800,
  align: CanvasTextAlign = "center",
) {
  if (size <= 0 || !word) return;
  c.font = `${weight} ${size}px ${font}`;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.fillStyle = colour;
  c.fillText(word, x, y, width);
}
export function cover(c: Brush, img: Picture, x = 0, y = 0, w = W, h = H, r = 0) {
  const { width, height } = pictureSize(img);
  const k = Math.max(w / width, h / height);
  saved(c, () => {
    box(c, x, y, w, h, r);
    c.clip();
    c.drawImage(img, x + (w - width * k) / 2, y + (h - height * k) / 2, width * k, height * k);
  });
}
export function angle(c: Brush, x: number, y: number, deg: number, k: number, run: () => void) {
  saved(c, () => {
    c.translate(x, y);
    c.rotate((deg * Math.PI) / 180);
    c.scale(k, k);
    run();
  });
}
export function hash(seed: number) {
  const n = Math.sin(seed * 183.13 + 31.75) * 41377.23;
  return n - Math.floor(n);
}
export function shadow(c: Brush, blur = 18) {
  c.shadowColor = "#030E1D66";
  c.shadowBlur = blur;
  c.shadowOffsetY = blur * 0.4;
}
export function paperTexture(c: Brush, seed: number, strength = 0.12) {
  saved(c, () => {
    c.globalAlpha *= strength;
    for (let i = 0; i < 4500; i++) {
      const n = i + seed;
      c.fillStyle = i % 3 ? "#68452D" : "white";
      c.fillRect(hash(n) * W, hash(n + 4510) * H, hash(n + 9500) * 2 + 0.3, 0.8);
    }
  });
}

export class Stage {
  readonly x: number;
  readonly y: number;
  readonly t: number;
  readonly phase: number;
  readonly pop: number;
  constructor(
    readonly c: Brush,
    readonly p: Omit<StudyProps, "mode"> & { mode: string },
    readonly frame: number,
    readonly plate: Picture,
    readonly subject: Picture,
    readonly room: Picture,
    readonly next: Picture,
    readonly photos: Picture[],
    readonly depthMap?: Picture,
  ) {
    this.x = W * p.focusX;
    this.y = H * p.focusY;
    this.t = clamp(frame / (p.lengthFrames - 1));
    this.phase = smooth(this.t, 0, 0.24) * (1 - smooth(this.t, 0.86, 1));
    this.pop = this.land(0);
  }
  land(delay: number, duration = 0.24) {
    const f = range(this.t, delay, delay + duration);
    return 1 - (1 - f) ** 3 * Math.cos(f * 4.7);
  }
  photo(i: number) {
    return this.photos[i % this.photos.length] ?? (i % 2 ? this.next : this.plate);
  }
  image(img: Picture, scale = 1, dx = 0, dy = 0, blur = 0, opacity = 1) {
    const { c, x, y } = this;
    saved(c, () => {
      c.globalAlpha *= clamp(opacity);
      if (blur > 0.25) c.filter = `blur(${(blur * c.canvas.width) / W}px)`;
      c.translate(x + dx, y + dy);
      c.scale(scale, scale);
      c.drawImage(img, -x, -y, W, H);
    });
  }
  caption(word = this.p.word, colour = this.p.paper) {
    const { c } = this;
    saved(c, () => {
      shadow(c, 12);
      label(c, word, 270, 649 + (1 - this.pop) * 32, 62 * this.pop, colour, 408);
    });
  }
}

export function studioBackdrop() {
  const room = surface();
  const back = room.createLinearGradient(0, 0, W, H);
  back.addColorStop(0, "#233A41");
  back.addColorStop(0.58, "#778886");
  back.addColorStop(1, "#192932");
  box(room, 0, 0, W, H, 0, back);
  for (let i = 0; i < 22; i++) line(room, -80, i * 56, 650, i * 56 - 290, "#FBFFE21C", 22);
  paperTexture(room, 12, 0.18);
  return room;
}

/** The built-in product shot is entirely procedural. It needs neither remote images nor a studio project. */
export function product(t: number) {
  const room = studioBackdrop(),
    person = surface(),
    both = surface();
  const c = person;
  angle(c, 270, 428 + 9 * Math.cos(t * TAU), -10 + 5 * Math.sin(t * TAU), 1, () => {
    const steel = c.createLinearGradient(-195, 0, 195, 0);
    ["#6D7472", "#E6E1D2", "#989E9B", "#F7F1DF", "#646D6C"].forEach((col, i) => steel.addColorStop(i / 4, col));
    shadow(c, 30);
    box(c, -206, -116, 412, 263, 28, "#151E23", "#06121B", 4);
    c.shadowColor = "transparent";
    box(c, -176, -151, 81, 44, 6, steel);
    box(c, 123, -137, 45, 24, 7, steel);
    box(c, -206, -122, 412, 68, 14, steel);
    box(c, -206, 115, 412, 33, 12, steel);
    box(c, -74, -173, 147, 104, 18, "#172329", "#929585", 4);
    label(c, "STUDIO", 0, -146, 16, "#E4E8DE", 119, mono);
    label(c, "35 / 01", 141, -89, 15, "#131C23", 83, mono);
    for (let x = -193; x < 200; x += 5) line(c, x, -42, x, 107, "#55666C66", 1);
    for (const [i, r] of [121, 117, 110, 102, 93, 85, 78].entries()) dot(c, 0, 9, r, i % 2 ? steel : "#101B23");
    for (let i = 0; i < 90; i++) angle(c, 0, 9, 4 * i, 1, () => line(c, 0, -119, 0, -108, "#14232A", 2));
    const lens = c.createRadialGradient(-29, -30, 1, 0, 9, 77);
    ["#A2E1E9", "#185487", "#101C34", "#061622", "#4D7B76"].forEach((v, i) => lens.addColorStop(i / 4, v));
    dot(c, 0, 9, 77, lens);
    dot(c, 0, 9, 41, "#080F1BDD");
    dot(c, 21, 31, 17, "#F6795740");
    dot(c, -29, -27, 8, "#D5E8E8AB");
    dot(c, -160, -84, 14, "#CD492E");
  });
  cover(both, room.canvas);
  cover(both, c.canvas);
  return { plate: both.canvas, subject: c.canvas, room: room.canvas };
}
