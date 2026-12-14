/** Unabridged, read-only lists. The bounded project view remains suitable for snapshots. */
import { createHash } from "node:crypto";
import type { ProjectsResponse, StudioItem, StudioQuery, StudioPage, MediaItem } from "../../../types/console";
import { StudioItemSchema, StudioPageSchema } from "../../../types/console";
import { projectPaths, type ProjectPaths } from "./files";
import { readGallery } from "./gallery";
import { publishedFiles, readGenerations, readStoreJobs } from "./generations";
import { readMedia } from "./media";
import { readAssets } from "./sections";
import { readMoney } from "./money";
import { waitingWithAdvisories } from "./waiting";

function materials(paths: ProjectPaths, advisories: string[]): MediaItem[] {
  const assets = readAssets(paths, Infinity);
  advisories.push(...assets.advisories);
  const jobs = readStoreJobs(paths, advisories);
  const results = readGenerations(paths, assets.value, advisories, jobs, jobs.length)?.jobs ?? [];
  const gallery = readGallery(paths, jobs, readMedia(paths, true).media, advisories, results, true);
  const items = new Map<string, MediaItem>();
  const raw = new Map(jobs.map((job) => [job.operationId, job]));
  for (const job of results) {
    const original = raw.get(job.id);
    const outputs = [...(job.output ? [job.output] : []), ...(original ? publishedFiles(original, paths) : [])];
    for (const [index, media] of outputs.entries()) {
      const key = media.sha256 ?? media.path;
      if (!items.has(key))
        items.set(key, {
          id: "job:" + job.id + ":" + index,
          album: "generations",
          media,
          registered: true,
          generation: job.id,
          createdAt: job.finishedAt ?? job.createdAt,
          tool: job.provider,
        });
    }
  }
  for (const item of gallery?.items ?? []) {
    const key = item.media.root === "out" ? "out:" + item.media.path : (item.media.sha256 ?? item.media.path);
    const result = items.get(key);
    if (!result) {
      items.set(key, item);
      continue;
    }
    const aliases = [...new Set([item.media.path, ...(item.aliases ?? []), ...(result.aliases ?? [])])].filter(
      (p) => p !== result.media.path,
    );
    if (aliases.length > 8) advisories.push("gallery: alias limit reached.");
    items.set(key, { ...item, ...result, aliases: aliases.slice(0, 8) });
  }
  return [...items.values()];
}

function identity(item: StudioItem) {
  const id =
    item.kind === "decision"
      ? item.decision.id
      : item.kind === "review"
        ? item.step
        : item.kind === "operation"
          ? item.job.id
          : item.item.id;
  return item.project + "|" + item.kind + "|" + id;
}
function searchText(item: StudioItem): string {
  if (item.kind === "material") {
    const { media, aliases, tool, origin, generation, album } = item.item;
    return [media.kind, media.label, media.path, ...(aliases ?? []), tool, origin, generation, album].join(" ");
  }
  if (item.kind === "operation") return [item.job.provider, item.job.endpoint, item.job.state, item.job.step].join(" ");
  return item.kind === "review" ? item.title : item.decision.title;
}
function date(item: StudioItem) {
  switch (item.kind) {
    case "material":
      return item.item.createdAt ?? "";
    case "decision":
      return item.decision.createdAt;
    case "review":
      return "";
    case "operation":
      return item.job.submittedAt ?? "";
  }
}
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

export function studioPage(
  root: string,
  scope: "materials" | "attention" | "operations",
  query: StudioQuery,
  input: ProjectsResponse | string,
): StudioPage {
  const projects = typeof input === "string" ? [{ id: input }] : input.projects;
  const rows: StudioItem[] = [];
  const listed = new Set(projects.map((project) => project.id));
  const omitted = typeof input === "string" ? [] : input.unreadableProjects?.filter((id) => !listed.has(id));
  const incomplete = new Set<string>(omitted);
  const term = query.q?.trim().toLowerCase();
  for (const summary of projects) {
    const project = summary.id;
    const paths = projectPaths(root, project);
    const advisories: string[] = [];
    const add = (item: StudioItem) => {
      if (!StudioItemSchema.safeParse(item).success) {
        incomplete.add(project);
        return;
      }
      if (
        !term ||
        [identity(item), "title" in summary ? summary.title : "", searchText(item)]
          .join(" ")
          .toLowerCase()
          .includes(term)
      )
        rows.push(item);
    };
    try {
      if (scope === "materials") {
        for (const item of materials(paths, advisories)) add({ kind: "material", project, item });
      } else if (scope === "operations") {
        const { money } = readMoney(paths, { allJobs: true });
        if (money.incomplete) incomplete.add(project);
        for (const job of money.jobs) add({ kind: "operation", project, job });
      } else if ("waiting" in summary) {
        if (summary.manualReview && summary.step)
          add({ kind: "review", project, step: summary.step, title: summary.stepTitle ?? summary.step });
        if (summary.waiting) {
          const waiting = summary.waiting > 64 ? waitingWithAdvisories(paths) : undefined;
          if (waiting) advisories.push(...waiting.advisories);
          const decisions =
            waiting?.decisions ?? (typeof input === "string" ? [] : input.waiting.filter((d) => d.project === project));
          const complete = decisions.length + Number(!!summary.manualReview) >= summary.waiting;
          for (const decision of complete ? decisions : waitingWithAdvisories(paths).decisions)
            add({ kind: "decision", project, decision });
        }
      }
    } catch {
      incomplete.add(project);
    }
    if (advisories.length) incomplete.add(project);
  }
  rows.sort((a, b) => date(b).localeCompare(date(a)) || identity(a).localeCompare(identity(b)));
  const index = query.cursor ? rows.findIndex((item) => digest(identity(item)) === query.cursor) : -1;
  const start = index + 1;
  const items = rows.slice(start, start + query.limit);
  return StudioPageSchema.parse({
    v: 1,
    items,
    total: rows.length,
    incomplete: [...incomplete],
    next: start + items.length < rows.length ? digest(identity(items.at(-1)!)) : null,
    ...(query.cursor && index === -1 ? { reset: true } : {}),
  });
}
