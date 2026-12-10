/**
 * The series bible of a micro-drama season (RFC 0006 §5, G6): validate, render to Markdown, create, and append one
 * delivered episode's story state and continuity frames with the user's words. Schema: src/types/series-bible.ts.
 */
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { z } from "zod";
import { assertPathWithin, CliErrorObject } from "../cli";
import { withFileLock } from "../console/file-lock";
import { getEntityVersion } from "../entities/service";
import { projectDir } from "../pipeline/paths";
import type { EntityKind } from "../../types/entities";
import { checkEpisodeDraft } from "./continuity";
import {
  SeriesBibleSchema,
  SeriesEpisodeDraftSchema,
  SeriesStateUpdateSchema,
  type SeriesBible,
  type SeriesStateUpdate,
} from "../../types/series-bible";

export type BibleFinding = {
  severity: "error" | "warn";
  /** structure: the bible itself; entities: the pinned entity cards; files: continuity stills on disk. */
  scope: "structure" | "entities" | "files";
  at: string;
  message: string;
};

export function biblePaths(projectId: string, rootDir = process.cwd()) {
  let relative: string;
  try {
    relative = projectDir(projectId);
  } catch (error) {
    throw new CliErrorObject({ code: "INVALID_INPUT", message: (error as Error).message });
  }
  const project = path.resolve(rootDir, relative);
  if (!existsSync(project) || !statSync(project).isDirectory())
    throw new CliErrorObject({ code: "PROJECT_NOT_FOUND", message: `Project not found: ${relative}` });
  const pipeline = path.join(project, "pipeline");
  return {
    project,
    json: path.join(pipeline, "series-bible.json"),
    md: path.join(pipeline, "series-bible.md"),
    lock: path.join(pipeline, "series-bible.json.lock"),
    /** Repository-relative forms for CLI outputs. */
    relative: {
      json: path.join(relative, "pipeline", "series-bible.json"),
      md: path.join(relative, "pipeline", "series-bible.md"),
    },
  };
}

const sha256 = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex");

