import { readFileSync, writeFileSync } from "node:fs";
import { CliErrorObject, parseArgs, runScript } from "../src/lib/cli/index.js";
import { CUT_PRESENTATIONS } from "../src/lib/fx/cut-transitions.js";
import {
  catalogueReelBlocks,
  EFFECTS_DOC,
  effectsCatalogueMarkdown,
  GRAMMAR_DOC,
  grammarMarkdown,
} from "../src/lib/fx/grammar.js";

/**
 * `pnpm fx:grammar`: prints the Reel FX grammar (beat kind × intensity → effect) and the reel blocks by family;
 * `--write-doc` renders the reel-editing skill's references/grammar.md and references/effects-catalogue.md from
 * src/lib/fx/grammar.ts and the library catalogue, `--check` fails when either page is stale.
 */
runScript(async () => {
  const args = parseArgs([
    { name: "write-doc", type: "boolean", description: "Rewrite the skill's grammar.md and effects-catalogue.md" },
    { name: "check", type: "boolean", description: "Fail when either generated page is stale" },
  ] as const);
  const pages = {
    [GRAMMAR_DOC]: grammarMarkdown(),
    [EFFECTS_DOC]: effectsCatalogueMarkdown(catalogueReelBlocks(), CUT_PRESENTATIONS),
  };
  if (args.check) {
    const stale = Object.entries(pages)
      .filter(([file, text]) => readFileSync(file, "utf8") !== text)
      .map(([file]) => file);
    if (stale.length)
      throw new CliErrorObject({
        code: "VALIDATION",
        message: `Stale: ${stale.join(", ")}. Run pnpm fx:grammar --write-doc`,
      });
    return { metadata: { checked: true } };
  }
  if (args["write-doc"]) {
    for (const [file, text] of Object.entries(pages)) writeFileSync(file, text);
    return { outputs: Object.keys(pages) };
  }
  return { metadata: { blocks: catalogueReelBlocks().map((block) => block.id), pages: Object.keys(pages) } };
});
