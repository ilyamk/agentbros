import assert from "node:assert/strict";
import test from "node:test";
import {
  findLogos,
  licenceRecord,
  simpleIconsSlug,
  svgProblems,
  textOutsideTags,
  type Fetcher,
} from "../src/lib/logos/find";

const answers: Record<string, unknown> = {
  "https://cdn.jsdelivr.net/npm/simple-icons@latest/data/simple-icons.json": [
    { title: "Telegram", hex: "26A5E4", source: "https://telegram.org" },
    { title: "Notion", hex: "000000", source: "https://notion.so", license: { type: "CC0-1.0" } },
  ],
  "https://api.svgl.app?search=Telegram": [
    {
      id: 104,
      title: "Telegram",
      route: "https://svgl.app/library/telegram.svg",
      wordmark: { light: "https://svgl.app/l.svg", dark: "https://svgl.app/d.svg" },
      url: "https://web.telegram.org/",
    },
  ],
};
const fetcher: Fetcher = async (url) => {
  if (url.startsWith("https://api.iconify.design/search")) {
    const logos = url.includes("prefixes=");
    return {
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify(
          logos
            ? {
                icons: ["fa6-brands:telegram", "logos:telegram"],
                collections: {
                  logos: { name: "SVG Logos", license: { title: "CC0 1.0", spdx: "CC0-1.0" } },
                  "fa6-brands": { name: "Font Awesome 6 Brands", license: { title: "CC BY 4.0", spdx: "CC-BY-4.0" } },
                },
              }
            : { icons: [], collections: {} },
        ),
    };
  }
  if (new URL(url).hostname === "commons.wikimedia.org") return { ok: false, status: 503, text: async () => "busy" };
  const body = answers[url];
  return body
    ? { ok: true, status: 200, text: async () => JSON.stringify(body) }
    : { ok: false, status: 404, text: async () => "" };
};

test("logo search lists vector candidates with their licences, brand sets first, and reports sources that failed", async () => {
  const { candidates, failures } = await findLogos("Telegram", undefined, fetcher);
  const simple = candidates.find((c) => c.source === "simpleicons")!;
  assert.equal(simple.svg, "https://cdn.jsdelivr.net/npm/simple-icons@latest/icons/telegram.svg");
  assert.equal(simple.licence, "CC0-1.0");
  assert.equal(simple.hex, "#26A5E4");
  assert.deepEqual(
    candidates.filter((c) => c.source === "svgl").map((c) => c.variant),
    ["mark", "wordmark-light", "wordmark-dark"],
  );
  const iconify = candidates.filter((c) => c.source === "iconify");
  assert.equal(iconify[0]!.id, "logos:telegram", "brand-logo sets rank before brand glyph sets");
  assert.equal(iconify[1]!.licence, "CC-BY-4.0");
  assert.deepEqual(
    failures.map((f) => f.source),
    ["wikimedia"],
  );
  assert.ok(candidates.every((c) => c.svg.endsWith(".svg")));
});

test("only a clean vector is saved: no raster inside, no script, no outside references", () => {
  assert.deepEqual(svgProblems('<svg viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>'), []);
  assert.ok(svgProblems('<svg><image href="data:image/png;base64,AAA"/></svg>').includes("embeds a raster image"));
  assert.ok(svgProblems("<svg><script>alert(1)</script></svg>").includes("has a script"));
  assert.ok(svgProblems('<svg onload="x()"></svg>').includes("has an event handler"));
  assert.ok(svgProblems('<svg><use href="https://x.test/a.svg#b"/></svg>').includes("references an external file"));
  assert.ok(svgProblems("<html></html>").includes("not an SVG"));
  assert.equal(simpleIconsSlug("Node.js"), "nodedotjs");
  const record = licenceRecord(
    { source: "simpleicons", id: "telegram", title: "Telegram", svg: "s", licence: "CC0-1.0", page: "p" },
    "projects/x/logos/telegram-simpleicons.svg",
    new Date("2026-12-15T00:00:00Z"),
  );
  assert.equal(record.licence, "CC0-1.0");
  assert.match(record.trademark, /trademark/);
});

test("an author's name loses every tag, nested or unclosed", () => {
  assert.equal(textOutsideTags('<a href="x">Jane <b>Doe</b></a>'), "Jane Doe");
  assert.doesNotMatch(textOutsideTags("<scr<script>ipt>x</script>"), /[<>]/);
  assert.equal(textOutsideTags("Jane <script"), "Jane");
});
