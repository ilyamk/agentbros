/**
 * The pre-episode continuity gate of a micro-drama season (`series:bible --action check`): a pure, deterministic
 * comparison of a draft episode outline with the story state of the episodes delivered before it. No model, no files.
 * It finds knowledge leaks, unexplained resets, duplicate reveals, reopened loops and facts used outside their window.
 */
import type { SeriesBible, SeriesEpisodeDraft, SeriesFact, SeriesStoryState } from "../../types/series-bible";

export type ContinuityFindingCode =
  | "knowledge-leak"
  | "unexplained-reset"
  | "duplicate-reveal"
  | "reopened-loop"
  | "fact-out-of-window"
  | "unknown-reference"
  | "no-thread"
  | "loop-not-open";

export type ContinuityFinding = {
  severity: "error" | "warn";
  code: ContinuityFindingCode;
  at: string;
  message: string;
};

/** What the season knows after every delivered episode before `episode`: latest entry per id wins. */
export function storyLedger(bible: SeriesBible, episode: number) {
  const states: SeriesStoryState[] = bible.storyState
    .filter((state) => state.episode < episode)
    .sort((a, b) => a.episode - b.episode);
  const facts = new Map<string, SeriesFact & { establishedIn: number }>();
  const characterKnows = new Map<string, Map<string, number>>();
  const audienceKnows = new Map<string, number>();
  const loops = new Map<string, SeriesStoryState["openLoops"][number]>();
  const props = new Map<string, { where: string; episode: number }>();
  const visual = new Map<string, SeriesStoryState["visualChanges"][number] & { episode: number }>();
  for (const state of states) {
    for (const fact of state.facts)
      facts.set(fact.id, { ...fact, establishedIn: facts.get(fact.id)?.establishedIn ?? state.episode });
    for (const entry of state.knowledge) {
      const known = characterKnows.get(entry.characterId) ?? new Map<string, number>();
      if (!known.has(entry.factId)) known.set(entry.factId, state.episode);
      characterKnows.set(entry.characterId, known);
    }
    for (const factId of state.audienceKnows) if (!audienceKnows.has(factId)) audienceKnows.set(factId, state.episode);
    for (const loop of state.openLoops) loops.set(loop.id, loop);
    for (const prop of state.props) props.set(prop.id, { where: prop.where, episode: state.episode });
    for (const change of state.visualChanges) visual.set(change.id, { ...change, episode: state.episode });
  }
  return {
    delivered: states.map((state) => state.episode),
    facts,
    characterKnows,
    audienceKnows,
    loops,
    props,
    visual,
  };
}

const same = (a: string, b: string) =>
  a.trim().replace(/\s+/g, " ").toLowerCase() === b.trim().replace(/\s+/g, " ").toLowerCase();
const window = (fact: Pick<SeriesFact, "validFromEpisode" | "validToEpisode">) =>
  `episodes ${fact.validFromEpisode}–${fact.validToEpisode ?? "…"}`;

