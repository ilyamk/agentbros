import { chromium } from "@playwright/test";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { loadLibrary } from "../../src/lib/library/load";
import { previewFrames } from "../../src/lib/library/preview-frames";
import { previewImage, categorySheet } from "../../src/lib/library/paths";
import { previewDuration, type LibraryItem } from "../../src/motion/library/types";

const root = path.resolve("out/qa");
const posters = path.join(root, "gallery/posters");
const escape = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
async function run() {
  const { items } = await loadLibrary();
  const args = process.argv.slice(2);
  const browser = await chromium.launch({ channel: "chrome" });
  const file = path.join(root, "proof.html");
  mkdirSync(posters, { recursive: true });
  writeFileSync(file, "<!doctype html><meta charset=utf-8>");
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 600 } });
    await page.goto(pathToFileURL(file).href);
    const paint = async (body: string, target: string, width: number, quality: number) => {
      await page.setViewportSize({ width, height: 450 });
      await page.setContent(
        `<!doctype html><meta charset=utf-8><style>*{box-sizing:border-box}body{margin:0;color:#f5f2e9;background:#111415;font:18px Helvetica,Arial,sans-serif}main{padding:21px}header,footer{display:flex;align-items:center;justify-content:space-between;gap:6px}header{margin-bottom:17px}b{font-size:24px;letter-spacing:-.45px}small{font:14px Menlo,monospace;color:#f9b781}figure{min-width:0;margin:0}img{display:block;width:100%;object-fit:cover}p{font:14px Menlo,monospace;color:#cdc9c0;margin:10px 0 1px}section{display:grid;gap:8px;grid-template-columns:repeat(3,1fr)}.atlas{gap:20px 12px;grid-template-columns:repeat(6,1fr)}.atlas img{aspect-ratio:9/14;object-fit:contain;background:#090909}.atlas p{font:500 16px/1.18 Helvetica,Arial,sans-serif;overflow-wrap:anywhere}.atlas small{display:block;margin-bottom:5px;font-size:12px}footer{border-top:1px solid #404445;margin-top:18px;padding-top:11px;font:13px Menlo,monospace;color:#c6c5b9}</style><main>${body}</main>`,
      );
      await page.evaluate(async () => Promise.all(Array.from(document.images, (img) => img.decode().then(() => true))));
      await page.locator("main").screenshot({ path: target, quality, type: "jpeg" });
    };
    for (const item of items) {
      if (args.length && !args.includes(item.id) && !args.includes(item.category)) continue;
      const count = previewDuration(item);
      const frames = previewFrames(item).map((n) => Math.min(Math.floor((count - 1) / 2), Math.round(n / 2)) * 2);
      const images = frames.map((n) => "frames/" + item.id + "/" + String(n).padStart(4, "0") + ".jpg");
      if (!images.every((src) => existsSync(path.join(root, src)))) throw Error("Missing review frames for " + item.id);
      copyFileSync(path.join(root, images[1]!), path.join(posters, item.id + ".jpg"));
      const vertical = item.formats.includes("vertical");
      const body = images
        .map(
          (src, i) =>
            `<figure><img src="${src}"><p>${["IN", "ACTION", "OUT"][i]} · F${String(frames[i]).padStart(3, "0")}</p></figure>`,
        )
        .join("");
      await paint(
        `<header><b>${escape(item.title)}</b><small>${item.id}</small></header><section>${body}</section>`,
        previewImage(item.id),
        vertical ? 996 : 1200,
        86,
      );
    }
    const overview = async (list: LibraryItem[], title: string, out: string) => {
      const figures = list
        .map(
          (v, i) =>
            `<figure><img src="gallery/posters/${v.id}.jpg"><p><small>${String(i + 1).padStart(2, "0")}</small>${escape(v.title)}</p></figure>`,
        )
        .join("");
      await paint(
        `<header><b>${escape(title)}</b><small>AGENT BROS. &nbsp; / &nbsp; ${list.length} STUDIES</small></header><section class="atlas">${figures}</section><footer>Motion library &nbsp; / &nbsp; Stock review <span>Footage · cottonbro studio on Pexels</span></footer>`,
        out,
        1400,
        87,
      );
    };
    for (const category of new Set(items.map((v) => v.category))) {
      const group = items.filter((v) => v.category === category);
      if (args.length && !group.some((i) => args.includes(i.id) || args.includes(i.category))) continue;
      if (group.every((v) => existsSync(path.join(posters, v.id + ".jpg"))))
        await overview(group, category[0]!.toUpperCase() + category.slice(1), categorySheet(category));
    }
    const newShots = items.filter((v) => v.id.startsWith("live-") || v.id === "caption-speech-ribbon");
    if (newShots.every((v) => existsSync(path.join(posters, v.id + ".jpg"))))
      await overview(newShots, "Live motion", "docs/readme/live-motion.jpg");
  } finally {
    await browser.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
