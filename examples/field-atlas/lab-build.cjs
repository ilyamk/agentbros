const { execFileSync } = require("node:child_process");
const { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { createRequire } = require("node:module");
const { buildSync } = createRequire(require.resolve("vite/package.json"))("esbuild");
const source = path.join(__dirname, "lab");
const output = path.resolve(__dirname, "../../out/data-viz-lab");

function buildTrials() {
  const dependencies = path.join(output, "dependencies");
  const nodeModules = path.join(dependencies, "node_modules");
  const lock = readFileSync(path.join(source, "package-lock.json"));
  const stamp = path.join(dependencies, ".lock-sha256");
  const hash = createHash("sha256").update(lock).digest("hex");
  if (!existsSync(stamp) || readFileSync(stamp, "utf8") !== hash || !existsSync(nodeModules)) {
    mkdirSync(dependencies, { recursive: true });
    for (const file of ["package.json", "package-lock.json"])
      copyFileSync(path.join(source, file), path.join(dependencies, file));
    execFileSync("npm", ["ci", "--ignore-scripts", "--no-audit", "--no-fund", "--prefix", dependencies], {
      stdio: "inherit",
    });
    writeFileSync(stamp, hash);
  }

  const variants = path.join(output, "variants");
  cpSync(path.join(source, "variants"), variants, { recursive: true });
  for (const file of ["index.html", "gallery.js", "studies.cjs", "verify-lab.cjs", "REPORT.md"]) {
    copyFileSync(path.join(source, file), path.join(output, file));
  }
  const modules = {
    algorithmic: [["p5", "lib/p5.min.js", "p5.min.js"]],
    antv: [
      ["@antv/g6", "dist/g6.min.js", "g6-5.1.1.min.js"],
      ["@antv/g2", "dist/g2.min.js", "g2-5.4.8.min.js"],
      ["@antv/infographic", "dist/infographic.min.js", "infographic-0.2.20.min.js"],
    ],
    d3: [["d3", "dist/d3.min.js", "d3.min.js"]],
    echarts: [["echarts", "dist/echarts.min.js", "echarts-6.0.0.min.js"]],
    gsap: [["gsap", "dist/gsap.min.js", "gsap-3.15.1.min.js"]],
    pixi: [["pixi.js", "dist/pixi.min.js", "pixi-8.23.0.min.js"]],
  };
  for (const [id, packages] of Object.entries(modules)) {
    const vendor = path.join(variants, id, "vendor");
    mkdirSync(vendor, { recursive: true });
    for (const [pkg, file, name] of packages) {
      const installed = path.join(nodeModules, pkg);
      copyFileSync(path.join(installed, file), path.join(vendor, name));
      for (const notice of readdirSync(installed).filter((file) => /^(?:licen[sc]e|notice)(?:\.|$)/i.test(file))) {
        copyFileSync(path.join(installed, notice), path.join(vendor, pkg.split("/").at(-1) + "-" + notice));
      }
    }
  }
  for (const [id, entry] of [
    ["nivo", "app.tsx"],
    ["react_bits", "index.jsx"],
  ]) {
    const folder = path.join(variants, id);
    buildSync({
      entryPoints: [path.join(folder, entry)],
      outfile: path.join(folder, "app.js"),
      nodePaths: [nodeModules],
      alias: { react: path.join(nodeModules, "react"), "react-dom": path.join(nodeModules, "react-dom") },
      bundle: true,
      format: "iife",
      minify: true,
      jsx: "automatic",
      define: { "process.env.NODE_ENV": '"production"' },
      legalComments: "linked",
    });
  }
  const vizzu = path.join(nodeModules, "vizzu");
  const wasm = readFileSync(path.join(vizzu, "dist", "cvizzu.wasm")).toString("base64");
  const vendor = path.join(variants, "vizzu", "vendor");
  mkdirSync(vendor, { recursive: true });
  buildSync({
    stdin: {
      contents: `import Vizzu from "./dist/vizzu.min.js";
      const bytes = Uint8Array.from(atob("${wasm}"), c => c.charCodeAt(0));
      Vizzu.options({wasmUrl: URL.createObjectURL(new Blob([bytes], {type:"application/wasm"}))});
      window.Vizzu=Vizzu;`,
      resolveDir: vizzu,
    },
    bundle: true,
    format: "iife",
    outfile: path.join(vendor, "vizzu-offline.js"),
    legalComments: "linked",
  });
  copyFileSync(path.join(vizzu, "LICENSE"), path.join(vendor, "VIZZU-LICENSE"));
  const definitions = require("./lab/studies.cjs");
  const entries = Object.entries(definitions).map(([id, categories]) => {
    const base = `variants/${id}`;
    const meta = JSON.parse(readFileSync(path.join(output, base, "meta.json"), "utf8"));
    const preview = `previews/${id}.jpg`;
    const sourceFile =
      meta.source ?? ["scene.js", "sketch.js", "app.js"].find((file) => existsSync(path.join(output, base, file)));
    return {
      ...meta,
      categories,
      preview: existsSync(path.join(output, preview)) ? preview : null,
      url: base + "/index.html",
      source: base + "/" + sourceFile,
      metadata: base + "/meta.json",
      libraries: meta.libraries.map((lib) =>
        typeof lib === "string" ? lib : [lib.name, lib.version].filter(Boolean).join(" "),
      ),
      tradeoffs: Array.isArray(meta.tradeoffs) ? meta.tradeoffs[0] : meta.tradeoffs,
    };
  });
  writeFileSync(path.join(output, "catalogue.js"), `window.LAB_CATALOGUE = ${JSON.stringify(entries)};\n`);
}
module.exports = { buildTrials };
