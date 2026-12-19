import { readFileSync } from "node:fs";
import { CliErrorObject, emitProgress, parseArgs, runScript } from "../src/lib/cli";

runScript(async () => {
  const args = parseArgs([
    { name: "url", required: true, description: "Page URL, or a local HTML path" },
    {
      name: "script",
      description:
        "Steps JSON: { steps: [{ at | time, action, selector | target, point? }], track?: { name: target }, mocks?: [{ url, status, json }], data? }; actions include state (window.__tour bridge); a target is { tour } | { testId } | { role, name } | { css }",
    },
    { name: "fps", type: "number", default: 30, description: "Frames per second" },
    { name: "duration", type: "number", required: true, description: "Seconds to capture" },
    { name: "output", description: "Empty output directory (not with --verify)" },
    { name: "width", type: "number", default: 1440, description: "Viewport width in CSS pixels" },
    { name: "height", type: "number", default: 900, description: "Viewport height in CSS pixels" },
    { name: "scale", type: "number", default: 2, description: "Device scale factor" },
    { name: "format", default: "both", choices: ["png", "mp4", "both"], description: "PNG sequence, mp4, or both" },
    {
      name: "settle",
      type: "number",
      default: 1000,
      description: "Virtual milliseconds the page may load before frame 0",
    },
    { name: "seed", type: "number", default: 1, description: "Seed for the page's Math.random" },
    {
      name: "show-caret",
      type: "boolean",
      default: false,
      description: "Keep the text caret (it blinks on the wall clock, so frames stop being repeatable)",
    },
    {
      name: "verify",
      type: "boolean",
      default: false,
      description: "Run the steps without recording and report every missing or ambiguous target (metadata.issues)",
    },
    {
      name: "mobile",
      type: "boolean",
      default: false,
      description: "Phone emulation: mobile viewport, touch and a mobile user agent",
    },
    {
      name: "master",
      choices: ["prores4444"],
      description: "Also keep capture.master.mov from the same frames: ProRes 4444 for later editing (large)",
    },
    {
      name: "master-dir",
      description: "Folder for the master, outside public/ (default: out/capture-masters/<output folder name>/)",
    },
    { name: "chrome", description: "Headless Chromium executable (default: Remotion's chrome-headless-shell)" },
  ] as const);
  for (const [name, value] of [
    ["fps", args.fps],
    ["duration", args.duration],
    ["width", args.width],
    ["height", args.height],
    ["scale", args.scale],
  ] as const) {
    if (!(value > 0)) throw new CliErrorObject({ code: "INVALID_INPUT", message: `--${name} must be positive` });
  }
  if (!args.verify && !args.output)
    throw new CliErrorObject({ code: "INVALID_INPUT", message: "--output is required unless --verify" });
  const { captureApp, captureScriptSchema, defaultMasterDir } = await import("../src/lib/capture-app");
  let script: ReturnType<typeof captureScriptSchema.parse> = { steps: [] };
  if (args.script) {
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(args.script, "utf8"));
    } catch (error) {
      throw new CliErrorObject({
        code: "INVALID_INPUT",
        message: `Cannot read --script: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
    const parsed = captureScriptSchema.safeParse(raw);
    if (!parsed.success)
      throw new CliErrorObject({
        code: "VALIDATION",
        message: `Invalid steps: ${parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ")}`,
      });
    script = parsed.data;
  }
  try {
    const manifest = await captureApp(
      {
        url: args.url!,
        steps: script.steps,
        track: script.track,
        mocks: script.mocks,
        data: script.data,
        mobile: args.mobile,
        mode: args.verify ? "verify" : "capture",
        fps: args.fps,
        durationSec: args.duration,
        output: args.output ?? "",
        width: args.width,
        height: args.height,
        scale: args.scale,
        format: args.format as "png" | "mp4" | "both",
        chrome: args.chrome,
        settleMs: args.settle,
        seed: args.seed,
        showCaret: args["show-caret"],
        ...(args.master
          ? {
              master: {
                kind: args.master as "prores4444",
                dir: args["master-dir"] ?? defaultMasterDir(process.cwd(), args.output ?? ""),
              },
            }
          : {}),
      },
      (line) => emitProgress(line),
    );
    const { frameHashes, ...metadata } = manifest;
    return {
      outputs: manifest.outputs,
      metadata: { ...metadata, firstFrameHash: frameHashes[0], lastFrameHash: frameHashes.at(-1) },
    };
  } catch (error) {
    if (error instanceof CliErrorObject) throw error;
    const message = error instanceof Error ? error.message : String(error);
    throw new CliErrorObject({ code: message.startsWith("timeout") ? "TIMEOUT" : "INTERNAL", message });
  }
});
