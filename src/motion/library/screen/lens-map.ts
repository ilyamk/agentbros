/**
 * The displacement map of a glass lens, as a BMP data URL for an SVG feImage (pure, computed once per size and
 * strength). Red and green carry the x and y offset of each pixel around 0.5: zero in the middle of the lens, growing
 * towards the rim and pointing inwards, so the image bends as it does at the edge of a thick lens.
 */

const cache = new Map<string, string>();

const base64 = (bytes: Uint8Array): string => {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
};

/** How fast the bending grows through the rim: most of it in the last third, as on a real convex edge. */
const CURVE = 2.4;

/**
 * The map of a round lens: flat glass out to `flat` (a share of the radius), bending inwards from there to the edge.
 * A quarter of the lens's size is enough, the offsets are smooth.
 */
export const lensMapUrl = (diameter: number, flat: number): string => {
  const key = `${Math.round(diameter)}:${flat}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const size = Math.max(16, Math.round(diameter / 4));
  const row = Math.ceil((size * 3) / 4) * 4;
  const pixels = row * size;
  const bytes = new Uint8Array(54 + pixels);
  const view = new DataView(bytes.buffer);
  // BITMAPFILEHEADER and BITMAPINFOHEADER: 24-bit, bottom-up rows.
  bytes[0] = 0x42;
  bytes[1] = 0x4d;
  view.setUint32(2, 54 + pixels, true);
  view.setUint32(10, 54, true);
  view.setUint32(14, 40, true);
  view.setInt32(18, size, true);
  view.setInt32(22, size, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(34, pixels, true);
  for (let y = 0; y < size; y++) {
    const py = ((y + 0.5) / size) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const px = ((x + 0.5) / size) * 2 - 1;
      const r = Math.hypot(px, py);
      const strength = r > flat ? Math.min(1, (r - flat) / (1 - flat)) ** CURVE : 0;
      const dx = strength ? (-px / r) * strength : 0;
      const dy = strength ? (-py / r) * strength : 0;
      const at = 54 + (size - 1 - y) * row + x * 3;
      // BGR order: red carries x, green y, both in screen directions.
      bytes[at] = 128;
      bytes[at + 1] = Math.round(128 + 127 * dy);
      bytes[at + 2] = Math.round(128 + 127 * dx);
    }
  }
  const url = `data:image/bmp;base64,${base64(bytes)}`;
  cache.set(key, url);
  return url;
};

/** The rim on its own, as a mask: clear glass inside `flat`, opaque at the edge. */
export const lensRimUrl = (flat: number): string =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100"><radialGradient id="r" gradientUnits="userSpaceOnUse" cx="50" cy="50" r="50"><stop offset="${flat + (1 - flat) * 0.25}" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></radialGradient><rect width="100" height="100" fill="url(#r)"/></svg>`,
  )}`;

export type LensFit = {
  /** The lens in output pixels. */
  diameter: number;
  /** How much larger than on the screen around it the object is shown. */
  zoom: number;
};

/** The largest lens, as a share of the output's shorter side: past the frame's edges, as a close-up. */
const LENS_MAX = 1.25;

/**
 * The lens for an object of `box` CSS pixels shown at `scale` output pixels each: large enough for its flat middle to
 * hold the whole object at `look.zoom`, never smaller than `look.radius`. An object too large for that is magnified
 * less.
 */
export const lensFit = (
  box: readonly [number, number, number, number],
  scale: number,
  look: { radius: number; zoom: number },
  flat: number,
  output: { width: number; height: number },
): LensFit => {
  const short = Math.min(output.width, output.height);
  const reach = Math.max(1, Math.hypot(box[2], box[3]) * scale) / (flat * 0.96);
  const zoom = Math.max(1, Math.min(look.zoom, (LENS_MAX * short) / reach));
  return { diameter: Math.round(Math.min(LENS_MAX * short, Math.max(reach * zoom, look.radius * 2 * short))), zoom };
};