/** Checks a draft of `episode` against the story so far; errors block the episode. */
export function checkEpisodeDraft(bible: SeriesBible, episode: number, draft: SeriesEpisodeDraft): ContinuityFinding[] {
  const findings: ContinuityFinding[] = [];
  const add = (severity: ContinuityFinding["severity"], code: ContinuityFindingCode, at: string, message: string) =>
    findings.push({ severity, code, at, message });
  const ledger = storyLedger(bible, episode);
  const characters = new Set(bible.characters.map((character) => character.id));
  const propIds = new Set(bible.props.map((prop) => prop.id));

  if (episode > bible.episodeCount)
    add("error", "unknown-reference", "episode", `episode ${episode} is beyond episodeCount ${bible.episodeCount}`);

  // Facts known to the draft: the ledger's, then the draft's own, then those it ends.
  const facts = new Map<string, Pick<SeriesFact, "validFromEpisode" | "validToEpisode">>(ledger.facts);
  draft.newFacts.forEach((fact, index) => {
    if (ledger.facts.has(fact.id))
      add(
        "error",
        "duplicate-reveal",
        `newFacts[${index}]`,
        `fact "${fact.id}" was already established in episode ${ledger.facts.get(fact.id)!.establishedIn}`,
      );
    facts.set(fact.id, fact);
  });
  /** A fact the draft uses must exist and hold in this episode. */
  const usable = (factId: string, at: string): boolean => {
    const fact = facts.get(factId);
    if (!fact) {
      add("error", "unknown-reference", at, `unknown fact "${factId}"`);
      return false;
    }
    if (fact.validFromEpisode > episode || (fact.validToEpisode !== undefined && fact.validToEpisode < episode)) {
      add("error", "fact-out-of-window", at, `fact "${factId}" holds for ${window(fact)}, not episode ${episode}`);
      return false;
    }
    return true;
  };
  draft.endsFacts.forEach((end, index) => usable(end.id, `endsFacts[${index}]`));
  draft.usesFacts.forEach((factId, index) => usable(factId, `usesFacts[${index}]`));

  // Reveals: a fact revealed again to the audience or to a character who already knows it is a duplicate.
  const revealedTo = new Map<string, Set<string>>();
  draft.reveals.forEach((reveal, index) => {
    const at = `reveals[${index}]`;
    if (!usable(reveal.factId, at)) return;
    if (reveal.audience && ledger.audienceKnows.has(reveal.factId))
      add(
        "error",
        "duplicate-reveal",
        at,
        `the audience already learned "${reveal.factId}" in episode ${ledger.audienceKnows.get(reveal.factId)}`,
      );
    for (const characterId of reveal.characters) {
      if (!characters.has(characterId)) {
        add("error", "unknown-reference", at, `unknown character "${characterId}"`);
        continue;
      }
      const learned = ledger.characterKnows.get(characterId)?.get(reveal.factId);
      if (learned !== undefined)
        add("error", "duplicate-reveal", at, `${characterId} already learned "${reveal.factId}" in episode ${learned}`);
      const set = revealedTo.get(characterId) ?? new Set<string>();
      set.add(reveal.factId);
      revealedTo.set(characterId, set);
    }
  });

  // Knowledge leaks: a character acts on a fact nobody has revealed to them.
  draft.actions.forEach((action, index) => {
    const at = `actions[${index}]`;
    if (!characters.has(action.characterId)) {
      add("error", "unknown-reference", at, `unknown character "${action.characterId}"`);
      return;
    }
    for (const factId of action.actsOn) {
      if (!usable(factId, at)) continue;
      if (
        !ledger.characterKnows.get(action.characterId)?.has(factId) &&
        !revealedTo.get(action.characterId)?.has(factId)
      )
        add(
          "error",
          "knowledge-leak",
          at,
          `${action.characterId} acts on "${factId}" but has not learned it${ledger.audienceKnows.has(factId) ? " (only the audience knows it)" : ""}`,
        );
    }
  });

  // Resets: a prop somewhere new, or a visual change undone or restored, with no cause on screen.
  draft.props.forEach((prop, index) => {
    const at = `props[${index}]`;
    if (!propIds.has(prop.id)) {
      add("error", "unknown-reference", at, `unknown prop "${prop.id}"`);
      return;
    }
    const last = ledger.props.get(prop.id);
    if (last && !same(last.where, prop.where) && !prop.because)
      add(
        "error",
        "unexplained-reset",
        at,
        `${prop.id} was "${last.where}" after episode ${last.episode}, now "${prop.where}" with no because`,
      );
  });
  draft.visualChanges.forEach((change, index) => {
    const at = `visualChanges[${index}]`;
    const last = ledger.visual.get(change.id);
    if (!last) {
      add("error", "unknown-reference", at, `unknown visual change "${change.id}"`);
      return;
    }
    const active = last.endedBy === undefined;
    if (active !== change.present && !change.because)
      add(
        "error",
        "unexplained-reset",
        at,
        `"${change.id}" (${last.description}) ${active ? "disappears" : "returns"} with no because`,
      );
  });

  // Loops: reopening one closed earlier needs a declared reason.
  const reopens = new Map(draft.loops.reopens.map((loop) => [loop.id, loop.reason]));
  draft.loops.opens.forEach((loopId, index) => {
    const last = ledger.loops.get(loopId);
    if (last?.closedInEpisode !== undefined && !reopens.has(loopId))
      add(
        "error",
        "reopened-loop",
        `loops.opens[${index}]`,
        `loop "${loopId}" closed in episode ${last.closedInEpisode}; reopen it under loops.reopens with a reason`,
      );
    else if (last && last.closedInEpisode === undefined)
      add(
        "warn",
        "loop-not-open",
        `loops.opens[${index}]`,
        `loop "${loopId}" is already open since episode ${last.openedInEpisode}`,
      );
  });
  draft.loops.reopens.forEach((loop, index) => {
    if (ledger.loops.get(loop.id)?.closedInEpisode === undefined)
      add(
        "warn",
        "loop-not-open",
        `loops.reopens[${index}]`,
        `loop "${loop.id}" is not closed, so there is nothing to reopen`,
      );
  });
  draft.loops.closes.forEach((loopId, index) => {
    const last = ledger.loops.get(loopId);
    const openedHere = draft.loops.opens.includes(loopId) || reopens.has(loopId);
    if (!openedHere && (!last || last.closedInEpisode !== undefined))
      add("warn", "loop-not-open", `loops.closes[${index}]`, `loop "${loopId}" is not open`);
  });

  if (
    !draft.reveals.length &&
    !draft.newFacts.length &&
    !draft.endsFacts.length &&
    !draft.loops.opens.length &&
    !draft.loops.closes.length &&
    !draft.loops.reopens.length
  )
    add("warn", "no-thread", "(draft)", "the episode reveals, establishes, ends, opens and closes nothing");
  return findings;
}
