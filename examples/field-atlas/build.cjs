const { createRequire } = require("node:module");
const { existsSync, mkdirSync, readFileSync, writeFileSync } = require("node:fs");
const path = require("node:path");
const { buildSync } = createRequire(require.resolve("vite/package.json"))("esbuild");
const lab = path.resolve(__dirname, "../../out/data-viz-lab");
const output = path.join(lab, "field-atlas");
if (!existsSync(path.join(lab, "data.js"))) {
  throw new Error("Generate the repository snapshot with examples/field-atlas/snapshot.ts before building.");
}
mkdirSync(output, { recursive: true });
if (process.argv.includes("--trials")) require("./lab-build.cjs").buildTrials();
const references = existsSync(path.join(output, "REFERENCES.md")) ? '<a href="REFERENCES.md">Reference notes</a>' : "";
const index = readFileSync(path.join(__dirname, "index.html"), "utf8")
  .replace("{{gallery}}", existsSync(path.join(lab, "index.html")) ? "../index.html" : "#scene-title")
  .replace("<!-- reference notes -->", references);
writeFileSync(path.join(output, "index.html"), index);
for (const file of ["atlas.css", "README.md", "CRITIQUE.md", "TOOLKIT.md", "PIPELINES.md"]) {
  let contents = readFileSync(path.join(__dirname, file), "utf8");
  if (file.endsWith(".md")) contents = contents.replaceAll("](../../docs/", "](../../../docs/");
  writeFileSync(path.join(output, file), contents);
}
buildSync({
  entryPoints: [path.join(__dirname, "src/main.ts")],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "es2022",
  outfile: path.join(output, "atlas.js"),
});

const showcase = readFileSync(path.join(__dirname, "showcase.html"), "utf8").replace(
  /<!-- preview:([a-z-]+) -->/g,
  (_, id) =>
    existsSync(path.join(output, "previews", id + ".jpg"))
      ? `<img loading="lazy" src="previews/${id}.jpg" alt="">`
      : "",
);
writeFileSync(path.join(output, "showcase.html"), showcase);

const studies = [
  { id: "production-orbits", title: "Production orbits" },
  { id: "build-ledger", title: "Build ledger" },
];
const template = readFileSync(path.join(__dirname, "study.html"), "utf8");
studies.forEach((study, i) => {
  const other = studies[1 - i];
  writeFileSync(
    path.join(output, study.id + ".html"),
    template
      .replaceAll("{{title}}", study.title)
      .replace("{{id}}", study.id)
      .replace("{{otherFile}}", other.id + ".html")
      .replace("{{otherTitle}}", other.title),
  );
});
writeFileSync(path.join(output, "studies.css"), readFileSync(path.join(__dirname, "studies.css")));
buildSync({
  entryPoints: [path.join(__dirname, "src/studies.ts")],
  bundle: true,
  format: "iife",
  target: "es2022",
  outfile: path.join(output, "studies.js"),
});

const snapshotScript = readFileSync(path.join(lab, "data.js"), "utf8");
const snapshot = JSON.parse(snapshotScript.slice("window.REPO_DATA = ".length).trim().replace(/;$/, ""));
const route = snapshot.routes.find(({ id }) => id === "motion-graphics");
const capture = buildSync({
  entryPoints: [path.join(__dirname, "src/vortex-capture.ts")],
  bundle: true,
  format: "iife",
  target: "es2022",
  write: false,
  define: { CAPTURE_ROUTE: JSON.stringify(route) },
});
const plate = path.join(output, "routing-vortex-capture.html");
writeFileSync(
  plate,
  `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;background:#03100d}canvas{display:block}</style></head><body><canvas aria-label="Simulated routing vortex"></canvas><script>${capture.outputFiles[0].text}</script></body></html>\n`,
);
writeFileSync(
  path.join(output, "routing-vortex-request.json"),
  JSON.stringify(
    {
      protocol: "avc-frame",
      htmlFile: plate,
      assetRoot: output,
      assets: [],
      width: 1920,
      height: 1080,
      fps: 30,
      frames: [180, 0, 240],
      timeoutMs: 90000,
    },
    null,
    2,
  ) + "\n",
);

writeFileSync(
  path.join(output, "routing-vortex-clip.json"),
  JSON.stringify(
    {
      protocol: "avc-frame",
      htmlFile: plate,
      assetRoot: output,
      assets: [],
      width: 1280,
      height: 720,
      fps: 30,
      frames: Array.from({ length: 60 }, (_, frame) => frame),
      encode: "mp4",
      timeoutMs: 120000,
    },
    null,
    2,
  ) + "\n",
);

writeFileSync(path.join(lab, "event-replay.html"), readFileSync(path.join(__dirname, "replay.html")));
buildSync({
  entryPoints: [path.join(__dirname, "src/replay.ts")],
  bundle: true,
  format: "iife",
  target: "es2022",
  outfile: path.join(lab, "replay.js"),
});
