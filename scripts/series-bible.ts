/**
 * The series bible of a micro-drama season (RFC 0006 §5): pipeline/series-bible.json and its rendered .md.
 * validate, render, init, and update-state (one delivered episode's story state and continuity frames, with the user's
 * words). Logic: src/lib/series/bible.ts.
 */
import path from "node:path";
import { CliErrorObject, parseArgs, runScript } from "../src/lib/cli";
import { processAttribution } from "../src/lib/cli/channel";
import { requireUserWords } from "../src/lib/cli/user-words";
import {
  checkDraft,
  initBible,
  readJsonFile,
  renderBible,
  updateStoryState,
  validateBible,
} from "../src/lib/series/bible";

const SPECS = [
  { name: "project", required: true, description: "Project ID (the season's project)" },
  {
    name: "action",
    required: true,
    choices: ["validate", "render", "init", "update-state", "check"],
    description:
      "validate: schema, references, pinned entity cards and continuity stills; render: write series-bible.md; init: create from --input; update-state: append one delivered episode; check: continuity gate for a draft of --episode (knowledge leaks, unexplained resets, duplicate reveals, reopened loops, facts outside their window)",
  },
  {
    name: "input",
    description:
      "JSON file. init: the complete bible without storyState/continuityFrames. update-state: {episode, handoff:{summary, objects, people, places, deadlines}, facts:[{id, statement, validFromEpisode, validToEpisode?, endedBy?}], knowledge:[{characterId, factId}], audienceKnows:[factId], openLoops:[{id, openedInEpisode, closedInEpisode?, reopenReason?}], props:[{id, where}], visualChanges:[{id, entityId, description, endedBy?}], deliveredAt?, continuityFrames:[{entityId, assetSha256, path, beforeDriftPoint: true, driftNote?}]}. check: the draft {usesFacts, newFacts, endsFacts, reveals:[{factId, audience?, characters?}], actions:[{characterId, actsOn}], props:[{id, where, because?}], visualChanges:[{id, present, because?}], loops:{opens, closes, reopens:[{id, reason}]}}",
  },
  { name: "episode", type: "number", description: "check: the episode the draft is for" },
  {
    name: "answer",
    description: "update-state: the user's own words approving the episode and its story state, verbatim",
  },
  {
    name: "base",
    description:
      "update-state: the bible's current revision (sha256 from validate); required to replace a recorded episode",
  },
] as const;

void runScript(async () => {
  const args = parseArgs(SPECS);
  const projectId = args.project!;
  const outputs = (paths: { relative: { json: string; md: string } }, json: boolean) =>
    json ? [paths.relative.json, paths.relative.md] : [paths.relative.md];

  if (args.action === "validate") {
    const result = validateBible(projectId);
    return {
      outputs: [],
      metadata: { revision: result.revision, findings: result.findings, summary: result.summary },
    };
  }
  if (args.action === "render") {
    const result = renderBible(projectId);
    return {
      outputs: outputs(result.paths, false),
      metadata: { revision: result.revision, markdownSha256: result.markdownSha256 },
    };
  }
  if (args.action === "check") {
    if (args.episode === undefined || !args.input)
      throw new CliErrorObject({ code: "INVALID_INPUT", message: "check needs --episode and --input." });
    const result = checkDraft(projectId, args.episode, readJsonFile(path.resolve(args.input), "--input"));
    return { outputs: [], metadata: result };
  }
  if (!args.input)
    throw new CliErrorObject({ code: "INVALID_INPUT", message: `--input is required for ${args.action}.` });
  const input = readJsonFile(path.resolve(args.input), "--input");
  if (args.action === "init") {
    if (args.answer !== undefined || args.base !== undefined)
      throw new CliErrorObject({ code: "INVALID_INPUT", message: "init takes no --answer or --base." });
    const result = initBible(projectId, input);
    return { outputs: outputs(result.paths, true), metadata: { revision: result.revision, findings: result.findings } };
  }
  const answer = requireUserWords(args.answer, "--answer");
  const result = updateStoryState(projectId, input, {
    answer,
    ...(args.base !== undefined ? { base: args.base } : {}),
    channel: processAttribution().verified ? "console" : "cli",
  });
  return {
    outputs: outputs(result.paths, true),
    metadata: {
      episode: result.episode,
      replaced: result.replaced,
      continuityFrames: result.continuityFrames,
      previousRevision: result.previousRevision,
      revision: result.revision,
      findings: result.findings,
    },
  };
});
