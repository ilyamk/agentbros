/**
 * The app replicas a walkthrough can record (`source.adapter: "replica"`, `source.app`), as plain data: no React here,
 * so the script schema (src/types/walkthrough.ts) and the CLIs read it without loading the motion blocks. The adapter
 * that plays each one (component, layout, clicks) is in apps.ts, typed against these ids, so a new id without an
 * adapter does not compile.
 *
 * Adding a replica (docs/walkthroughs.md#app-replicas): build the block in src/motion/library/ui/ from a dated reference
 * screenshot, add one entry here and one adapter in apps.ts, then `pnpm test -- walkthrough-replica`.
 */

export type ReplicaEntry = {
  /** The motion-library block's source files (relative to the repository root): the host page rebuilds when they change. */
  sources: readonly string[];
  /** The app's name, bold in the menu bar while its window is in front, and the name of its Dock icon. */
  appName: string;
  /** The menu bar's menus after the app's name, from the same dated reference as the block. */
  menus: readonly string[];
  /**
   * The window the desktop draws round it: `none` for a native app replica that draws its own chrome (traffic lights,
   * toolbar); `browser` for a web page replica shown in a browser window, with `address` in its bar.
   */
  window: "none" | "browser" | "app";
  /** A web page replica's address, shown in the browser bar. */
  address?: string;
  /** The installed app whose icon stands in the Dock (default: appName); English, as the Dock icon is looked up by it. */
  dockName?: string;
  /**
   * The block takes a `locale` prop ("en" | "ru"): the walkthrough sets it from the chapter's locale unless the
   * source's data sets one, and a Russian chapter's menu bar shows `ru`.
   */
  localized?: true;
  /** The menu bar in Russian, from the app's own MainMenu .loctable. */
  ru?: { appName: string; menus: readonly string[] };
  /**
   * Props the walkthrough gives the replica unless its data sets them (the host applies them), e.g. the store's real
   * artwork. Paths are public/-relative.
   */
  defaults?: Readonly<Record<string, unknown>>;
  /**
   * public/ files the host page ships next to itself (it serves no public/ folder): synced shared assets the defaults
   * name. A missing one is left out and the replica draws its placeholder; build.ts names the sync command.
   */
  assets?: readonly string[];
};

/** Telegram Lite's real Mac App Store artwork (the `app-store` asset family, `pnpm assets:sync --family app-store`). */
const TELEGRAM_LITE = "shared/app-store/telegram-lite";
const TELEGRAM_LITE_PREVIEWS = [1, 2, 3, 4].map((n) => `${TELEGRAM_LITE}/screen-${n}.jpg`);
const TELEGRAM_LITE_ICON = `${TELEGRAM_LITE}/icon.png`;

const ui = (...files: string[]) => files.map((file) => `src/motion/library/ui/${file}`);

/** A web page replica stands in Chrome: its menu bar (Chrome for macOS, 2026-12-25), its Dock icon, a browser window. */
const web = (address: string, ...files: string[]) => ({
  sources: ui(...files),
  appName: "Chrome",
  menus: ["File", "Edit", "View", "History", "Bookmarks", "Profiles", "Tab", "Window", "Help"],
  window: "browser" as const,
  address,
  dockName: "Google Chrome",
  ru: {
    appName: "Chrome",
    menus: ["Файл", "Правка", "Вид", "История", "Закладки", "Профили", "Вкладка", "Окно", "Справка"],
  },
});
const exportSite = (address: string) => web(address, "ExportSite.tsx", "exportsites");