/** Parses with a schema; a failure is VALIDATION with each issue's path, never a raw ZodError dump. */
export function parseWith<S extends z.ZodTypeAny>(schema: S, value: unknown, what: string): z.output<S> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issues = result.error.issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`);
  throw new CliErrorObject({
    code: "VALIDATION",
    message: `${what} is invalid: ${issues.slice(0, 5).join("; ")}${issues.length > 5 ? ` (+${issues.length - 5} more)` : ""}`,
    details: { issues },
  });
}

export function readJsonFile(file: string, what: string): unknown {
  if (!existsSync(file)) throw new CliErrorObject({ code: "FILE_NOT_FOUND", message: `${what} not found: ${file}` });
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new CliErrorObject({
      code: "VALIDATION",
      message: `${what} is not valid JSON: ${(error as Error).message}`,
    });
  }
}

/** The bible as stored, with its revision: the SHA-256 of the file's bytes (the `--base` guard). */
export function readBible(projectId: string, rootDir = process.cwd()) {
  const paths = biblePaths(projectId, rootDir);
  if (!existsSync(paths.json))
    throw new CliErrorObject({
      code: "FILE_NOT_FOUND",
      message: `No series bible: ${paths.relative.json}. Create it with series:bible --action init.`,
    });
  const bytes = readFileSync(paths.json);
  let raw: unknown;
  try {
    raw = JSON.parse(bytes.toString("utf8"));
  } catch (error) {
    throw new CliErrorObject({ code: "VALIDATION", message: `series-bible.json: ${(error as Error).message}` });
  }
  return { paths, bible: parseWith(SeriesBibleSchema, raw, "series-bible.json"), revision: sha256(bytes) };
}

const ENTITY_KIND = { characters: "character", locations: "location", props: "object" } as const satisfies Record<
  string,
  EntityKind
>;

/** Cross-checks of a schema-valid bible: references inside it, pinned entity cards and continuity stills. */
export function checkBible(projectId: string, bible: SeriesBible, rootDir = process.cwd()): BibleFinding[] {
  const findings: BibleFinding[] = [];
  const add = (severity: BibleFinding["severity"], scope: BibleFinding["scope"], at: string, message: string) =>
    findings.push({ severity, scope, at, message });
  const { project } = biblePaths(projectId, rootDir);

  const owners = new Map<string, string>();
  for (const list of ["characters", "locations", "props"] as const)
    bible[list].forEach((entry, index) => {
      const at = `${list}[${index}]`;
      const previous = owners.get(entry.id);
      if (previous) add("error", "structure", at, `id "${entry.id}" is already used by ${previous}`);
      else owners.set(entry.id, at);
    });
  const characterIds = new Set(bible.characters.map((entry) => entry.id));
  const propIds = new Set(bible.props.map((entry) => entry.id));

  const arcEpisodes = new Set<number>();
  const opened = new Map<string, number>();
  [...bible.arc]
    .map((row, index) => ({ row, index }))
    .sort((a, b) => a.row.episode - b.row.episode || a.index - b.index)
    .forEach(({ row, index }) => {
      const at = `arc[${index}]`;
      if (arcEpisodes.has(row.episode)) add("error", "structure", at, `episode ${row.episode} has two arc rows`);
      arcEpisodes.add(row.episode);
      if (row.episode > bible.episodeCount)
        add("error", "structure", at, `episode ${row.episode} is beyond episodeCount ${bible.episodeCount}`);
      for (const loop of row.opensLoops) if (!opened.has(loop)) opened.set(loop, row.episode);
      for (const loop of row.closesLoops)
        if (!opened.has(loop) || opened.get(loop)! > row.episode)
          add("warn", "structure", at, `closes loop "${loop}" that no earlier or same episode opens`);
    });

  const stateEpisodes = new Set<number>();
  const locationIds = new Set(bible.locations.map((entry) => entry.id));
  const factEpisodes = new Map<string, number>();
  const loopState = new Map<string, SeriesBible["storyState"][number]["openLoops"][number]>();
  // In episode order, so facts and loops are judged against what came before.
  byEpisode(bible.storyState.map((state, index) => ({ ...state, index }))).forEach((state) => {
    const index = state.index;
    const at = `storyState[${index}]`;
    if (stateEpisodes.has(state.episode))
      add("error", "structure", at, `episode ${state.episode} has two story states`);
    stateEpisodes.add(state.episode);
    if (state.episode > bible.episodeCount)
      add("error", "structure", at, `episode ${state.episode} is beyond episodeCount ${bible.episodeCount}`);
    if (!arcEpisodes.has(state.episode)) add("warn", "structure", at, `episode ${state.episode} has no arc row`);
    state.handoff.people.forEach((person, item) => {
      if (!characterIds.has(person))
        add("error", "structure", `${at}.handoff.people[${item}]`, `unknown character "${person}"`);
    });
    state.handoff.places.forEach((place, item) => {
      if (!locationIds.has(place))
        add("error", "structure", `${at}.handoff.places[${item}]`, `unknown location "${place}"`);
    });
    const seen = new Set<string>();
    state.facts.forEach((fact, item) => {
      if (seen.has(fact.id)) add("error", "structure", `${at}.facts[${item}]`, `fact "${fact.id}" is listed twice`);
      seen.add(fact.id);
      if (fact.validFromEpisode > state.episode && !factEpisodes.has(fact.id))
        add(
          "warn",
          "structure",
          `${at}.facts[${item}]`,
          `fact "${fact.id}" only holds from episode ${fact.validFromEpisode}`,
        );
    });
    for (const fact of state.facts) if (!factEpisodes.has(fact.id)) factEpisodes.set(fact.id, state.episode);
    const knownFact = (factId: string) => (factEpisodes.get(factId) ?? Infinity) <= state.episode;
    state.knowledge.forEach((entry, item) => {
      if (!characterIds.has(entry.characterId))
        add("error", "structure", `${at}.knowledge[${item}]`, `unknown character "${entry.characterId}"`);
      if (!knownFact(entry.factId))
        add(
          "error",
          "structure",
          `${at}.knowledge[${item}]`,
          `fact "${entry.factId}" is not established by episode ${state.episode}`,
        );
    });
    state.audienceKnows.forEach((factId, item) => {
      if (!knownFact(factId))
        add(
          "error",
          "structure",
          `${at}.audienceKnows[${item}]`,
          `fact "${factId}" is not established by episode ${state.episode}`,
        );
    });
    state.openLoops.forEach((loop, item) => {
      if (loop.openedInEpisode > state.episode || (loop.closedInEpisode ?? 0) > state.episode)
        add(
          "error",
          "structure",
          `${at}.openLoops[${item}]`,
          `loop "${loop.id}" names an episode after ${state.episode}`,
        );
      const previous = loopState.get(loop.id);
      if (previous?.closedInEpisode !== undefined && loop.closedInEpisode === undefined && !loop.reopenReason)
        add(
          "error",
          "structure",
          `${at}.openLoops[${item}]`,
          `loop "${loop.id}" closed in episode ${previous.closedInEpisode} reopens without reopenReason`,
        );
      loopState.set(loop.id, loop);
    });
    state.props.forEach((entry, item) => {
      if (!propIds.has(entry.id)) add("error", "structure", `${at}.props[${item}]`, `unknown prop "${entry.id}"`);
    });
    state.visualChanges.forEach((change, item) => {
      if (!owners.has(change.entityId))
        add(
          "error",
          "structure",
          `${at}.visualChanges[${item}]`,
          `unknown character, location or prop "${change.entityId}"`,
        );
    });
  });

  const seenFrames = new Set<string>();
  bible.continuityFrames.forEach((frame, index) => {
    const at = `continuityFrames[${index}]`;
    if (!owners.has(frame.entityId))
      add("error", "structure", at, `unknown character, location or prop "${frame.entityId}"`);
    if (!stateEpisodes.has(frame.episode))
      add("error", "structure", at, `episode ${frame.episode} has no story state; frames come from delivered episodes`);
    const key = `${frame.episode}/${frame.entityId}/${frame.assetSha256}`;
    if (seenFrames.has(key)) add("error", "structure", at, `duplicate frame for episode ${frame.episode}`);
    seenFrames.add(key);
    const file = path.resolve(project, frame.path);
    try {
      assertPathWithin(project, file);
    } catch {
      add("error", "files", at, `${frame.path} escapes the project folder`);
      return;
    }
    if (!existsSync(file) || !statSync(file).isFile()) add("error", "files", at, `${frame.path} does not exist`);
    else if (sha256(readFileSync(file)) !== frame.assetSha256)
      add("error", "files", at, `${frame.path} does not match assetSha256`);
  });

  for (const list of ["characters", "locations", "props"] as const)
    bible[list].forEach((entry, index) => {
      const at = `${list}[${index}]`;
      try {
        const view = getEntityVersion(projectId, ENTITY_KIND[list], entry.entityCardId, {
          revision: entry.pinnedRevision,
          rootDir,
        });
        if (view.status !== "approved")
          add(
            "warn",
            "entities",
            at,
            `${ENTITY_KIND[list]} card "${entry.entityCardId}" revision ${entry.pinnedRevision} is not approved yet`,
          );
      } catch (error) {
        add(
          "error",
          "entities",
          at,
          `${ENTITY_KIND[list]} card "${entry.entityCardId}" revision ${entry.pinnedRevision}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    });
  return findings;
}

