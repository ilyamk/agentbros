import { createHash, randomInt, randomUUID } from "node:crypto";
import { existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Playbook } from "../../types/playbook";
import {
  DirectionBriefSchema,
  DirectionPlanSchema,
  PairSchema,
  ReviewSchema,
  type DirectionPlan,
} from "../../types/playbook-plan";
import { assertPathWithin, CliErrorObject } from "../cli";
import { withFileLock } from "../console/file-lock";
import { probe, sha256File } from "../multicam/media";

import { craftPlan, disciplines, startingCraft } from "./craft";
import { starterFor, readCatalogue } from "./starter";
import { loadPlaybook, playbookDir, readProjectPlaybook } from "./project";

export const directionFile = (dir: string) => path.join(dir, "pipeline", "playbook-plan.json");
type Route = DirectionPlan["route"];
type Pair = DirectionPlan["comparisons"][number];
const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const revision = (book: Playbook) => digest([book, sha256File(path.join(playbookDir(book.id), "AGENTS.md"))]);
function refuse(message: string): never {
  throw new CliErrorObject({ code: "INVALID_INPUT", message });
}
function local(dir: string, name: string) {
  const output = name.startsWith("out/");
  const workspace = path.resolve(dir, "../../..");
  const scope = output ? path.join(workspace, "out", path.basename(dir)) : dir;
  if (output) {
    if (
      path.resolve(dir) !== path.join(workspace, "public", "projects", path.basename(dir)) ||
      !name.startsWith("out/" + path.basename(dir) + "/")
    )
      refuse("Use this project's output directory");
    assertPathWithin(workspace, scope);
    assertPathWithin(path.join(workspace, "out"), scope);
  }
  const file = path.join(output ? workspace : dir, name);
  assertPathWithin(scope, file);
  if (!statSync(file, { throwIfNoEntry: false })?.isFile() || file === directionFile(dir))
    refuse("Expected a project source or cut: " + name);
  return file;
}
function read(dir: string) {
  const file = directionFile(dir);
  assertPathWithin(dir, file);
  return existsSync(file) ? DirectionPlanSchema.parse(JSON.parse(readFileSync(file, "utf8"))) : undefined;
}

// Memoise only within this operation. A new invocation always checks the current bytes.
type Fingerprint = DirectionPlan["sources"][string];
function fingerprints(dir: string, quick = false) {
  const hashes = new Map<string, Fingerprint>();
  return (name: string) => {
    if (!hashes.has(name)) {
      const file = local(dir, name);
      const { dev, ino, size, mtimeNs, ctimeNs } = statSync(file, { bigint: true });
      hashes.set(name, {
        sha256: quick ? "" : sha256File(file),
        stamp: digest([dev, ino, size, mtimeNs, ctimeNs].map(String)),
      });
    }
    return hashes.get(name)!;
  };
}
function basis(plan: DirectionPlan, id: string) {
  const { beats, ...identity } = plan.brief;
  return digest([
    plan.playbook,
    plan.route,
    plan.revision,
    identity,
    beats.find((b) => b.id === id),
    plan.sources[id]?.sha256,
  ]);
}
function current(plan: DirectionPlan, book: Playbook, route: Route, hash: ReturnType<typeof fingerprints>) {
  const outdated = plan.playbook !== book.id || plan.route !== route || revision(book) !== plan.revision;
  const matches = (file: string, expected?: Fingerprint) => {
    try {
      const actual = hash(file);
      return actual.sha256 ? actual.sha256 === expected?.sha256 : actual.stamp === expected?.stamp;
    } catch {
      return false;
    }
  };
  const latest = new Map(plan.comparisons.map((pair) => [pair.beat, pair]));
  return plan.brief.beats.map((beat) => {
    const pair = latest.get(beat.id);
    const sourceChanged = !matches(beat.source, plan.sources[beat.id]);
    const stale =
      outdated ||
      sourceChanged ||
      (!!pair && (pair.basis !== basis(plan, beat.id) || pair.cuts.some((file, i) => !matches(file, pair.digests[i]))));
    const status = stale ? "stale" : !pair ? "planned" : (pair.review?.choice ?? "compare");
    return { beat: beat.id, status, sourceChanged, ...(pair ? { key: pair.key } : {}) };
  });
}

