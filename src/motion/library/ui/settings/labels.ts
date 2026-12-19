import type { MacLabel } from "../macos/locale";

/**
 * Every label of the `macos-settings` replica in English and Russian, from macOS 26's own localisation
 * on the reference Mac (2026-12-19). `source` is `<table>#<key>`; tables:
 *
 * | Table | File |
 * |---|---|
 * | SS | /System/Applications/System Settings.app/Contents/Resources/Localizable.loctable |
 * | SSI | /System/Applications/System Settings.app/Contents/Resources/InfoPlist.loctable |
 * | AUS | /System/Library/PrivateFrameworks/AccountsUISettings.framework/Versions/A/Resources/Localizable.loctable |
 * | SP | /System/Library/ExtensionKit/Extensions/SecurityPrivacyExtension.appex/Contents/Resources/Localizable.loctable |
 * | CCS | /System/Library/ExtensionKit/Extensions/ControlCenterSettings.appex/Contents/Resources/InfoPlist.loctable |
 * | MM | /System/Library/Frameworks/SwiftUI.framework/Versions/A/Resources/MainMenu.loctable |
 *
 * Read with `plutil -convert json -o - <file>` (keys `en`, `ru`). Lists such as "Mail, Contacts,
 * Calendars, and Notes" join the dataclass labels with the CLDR list pattern (`listOf`).
 */
const L = (en: string, ru: string, source: string): MacLabel => ({ en, ru, source });

export const SETTINGS_LABELS = {
  appName: L("System Settings", "Системные настройки", "SSI#CFBundleDisplayName"),
  search: L("Search", "Поиск", "SS#Search"),
  appleAccount: L("Apple Account", "Аккаунт Apple", "SS#Apple Account"),
  family: L("Family", "Семья", "SS#Family"),
  back: L("Back", "Назад", "SS#Back"),
  forward: L("Forward", "Вперед", "SS#Forward"),
  // panes
  internetAccounts: L("Internet Accounts", "Учетные записи интернета", "SS#Internet Accounts"),
  privacy: L("Privacy & Security", "Конфиденциальность и безопасность", "SS#Privacy & Security"),
  fullDiskAccess: L("Full Disk Access", "Доступ к диску", "SP#ALL_FILES"),
  calendarsPane: L("Calendars", "Календари", "SP#CALENDARS"),
  fdaSummary: L(
    "Allow the applications below to access data like Mail, Messages, Safari, Home, Time Machine backups, and certain administrative settings for all users on this Mac.",
    "Разрешить этим приложениям доступ к данным Почты, Сообщений, Safari, Дома, резервным копиям Time Machine и некоторым административным настройкам для всех пользователей этого Mac.",
    "SP#ALL_FILES_SUMMARY",
  ),
  calendarsSummary: L(
    "Allow the applications below to access your calendars.",
    "Разрешить этим приложениям доступ к Вашим календарям.",
    "SP#CALENDARS_SUMMARY",
  ),
  fullAccess: L("Full Access", "Полный доступ", "SP#FULL ACCESS"),
  options: L("Options…", "Параметры…", "SP#OPTIONS…"),
  addAccount: L("Add Account…", "Добавить аккаунт…", "AUS#ADD_ACCOUNT_BUTTON_LABEL"),
  deleteAccount: L("Delete Account…", "Удалить учетную запись…", "AUS#DELETE_ACCOUNT_BUTTON"),
  details: L("Details…", "Подробнее…", "AUS#DETAILS_BUTTON_TITLE"),
  // dataclasses (account page switches and the account rows' summaries)
  mail: L("Mail", "Почта", "AUS#MAIL_DATACLASS"),
  contacts: L("Contacts", "Контакты", "AUS#CONTACTS_DATACLASS"),
  calendars: L("Calendars", "Календари", "AUS#CALENDARS_DATACLASS"),
  notes: L("Notes", "Заметки", "AUS#NOTES_DATACLASS"),
  reminders: L("Reminders", "Напоминания", "AUS#REMINDERS_DATACLASS"),
  iCloudDrive: L("iCloud Drive", "iCloud\u00a0Drive", "AUS#UBIQUITY_DATACLASS"),
  safari: L("Safari", "Safari", "AUS#BOOKMARKS_DATACLASS"),
  messages: L("Messages", "Сообщения", "AUS#MESSAGES_DATACLASS"),
  news: L("News", "News", "AUS#NEWS_DATACLASS"),
  wallet: L("Wallet", "Wallet", "AUS#SHOEBOX_DATACLASS"),
  findMyMac: L("Find My Mac", "Найти Mac", "AUS#DEVICELOCATOR_DATACLASS (mac)"),
  stocks: L("Stocks", "Акции", "AUS#STOCKS_DATACLASS"),
  freeform: L("Freeform", "Freeform", "AUS#BOARDS_DATACLASS"),
  iCloudPhotos: L("iCloud Photos", "Фото iCloud", "AUS#CLOUDPHOTOS_DATACLASS"),
  home: L("Home", "Дом", "AUS#HOME_DATACLASS"),
  keychain: L("Keychain", "Связка ключей", "AUS#KEYCHAINSYNC_DATACLASS"),
  siri: L("Siri", "Siri", "AUS#SIRI_DATACLASS"),
  // menu bar
  menuEdit: L("Edit", "Правка", "MM#Edit"),
  menuView: L("View", "Вид", "MM#View"),
  menuWindow: L("Window", "Окно", "MM#Window"),
  menuHelp: L("Help", "Справка", "MM#Help"),
} as const;