function refuse(
  message: string,
  findings: BibleFinding[],
  blocks: (finding: BibleFinding) => boolean = (finding) => finding.severity === "error",
): never {
  const errors = findings.filter(blocks);
  throw new CliErrorObject({
    code: "VALIDATION",
    message: `${message}: ${errors
      .slice(0, 3)
      .map((finding) => `${finding.at} ${finding.message}`)
      .join("; ")}${errors.length > 3 ? ` (+${errors.length - 3} more)` : ""}`,
    details: { findings },
  });
}

// ---------------------------------------------------------------------------
// Markdown
// ---------------------------------------------------------------------------

const cell = (value: string) => value.replace(/\r?\n/g, " ").replace(/\\/g, "\\\\").replace(/\|/g, "\\|");
const line = (value: string) => value.replace(/\r?\n/g, " ");
const byEpisode = <T extends { episode: number }>(rows: readonly T[]) =>
  rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => a.row.episode - b.row.episode || a.index - b.index)
    .map(({ row }) => row);

/** Deterministic Markdown of the bible: the same JSON always gives the same bytes. */
export function renderBibleMarkdown(bible: SeriesBible): string {
  const out: string[] = [];
  out.push("# Series bible", "");
  out.push("<!-- Generated by `pnpm series:bible --action render` from series-bible.json; do not edit. -->", "");
  out.push(`**Logline:** ${line(bible.logline)}`, "");
  out.push(`**Season question:** ${line(bible.seasonQuestion)}`, "");
  out.push(`- Trope: ${line(bible.trope)}`);
  out.push(`- Tone: ${line(bible.tone)}`);
  out.push(`- Platforms: ${bible.platforms.join(", ")}`);
  out.push(`- Episodes: ${bible.episodeCount} × ${bible.episodeLengthSec} s`, "");

  out.push("## Characters", "");
  out.push("| ID | Name | Card | Voice | Speaking style | Secret |", "|---|---|---|---|---|---|");
  for (const character of bible.characters)
    out.push(
      `| ${character.id} | ${cell(character.name ?? "")} | ${character.entityCardId} r${character.pinnedRevision} | ${
        character.voiceRef
          ? `${character.voiceRef.provider} ${character.voiceRef.voiceId} (${character.voiceRef.language})`
          : ""
      } | ${cell(character.speakingStyle ?? "")} | ${cell(character.secret ?? "")} |`,
    );
  out.push("");
  for (const list of ["locations", "props"] as const) {
    out.push(`## ${list === "locations" ? "Locations" : "Props"}`, "");
    if (!bible[list].length) out.push("None.", "");
    else {
      out.push("| ID | Name | Card |", "|---|---|---|");
      for (const entry of bible[list])
        out.push(`| ${entry.id} | ${cell(entry.name ?? "")} | ${entry.entityCardId} r${entry.pinnedRevision} |`);
      out.push("");
    }
  }

  out.push("## Arc", "");
  if (!bible.arc.length) out.push("No episodes planned yet.", "");
  else {
    out.push("| Ep | Title | Turn | Cliffhanger | Opens | Closes |", "|---|---|---|---|---|---|");
    for (const row of byEpisode(bible.arc))
      out.push(
        `| ${row.episode} | ${cell(row.title)} | ${cell(row.turn)} | ${cell(row.cliffhanger)} | ${row.opensLoops.join(", ")} | ${row.closesLoops.join(", ")} |`,
      );
    out.push("");
  }

  out.push("## Story state", "");
  if (!bible.storyState.length) out.push("No episode delivered yet.", "");
  for (const state of byEpisode(bible.storyState)) {
    out.push(`### After episode ${state.episode}`, "");
    out.push(
      `Delivered ${state.deliveredAt}; approved ${state.approvedBy.at} (${state.approvedBy.channel}): "${line(state.approvedBy.answer)}"`,
      "",
    );
    const handoff = state.handoff;
    out.push(`Handoff: ${line(handoff.summary)}`, "");
    for (const [label, items] of [
      ["Objects", handoff.objects],
      ["People", handoff.people],
      ["Places", handoff.places],
      ["Deadlines", handoff.deadlines],
    ] as const)
      if (items.length) out.push(`- ${label}: ${items.map(line).join("; ")}`);
    out.push("");
    if (state.facts.length) {
      out.push("Facts:", "");
      for (const fact of state.facts)
        out.push(
          `- ${fact.id} (episodes ${fact.validFromEpisode}–${fact.validToEpisode ?? "…"}): ${line(fact.statement)}${fact.endedBy ? `; ended by ${line(fact.endedBy)}` : ""}`,
        );
      out.push("");
    }
    if (state.knowledge.length || state.audienceKnows.length) {
      out.push("Who learned what:", "");
      for (const entry of state.knowledge)
        out.push(`- ${entry.characterId}: ${entry.factId}${entry.note ? ` (${line(entry.note)})` : ""}`);
      if (state.audienceKnows.length) out.push(`- audience: ${state.audienceKnows.join(", ")}`);
      out.push("");
    }
    if (state.openLoops.length) {
      out.push("Loops:", "");
      for (const loop of state.openLoops)
        out.push(
          `- ${loop.id}: opened in ${loop.openedInEpisode}${loop.closedInEpisode !== undefined ? `, closed in ${loop.closedInEpisode}` : ", open"}${loop.reopenReason ? `; reopened: ${line(loop.reopenReason)}` : ""}`,
        );
      out.push("");
    }
    if (state.props.length) {
      out.push("Props:", "");
      for (const entry of state.props) out.push(`- ${entry.id}: ${line(entry.where)}`);
      out.push("");
    }
    if (state.visualChanges.length) {
      out.push("Visual changes:", "");
      for (const change of state.visualChanges)
        out.push(
          `- ${change.id} on ${change.entityId}: ${line(change.description)}${change.endedBy ? `; ended by ${line(change.endedBy)}` : ""}`,
        );
      out.push("");
    }
  }

  out.push("## Continuity frames", "");
  if (!bible.continuityFrames.length) out.push("None yet.", "");
  else {
    out.push("| Ep | Entity | Still | SHA-256 | Drift note |", "|---|---|---|---|---|");
    for (const frame of byEpisode(bible.continuityFrames))
      out.push(
        `| ${frame.episode} | ${frame.entityId} | ${cell(frame.path)} | ${frame.assetSha256.slice(0, 12)} | ${cell(frame.driftNote ?? "")} |`,
      );
    out.push("");
  }
  return `${out.join("\n").replace(/\n+$/, "")}\n`;
}