/** Optional single-master delivery policy. Checks the actual selected bytes, never grants production approval. */
export function checkSelectedMaster(dir: string, format: string, sha256: string, route: () => Route | null) {
  const plan = read(dir);
  if (!plan?.brief.lockSelectedMaster || plan.brief.format !== format) return;
  const id = readProjectPlaybook(dir)?.id;
  if (!id || plan.playbook !== id) refuse("Restore the direction binding before delivery");
  const book = loadPlaybook(id);
  const states = current(plan, book, route() ?? book.route.kind, fingerprints(dir));
  for (const state of states) {
    const pair = plan.comparisons.find((c) => c.key === state.key);
    if (
      !pair ||
      (state.status !== "A" && state.status !== "B") ||
      pair.digests[state.status === "A" ? 0 : 1].sha256 !== sha256
    )
      refuse("Review this exact master again for " + state.beat + " (" + state.status + ")");
  }
}

function compare(dir: string, plan: DirectionPlan, input: unknown, hash: ReturnType<typeof fingerprints>): Pair {
  const request = PairSchema.parse(input);
  const beat = plan.brief.beats.find((b) => b.id === request.beat) ?? refuse("Unknown beat");
  const [a, b] = request.cuts;
  const cuts: [string, string] = randomInt(2) ? [a, b] : [b, a];
  const digests: [Fingerprint, Fingerprint] = [hash(cuts[0]), hash(cuts[1])];
  if (digests[0].sha256 === digests[1].sha256) refuse("Use two distinct cuts");
  const [first, second] = cuts.map((file) => {
    const media = probe(local(dir, file));
    const video = media.video ?? refuse("Expected a video cut");
    const { width, height, fps, frameCount } = video;
    if (fps.num !== 30 * fps.den || !frameCount || frameCount < beat.end)
      refuse("Supply a full 30 fps cut covering the beat");
    const aspect = plan.brief.format === "square" ? 1 : plan.brief.format === "vertical" ? 9 / 16 : 16 / 9;
    if (Math.abs(width / height - aspect) > 0.001) refuse("Cut does not match the planned format");
    return digest([width, height, frameCount, !!media.audio]);
  });
  if (first !== second) refuse("Match both cuts in duration, size and audio presence");
  return {
    ...request,
    cuts,
    digests,
    basis: basis(plan, beat.id),
    key: digest(randomUUID()),
    createdAt: new Date().toISOString(),
  };
}

export function runDirection(dir: string, book: Playbook, route: Route, action: string, input?: unknown) {
  const file = directionFile(dir);
  assertPathWithin(dir, file);
  assertPathWithin(dir, file + ".lock");
  return withFileLock(
    file + ".lock",
    () => {
      if (readProjectPlaybook(dir)?.id !== book.id) refuse("The binding changed. Reload the project.");
      let plan = read(dir);
      const hash = fingerprints(dir);
      if (action === "plan") {
        const brief = DirectionBriefSchema.parse(input);
        if (!book.profiles?.some((p) => p.platform === brief.platform && p.formats.includes(brief.format)))
          refuse("Unsupported platform and format pair");
        if (brief.variant && !book.variants?.some((v) => v.id === brief.variant)) refuse("Unknown playbook variant");
        const blocks = new Map(readCatalogue().items.map((item) => [item.id, item.formats]));
        for (const id of brief.art?.avoid ?? []) if (!blocks.has(id)) refuse("Unknown excluded block: " + id);
        for (const beat of brief.beats)
          if (beat.block && brief.art?.avoid.includes(beat.block))
            refuse("A selected block is excluded: " + beat.block);
        for (const beat of brief.beats)
          if (beat.block && !blocks.get(beat.block)?.includes(brief.format))
            refuse("Unsupported block or aspect: " + beat.block);
        const sources = Object.fromEntries(brief.beats.map((b) => [b.id, hash(b.source)]));
        plan = {
          version: 1,
          playbook: book.id,
          route,
          revision: revision(book),
          brief,
          sources,
          comparisons: plan?.comparisons ?? [],
        };
      }
      if (!plan) refuse("Create a direction plan first");
      if (action === "compare" || action === "review") {
        const states = current(plan, book, route, hash);
        if (plan.playbook !== book.id || plan.route !== route || plan.revision !== revision(book))
          refuse("Refresh the plan after a change of playbook or route");
        if (action === "compare") {
          const id = PairSchema.parse(input).beat;
          if (states.find((s) => s.beat === id)?.sourceChanged) refuse("Refresh the changed source first");
          plan.comparisons.push(compare(dir, plan, input, hash));
        } else {
          const review = ReviewSchema.parse(input);
          const state = states.find((s) => s.key === review.key);
          if (state?.status !== "compare") refuse("Use a current, unreviewed comparison");
          const beat = plan.brief.beats.find((b) => b.id === state.beat)!;
          if (review.frame < beat.start || review.frame >= beat.end) refuse("Review frame lies outside this beat");
          const pair = plan.comparisons.find((p) => p.key === review.key)!;
          pair.review = review;
          pair.reviewedAt = new Date().toISOString();
        }
      } else if (action !== "plan" && action !== "show") refuse("Expected plan, compare, review or show");
      if (action !== "show") {
        const temporary = file + "." + randomUUID() + ".tmp";
        writeFileSync(temporary, JSON.stringify(DirectionPlanSchema.parse(plan), null, 2) + "\n", { flag: "wx" });
        try {
          renameSync(temporary, file);
        } finally {
          rmSync(temporary, { force: true });
        }
      }
      return {
        plan,
        states: current(plan, book, route, hash),
        starter: starterFor(book, plan.brief.format),
        direction: book.direction,
        craft: craftPlan(book, plan.brief),
      };
    },
    { what: "Playbook direction", waitMs: 2000, staleMs: 120000 },
  );
}

