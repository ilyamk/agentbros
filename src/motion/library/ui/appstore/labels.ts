import { grouped, ruPlural, type MacLabel, type MacLocale } from "../macos/locale";

/**
 * Every fixed label of the `app-store` replica in English and Russian, from macOS 26's own localisation on the
 * reference Mac (2026-12-19). `source` is `<table>#<key>`; tables:
 *
 * | Table | File |
 * |---|---|
 * | AI | /System/Applications/App Store.app/Contents/Resources/InfoPlist.loctable |
 * | AM | /System/Applications/App Store.app/Contents/Resources/<lang>.lproj/MainMenu.strings |
 * | AL | /System/Applications/App Store.app/Contents/Resources/<lang>.lproj/Localizable.strings |
 * | AK | AppStoreKit's localised strings (the product page, badges and offer buttons) |
 * | CT | /System/Library/CoreServices/CoreTypes.bundle/Contents/Resources/InfoPlist.loctable (app categories) |
 *
 * Badge headings are drawn upper-case, as the page draws them. Strings the reference shows but no table on the Mac
 * holds (the age caption "Years", the language caption "+ 6 More") are served by the store per app: they are props,
 * English by default in both locales.
 */
const L = (en: string, ru: string, source: string): MacLabel => ({ en, ru, source });

export const APP_STORE_LABELS = {
  appName: L("App Store", "App Store", "AI#CFBundleDisplayName"),
  menuEdit: L("Edit", "Правка", "AM#W48-6f-4Dl.title"),
  menuStore: L("Store", "Магазин", "AL#STORE_MENU_TITLE"),
  menuWindow: L("Window", "Окно", "AM#aUF-d1-5bR.title"),
  menuHelp: L("Help", "Справка", "AM#F2S-fz-NVQ.title"),
  search: L("Search", "Поиск", "AK#PAGE_TITLE_SEARCH"),
  discover: L("Discover", "Актуальное", "AK#PAGE_TITLE_DISCOVER"),
  arcade: L("Arcade", "Arcade", "AK#PAGE_TITLE_ARCADE"),
  create: L("Create", "Творчество", "AK#PAGE_TITLE_CREATE"),
  work: L("Work", "Работа", "AK#PAGE_TITLE_WORK"),
  play: L("Play", "Игры", "AK#PAGE_TITLE_PLAY"),
  develop: L("Develop", "Разработка", "AK#PAGE_TITLE_DEVELOP"),
  categories: L("Categories", "Категории", "AK#PAGE_TITLE_CATEGORIES"),
  updates: L("Updates", "Обновления", "AK#PAGE_TITLE_UPDATES"),
  get: L("Get", "Загрузить", "AK#FLOW_PREVIEW_OFFER_ACTION_GET"),
  open: L("Open", "Открыть", "AK#FLOW_PREVIEW_OFFER_ACTION_OPEN"),
  whatsNew: L("What’s New", "Что нового", "AK#PRODUCT_SECTION_MOST_RECENT_VERSION"),
  versionHistory: L("Version History", "История версий", "AK#ACTION_VERSION_HISTORY_SEE_ALL"),
  preview: L("Preview", "Обзор", "AK#PRODUCT_SECTION_SCREENSHOTS_PREVIEW"),
  ageRating: L("Age Rating", "Возраст", "AK#PRODUCT_ACCESSIBILITY_BADGE_AGE_RATING_TITLE"),
  chart: L("Chart", "Рейтинг", "AK#BADGE_CHART_POSITION_HEADING"),
  developer: L("Developer", "Разработчик", "AK#BADGE_DEVELOPER_HEADING"),
  language: L("Language", "Язык", "AK#BADGE_LANGUAGE_HEADING"),
  size: L("Size", "Размер", "AK#BADGE_SIZE_HEADING"),
  megabytes: L("MB", "МБ", "AK#FILE_SIZE_MB_FORMAT"),
  socialNetworking: L("Social Networking", "Социальные сети", "CT#public.app-category.social-networking"),
} as const;

export const appStoreMenus = (locale: MacLocale) =>
  (["menuEdit", "menuStore", "menuWindow", "menuHelp"] as const).map((k) => APP_STORE_LABELS[k][locale]);

/** "26 Ratings" / «26 оценок» (AK stringsdict BADGE_RATING_CAPTION_SHORT_TEMPLATE). */
export const ratingsCaption = (n: number, locale: MacLocale) =>
  locale === "ru"
    ? `${grouped(n, "ru")} ${{ one: "оценка", few: "оценки", many: "оценок" }[ruPlural(n)]}`
    : `${grouped(n, "en")} ${n === 1 ? "Rating" : "Ratings"}`;

/** The chart position: "No. 11" as the English page draws it; «№ 11» (AK#BADGE_CHART_POSITION_NUMBER_SIGN). */
export const chartValue = (n: number, locale: MacLocale) => (locale === "ru" ? `№ ${n}` : `No. ${n}`);

/** "2w ago" / «2 нед назад» (AK#TIME_AGO_WEEKS_AGO). */
export const weeksAgo = (n: number, locale: MacLocale) => (locale === "ru" ? `${n} нед назад` : `${n}w ago`);

/** "Version 7.4.7" / «Версия 7.4.7» (AK#VERSION_STRING_TEMPLATE). */
export const versionLine = (v: string, locale: MacLocale) => (locale === "ru" ? `Версия ${v}` : `Version ${v}`);

/** A decimal as the locale writes it: 609.1 / 609,1. */
export const decimal = (v: number, locale: MacLocale) => {
  const s = String(v);
  return locale === "ru" ? s.replace(".", ",") : s;
};