// ---------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------

function writeAtomic(file: string, text: string): void {
  mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${randomUUID()}.tmp`;
  writeFileSync(temporary, text, { flag: "wx" });
  try {
    renameSync(temporary, file);
  } catch (error) {
    rmSync(temporary, { force: true });
    throw error;
  }
}

const serialise = (bible: SeriesBible) => `${JSON.stringify(bible, null, 2)}\n`;

const withBibleLock = <T>(lock: string, work: () => T): T => {
  mkdirSync(path.dirname(lock), { recursive: true });
  return withFileLock(lock, work, { waitMs: 10_000, staleMs: 60_000, what: "The series bible lock" });
};

export function renderBible(projectId: string, rootDir = process.cwd()) {
  const { paths, bible, revision } = readBible(projectId, rootDir);
  const markdown = renderBibleMarkdown(bible);
  writeAtomic(paths.md, markdown);
  return { paths, revision, markdownSha256: sha256(markdown) };
}

/** Creates the bible; refuses when one exists. Story state and frames come later, from update-state only. */
export function initBible(projectId: string, input: unknown, rootDir = process.cwd()) {
  const paths = biblePaths(projectId, rootDir);
  const raw =
    input && typeof input === "object" && !Array.isArray(input)
      ? { storyState: [], continuityFrames: [], ...(input as Record<string, unknown>) }
      : input;
  const bible = parseWith(SeriesBibleSchema, raw, "Series bible input");
  if (bible.storyState.length || bible.continuityFrames.length)
    throw new CliErrorObject({
      code: "INVALID_INPUT",
      message:
        "A new bible starts with no storyState or continuityFrames: each delivered episode adds them through series:bible --action update-state with the user's words.",
    });
  const findings = checkBible(projectId, bible, rootDir);
  const blocks = (finding: BibleFinding) => finding.severity === "error" && finding.scope !== "entities";
  if (findings.some(blocks)) refuse("The series bible is inconsistent", findings, blocks);
  return withBibleLock(paths.lock, () => {
    if (existsSync(paths.json))
      throw new CliErrorObject({
        code: "FILE_EXISTS",
        message: `${paths.relative.json} already exists; validate or update it instead.`,
      });
    const text = serialise(bible);
    writeAtomic(paths.json, text);
    writeAtomic(paths.md, renderBibleMarkdown(bible));
    return { paths, revision: sha256(text), findings };
  });
}

/**
 * Appends one delivered episode's story state and continuity frames, approved in the user's words. An episode already
 * recorded is replaced only when `base` names the current revision; any `base` given must match.
 */
export function updateStoryState(
  projectId: string,
  input: unknown,
  options: { answer: string; base?: string; channel: "cli" | "console"; now?: Date },
  rootDir = process.cwd(),
) {
  const update: SeriesStateUpdate = parseWith(SeriesStateUpdateSchema, input, "Story state input");
  const paths = biblePaths(projectId, rootDir);
  return withBibleLock(paths.lock, () => {
    const { bible, revision } = readBible(projectId, rootDir);
    if (options.base !== undefined && options.base !== revision)
      throw new CliErrorObject({
        code: "VALIDATION",
        message: `The bible changed since --base ${options.base.slice(0, 12)}; its revision is now ${revision}. Re-read it and retry.`,
        details: { revision },
      });
    const replacing = bible.storyState.some((state) => state.episode === update.episode);
    if (replacing && options.base === undefined)
      throw new CliErrorObject({
        code: "VALIDATION",
        message: `Episode ${update.episode} story state is already recorded. To replace it, pass --base ${revision}.`,
        details: { revision, episode: update.episode },
      });
    for (const [index, frame] of update.continuityFrames.entries()) {
      if (frame.episode !== undefined && frame.episode !== update.episode)
        throw new CliErrorObject({
          code: "INVALID_INPUT",
          message: `continuityFrames[${index}] names episode ${frame.episode}, not ${update.episode}.`,
        });
      if (frame.beforeDriftPoint !== true)
        throw new CliErrorObject({
          code: "VALIDATION",
          message: `continuityFrames[${index}] (${frame.path}) is not marked beforeDriftPoint: true. Take continuity stills only from before the episode's first drift point (a migrated wardrobe item, a changed face); drifted media never becomes a reference.`,
        });
    }
    const at = (options.now ?? new Date()).toISOString();
    const next: SeriesBible = {
      ...bible,
      storyState: byEpisode([
        ...bible.storyState.filter((state) => state.episode !== update.episode),
        {
          episode: update.episode,
          handoff: update.handoff,
          facts: update.facts,
          knowledge: update.knowledge,
          audienceKnows: update.audienceKnows,
          openLoops: update.openLoops,
          props: update.props,
          visualChanges: update.visualChanges,
          deliveredAt: update.deliveredAt ?? at,
          approvedBy: { answer: options.answer, at, channel: options.channel },
        },
      ]),
      continuityFrames: byEpisode([
        ...bible.continuityFrames.filter((frame) => frame.episode !== update.episode),
        ...update.continuityFrames.map((frame) => ({
          ...frame,
          episode: update.episode,
          beforeDriftPoint: true as const,
        })),
      ]),
    };
    const parsed = parseWith(SeriesBibleSchema, next, "Updated series bible");
    const findings = checkBible(projectId, parsed, rootDir);
    if (findings.some((finding) => finding.severity === "error")) refuse("The story state update is refused", findings);
    const text = serialise(parsed);
    writeAtomic(paths.json, text);
    writeAtomic(paths.md, renderBibleMarkdown(parsed));
    return {
      paths,
      previousRevision: revision,
      revision: sha256(text),
      episode: update.episode,
      replaced: replacing,
      continuityFrames: update.continuityFrames.length,
      findings,
    };
  });
}