export const REPLICA_REGISTRY = {
  finder: {
    sources: ui("MacFinder.tsx", "finder", "macos/locale.ts"),
    appName: "Finder",
    menus: ["File", "Edit", "View", "Go", "Window", "Help"],
    window: "none",
    localized: true,
    ru: { appName: "Finder", menus: ["Файл", "Правка", "Вид", "Переход", "Окно", "Справка"] },
  },
  codex: {
    sources: ui("CodexApp.tsx", "codex"),
    appName: "Codex",
    menus: ["File", "Edit", "View", "Window", "Help"],
    window: "none",
  },
  "claude-code": {
    sources: ui("ClaudeCodeApp.tsx", "claude-code"),
    appName: "Claude",
    menus: ["File", "Edit", "View", "Window", "Help"],
    window: "none",
  },
  "macos-settings": {
    sources: ui("MacSettings.tsx", "settings", "macos"),
    appName: "System Settings",
    menus: ["Edit", "View", "Window", "Help"],
    window: "none",
    localized: true,
    ru: { appName: "Системные настройки", menus: ["Правка", "Вид", "Окно", "Справка"] },
  },
  "apple-mail": {
    sources: ui("AppleMail.tsx", "mail", "macos", "settings/icons.tsx"),
    appName: "Mail",
    menus: ["File", "Edit", "View", "Mailbox", "Message", "Format", "Window", "Help"],
    window: "none",
    localized: true,
    ru: { appName: "Почта", menus: ["Файл", "Правка", "Вид", "Ящик", "Письмо", "Формат", "Окно", "Справка"] },
  },
  "telegram-lite": {
    sources: ui("TelegramLite.tsx", "telegram", "macos"),
    appName: "Telegram Lite",
    // Telegram Desktop's global_menu_mac.mm; Russian from Telegram's own language pack (lng_mac_menu_*).
    menus: ["File", "Edit", "Window"],
    window: "none",
    localized: true,
    ru: { appName: "Telegram Lite", menus: ["Файл", "Правка", "Окно"] },
  },
  "macos-contacts": {
    sources: ui("MacContacts.tsx", "contacts", "macos", "finder/icons.tsx", "finder/labels.ts"),
    appName: "Contacts",
    menus: ["File", "Edit", "View", "Card", "Window", "Help"],
    window: "none",
    localized: true,
    ru: { appName: "Контакты", menus: ["Файл", "Правка", "Вид", "Карточка", "Окно", "Справка"] },
  },
  "app-store": {
    sources: ui("AppStore.tsx", "appstore", "macos"),
    appName: "App Store",
    menus: ["Edit", "Store", "Window", "Help"],
    window: "none",
    localized: true,
    ru: { appName: "App Store", menus: ["Правка", "Магазин", "Окно", "Справка"] },
    defaults: { previews: TELEGRAM_LITE_PREVIEWS, icon: TELEGRAM_LITE_ICON },
    assets: [...TELEGRAM_LITE_PREVIEWS, TELEGRAM_LITE_ICON],
  },
  "whatsapp-mac": {
    sources: ui("WhatsAppMac.tsx", "whatsapp", "macos", "finder/text.ts"),
    appName: "WhatsApp",
    // Seven menus as on 2026-12-24; Chat and Call are read from the app's strings, not from a picture of the menu bar.
    menus: ["File", "Edit", "Chat", "Call", "View", "Window", "Help"],
    window: "none",
    localized: true,
    ru: { appName: "WhatsApp", menus: ["Файл", "Правка", "Чат", "Звонок", "Вид", "Окно", "Справка"] },
  },
  "google-takeout": { ...web("takeout.google.com", "GoogleTakeout.tsx", "takeout"), localized: true },
  "linkedin-export": exportSite("www.linkedin.com"),
  "facebook-export": exportSite("www.facebook.com"),
  "x-export": exportSite("x.com"),
  "fireflies-export": exportSite("app.fireflies.ai"),
  "okko-browser": {
    sources: ui("OkkoBrowser.tsx", "okkobrowser", "macos"),
    appName: "OKKO Browser",
    // Chromium's menus: the browser keeps them (menu names from Chrome for macOS, 2026-12-25).
    menus: ["File", "Edit", "View", "History", "Bookmarks", "Profiles", "Tab", "Window", "Help"],
    window: "none",
    localized: true,
    ru: {
      appName: "OKKO Browser",
      menus: ["Файл", "Правка", "Вид", "История", "Закладки", "Профили", "Вкладка", "Окно", "Справка"],
    },
  },
} as const satisfies Record<string, ReplicaEntry>;

export type ReplicaApp = keyof typeof REPLICA_REGISTRY;
export const REPLICA_APPS = Object.keys(REPLICA_REGISTRY) as [ReplicaApp, ...ReplicaApp[]];

export const replicaEntry = (app: ReplicaApp): ReplicaEntry => REPLICA_REGISTRY[app];

/** The replica's menu bar name and menus in a locale (English unless the entry has that locale). */
export const replicaMenuBar = (app: ReplicaApp, locale = "en"): { appName: string; menus: string[] } => {
  const entry: ReplicaEntry = REPLICA_REGISTRY[app];
  const own = locale === "ru" ? entry.ru : undefined;
  return { appName: own?.appName ?? entry.appName, menus: [...(own?.menus ?? entry.menus)] };
};
