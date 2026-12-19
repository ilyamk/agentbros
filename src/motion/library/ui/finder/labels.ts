import type { MacLabel, MacLocale } from "../macos/locale";

/**
 * The Russian text of the `macos-finder` replica, from macOS's own localisation on the reference Mac (2026-12-19).
 * `source` is `<table>#<key>`; tables:
 *
 * | Table | File |
 * |---|---|
 * | SF | /System/Library/CoreServices/SystemFolderLocalizations/ru.lproj/SystemFolderLocalizations.strings (folder names) |
 * | FL | /System/Library/CoreServices/Finder.app/Contents/Resources/<lang>.lproj/LocalizableMerged.strings |
 * | FP | /System/Library/CoreServices/Finder.app/Contents/Resources/<lang>.lproj/ColumnPreview.strings |
 * | FS | /System/Library/CoreServices/Finder.app/Contents/Resources/<lang>.lproj/SlicesAttributeNameOverrides.strings |
 * | FM | /System/Library/CoreServices/Finder.app/Contents/Resources/ru.lproj/MenuBar.strings |
 * | FA | /System/Library/CoreServices/Finder.app/Contents/Applications/Recents.app/Contents/Resources/InfoPlist.loctable |
 *
 * Read with `plutil -convert json -o - <file>`. Sidebar labels stay English in props: they are the tree's keys and the
 * `sidebar.<label>` layout targets, so a walkthrough's targets do not change with the language. Only the drawn text
 * is translated, through `finderText`, which maps the English system name of a folder, section or date group.
 */
const L = (en: string, ru: string, source: string): MacLabel => ({ en, ru, source });

export const FINDER_LABELS = {
  favorites: L("Favorites", "Избранное", "FL#SD8.1"),
  locations: L("Locations", "Места", "FL#SD5"),
  tags: L("Tags", "Теги", "FL#SD8.3"),
  downloads: L("Downloads", "Загрузки", "SF#Downloads"),
  recents: L("Recents", "Недавние", "FA#CFBundleDisplayName"),
  applications: L("Applications", "Программы", "SF#Applications"),
  desktop: L("Desktop", "Рабочий стол", "SF#Desktop"),
  documents: L("Documents", "Документы", "SF#Documents"),
  pictures: L("Pictures", "Изображения", "SF#Pictures"),
  movies: L("Movies", "Фильмы", "SF#Movies"),
  music: L("Music", "Музыка", "SF#Music"),
  network: L("Network", "Сеть", "SF#Network"),
  shared: L("Shared", "Общий доступ", "FL#SD11.4"),
  trash: L("Trash", "Корзина", "FL#N39"),
  today: L("Today", "Сегодня", "FL#GROUP_TODAY"),
  yesterday: L("Yesterday", "Вчера", "FL#GROUP_YESTERDAY"),
  information: L("Information", "Информация", "FP#W7L-LA-s4a.title"),
  showMore: L("Show More", "Показать еще", "FL#PV1"),
  created: L("Created", "Создан", "FL#PV3"),
  modified: L("Modified", "Изменен", "FL#PV4"),
  name: L("Name", "Имя", "FS#kMDItemDisplayName"),
  rotateLeft: L("Rotate Left", "Повернуть влево", "FL#N271"),
  markup: L("Markup", "Разметить", "FL#QK4"),
  more: L("More…", "Еще…", "FL#QK8"),
  menuFile: L("File", "Файл", "FM#83.title"),
  menuEdit: L("Edit", "Правка", "FM#169.title"),
  menuView: L("View", "Вид", "FM#207.title"),
  menuGo: L("Go", "Переход", "FM#210.title"),
  menuWindow: L("Window", "Окно", "FM#300665.title"),
  menuHelp: L("Help", "Справка", "FM#300631.title"),
} as const;

const BY_ENGLISH = new Map<string, MacLabel>(Object.values(FINDER_LABELS).map((l) => [l.en, l]));

/**
 * The drawn text of a sidebar label, section title, folder title or date group in `locale`: macOS's own name when the
 * English text is a system name ("Downloads" → «Загрузки»), else the text as given (user folders, file names).
 */
export const finderText = (text: string, locale: MacLocale) => {
  if (locale === "en") return text;
  // "Today, 09:25" and "Yesterday, 18:02": the date word is localised, the time kept.
  const m = /^(Today|Yesterday)(, .*)$/.exec(text);
  if (m) return `${BY_ENGLISH.get(m[1]!)!.ru}${m[2]}`;
  return BY_ENGLISH.get(text)?.ru ?? text;
};

/** Finder's menu bar menus after "Finder" (en and ru). */
export const finderMenus = (locale: MacLocale) =>
  (["menuFile", "menuEdit", "menuView", "menuGo", "menuWindow", "menuHelp"] as const).map(
    (k) => FINDER_LABELS[k][locale],
  );