/** validate: schema, internal references, pinned entity cards and continuity stills. */
export function validateBible(projectId: string, rootDir = process.cwd()) {
  const { paths, bible, revision } = readBible(projectId, rootDir);
  const findings = checkBible(projectId, bible, rootDir);
  if (findings.some((finding) => finding.severity === "error")) refuse("The series bible has errors", findings);
  return {
    paths,
    revision,
    findings,
    summary: {
      characters: bible.characters.length,
      locations: bible.locations.length,
      props: bible.props.length,
      arcEpisodes: bible.arc.length,
      deliveredEpisodes: bible.storyState.map((state) => state.episode),
      continuityFrames: bible.continuityFrames.length,
    },
  };
}

/**
 * check: the pre-episode continuity gate. Pure over the bible and the draft (no entity cards, no files beyond the
 * bible): knowledge leaks, unexplained resets, duplicate reveals, reopened loops, facts outside their window.
 */
export function checkDraft(projectId: string, episode: number, input: unknown, rootDir = process.cwd()) {
  if (!Number.isInteger(episode) || episode < 1)
    throw new CliErrorObject({ code: "INVALID_INPUT", message: "--episode must be a positive whole number." });
  const draft = parseWith(SeriesEpisodeDraftSchema, input, "Episode draft");
  if (draft.episode !== undefined && draft.episode !== episode)
    throw new CliErrorObject({
      code: "INVALID_INPUT",
      message: `The draft is for episode ${draft.episode}, not --episode ${episode}.`,
    });
  const { bible, revision } = readBible(projectId, rootDir);
  const findings = checkEpisodeDraft(bible, episode, draft);
  const errors = findings.filter((finding) => finding.severity === "error");
  if (errors.length)
    throw new CliErrorObject({
      code: "VALIDATION",
      message: `Episode ${episode} draft breaks continuity: ${errors
        .slice(0, 3)
        .map((finding) => `${finding.code} at ${finding.at}: ${finding.message}`)
        .join("; ")}${errors.length > 3 ? ` (+${errors.length - 3} more)` : ""}`,
      details: { revision, episode, findings },
    });
  return {
    revision,
    episode,
    findings,
    delivered: bible.storyState.filter((state) => state.episode < episode).map((state) => state.episode),
  };
}
