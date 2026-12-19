import { grouped, type MacLabel, type MacLocale } from "../macos/locale";

/**
 * Every label of the `macos-contacts` replica in English and Russian, from macOS 26's own localisation on the
 * reference Mac (2026-12-19). `source` is `<table>#<key>`; tables:
 *
 * | Table | File |
 * |---|---|
 * | CM | /System/Applications/Contacts.app/Contents/Resources/MainMenu.loctable |
 * | CL | /System/Applications/Contacts.app/Contents/Resources/Localizable.loctable |
 * | AB | /System/Library/PrivateFrameworks/AddressBookCore.framework/Versions/A/Resources/ABStrings.loctable |
 * | CV | /System/Library/Frameworks/Contacts.framework/Versions/A/Resources/CNLabeledValue.loctable |
 * | CU | /System/Library/PrivateFrameworks/ContactsUICore.framework/Versions/A/Resources/Localized.loctable |
 * | CI | /System/Library/Frameworks/ContactsUI.framework/Versions/A/Resources/Localizable.loctable |
 * | SP | /System/Library/Frameworks/AppKit.framework/Versions/C/Resources/NSLocalSavePanel.loctable |
 * | ST | /System/Library/Frameworks/AppKit.framework/Versions/C/Resources/NSDocumentTitlebarPopoverView.loctable |
 *
 * Read with `plutil -convert json -o - <file>` (keys `en_GB` for English where `en` is absent, and `ru`). Note the
 * Russian e-mail label starts with a Cyrillic «е» (CV#_$!<Email>!$_), as macOS writes it. The Edit button's text is
 * inferred: several tables hold "Edit" → «Изменить»; CI#EDIT_TOGGLE is the card's edit toggle.
 */
const L = (en: string, ru: string, source: string): MacLabel => ({ en, ru, source });

export const CONTACTS_LABELS = {
  appName: L("Contacts", "Контакты", "CM#56.title"),
  menuFile: L("File", "Файл", "CM#81.title"),
  menuEdit: L("Edit", "Правка", "CM#205.title"),
  menuView: L("View", "Вид", "CM#295.title"),
  menuCard: L("Card", "Карточка", "CM#1555.title"),
  menuWindow: L("Window", "Окно", "CM#19.title"),
  menuHelp: L("Help", "Справка", "CM#1738.title"),
  selectAll: L("Select All", "Выбрать все", "CM#198.title"),
  // the File menu, top to bottom
  newCard: L("New Card", "Новая карточка", "CM#82.title"),
  newList: L("New List", "Новый список", "CL#NEW_GROUP"),
  newListFromSelection: L("New List From Selection", "Новый список из выбранного", "AB#NEW_GROUP_WITH_MEMBERS"),
  newSmartList: L("New Smart List…", "Новый смарт-список…", "CM#1540.title"),
  newSmartListFromSearch: L(
    "New Smart List from Current Search",
    "Новый смарт-список из текущего поиска",
    "CM#1590.title",
  ),
  close: L("Close", "Закрыть", "CM#73.title"),
  save: L("Save", "Сохранить", "CM#1666.title"),
  import: L("Import…", "Импорт…", "CM#1525.title"),
  exportPdf: L("Export as PDF…", "Экспортировать как PDF…", "CM#1897.title"),
  export: L("Export", "Экспорт", "CM#1712.title"),
  exportVcard: L("Export vCard…", "Экспорт vCard…", "CM#1714.title"),
  archive: L("Contacts Archive…", "Архив Контактов…", "CM#1715.title"),
  print: L("Print…", "Напечатать…", "CM#78.title"),
  // the window
  allContacts: L("All Contacts", "Все контакты", "AB#ALL_CONTACTS"),
  onMyMac: L("On My Mac", "На моем Mac", "CL#ON_MY_MAC"),
  allOnMyMac: L("All on My Mac", "Все на моем Mac", "AB#ON_MY_MAC_ALL_CONTACTS_LABEL"),
  allFormat: L("All %@", "Все %@", "AB#ALL_CONTACTS_LABEL_FORMAT"),
  directories: L("Directories", "Каталоги", "AB#DIRECTORIES_GROUP"),
  search: L("Search", "Поиск", "AB#ALL_CONTACTS_SEARCH_PLACEHOLDER"),
  selectedFormat: L("%@ Contacts Selected", "Выбрано контактов: %@", "AB#X_CONTACTS_SELECTED"),
  edit: L("Edit", "Изменить", "CI#EDIT_TOGGLE"),
  notes: L("Notes", "Заметки", "CU#NOTES_LABEL"),
  mobile: L("mobile", "сотовый", "CV#_$!<Mobile>!$_"),
  work: L("work", "рабочий", "CV#_$!<Work>!$_"),
  home: L("home", "домашний", "CV#_$!<Home>!$_"),
  email: L("email", "е-mail", "CV#_$!<Email>!$_"),
  // the vCard save sheet (File ▸ Export ▸ Export vCard…)
  saveAs: L("Save As:", "Сохранить как:", "SP#100016.title"),
  tags: L("Tags:", "Теги:", "SP#QSn-Y0-Qf0.title"),
  where: L("Where:", "Где:", "ST#220.title"),
  cancel: L("Cancel", "Отменить", "SP#100025.title"),
  saveButton: L("Save", "Сохранить", "SP#100024.title"),
} as const;

/** The menu bar's menus after the app name, from Contacts' own MainMenu (en and ru). */
export const contactsMenus = (locale: MacLocale) =>
  (["menuFile", "menuEdit", "menuView", "menuCard", "menuWindow", "menuHelp"] as const).map(
    (k) => CONTACTS_LABELS[k][locale],
  );

/** "All iCloud" / «Все iCloud» (AB#ALL_CONTACTS_LABEL_FORMAT); On My Mac has its own label. */
export const allOf = (account: string, locale: MacLocale) => CONTACTS_LABELS.allFormat[locale].replace("%@", account);

/** "313 Contacts Selected" / «Выбрано контактов: 313» (AB#X_CONTACTS_SELECTED, the count grouped). */
export const contactsSelected = (n: number, locale: MacLocale) =>
  CONTACTS_LABELS.selectedFormat[locale].replace("%@", grouped(n, locale));

/**
 * The exported vCard's file name, as the save sheet shows it (extension hidden): "Alex Morgan and 312 others" /
 * «Alex Morgan и еще 312» (AB#FILENAME_MULTIPLE_CARDS: en "%@ and %#@n_others@.vcf", "%@ others"; ru "%@ и %#@n_others@",
 * "еще %@" for every plural form, a no-break space after «и»). One card exports under its own name.
 */
export const vcardName = (me: string, total: number, locale: MacLocale, extension = false) => {
  const ext = extension ? ".vcf" : "";
  if (total <= 1) return `${me}${ext}`;
  const others = grouped(total - 1, locale);
  return locale === "ru" ? `${me} и\u00a0еще ${others}${ext}` : `${me} and ${others} others${ext}`;
};