/** Sidebar panes, top to bottom, in groups. Ids are locale-independent layout names (`sidebar.<id>`). */
export const SIDEBAR_PANES: { id: string; label: MacLabel; icon: string }[][] = [
  [
    { id: "wifi", label: L("Wi-Fi", "Wi\u2011Fi", "SS#Wi-Fi"), icon: "wifi" },
    { id: "bluetooth", label: L("Bluetooth", "Bluetooth", "SS#Bluetooth"), icon: "bluetooth" },
    { id: "network", label: L("Network", "Сеть", "SS#Network"), icon: "network" },
    { id: "vpn", label: L("VPN", "VPN", "SS#VPN"), icon: "vpn" },
    { id: "battery", label: L("Battery", "Аккумулятор", "SS#Battery"), icon: "battery" },
  ],
  [
    { id: "general", label: L("General", "Основные", "SS#General"), icon: "general" },
    {
      id: "accessibility",
      label: L("Accessibility", "Универсальный доступ", "SS#Accessibility"),
      icon: "accessibility",
    },
    { id: "appearance", label: L("Appearance", "Оформление", "SS#Appearance"), icon: "appearance" },
    { id: "desktop-dock", label: L("Desktop & Dock", "Рабочий стол и Dock", "SS#Desktop & Dock"), icon: "dock" },
    { id: "displays", label: L("Displays", "Дисплеи", "SS#Displays"), icon: "displays" },
    { id: "menu-bar", label: L("Menu Bar", "Строка меню", "CCS#CFBundleDisplayName"), icon: "menubar" },
    { id: "spotlight", label: L("Spotlight", "Spotlight", "SS#Search Item"), icon: "spotlight" },
    { id: "wallpaper", label: L("Wallpaper", "Обои", "SS#Wallpaper"), icon: "wallpaper" },
  ],
  [
    { id: "notifications", label: L("Notifications", "Уведомления", "SS#Notifications"), icon: "notifications" },
    { id: "sound", label: L("Sound", "Звук", "SS#Sounds"), icon: "sound" },
    { id: "focus", label: L("Focus", "Фокусирование", "SS#Focus"), icon: "focus" },
    { id: "screen-time", label: L("Screen Time", "Экранное время", "SS#Screen Time"), icon: "screentime" },
  ],
  [
    { id: "lock-screen", label: L("Lock Screen", "Экран блокировки", "SS#Lock Screen"), icon: "lock" },
    { id: "privacy", label: SETTINGS_LABELS.privacy, icon: "privacy" },
    { id: "users", label: L("Users & Groups", "Пользователи и группы", "SS#Users & Groups"), icon: "users" },
  ],
  [
    { id: "internet-accounts", label: SETTINGS_LABELS.internetAccounts, icon: "internet" },
    { id: "game-center", label: L("Game Center", "Game\u00a0Center", "SS#Game Center"), icon: "gamecenter" },
    {
      id: "wallet",
      label: L("Wallet & Apple Pay", "Wallet и Apple\u00a0Pay", "SS#Wallet & Apple Pay"),
      icon: "wallet",
    },
  ],
  [
    { id: "keyboard", label: L("Keyboard", "Клавиатура", "SS#Keyboard"), icon: "keyboard" },
    { id: "mouse", label: L("Mouse", "Мышь", "SS#Mouse"), icon: "mouse" },
    { id: "trackpad", label: L("Trackpad", "Трекпад", "SS#Trackpad"), icon: "trackpad" },
    {
      id: "printers",
      label: L("Printers & Scanners", "Принтеры и сканеры", "SS#Printers & Scanners"),
      icon: "printers",
    },
  ],
];

/** The dataclasses an iCloud account row lists, in the reference's order. */
export const ICLOUD_SERVICES = [
  "iCloudDrive",
  "mail",
  "contacts",
  "calendars",
  "safari",
  "reminders",
  "messages",
  "notes",
  "news",
  "wallet",
  "findMyMac",
  "stocks",
  "freeform",
  "iCloudPhotos",
  "home",
  "keychain",
  "siri",
] as const satisfies readonly (keyof typeof SETTINGS_LABELS)[];

export const DATACLASSES = ["mail", "contacts", "calendars", "notes"] as const;
export type Dataclass = (typeof DATACLASSES)[number];
