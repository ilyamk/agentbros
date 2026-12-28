import { ruPlural, type MacLabel, type MacLocale } from "../macos/locale";

/**
 * Every label of the `telegram-lite` replica in English and Russian. Telegram Lite is the Mac App Store
 * build of Telegram Desktop, so its strings are Telegram Desktop's. `source` is `<table>#<key>`:
 *
 * | Table | Where |
 * |---|---|
 * | TD | Telegram Desktop `Telegram/Resources/langs/lang.strings` (English) and the Russian pack from translations.telegram.org/ru/tdesktop/export, both read 2026-12-19. The Russian pack is the cloud language pack the app downloads when switched to Russian, so it is the current one for every version |
 * | TL | Telegram Lite 7.4.7's English text as captured on 2026-12-19, where the build's own English differs from today's lang.strings (the key names the string; its Russian is the pack's) |
 * | TS | Telegram Desktop source, not a translated string (marked where used) |
 *
 * The open chat's strings (`lastSeenRecently` to `draft`, and `membersText`) were added 2026-12-25. "last seen
 * recently" and "Write a message..." are as captured that day; the others, and all their Russian, are the strings of
 * the same keys from memory, still to be read from the pack.
 *
 * Russian strings are Telegram's own translation, e.g. the Advanced item "Экспорт данных из Telegram" and
 * the dialog's title "Экспорт данных".
 */
const L = (en: string, ru: string, source: string): MacLabel => ({ en, ru, source });

