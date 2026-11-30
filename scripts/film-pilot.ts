/**
 * Records a pilot the user approved as the film's direction in pipeline/pilot.json: their own words, the render they
 * watched, the code that made it, its frame strips and an optional report, each file hash-bound. Every maker from the
 * script on reads it (PILOT_INPUT in src/lib/film/chain.ts), untracked, so recording it reopens nothing.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { requireUserWords } from "../src/lib/cli/user-words";
import { CliErrorObject, parseArgs, runScript } from "../src/lib/cli";
import { PILOT } from "../src/lib/film/chain";
import { openExistingFilm } from "../src/lib/film/cli";
import { baseTokens, fill, writeJsonAtomic } from "../src/lib/film/state";
import { probeVideo } from "../src/lib/vision/media";
import { FilmPilotSchema } from "../src/types/film";

const invalid = (message: string) => new CliErrorObject({ code: "INVALID_INPUT", message });
const digest = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");

void runScript(async () => {
  const args = parseArgs([
    { name: "project", required: true, description: "Project ID of a bespoke film" },
    { name: "render", required: true, description: "The pilot render the user watched, relative to the checkout" },
    { name: "code", required: true, description: "The pilot's code: a directory or a file, relative to the checkout" },
    {
      name: "strips",
      description: "Directory of the pilot's frame strips (.jpg, .png; its subdirectories are left out)",
    },
    { name: "report", description: "The pilot's build report (Markdown), relative to the checkout" },
    { name: "answer", required: true, description: "The user's own words approving the pilot as the direction" },
  ] as const);
  requireUserWords(args.answer, "--answer");
  const project = openExistingFilm(args.project!);
  const root = project.rootDir;
  const inside = (raw: string, flag: string) => {
    const absolute = path.resolve(root, raw);
    const relative = path.relative(root, absolute);
    if (relative.startsWith("..") || path.isAbsolute(relative)) throw invalid(`--${flag} must be inside the checkout.`);
    if (!existsSync(absolute)) throw invalid(`--${flag} ${raw} does not exist.`);
    return { absolute, relative: relative.split(path.sep).join("/") };
  };
  const files = (directory: string, keep: (name: string) => boolean, deep = true): string[] =>
    readdirSync(directory, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name))
      .flatMap((entry) => {
        const full = path.join(directory, entry.name);
        if (entry.isDirectory()) return deep ? files(full, keep) : [];
        return keep(entry.name) ? [full] : [];
      });
  const entry = (absolute: string) => ({
    path: path.relative(root, absolute).split(path.sep).join("/"),
    sha256: digest(absolute),
  });

  const render = inside(args.render!, "render");
  const info = probeVideo(render.absolute);
  const code = inside(args.code!, "code");
  const codeFiles = statSync(code.absolute).isDirectory()
    ? files(code.absolute, (name) => /\.(tsx?|jsx?|json|css)$/.test(name))
    : [code.absolute];
  if (!codeFiles.length) throw invalid(`--code ${args.code} holds no source files.`);
  const strips = args.strips
    ? files(inside(args.strips, "strips").absolute, (name) => /\.(jpe?g|png)$/i.test(name), false).map(
        (file) => entry(file).path,
      )
    : [];
  const report = args.report ? entry(inside(args.report, "report").absolute) : undefined;

  const pilot = FilmPilotSchema.parse({
    schemaVersion: 1,
    userWords: args.answer!,
    recordedAt: new Date().toISOString(),
    render: {
      ...entry(render.absolute),
      durationSec: info.durationSec,
      width: info.width,
      height: info.height,
      fps: info.fps,
    },
    code: codeFiles.map(entry),
    strips,
    ...(report ? { report } : {}),
  });
  const output = fill(PILOT, baseTokens(project));
  if (!output) throw invalid("The project's pipeline directory could not be resolved.");
  writeJsonAtomic(output, pilot);
  return {
    outputs: [output],
    metadata: {
      render: pilot.render.path,
      durationSec: pilot.render.durationSec,
      codeFiles: pilot.code.length,
      strips: pilot.strips.length,
      readBy: "every maker from the script on (untracked: nothing reopens)",
    },
  };
});
