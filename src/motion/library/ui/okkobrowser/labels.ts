/**
 * OKKO Browser 1.3.0's own strings in both languages, from the product (2026-12-25, compared with captures of
 * 2026-12-27). `newTab` and `omnibox` are Chromium's; the strip button reads "New tab". The `ublock` words are not from a
 * capture: compare the popup of uBlock Origin Lite with a fresh one before relying on them.
 */
export const OKKO_BROWSER_LOCALES = ["en", "ru"] as const;
export type OkkoBrowserLocale = (typeof OKKO_BROWSER_LOCALES)[number];

export const IMPORT_ITEMS = ["history", "bookmarks", "passwords", "searchEngines", "autofill", "openTabs"] as const;
export type ImportItem = (typeof IMPORT_ITEMS)[number];

type Labels = {
  newTab: string;
  omnibox: string;
  search: string;
  reconnect: string;
  import: {
    heading: string;
    lead: string;
    from: string;
    and: string;
    signInAgain: string;
    keychain: string;
    skip: string;
    next: string;
    done: string;
    moving: { history: string; bookmarks: string; passwords: string; other: string };
    /** Row names of the report. */
    items: Record<ImportItem, string>;
    /** The same categories inside a sentence. */
    words: Record<ImportItem, string>;
  };
  ublock: { title: string; label: string; modes: readonly [string, string, string, string] };
};

export const OKKO_BROWSER_LABELS: Record<OkkoBrowserLocale, Labels> = {
  en: {
    newTab: "New tab",
    omnibox: "Search Google or type a URL",
    search: "Search or type an address",
    reconnect: "Reconnect",
    import: {
      heading: "Bring your data with you",
      lead: "Bring bookmarks, history and more from the browser you choose in one step.",
      from: "From",
      and: "and",
      signInAgain: "Sites may ask you to sign in again.",
      keychain: "For passwords, macOS may ask for Keychain access.",
      skip: "Skip",
      next: "Continue",
      done: "Import complete",
      moving: {
        history: "Moving history…",
        bookmarks: "Moving bookmarks…",
        passwords: "Moving sign-ins…",
        other: "Moving data…",
      },
      items: {
        history: "History entries",
        bookmarks: "Bookmarks",
        passwords: "Passwords",
        searchEngines: "Search engines",
        autofill: "Autofill",
        openTabs: "Tabs",
      },
      words: {
        history: "history",
        bookmarks: "bookmarks",
        passwords: "passwords",
        searchEngines: "search engines",
        autofill: "autofill",
        openTabs: "open tabs",
      },
    },
    ublock: {
      title: "uBlock Origin Lite",
      label: "filtering mode",
      modes: ["no filtering", "basic", "optimal", "complete"],
    },
  },
  ru: {
    newTab: "Новая вкладка",
    omnibox: "Введите поисковый запрос или URL",
    search: "Поиск или адрес сайта",
    reconnect: "Подключить заново",
    import: {
      heading: "Перенесите свои данные",
      lead: "Закладки, история и другие данные переедут из выбранного браузера за один шаг.",
      from: "Из",
      and: "и",
      signInAgain: "Сайты могут попросить войти заново.",
      keychain: "Для паролей macOS может запросить доступ к Связке ключей.",
      skip: "Пропустить",
      next: "Продолжить",
      done: "Данные перенесены",
      moving: {
        history: "Переносим историю…",
        bookmarks: "Переносим закладки…",
        passwords: "Переносим входы…",
        other: "Переносим данные…",
      },
      items: {
        history: "Записи истории",
        bookmarks: "Закладки",
        passwords: "Пароли",
        searchEngines: "Поисковые системы",
        autofill: "Автозаполнение",
        openTabs: "Вкладки",
      },
      words: {
        history: "история",
        bookmarks: "закладки",
        passwords: "пароли",
        searchEngines: "поисковые системы",
        autofill: "автозаполнение",
        openTabs: "открытые вкладки",
      },
    },
    ublock: {
      title: "uBlock Origin Lite",
      label: "режим фильтрации",
      modes: ["без фильтрации", "базовый", "оптимальный", "полный"],
    },
  },
};