export const TG_LABELS = {
  // window and chat list
  search: L("Search", "Поиск", "TD#lng_dlg_filter"),
  savedMessages: L("Saved Messages", "Избранное", "TD#lng_saved_messages"),
  setStatus: L("Set Emoji Status", "Установить эмодзи-статус", "TD#lng_menu_set_status"),
  myProfile: L("My Profile", "Мой профиль", "TD#lng_menu_my_profile"),
  newGroup: L("New Group", "Создать группу", "TD#lng_create_group_title"),
  newChannel: L("New Channel", "Создать канал", "TD#lng_create_channel_title"),
  menuContacts: L("Contacts", "Контакты", "TD#lng_menu_contacts"),
  calls: L("Calls", "Звонки", "TD#lng_menu_calls"),
  menuSettings: L("Settings", "Настройки", "TD#lng_menu_settings"),
  nightMode: L("Night Mode", "Ночной режим", "TD#lng_menu_night_mode"),
  version: L("Version {version}", "Версия {version}", "TD#lng_settings_current_version"),
  about: L("About", "О программе", "TD#lng_menu_about"),
  selectChat: L("Select a chat to start messaging", "Выберите, кому хотели бы написать", "TD#lng_willbe_history"),
  youJoined: L("You joined this channel", "Вы подписались на канал", "TD#lng_action_you_joined"),
  // An open chat
  lastSeenRecently: L("last seen recently", "был(а) недавно", "TD#lng_status_recently"),
  lastSeenWeek: L("last seen within a week", "был(а) на этой неделе", "TD#lng_status_last_week"),
  lastSeenMonth: L("last seen within a month", "был(а) в этом месяце", "TD#lng_status_last_month"),
  online: L("online", "в сети", "TD#lng_status_online"),
  bot: L("bot", "бот", "TD#lng_status_bot"),
  writeMessage: L("Write a message...", "Написать сообщение...", "TD#lng_message_ph"),
  you: L("You", "Вы", "TD#lng_from_you"),
  draft: L("Draft", "Черновик", "TD#lng_from_draft"),
  // Settings
  settings: L("Settings", "Настройки", "TD#lng_menu_settings"),
  myAccount: L("My Account", "Мой аккаунт", "TD#lng_settings_my_account"),
  notifications: L("Notifications and Sounds", "Уведомления и звуки", "TD#lng_settings_section_notify"),
  privacy: L("Privacy and Security", "Конфиденциальность", "TD#lng_settings_section_privacy"),
  chatSettings: L("Chat Settings", "Настройки чатов", "TD#lng_settings_section_chat_settings"),
  folders: L("Chat Folders", "Папки с чатами", "TL#lng_settings_section_filters"),
  advanced: L("Advanced", "Продвинутые настройки", "TD#lng_settings_advanced"),
  devices: L("Speakers and Camera", "Звук и камера", "TD#lng_settings_section_devices"),
  battery: L("Battery and Animations", "Заряд батареи и анимация", "TD#lng_settings_power_menu"),
  language: L("Language", "Язык", "TD#lng_settings_language"),
  languageName: L("English", "Русский", "TD#lng_language_name"),
  defaultScale: L("Default interface scale", "Масштаб по умолчанию", "TD#lng_settings_default_scale"),
  faq: L("Telegram FAQ", "Вопросы о Telegram", "TD#lng_settings_faq"),
  // Advanced
  dataStorage: L("Data and storage", "Данные и память", "TD#lng_settings_data_storage"),
  connectionType: L("Connection type", "Тип соединения", "TD#lng_settings_connection_type"),
  connectionAuto: L("Default (TCP used)", "по умолчанию (TCP)", "TL#lng_connection_auto ({transport} = TCP)"),
  downloadPath: L("Download path", "Путь для сохранения", "TD#lng_download_path"),
  downloadPathDefault: L("Default folder", "по умолчанию", "TD#lng_download_path_default"),
  manageStorage: L("Manage local storage", "Управление памятью устройства", "TD#lng_settings_manage_local_storage"),
  downloads: L("Downloads", "Загрузки", "TD#lng_downloads_section"),
  askPath: L("Ask download path for each file", "Спрашивать путь для сохранения файла", "TD#lng_download_path_ask"),
  autoDownload: L("Automatic media download", "Автозагрузка медиа", "TD#lng_media_auto_settings"),
  inPrivate: L("In private chats", "В личных чатах", "TD#lng_media_auto_in_private"),
  inGroups: L("In groups", "В группах", "TD#lng_media_auto_in_groups"),
  inChannels: L("In channels", "В каналах", "TD#lng_media_auto_in_channels"),
  titleBar: L("Window title bar", "Название окна", "TD#lng_settings_window_system"),
  showChatName: L("Show chat name", "Показывать название чата", "TD#lng_settings_title_chat_name"),
  showAccount: L("Show active account", "Показывать активный аккаунт", "TD#lng_settings_title_account_name"),
  totalUnread: L("Total unread count", "Счётчик непрочитанных сообщений", "TD#lng_settings_title_total_count"),
  systemIntegration: L("System integration", "Интеграция в систему", "TD#lng_settings_system_integration"),
  trayIcon: L("Show tray icon", "Показывать иконку в трее", "TD#lng_settings_workmode_tray"),
  warnQuit: L(
    "Show warning before quitting with ⌘Q",
    "Оповещение перед выходом с помощью ⌘Q",
    "TD#lng_settings_mac_warn_before_quit ({text} = ⌘Q)",
  ),
  textReplace: L("System text replacements", "Системная автозамена текста", "TD#lng_settings_system_text_replace"),
  restoreWindows: L("Restore last opened windows", "Восстанавливать последние окна", "TD#lng_settings_restore_windows"),
  performance: L("Performance", "Производительность", "TD#lng_settings_performance"),
  hwaccel: L(
    "Hardware accelerated video decoding",
    "Аппаратное кодирование для видео",
    "TD#lng_settings_enable_hwaccel",
  ),
  spellchecker: L("Spell checker", "Проверка орфографии", "TD#lng_settings_spellchecker"),
  systemSpell: L("Use system spell checker", "Системная проверка орфографии", "TD#lng_settings_system_spellchecker"),
  exportData: L("Export Telegram data", "Экспорт данных из Telegram", "TD#lng_settings_export_data"),
  experimental: L("Experimental settings", "Экспериментальные настройки", "TD#lng_settings_experimental"),
  // Export Your Data
  exportTitle: L("Export Your Data", "Экспорт данных", "TD#lng_export_title"),
  info: L("Account information", "Информация об аккаунте", "TD#lng_export_option_info"),
  contacts: L("Contacts list", "Список контактов", "TD#lng_export_option_contacts"),
  stories: L("Story archive", "Архив историй", "TD#lng_export_option_stories"),
  music: L("Music on Profile", "Музыка в профиле", "TL#lng_export_option_profile_music"),
  chatsHeader: L("Chat export settings", "Настройки экспорта", "TD#lng_export_header_chats"),
  personal: L("Personal chats", "Личные чаты", "TD#lng_export_option_personal_chats"),
  bots: L("Bot chats", "Чаты с ботами", "TD#lng_export_option_bot_chats"),
  privateGroups: L("Private groups", "Частные группы", "TD#lng_export_option_private_groups"),
  privateChannels: L("Private channels", "Частные каналы", "TD#lng_export_option_private_channels"),
  publicGroups: L("Public groups", "Публичные группы", "TD#lng_export_option_public_groups"),
  publicChannels: L("Public channels", "Публичные каналы", "TD#lng_export_option_public_channels"),
  onlyMy: L("Only my messages", "Только мои сообщения", "TD#lng_export_option_only_my"),
  mediaHeader: L("Media export settings", "Экспорт вложений", "TD#lng_export_header_media"),
  photos: L("Photos", "Фотографии", "TD#lng_export_option_photos"),
  videos: L("Videos", "Видеозаписи", "TD#lng_export_option_video_files"),
  voice: L("Voice messages", "Голосовые сообщения", "TD#lng_export_option_voice_messages"),
  videoMessages: L("Video messages", "Видеосообщения", "TD#lng_export_option_video_messages"),
  stickers: L("Stickers", "Стикеры", "TD#lng_export_option_stickers"),
  gifs: L("GIFs", "GIF", "TD#lng_export_option_gifs"),
  files: L("Files", "Файлы", "TD#lng_export_option_files"),
  sizeLimit: L("Size limit: {size}", "Ограничение по размеру: {size}", "TD#lng_export_option_size_limit"),
  otherHeader: L("Other", "Другое", "TD#lng_export_header_other"),
  sessions: L("Active sessions", "Активные сеансы", "TD#lng_export_option_sessions"),
  other: L("Miscellaneous data", "Другие данные", "TD#lng_export_option_other"),
  formatHeader: L("Location and format", "Путь для сохранения и формат", "TD#lng_export_header_format"),
  html: L("Human-readable HTML", "Читаемый HTML", "TD#lng_export_option_html"),
  json: L("Machine-readable JSON", "Машиночитаемый JSON", "TD#lng_export_option_json"),
  both: L("Both", "Оба", "TD#lng_export_option_html_and_json"),
  cancel: L("Cancel", "Отмена", "TD#lng_cancel"),
  start: L("Export", "Экспортировать", "TD#lng_export_start"),
  megabytes: L("MB", "МБ", "TD#lng_size_megabytes"),
  // Exporting your data, and done
  progressTitle: L("Exporting your data", "Экспорт данных", "TD#lng_export_progress_title"),
  stateChats: L("Chats", "Чаты", "TD#lng_export_state_chats"),
  progressAbout: L(
    "You can close this window now. Please don't quit Telegram until the data export is completed.",
    "Это окно можно пока закрыть. Пожалуйста, не выходите из Telegram, пока экспорт не завершится.",
    "TD#lng_export_progress",
  ),
  stop: L("Stop", "Остановить", "TD#lng_export_stop"),
  finished: L("Data export completed.", "Экспорт данных завершён.", "TD#lng_export_finished"),
  totalFiles: L("Total files: {amount}", "Всего файлов: {amount}", "TD#lng_export_total_amount"),
  totalSize: L("Total size: {size}", "Общий размер: {size}", "TD#lng_export_total_size"),
  aboutDone: L("Your data was successfully exported.", "Данные экспортированы.", "TD#lng_export_about_done"),
  showData: L("Show my data", "Просмотреть", "TD#lng_export_done"),
} as const;

