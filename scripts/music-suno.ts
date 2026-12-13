// Design a score for Suno on the film's timeline, write its three fields, and check the returned track.
// Local and free: it never calls Suno. Method: .agents/skills/suno-scoring/SKILL.md.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ZodError } from "zod";
import { CliErrorObject, parseArgs, runScript } from "../src/lib/cli";
import { readAudioMap } from "../src/lib/audio-map/analyse";
import {
  SunoEventSchema,
  checkConformance,
  chooseTempo,
  designMarkdown,
  designScore,
  type SunoDesign,
} from "../src/lib/audio-map/suno-score";

const SPECS = [
  { name: "action", required: true, choices: ["tempo", "design", "check"], description: "tempo, design or check" },
  { name: "brief", description: "design: the score brief JSON (style, exclude, events, sections)" },
  { name: "events", description: "tempo: a JSON array of {atSec, label, weight?}, or a brief with events" },
  { name: "min-bpm", type: "number", default: 80, description: "tempo: lowest tempo to try" },
  { name: "max-bpm", type: "number", default: 150, description: "tempo: highest tempo to try" },
  { name: "meter", type: "number", default: 4, description: "tempo: beats per bar" },
  { name: "top", type: "number", default: 5, description: "tempo: how many tempos to return" },
  { name: "design", description: "check: the design JSON written by --action design" },
  { name: "map", description: "check: audio:map JSON of the track Suno returned" },
  { name: "tolerance", type: "number", default: 0.1, description: "check: seconds an event may be off its bar" },
  { name: "output-dir", description: "design: folder for suno-design.json and suno-prompt.md" },
  { name: "output", description: "check: also write the report to this JSON file" },
] as const;

function readJson(file: string, what: string): unknown {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new CliErrorObject({
      code: "INVALID_INPUT",
      message: `Cannot read ${what} ${file}: ${(error as Error).message}`,
    });
  }
}

function invalid(error: unknown, what: string): never {
  if (error instanceof ZodError)
    throw new CliErrorObject({
      code: "VALIDATION",
      message: `${what}: ${error.issues.map((issue) => `${issue.path.join(".") || "(root)"} ${issue.message}`).join("; ")}`,
    });
  throw new CliErrorObject({ code: "INVALID_INPUT", message: `${what}: ${(error as Error).message}` });
}

void runScript(async () => {
  const args = parseArgs(SPECS);
  if (args.action === "tempo") {
    if (!args.events) throw new CliErrorObject({ code: "INVALID_INPUT", message: "tempo needs --events." });
    const raw = readJson(args.events, "events");
    const list = Array.isArray(raw) ? raw : (raw as { events?: unknown }).events;
    let events;
    try {
      events = SunoEventSchema.array().min(1).parse(list);
      return {
        metadata: {
          candidates: chooseTempo(events, {
            meter: args.meter,
            range: [args["min-bpm"]!, args["max-bpm"]!],
            top: args.top,
          }),
        },
      };
    } catch (error) {
      invalid(error, "events");
    }
  }

  if (args.action === "design") {
    if (!args.brief || !args["output-dir"])
      throw new CliErrorObject({ code: "INVALID_INPUT", message: "design needs --brief and --output-dir." });
    let design: SunoDesign;
    try {
      design = designScore(readJson(args.brief, "brief") as never);
    } catch (error) {
      invalid(error, "brief");
    }
    const dir = args["output-dir"];
    mkdirSync(dir, { recursive: true });
    const json = path.join(dir, "suno-design.json");
    const md = path.join(dir, "suno-prompt.md");
    writeFileSync(json, `${JSON.stringify(design, null, 2)}\n`);
    writeFileSync(md, designMarkdown(design));
    return {
      outputs: [json, md],
      metadata: {
        bpm: design.bpm,
        barSec: design.barSec,
        totalBars: design.totalBars,
        lengths: design.lengths,
        warnings: design.warnings,
        next: "Paste the three fields into Suno (or pass them to the user's connected Suno MCP after their yes), then audio:map the take and run --action check.",
      },
    };
  }

  if (!args.design || !args.map)
    throw new CliErrorObject({ code: "INVALID_INPUT", message: "check needs --design and --map." });
  const design = readJson(args.design, "design") as SunoDesign;
  if (design?.schemaVersion !== 1 || !Array.isArray(design.events))
    throw new CliErrorObject({ code: "VALIDATION", message: `${args.design} is not a design written by music:suno.` });
  const report = checkConformance(design, readAudioMap(args.map), { toleranceSec: args.tolerance });
  const outputs: string[] = [];
  if (args.output) {
    mkdirSync(path.dirname(args.output), { recursive: true });
    writeFileSync(args.output, `${JSON.stringify(report, null, 2)}\n`);
    outputs.push(args.output);
  }
  return { outputs, metadata: { ...report } };
});
