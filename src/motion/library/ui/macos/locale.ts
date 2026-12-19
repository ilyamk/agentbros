/**
 * Locales of the macOS replicas. Every label exists in `en` and `ru`; the ru text is macOS's own
 * localisation, read from the system's .loctable files (each table records its source file and key).
 */

export const MAC_LOCALES = ["en", "ru"] as const;
export type MacLocale = (typeof MAC_LOCALES)[number];

/** One label: its English and Russian text and where macOS keeps the Russian one (`file#key`). */
export type MacLabel = { en: string; ru: string; source: string };

export const textOf = (label: MacLabel, locale: MacLocale) => label[locale];

/**
 * A conjunction list as macOS's ListFormatter writes it (ICU/CLDR list patterns, not a loctable):
 * en "Mail, Contacts, Calendars, and Notes", ru "Почта, Контакты, Календари и Заметки".
 */
export const listOf = (items: string[], locale: MacLocale) => {
  if (items.length <= 1) return items.join("");
  if (locale === "ru") return `${items.slice(0, -1).join(", ")} и ${items[items.length - 1]}`;
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
};

/** Grouped integer: en "16,536", ru "16 536" (no-break space, as macOS formats it). */
export const grouped = (n: number, locale: MacLocale) => {
  const s = String(Math.round(Math.abs(n)));
  const sep = locale === "ru" ? "\u00a0" : ",";
  // ru groups only from five digits (CLDR minimumGroupingDigits 2): "4617", "16 536".
  if (locale === "ru" && s.length <= 4) return (n < 0 ? "-" : "") + s;
  return (n < 0 ? "-" : "") + s.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
};

/** Russian plural category of an integer (CLDR): one, few or many. */
export const ruPlural = (n: number): "one" | "few" | "many" => {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return "one";
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return "few";
  return "many";
};