/** A group's header line: "3 members", "3 участника" (TD#lng_chat_status_members). */
export const membersText = (n: number, locale: MacLocale) =>
  locale === "ru"
    ? `${n} ${{ one: "участник", few: "участника", many: "участников" }[ruPlural(n)]}`
    : `${n} ${n === 1 ? "member" : "members"}`;

/** The app version the references show (main menu footer, 2026-12-08). */
export const TELEGRAM_VERSION = "7.4.7";

/**
 * Help text under an export option, as the lines Telegram wraps it to in the 320 pt column: en as in the
 * references; ru wrapped greedily by the system font's measured advances at the same column (no capture of the
 * Russian dialog exists).
 */
export const ABOUT_LINES: Record<"info" | "contacts" | "stories" | "music" | "sessions" | "other", MacLabelLines> = {
  info: {
    en: ["Your chosen display name, username, phone number", "and profile photos."],
    ru: ["Указанное Вами имя, короткое имя", "пользователя, номер телефона и фотографии", "профиля."],
    source: "TD#lng_export_option_info_about",
  },
  contacts: {
    en: [
      "If you allow access, contacts are continuously synced",
      "with Telegram. You can adjust this in Settings >",
      "Privacy & Security on mobile devices.",
    ],
    ru: [
      "Если Вы разрешаете приложению доступ к",
      "контактам, информация о них постоянно",
      "синхронизируется с Telegram. Отключить",
      "синхронизацию можно с мобильных устройств в",
      "настройках приложения > Конфиденциальность.",
    ],
    source: "TD#lng_export_option_contacts_about",
  },
  stories: {
    en: ["All stories you posted from Telegram mobile apps."],
    ru: ["Все истории, опубликованные Вами в мобильных", "приложениях Telegram."],
    source: "TD#lng_export_option_stories_about",
  },
  music: {
    en: ["All tracks you saved to your playlist."],
    ru: ["Музыка, которую Вы сохранили в свой плейлист."],
    source: "TD#lng_export_option_profile_music_about",
  },
  sessions: {
    en: ["We may store this to display your connected devices", "in Settings > Privacy & Security > Active sessions."],
    ru: [
      "Мы можем хранить эту информацию, чтобы",
      "показывать подключённые Вами устройства в",
      "настройках приложения > Конфиденциальность",
      "> Активные сеансы.",
    ],
    source: "TL#lng_export_option_sessions_about",
  },
  other: {
    en: ["Other types of data not mentioned above (beta)."],
    ru: ["Другие данные, не перечисленные выше (beta)."],
    source: "TD#lng_export_option_other_about",
  },
};

