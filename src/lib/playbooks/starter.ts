import type { CatalogueItem } from "../library/catalogue";
import { readFileSync } from "node:fs";
import path from "node:path";
import { playbooksRoot } from "./project";
import type { Playbook, PlaybookFormat } from "../../types/playbook";

export function readCatalogue(root = playbooksRoot()) {
  return JSON.parse(readFileSync(path.join(root, "docs/library/catalogue.json"), "utf8")) as {
    items: CatalogueItem[];
    styles?: { id: string }[];
  };
}
export function profileFormats(book: Playbook) {
  return [...new Set(book.profiles?.flatMap((profile) => profile.formats))];
}

export function starterFor(book: Playbook, format: PlaybookFormat) {
  if (!book.starter) return null;
  const changes = book.adaptations?.[format] ?? {};
  const blocks = book.starter.blocks.flatMap((block) => {
    if (!Object.hasOwn(changes, block)) return [block];
    const substitute = changes[block];
    return substitute ? [substitute] : [];
  });
  return { ...book.starter, blocks: [...new Set(blocks)], changes };
}

export function formatProblems(book: Playbook, available: Map<string, readonly string[]>): string[] {
  const errors: string[] = [];
  const formats = profileFormats(book);
  for (const [format, changes] of Object.entries(book.adaptations ?? {})) {
    if (!formats.some((f) => f === format)) errors.push("adaptation outside profiles: " + format);
    for (const block of Object.keys(changes)) {
      if (!book.starter?.blocks.includes(block)) errors.push("adaptation outside starter: " + block);
      if (available.get(block)?.includes(format)) errors.push("redundant adaptation: " + block + " " + format);
    }
  }
  for (const format of formats)
    for (const block of starterFor(book, format)?.blocks ?? []) {
      if (available.has(block) && !available.get(block)?.includes(format))
        errors.push("unsupported starter: " + block + " " + format);
      if (!available.has(block) && !book.starter?.blocks.includes(block)) errors.push("unknown adaptation: " + block);
    }
  return errors;
}