type StepDirection = {
  cue: string;
  warning?: string;
  pending?: ReturnType<typeof current>[number];
  inspect?: string;
  shot?: {
    focus: string;
    control: string;
    tools: string[];
    checkFrames: number[];
    edit?: ReturnType<typeof import("./craft").editAt>;
  };
  action?: string;
  reviewed?: number;
  file?: string;
} & Partial<Omit<DirectionPlan["brief"], "beats">>;
export function directionForStep(
  dir: string,
  book: Playbook,
  route: () => Route,
  step?: string | null,
): StepDirection | undefined {
  const d = book.direction;
  if (!d) return undefined;
  const cue = /review|measure|qa|check|deliver|approve|gate/.test(step ?? "")
    ? d.viewerTest
    : /sound|music|audio|voice/.test(step ?? "")
      ? d.sound
      : /render|export|finish/.test(step ?? "")
        ? d.landing
        : /build|edit|plan|script|montage|storyboard|animate/.test(step ?? "")
          ? d.development
          : d.opening;
  try {
    const plan = read(dir);
    // Legacy film and footage chains already read the guide. Repeating it on every
    // dispatch consumes the whole-run context budget before a project opts in.
    if (!plan) return book.route.kind === "campaign" ? { cue } : undefined;
    if (plan.playbook !== book.id || plan.route !== route() || plan.revision !== revision(book))
      return { cue, warning: "Direction plan changed scope. Refresh before using it." };
    const states = current(plan, book, plan.route, fingerprints(dir, true));
    const pending =
      states.find((s) => s.status === "stale" || s.status === "revise") ??
      states.find((s) => s.status === "compare" || s.status === "planned");
    const { objective, motif, variant, platform, format, exclusions, art } = plan.brief;
    const beat = plan.brief.beats.find((b) => b.id === pending?.beat);
    const family = beat?.shot?.family ?? startingCraft(book, format).family;
    const shot =
      pending && pending.status !== "stale" && (beat?.shot || art)
        ? craftPlan(book, plan.brief).shots.find((s) => s.beat === pending.beat)
        : undefined;
    const action =
      pending?.status === "stale"
        ? "Replan changed inputs before editing."
        : pending?.status === "revise"
          ? "Repair the marked frame and submit a fresh pair."
          : pending?.status === "compare"
            ? "Review the two cuts in docs/playbook-review.html. Record unaided recall."
            : pending
              ? "Read the shot options with --direction show. Compare against the plain control."
              : "Recheck hashes with --direction show before delivery.";
    return {
      cue,
      objective,
      motif,
      variant,
      platform,
      format,
      exclusions,
      ...(pending ? { pending } : { reviewed: states.length }),
      ...(art ? { art } : {}),
      ...(shot
        ? {
            shot: {
              focus: shot.focus,
              control: shot.control,
              tools: shot.options.map((o) => o.id),
              checkFrames: shot.checkFrames,
              edit: shot.edit,
            },
          }
        : {}),
      inspect: disciplines[family].inspect,
      action,
      file: "pipeline/playbook-plan.json",
    };
  } catch {
    return { cue, warning: "Cannot read direction plan. Inspect pipeline/playbook-plan.json before using it." };
  }
}
