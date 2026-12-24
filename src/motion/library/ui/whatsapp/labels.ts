import type { MacLabel, MacLocale } from "../macos/locale";

/**
 * Every fixed label of the `whatsapp-mac` replica in English and Russian. `source` is `<table>#<key>`:
 *
 * | Table | Where |
 * |---|---|
 * | WA | WhatsApp for Mac 26.49.75, Contents/Resources/<lang>.lproj/Localizable.localite.values: the English and Russian files hold the same 25,451 strings in the same order, so a string's Russian is the one at its index. The key here is the English string; read 2026-12-24 |
 *
 * WhatsApp names the Updates tab «Актуальное» and starred messages «Избранные» in Russian.
 */
const L = (en: string, ru: string): MacLabel => ({ en, ru, source: `WA#${en}` });

export const WA_LABELS = {
  chats: L("Chats", "Чаты"),
  updates: L("Updates", "Актуальное"),
  communities: L("Communities", "Сообщества"),
  calls: L("Calls", "Звонки"),
  more: L("More", "Ещё"),
  starred: L("Starred", "Избранные"),
  search: L("Search", "Поиск"),
  you: L("You", "Вы"),
  contactInfo: L("Click for contact info", "Нажмите, чтобы открыть данные контакта"),
  groupInfo: L("Click for group info", "Нажмите, чтобы открыть данные группы"),
  encryptedLead: L("Your personal messages are ", "Ваши личные сообщения защищены "),
  encryptedLink: L("end-to-end encrypted", "сквозным шифрованием"),
} as const;

/** "Version 2.26.49.75" / «Версия 2.26.49.75» (WA#Version %@). */
export const versionLine = (version: string, locale: MacLocale) =>
  locale === "ru" ? `Версия ${version}` : `Version ${version}`;
