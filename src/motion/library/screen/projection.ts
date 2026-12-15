/**
 * A flat DOM layer placed exactly on a plane seen in perspective: the homography that maps a w×h rectangle onto four
 * projected corners, written as a CSS `matrix3d`. A plane's perspective image is exactly a homography, so a screen
 * drawn this way sits on a 3D device's glass at every angle with no resampling seams.
 */

export type Point = [number, number];
/** Corners in output pixels: top-left, top-right, bottom-right, bottom-left. */
export type Quad = [Point, Point, Point, Point];
/** Row-major 3×3 homography, h[8] = 1. */
export type Homography = [number, number, number, number, number, number, number, number, number];

/** Solves a small dense system A·x = b by Gaussian elimination with partial pivoting. */
const solve = (a: number[][], b: number[]): number[] => {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]!]);
  for (let c = 0; c < n; c++) {
    let pivot = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[pivot]![c]!)) pivot = r;
    [m[c], m[pivot]] = [m[pivot]!, m[c]!];
    const p = m[c]![c]!;
    if (Math.abs(p) < 1e-12) throw new Error("degenerate quad");
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = m[r]![c]! / p;
      for (let k = c; k <= n; k++) m[r]![k]! -= f * m[c]![k]!;
    }
  }
  return m.map((row, i) => row[n]! / row[i]!);
};

/** The homography taking (0,0), (w,0), (w,h), (0,h) to the quad's corners. */
export const rectToQuad = (w: number, h: number, quad: Quad): Homography => {
  const src: Point[] = [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ];
  const a: number[][] = [];
  const b: number[] = [];
  src.forEach(([x, y], i) => {
    const [u, v] = quad[i]!;
    a.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    a.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  });
  const [h0, h1, h2, h3, h4, h5, h6, h7] = solve(a, b) as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  return [h0, h1, h2, h3, h4, h5, h6, h7, 1];
};

export const applyHomography = (h: Homography, [x, y]: Point): Point => {
  const w = h[6] * x + h[7] * y + h[8];
  return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
};

/** The CSS transform (with `transform-origin: 0 0`) that draws a w×h layer through the homography. */
export const homographyCss = (h: Homography) =>
  `matrix3d(${[h[0], h[3], 0, h[6], h[1], h[4], 0, h[7], 0, 0, 1, 0, h[2], h[5], 0, h[8]].map((v) => +v.toFixed(10)).join(",")})`;

/** Twice the signed area: positive when the quad keeps the rectangle's winding (its front faces the camera). */
export const quadFacing = (quad: Quad) => {
  let area = 0;
  for (let i = 0; i < 4; i++) {
    const [x1, y1] = quad[i]!;
    const [x2, y2] = quad[(i + 1) % 4]!;
    area += x1 * y2 - x2 * y1;
  }
  return area;
};

/** How many output pixels one layer pixel covers near a point, from the homography's local stretch. */
export const localScale = (h: Homography, p: Point) => {
  const a = applyHomography(h, p);
  const b = applyHomography(h, [p[0] + 1, p[1]]);
  const c = applyHomography(h, [p[0], p[1] + 1]);
  return Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(c[0] - a[0], c[1] - a[1]));
};
