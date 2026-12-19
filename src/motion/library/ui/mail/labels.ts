import { grouped, ruPlural, type MacLabel, type MacLocale } from "../macos/locale";

/**
 * Every label of the `apple-mail` replica in English and Russian, from macOS 26's own localisation on the
 * reference Mac (2026-12-19). `source` is `<table>#<key>`; tables:
 *
 * | Table | File |
 * |---|---|
 * | AUS | /System/Library/PrivateFrameworks/AccountsUISettings.framework/Versions/A/Resources/Localizable.loctable (the Add Account sheet and the Google alert) |
 * | MF | /System/Library/PrivateFrameworks/Mail.framework/Versions/A/Resources/MailFramework.loctable |
 * | MC | /System/Library/PrivateFrameworks/MailCore.framework/Versions/A/Resources/MailCore.loctable |
 * | ML | /System/Applications/Mail.app/Contents/Resources/Localizable.loctable |
 * | MM | /System/Applications/Mail.app/Contents/Resources/MainMenu.loctable |
 *
 * Read with `plutil -convert json -o - <file>` (keys `en`, `ru`). Plural strings (`statusLine`,
 * `newMessages`) follow the tables' one/few/many forms. In Russian the sheet's title is "Новый аккаунт"
 * (AUS#ADD_ACCOUNT_TITLE), not Mail's menu item "Добавить учетную запись…".
 */
const L = (en: string, ru: string, source: string): MacLabel => ({ en, ru, source });

export const MAIL_LABELS = {
  appName: L("Mail", "Почта", "MM#624.title"),
  menuFile: L("File", "Файл", "MM#368.title"),
  menuEdit: L("Edit", "Правка", "MM#42.title"),
  menuView: L("View", "Вид", "MM#731.title"),
  menuMailbox: L("Mailbox", "Ящик", "MM#417.title"),
  menuMessage: L("Message", "Письмо", "MM#395.title"),
  menuFormat: L("Format", "Формат", "MM#104.title"),
  menuWindow: L("Window", "Окно", "MM#22.title"),
  menuHelp: L("Help", "Справка", "MM#265.title"),
  favorites: L("Favorites", "Избранное", "ML#FavoritesSectionTitle"),
  allInboxes: L("All Inboxes", "Все входящие", "MF#InboxSpecialMailboxName"),
  flagged: L("Flagged", "Отмеченные флажком", "MF#FlagsSpecialMailboxName"),
  allDrafts: L("All Drafts", "Все черновики", "MF#DraftsSpecialMailboxName"),
  allSent: L("All Sent", "Все отправленные", "MF#SentMessagesSpecialMailboxName"),
  smartMailboxes: L("Smart Mailboxes", "Смарт-ящики", "ML#SmartMailboxesSectionTitlte"),
  inbox: L("Inbox", "Входящие", "MF#InboxMailboxName"),
  noMessage: L("No Message Selected", "Письма не выбраны", "ML#NoSelectionText"),
  downloading: L("Downloading Messages", "Загрузка писем", "MC#ProgressNameDownloadingMessages (other)"),
  // the Add Account sheet
  addAccountTitle: L("Add Account", "Новый аккаунт", "AUS#ADD_ACCOUNT_TITLE"),
  enterEmail: L("Enter your email address", "Введите свой адрес e\u2011mail", "AUS#ENTER_YOUR_EMAIL_ADDRESS"),
  emailPlaceholder: L("user@example.com", "user@example.com", "AUS#EXAMPLE_EMAIL_ADDRESS"),
  signInLead: L(
    "Sign in to your mail account provider\nor ",
    "Войдите в\u00a0учетную запись почты или\u00a0",
    "AUS#SIGN_IN_OR_CHOOSE_MAIL (mac, text before the link)",
  ),
  signInLink: L("choose from a list.", "выберите из\u00a0списка", "AUS#SIGN_IN_OR_CHOOSE_MAIL (mac, the link)"),
  signInTail: L("", ".", "AUS#SIGN_IN_OR_CHOOSE_MAIL (mac, text after the link)"),
  continue: L("Continue", "Продолжить", "AUS#CONTINUE_BUTTON_LABEL"),
  or: L("or", "или", "AUS#OR_MID_ADD_ACCOUNT_SECTION_SEPARATOR"),
  chooseProvider: L("Choose your provider", "Выберите почтовую службу", "AUS#CHOOSE_YOUR_EMAIL_PROVIDER"),
  otherMail: L("Other Mail Account", "Другая учетная запись Почты", "AUS#ADD_OTHER_ACCOUNT_IMAP_OTHER"),
  cancel: L("Cancel", "Отменить", "AUS#CANCEL"),
  // the Google alert
  googleTitle: L(
    "Google requires completing authentication in your web browser.",
    "Для использования учетной записи Google требуется завершить аутентификацию в веб-браузере.",
    "AUS#GOOGLE_AUTHENTICATION_REQUIRES_BROWSER",
  ),
  googleBody: L(
    "After authentication, setup will continue in Internet Accounts.",
    "После аутентификации настройка будет продолжена в\u00a0разделе «Учетные записи интернета».",
    "AUS#GOOGLE_AUTHENTICATION_AFTER_AUTHENTICATION",
  ),
  openBrowser: L("Open Browser", "Открыть веб-браузер", "AUS#GOOGLE_AUTHENTICATION_OPEN_BROWSER"),
} as const;

/** The menu bar's menus after the app name, from Mail's own MainMenu (en and ru). */
export const mailMenus = (locale: MacLocale) =>
  (
    ["menuFile", "menuEdit", "menuView", "menuMailbox", "menuMessage", "menuFormat", "menuWindow", "menuHelp"] as const
  ).map((k) => MAIL_LABELS[k][locale]);

/**
 * "129 messages, 16,536 unread" (ML#MessagesStatusFormatWithUnread%1$lu%2$lu): ru one/few/many forms,
 * "%#@messages@, %#@unread@".
 */
export const statusLine = (messages: number, unread: number, locale: MacLocale) => {
  if (locale === "en")
    return `${grouped(messages, "en")} ${messages === 1 ? "message" : "messages"}, ${grouped(unread, "en")} unread`;
  const m = { one: "письмо", few: "письма", many: "писем" }[ruPlural(messages)];
  const u = { one: "непрочитанное", few: "непрочитанных", many: "непрочитанных" }[ruPlural(unread)];
  return `${grouped(messages, "ru")} ${m}, ${grouped(unread, "ru")} ${u}`;
};

/** "97 new messages" (MC#ProgressStatusFoundMessages): ru one/few/many. */
export const newMessages = (n: number, locale: MacLocale) => {
  if (locale === "en") return `${grouped(n, "en")} new ${n === 1 ? "message" : "messages"}`;
  const form = { one: "новое письмо", few: "новых письма", many: "новых писем" }[ruPlural(n)];
  return `${grouped(n, "ru")} ${form}`;
};

export const PROVIDERS = ["icloud", "exchange", "google", "yahoo", "aol", "other"] as const;
export type Provider = (typeof PROVIDERS)[number];
