import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CliErrorObject, emitProgress, parseArgs, runScript, slugify } from "../src/lib/cli";
import {
  defaultFetch,
  findLogos,
  LOGO_SOURCES,
  licenceRecord,
  svgProblems,
  type LogoCandidate,
  type LogoSource,
} from "../src/lib/logos/find";

const SPECS = [
  { name: "name", required: true, description: "Brand or product to find, e.g. Telegram" },
  {
    name: "source",
    description: `Comma list of sources to search (default: ${LOGO_SOURCES.join(",")})`,
  },
  {
    name: "url",
    description:
      "The SVG from the brand's own press kit or brand page: saved with --licence as its terms (tried before every library)",
  },
  { name: "licence", description: "--url: the press kit's terms, as written there" },
  {
    name: "pick",
    type: "number",
    description: "Save candidate N (1-based, from a previous search's list) after checking it is a clean vector",
  },
  { name: "project", description: "Save into public/projects/<id>/logos/" },
  { name: "out", description: "Save as this .svg path instead (under public/)" },
] as const;

void runScript(async () => {
  const args = parseArgs(SPECS);
  const name = args.name!;
  let candidates: LogoCandidate[];
  let failures: { source: string; message: string }[] = [];
  if (args.url) {
    if (!args.licence)
      throw new CliErrorObject({
        code: "INVALID_INPUT",
        message: "--url needs --licence: the press kit's terms for the file, as written there",
      });
    candidates = [
      {
        source: "url" satisfies LogoSource,
        id: slugify(name),
        title: name,
        svg: args.url,
        licence: args.licence,
        page: args.url,
      },
    ];
  } else {
    const sources = (args.source ? args.source.split(",") : [...LOGO_SOURCES]).map((s) => s.trim());
    const unknown = sources.filter((s) => !LOGO_SOURCES.includes(s as never));
    if (unknown.length)
      throw new CliErrorObject({ code: "INVALID_INPUT", message: `Unknown --source ${unknown.join(", ")}` });
    emitProgress(`Searching ${sources.join(", ")} for ${name}`);
    ({ candidates, failures } = await findLogos(name, sources as typeof LOGO_SOURCES));
    if (!candidates.length && failures.length === sources.length)
      throw new CliErrorObject({
        code: "NETWORK",
        message: `No source answered: ${failures.map((f) => `${f.source}: ${f.message}`).join("; ")}`,
      });
  }
  const listed = candidates.map((c, i) => ({ n: i + 1, ...c }));
  const pick = args.pick ?? (args.url ? 1 : undefined);
  if (pick === undefined)
    return {
      outputs: [],
      metadata: {
        name,
        candidates: listed,
        failures,
        next: "Look at the candidates' svg links, prefer the brand's own (press kit) or a CC0/MIT/Apache set, then run again with --pick N --project <id>",
      },
    };
  const chosen = candidates[pick - 1];
  if (!chosen)
    throw new CliErrorObject({
      code: "INVALID_INPUT",
      message: `--pick ${pick}: only ${candidates.length} candidates`,
    });
  if (!args.project && !args.out)
    throw new CliErrorObject({ code: "INVALID_INPUT", message: "--pick needs --project or --out" });
  const response = await defaultFetch(chosen.svg);
  if (!response.ok) throw new CliErrorObject({ code: "NETWORK", message: `${chosen.svg}: HTTP ${response.status}` });
  const text = await response.text();
  const problems = svgProblems(text);
  if (problems.length)
    throw new CliErrorObject({
      code: "VALIDATION",
      message: `${chosen.svg} is not a clean vector logo: ${problems.join(", ")}. Pick another candidate.`,
    });
  const root = process.cwd();
  const file = args.out
    ? path.resolve(root, args.out)
    : path.join(root, "public", "projects", args.project!, "logos", `${slugify(name)}-${chosen.source}.svg`);
  if (!file.startsWith(path.join(root, "public") + path.sep) || !file.endsWith(".svg"))
    throw new CliErrorObject({ code: "INVALID_INPUT", message: "Save under public/ as an .svg" });
  if (args.project && !existsSync(path.join(root, "public", "projects", args.project)))
    throw new CliErrorObject({ code: "PROJECT_NOT_FOUND", message: `No project ${args.project}` });
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
  const relative = path.relative(path.join(root, "public"), file);
  const licence = `${file}.licence.json`;
  writeFileSync(licence, `${JSON.stringify(licenceRecord(chosen, relative, new Date()), null, 2)}\n`);
  return {
    outputs: [file, licence],
    metadata: {
      name,
      saved: relative,
      staticFile: `staticFile("${relative}")`,
      licence: chosen.licence,
      source: chosen.source,
    },
  };
});
