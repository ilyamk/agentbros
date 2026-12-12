import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { cutWindow, type Shot } from "./programme";

const root = path.resolve("out/qa/reels");
const shots = JSON.parse(readFileSync(path.join(root, "shots.json"), "utf8")) as Shot[];
const number = (shot: Shot) => String(shots.indexOf(shot) + 1).padStart(2, "0");
const sections = [
  ["grid", "The interview cut", ""],
  ["accents", "Type & accents", "accents"],
  ["captions", "Spoken captions", "caption"],
  ["camera", "Camera moves", "camera"],
  ["cuts", "Cut transitions", "cut"],
  ["depth", "Behind the speaker", "behind-words behind-arrays"],
  ["picture", "Framing & light", "reframe light"],
  ["cards", "Interface & data", "ui data"],
] as const;

function strip(shot: Shot) {
  const f = shot.poster;
  if (shot.family === "camera") return shot.id === "cam-slow-push" ? [4, 66, 131] : [4, f, 124];
  if (shot.family === "cut") {
    const { from, frames } = cutWindow(shot.id);
    return [from - 1, f, from + frames];
  }
  return [f];
}

async function sheets() {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
    await page.goto(pathToFileURL(path.join(root, "Reels/index.html")).href);
    for (const [key, title, types] of sections) {
      const hero = key === "grid",
        triptych = key === "cuts" || key === "camera";
      const rows = hero
        ? [
            "acc-focus-lock",
            "re-split-headline",
            "behind-red-collage",
            "caption-word-box",
            "re-place-in-grid",
            "acc-tear-ticket",
            "behind-headline-wall",
            "acc-marker-pass",
          ].map((id) => shots.find((s) => s.id === id)!)
        : shots.filter((s) => types.split(" ").includes(s.family));
      const cols = triptych ? 2 : rows.length === 16 || rows.length === 12 || hero ? 4 : 5;
      const images = rows
        .map((s) => {
          const panels = (hero ? [s.poster] : strip(s))
            .map(
              (f) =>
                `<div><img src="../frames/${s.id}/${String(f).padStart(3, "0")}.jpg">${triptych ? `<small>F${String(f).padStart(3, "0")}</small>` : ""}</div>`,
            )
            .join("");
          return `<article><figure>${panels}</figure><b>${number(s)}</b>${s.id.replace(/^(acc|behind|caption|cam|fx|data|ui|re)-/, "").replaceAll("-", " ")}</article>`;
        })
        .join("");
      await page.setContent(`<!doctype html><style>
 *{box-sizing:border-box}body{background:#121416;color:#f7f4eb;font:26px Helvetica,Arial,sans-serif;margin:0;padding:44px}
 header,footer{display:flex;align-items:center;justify-content:space-between}
 header{padding:0 0 34px;border-bottom:2px solid #444}
 span,b,small,footer{font:19px Menlo,monospace;letter-spacing:.04em}
 span,b{color:#d9ff62}b{margin-right:14px}
 h1{margin:0;font-size:66px;letter-spacing:-.065em}
 main{display:grid;grid-template-columns:repeat(${cols},1fr);gap:32px 16px;margin:34px 0}
 figure{display:flex;gap:3px;margin:0 0 12px}figure div{flex:1;min-width:0;position:relative}
 img{display:block;width:100%;aspect-ratio:9/16;border-radius:7px}
 article{font-weight:600;letter-spacing:-.045em;text-transform:capitalize}
 small{position:absolute;bottom:10px;left:10px;padding:4px 8px;background:#0e1013c7;border-radius:4px;font-size:16px}
 footer{border-top:2px solid #444;padding-top:28px;color:#aaa}
 </style><header><h1>${title}</h1><span>AGENT BROS. &nbsp; / &nbsp; ${hero ? shots.length + " EDITS" : number(rows[0]!) + " – " + number(rows.at(-1)!)}</span></header>
 <main>${images}</main><footer>DAVOS 2026 &nbsp; • &nbsp; 04.40 s &nbsp; / &nbsp; 30 FPS <div>WEF + LEOTOR &nbsp; / &nbsp; CC BY 4.0</div></footer>`);
      await page.evaluate(async () => {
        await Promise.all([...document.images].map((i) => i.decode()));
      });
      await page.screenshot({ path: `docs/readme/shorts-editing-${key}.jpg`, fullPage: true, quality: 90 });
    }
  } finally {
    await browser.close();
  }
}
void sheets();
