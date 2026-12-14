import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { still } from "./direction";

/** Film contacts for the array and grid shots. Embed the source so each SVG can load inside an image. */
export function contacts(dir: string) {
  const palette = ["#D9FF62", "#EF6339", "#91D7FF", "#F8EDDB", "#EAA0FB", "#77E6C7"];
  for (const [i, f] of [3, 29, 49, 72, 105, 130].entries()) {
    const colour = palette[i];
    const photo = readFileSync(path.join(dir, still("jet", f))).toString("base64");
    const ticks = Array.from(
      { length: 32 },
      (_, n) => `<path d="M${18 + n * 12} 713v${n % 4 ? 14 : 34}" stroke="#131620" stroke-width="3"/>`,
    ).join("");
    const card = `<svg xmlns="http://www.w3.org/2000/svg" width="405" height="800" viewBox="0 0 405 800">
 <rect width="405" height="800" fill="${colour}"/>
 <g fill="#121625" font-family="Helvetica,Arial,sans-serif" font-weight="bold">
 <text x="22" y="94" font-size="29">YYZ</text><text x="383" y="94" font-size="24" text-anchor="end">FLIGHT NOTES</text>
 <path d="M22 113H383" stroke="#121625" stroke-width="4"/>
 <text x="192" y="405" text-anchor="middle" font-size="275" letter-spacing="-17">0${i + 1}</text>
 <image href="data:image/jpeg;base64,${photo}" x="0" y="439" width="405" height="250" preserveAspectRatio="xMidYMid slice" style="mix-blend-mode:luminosity"/>
 ${ticks}</g></svg>`;
    writeFileSync(path.join(dir, `frame-${i}.svg`), card);
  }
}
