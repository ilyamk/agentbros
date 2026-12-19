import type { MacLocale } from "../macos/locale";
import type { MacFinderProps } from "../MacFinder";

/**
 * Example content for the walkthrough lessons that end in the Downloads folder: a "Telegram Lite" export folder with a
 * Telegram data export (`DataExport_<date>`: chats, export_results.html, result.json…) and a single-chat export
 * (`ChatExport_<date>`: messages.html, result.json, files, photos), a Google Takeout zip, the OKKO disk image and a
 * Contacts vCard, plus Applications with OKKO next to neutral system apps. Demo names only; nothing from a real Downloads
 * folder. Sidebar labels and tree keys stay English (they are the targets); `locale: "ru"` draws them in Russian.
 *
 * Kind lines in Russian are macOS's own type names (CoreTypes.bundle InfoPlist.loctable "Zip archive" → «Zip-архив»,
 * "disk image" → «образ диска», "HTML text" → «Текст HTML», "Application" → «Программа»; Finder LocalizableMerged
 * NE89 "Folder" → «Папка»). Sizes are left out of the Russian lines: Finder's Russian size format was not verified.
 */

type Entry = NonNullable<MacFinderProps["tree"]>[string][number];

export type FinderDownloadsOptions = {
  /** Export date in folder names, YYYY-MM-DD (default 2026-12-19). */
  date?: string;
  /** Google Takeout archive name (default `takeout-20261219T101500Z-001.zip`). */
  takeout?: string;
  /** Disk image name (default `OKKO.dmg`). */
  dmg?: string;
  /** vCard name (default `Alex Morgan and 312 others.vcf`). */
  vcard?: string;
  /** The app in Applications (default `OKKO`). */
  app?: string;
};

const KIND = {
  folder: { en: "Folder", ru: "Папка" },
  zip: { en: "ZIP archive", ru: "Zip-архив" },
  dmg: { en: "Disk Image", ru: "образ диска" },
  json: { en: "JSON", ru: "JSON" },
  html: { en: "HTML text", ru: "Текст HTML" },
  vcf: { en: "vCard", ru: "vCard" },
  app: { en: "Application", ru: "Программа" },
} as const;

export const finderDownloadsProps = (
  locale: MacLocale = "en",
  options: FinderDownloadsOptions = {},
): MacFinderProps => {
  const date = options.date ?? "2026-12-19";
  const takeout = options.takeout ?? `takeout-${date.replace(/-/g, "")}T101500Z-001.zip`;
  const dmg = options.dmg ?? "OKKO.dmg";
  const vcard = options.vcard ?? "Alex Morgan and 312 others.vcf";
  const app = options.app ?? "OKKO";
  const info = (kind: keyof typeof KIND, size?: string) =>
    locale === "ru" || !size ? KIND[kind][locale] : `${KIND[kind].en} - ${size}`;
  const created = (time: string) => `Today, ${time}`;
  const folder = (name: string, group?: string): Entry => ({ name, kind: "folder", info: info("folder"), group });
  const dataExport = `DataExport_${date}`;
  const chatExport = `ChatExport_${date}`;
  return {
    locale,
    sidebar: [
      {
        title: "Favorites",
        items: [
          { label: "Downloads", icon: "downloads" },
          { label: "Recents", icon: "recents" },
          { label: "Applications", icon: "applications" },
          { label: "Desktop", icon: "desktop" },
          { label: "Documents", icon: "documents" },
        ],
      },
      {
        title: "Locations",
        items: [
          { label: "iCloud Drive", icon: "icloud" },
          { label: "Macintosh HD", icon: "drive" },
          { label: "Network", icon: "network" },
        ],
      },
    ],
    tree: {
      Downloads: [
        { ...folder("Telegram Lite"), group: "Today", created: created("10:42") },
        { name: vcard, kind: "vcf", info: info("vcf", "1.4 MB"), created: created("10:31") },
        { name: takeout, kind: "zip", info: info("zip", "2.1 GB"), created: created("10:15") },
        { name: dmg, kind: "dmg", info: info("dmg", "48.6 MB"), created: created("09:58") },
      ],
      "Downloads/Telegram Lite": [folder(chatExport), folder(dataExport)],
      [`Downloads/Telegram Lite/${dataExport}`]: [
        folder("chats"),
        folder("css"),
        { name: "export_results.html", kind: "html", info: info("html", "24 KB"), created: created("10:42") },
        folder("images"),
        folder("js"),
        folder("lists"),
        folder("profile_pictures"),
        { name: "result.json", kind: "json", info: info("json", "38.2 MB"), created: created("10:42") },
      ],
      [`Downloads/Telegram Lite/${chatExport}`]: [
        folder("files"),
        { name: "messages.html", kind: "html", info: info("html", "312 KB"), created: created("10:40") },
        folder("photos"),
        { name: "result.json", kind: "json", info: info("json", "1.8 MB"), created: created("10:40") },
      ],
      Applications: ["App Store", "Calendar", "Contacts", "Mail", "Notes", app, "Safari", "System Settings"].map(
        (name): Entry => ({ name, kind: "app", info: info("app") }),
      ),
    },
    path: ["Downloads"],
  };
};
