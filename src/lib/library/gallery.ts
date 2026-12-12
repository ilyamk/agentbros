import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { LibraryItem } from "../../motion/library/types";
import direction from "./direction.ru.json";
import { compositionId } from "./paths";

const alternatives: Record<string, string> = {
  straight: "Прямая склейка",
  match: "Склейка по форме",
  captions: "Только субтитры",
  energetic: "Энергичная версия",
  en: "English",
  blender: "Blender · Cycles",
  neutral: "Без обработки",
  focus: "Без перевода фокуса",
  dry: "Один акцент",
  quiet: "Тишина",
};

/** Inline metadata keeps the review copy usable offline even when local fetch is unavailable. */
export function writeGallery(items: LibraryItem[], root = "out/library") {
  const notes: Record<string, string> = direction;
  const gallery = items.map(({ id, title, category, description, tags, formats, usage, overlay }) => ({
    note: notes[id],
    usage,
    subject: overlay?.needsSubject,
    id,
    title,
    category,
    description,
    tags,
    clips: formats.map((format) => {
      const name = compositionId(id, format).slice(4);
      const stem = "motion/" + name;
      const { width, height, hero, frames, audio, role } = JSON.parse(
        readFileSync(path.join(root, stem + ".json"), "utf8"),
      );
      const variants = Object.entries(alternatives).flatMap(([suffix, label]) => {
        const src = "editions/" + name + "-" + suffix + ".mp4";
        if (!existsSync(path.join(root, src))) return [];
        const receipt = path.join(root, src.replace(/\.mp4$/, ".json"));
        const sound = existsSync(receipt) ? JSON.parse(readFileSync(receipt, "utf8")).audio : undefined;
        return [{ label, src, hero, frames, audio: sound ?? (audio && suffix !== "quiet" && suffix !== "captions") }];
      });
      const master = "editions/" + name + "-master.mp4";
      return {
        format,
        role,
        width,
        height,
        hero,
        frames,
        audio,
        src: stem + ".mp4",
        poster: stem + ".jpg",
        variants,
        master: existsSync(path.join(root, master)) ? master : undefined,
      };
    }),
  }));
  const page = readFileSync("src/lib/library/gallery.html", "utf8");
  const file = path.join(root, "index.html");
  writeFileSync(
    file + ".tmp",
    page.replace("__ITEMS__", () => JSON.stringify(gallery).replaceAll("<", "\\u003c")),
  );
  renameSync(file + ".tmp", file);
  return file;
}