export type MacLabelLines = { en: string[]; ru: string[]; source: string };

/** The progress panel's about text, wrapped as in the 320 pt column. */
export const PROGRESS_ABOUT_LINES: MacLabelLines = {
  en: ["You can close this window now. Please don't quit", "Telegram until the data export is completed."],
  ru: ["Это окно можно пока закрыть. Пожалуйста,", "не выходите из Telegram, пока экспорт не", "завершится."],
  source: "TD#lng_export_progress",
};

export const fill = (text: string, key: string, value: string) => text.replace(`{${key}}`, value);

/** The size limit's "8 MB": whole megabytes (export_view_settings.cpp). */
export const limitText = (megabytes: number, locale: MacLocale) =>
  `${Math.round(megabytes)} ${TG_LABELS.megabytes[locale]}`;

/**
 * "Total size: 412.6 MB": Telegram's FormatSizeText, always one decimal with the system locale's decimal point
 * (en ".", ru ","); under 1 MB it would switch to KB, which a demo export does not reach.
 */
export const totalSizeText = (megabytes: number, locale: MacLocale) => {
  const tenths = Math.floor(Math.max(1, megabytes) * 10);
  const n = `${Math.floor(tenths / 10)}${locale === "ru" ? "," : "."}${tenths % 10}`;
  return `${n} ${TG_LABELS.megabytes[locale]}`;
};

/** The size slider's 100 pseudo-discrete values in MB (SizeLimitByIndex, export_view_settings.cpp). */
export const sizeLimitByIndex = (index: number) => {
  const i = index + 1;
  if (i <= 10) return i;
  if (i <= 30) return 10 + (i - 10) * 2;
  if (i <= 40) return 50 + (i - 30) * 5;
  if (i <= 60) return 100 + (i - 40) * 10;
  if (i <= 70) return 300 + (i - 60) * 20;
  if (i <= 80) return 500 + (i - 70) * 50;
  if (i <= 90) return 1000 + (i - 80) * 100;
  return 2000 + (i - 90) * 200;
};
export const SIZE_VALUE_COUNT = 100;

/** The slider index whose value is nearest `megabytes`. */
export const sizeIndexOf = (megabytes: number) => {
  let best = 0;
  for (let i = 0; i < SIZE_VALUE_COUNT; i++)
    if (Math.abs(sizeLimitByIndex(i) - megabytes) < Math.abs(sizeLimitByIndex(best) - megabytes)) best = i;
  return best;
};

/** The menu bar's menus after the app's name (Telegram Desktop's global_menu_mac.mm: File, Edit, Window). */
export const telegramMenus = (locale: MacLocale) =>
  locale === "ru" ? ["Файл", "Правка", "Окно"] : ["File", "Edit", "Window"];
