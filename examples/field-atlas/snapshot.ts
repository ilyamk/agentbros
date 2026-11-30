import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { COMMAND_REGISTRY, SECTIONS, mcpToolName } from "../../src/lib/cli/commands";
import { FILM_CHAIN } from "../../src/lib/film/chain";
import { FILM_TYPES, resolveRoute } from "../../src/lib/film/routes";
import { SCRIPT_VARIANTS, TEAM_STANCES } from "../../src/types/studio";

const root = process.cwd();
const lab = join(root, "out/data-viz-lab");
const read = (file: string) => readFileSync(join(root, file), "utf8");

function frontmatter(file: string) {
  const source = read(file);
  const front = source.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1];
  if (!front) return null;
  const field = (name: string) => front.match(new RegExp(`^${name}:\\s*(.+)$`, "m"))?.[1]?.trim();
  return {
    id: field("name") ?? file.split("/").at(-1)!.replace(/\.md$/, ""),
    description: field("description") ?? "",
    model: field("model") ?? "unspecified",
    tools: (field("tools") ?? "")
      .split(",")
      .map((tool) => tool.trim())
      .filter(Boolean),
    source: file,
  };
}

function counts<T extends string>(values: Iterable<T>) {
  const groups = new Map<T, number>();
  for (const id of values) groups.set(id, (groups.get(id) ?? 0) + 1);
  return [...groups]
    .map(([id, count]) => ({ id, count }))
    .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));
}

const agents = readdirSync(join(root, ".agents/agents"))
  .filter((file) => file.endsWith(".md") && file !== "README.md")
  .sort()
  .map((file) => frontmatter(`.agents/agents/${file}`))
  .filter((agent) => agent !== null);

const commands = COMMAND_REGISTRY.flatMap((entry) =>
  entry.alias
    ? [
        {
          id: entry.alias,
          group: entry.section,
          groupLabel: SECTIONS[entry.section],
          spend: entry.paid,
          description: entry.purpose,
          mcp: mcpToolName(entry),
        },
      ]
    : [],
);
const commandGroups = counts(commands.map((command) => command.group)).map((group) => ({
  ...group,
  label: SECTIONS[group.id],
}));

const blocks = (
  JSON.parse(read("docs/library/catalogue.json")).items as {
    id: string;
    title: string;
    category: string;
    tags: string[];
    durationInFrames: number;
  }[]
).map(({ id, title, category, tags, durationInFrames }) => ({ id, name: title, category, tags, durationInFrames }));
const blockGroups = counts(blocks.map((block) => block.category));

const playbooks = readdirSync(join(root, "playbooks"), { withFileTypes: true })
  .filter((directory) => directory.isDirectory())
  .flatMap(({ name }) => {
    const file = `playbooks/${name}/playbook.json`;
    try {
      const { id, title, status, summary } = JSON.parse(read(file)) as {
        id: string;
        title: string;
        status: string;
        summary: string;
      };
      return [{ id, title, status, summary, source: file }];
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
  })
  .sort((a, b) => a.id.localeCompare(b.id));

const definitions = new Map(FILM_CHAIN.map((step) => [step.id, step]));
const routes = FILM_TYPES.map((type) => {
  const resolved = resolveRoute(type);
  return {
    id: type,
    label: resolved.title,
    stages: resolved.steps.map((step) => {
      const definition = definitions.get(step.id);
      const configured = step.tools.filter((tool) => tool.kind === "command").map((tool) => tool.id);
      const scripted = definition?.commands.map((command) => command.alias) ?? [];
      const stageIndex = resolved.steps.indexOf(step);
      const inputPaths = new Set(step.inputs.map((input) => input.path));
      const dependencies = resolved.steps
        .slice(0, stageIndex)
        .filter((earlier) => earlier.outputs.some((output) => inputPaths.has(output.path)))
        .map((earlier) => earlier.id);
      return {
        id: step.id,
        label: step.title,
        agent: step.agent,
        gate: step.gate,
        action: step.agent === "user" ? "ask" : step.agent === "script" ? "run" : "dispatch",
        purpose: definition?.purpose ?? "",
        tools: [...new Set([...scripted, ...configured])],
        toolDetails: step.tools.filter((tool) => tool.kind !== "path").map(({ kind, id }) => ({ kind, id })),
        outputCount: step.outputs.length,
        dependencies,
        fanOut: definition?.fanOut?.flag ?? null,
        fanOutCount:
          definition?.fanOut?.flag === "team"
            ? TEAM_STANCES.length
            : definition?.fanOut?.flag === "variant"
              ? SCRIPT_VARIANTS.length
              : 0,
        returnsTo: definition?.critic?.fixBy ?? null,
      };
    }),
  };
});
const toolUsage = counts(routes.flatMap((route) => route.stages.flatMap((stage) => stage.tools)));
const summary = {
  agents: agents.length,
  routes: routes.length,
  stages: routes.reduce((total, route) => total + route.stages.length, 0),
  commands: commands.length,
  commandGroups: commandGroups.length,
  blocks: blocks.length,
  blockGroups: blockGroups.length,
  playbooks: playbooks.length,
  tools: toolUsage.length,
  mcpTools: commands.filter((command) => command.mcp !== null).length,
};
const snapshot = {
  commit: execFileSync("git", ["rev-parse", "--short=12", "HEAD"], { encoding: "utf8" }).trim(),
  sources: [
    ".agents/agents/*.md",
    "src/lib/film/{chain,routes}.ts",
    "src/lib/cli/commands.ts",
    "docs/library/catalogue.json",
    "playbooks/*/playbook.json",
  ],
  note: "Repository configuration snapshot. Tool references are stage declarations, not observed calls. Animation time is illustrative.",
};

const data = { agents, routes, commands, commandGroups, blocks, blockGroups, playbooks, toolUsage, summary, snapshot };
mkdirSync(lab, { recursive: true });
writeFileSync(join(lab, "data.js"), `window.REPO_DATA = ${JSON.stringify(data, null, 2)};\n`);
console.log(JSON.stringify(summary));
