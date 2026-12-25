import assert from "node:assert/strict";
import test from "node:test";
import { claudeCodeAppDefaults, claudeCodeAppLayout } from "../src/motion/library/ui/ClaudeCodeApp";
import { codexAppDefaults, codexAppLayout } from "../src/motion/library/ui/CodexApp";
import { macFinderDefaults, macFinderLayout } from "../src/motion/library/ui/MacFinder";
import { macSettingsDefaults, macSettingsLayout } from "../src/motion/library/ui/MacSettings";
import { appleMailDefaults, appleMailLayout } from "../src/motion/library/ui/AppleMail";
import { MAIL_LABELS, newMessages, statusLine } from "../src/motion/library/ui/mail/labels";
import { SETTINGS_LABELS } from "../src/motion/library/ui/settings/labels";
import { telegramLiteDefaults, telegramLiteLayout } from "../src/motion/library/ui/TelegramLite";
import { ABOUT_LINES, limitText, TG_LABELS, totalSizeText } from "../src/motion/library/ui/telegram/labels";
import {
  exportRows,
  LIVE_TICKS,
  mediaShown,
  OKKO_TICKS,
  onlyMyOf,
  toggleTick,
} from "../src/motion/library/ui/telegram/model";
import { macContactsDefaults, macContactsLayout } from "../src/motion/library/ui/MacContacts";
import { CONTACTS_LABELS, contactsSelected, vcardName } from "../src/motion/library/ui/contacts/labels";
import { appStoreDefaults, appStoreLayout } from "../src/motion/library/ui/AppStore";
import { resolveAppStore } from "../src/motion/library/ui/appstore/model";
import { APP_STORE_LABELS, ratingsCaption } from "../src/motion/library/ui/appstore/labels";
import { EXPORT_SITES, exportSiteDefaults, exportSiteLayout } from "../src/motion/library/ui/ExportSite";
import { googleTakeoutDefaults, googleTakeoutLayout } from "../src/motion/library/ui/GoogleTakeout";
import { whatsAppMacDefaults, whatsAppMacLayout } from "../src/motion/library/ui/WhatsAppMac";
import { WA_LABELS } from "../src/motion/library/ui/whatsapp/labels";
import { resolveWhatsApp } from "../src/motion/library/ui/whatsapp/model";
import { FINDER_LABELS, finderText } from "../src/motion/library/ui/finder/labels";
import { finderDownloadsProps } from "../src/motion/library/ui/finder/downloads";

const layouts = {
  "macos-finder": (frame: number) => macFinderLayout(macFinderDefaults, frame),
  "codex-app": (frame: number) => codexAppLayout(codexAppDefaults, frame),
  "claude-code-app": (frame: number) => claudeCodeAppLayout(claudeCodeAppDefaults, frame),
  "macos-settings": (frame: number) =>
    macSettingsLayout(
      {
        ...macSettingsDefaults,
        script: [
          { type: "open", at: 30, account: "alex" },
          { type: "toggle", at: 60, target: "switch.notes" },
          { type: "back", at: 100 },
          { type: "navigate", at: 120, pane: "full-disk-access" },
        ],
      },
      frame,
    ),
  "apple-mail": (frame: number) =>
    appleMailLayout(
      {
        ...appleMailDefaults,
        script: [
          { type: "openSheet", at: 20 },
          { type: "showProviders", at: 40 },
          { type: "choose", at: 80, provider: "google" },
          { type: "closeAlert", at: 120 },
        ],
      },
      frame,
    ),
  "telegram-lite": (frame: number) =>
    telegramLiteLayout(
      {
        ...telegramLiteDefaults,
        advancedScroll: 0,
        script: [
          { type: "openSettings", at: 10 },
          { type: "open", at: 30, page: "advanced" },
          { type: "scroll", at: 50, to: "end" },
          { type: "openExport", at: 80 },
          { type: "toggle", at: 100, option: "publicGroups" },
          { type: "startExport", at: 130 },
          { type: "finish", at: 160 },
        ],
      },
      frame,
    ),
  "macos-contacts": (frame: number) =>
    macContactsLayout(
      {
        ...macContactsDefaults,
        total: 313,
        script: [
          { type: "selectAll", at: 20 },
          { type: "openMenu", at: 40 },
          { type: "highlight", at: 50, item: "vcard" },
          { type: "exportVcard", at: 80 },
          { type: "closeSheet", at: 150 },
        ],
      },
      frame,
    ),
  "app-store": (frame: number) =>
    appStoreLayout({ ...appStoreDefaults, script: [{ type: "get", at: 20, duration: 60 }] }, frame),
  "whatsapp-mac": (frame: number) =>
    whatsAppMacLayout(
      {
        ...whatsAppMacDefaults,
        script: [
          { type: "open", at: 20, chat: "jordan" },
          { type: "type", at: 40, text: "See you soon", duration: 20 },
          { type: "send", at: 80 },
        ],
      },
      frame,
    ),
  "google-takeout-ru": (frame: number) =>
    googleTakeoutLayout(
      {
        ...googleTakeoutDefaults,
        locale: "ru",
        script: [
          { type: "deselect", at: 20 },
          { type: "scroll", at: 30, to: "mail", duration: 20 },
          { type: "toggle", at: 60, product: "mail" },
          { type: "next", at: 80 },
          { type: "openSize", at: 100 },
        ],
      },
      frame,
    ),
  "macos-finder-downloads-ru": (frame: number) => macFinderLayout(finderDownloadsProps("ru"), frame),
};

for (const [id, layout] of Object.entries(layouts))
  test(`${id}: target boxes are finite, sized and the same for the same frame in any order`, () => {
    const frames = [0, 45, 90, 179];
    const first = frames.map(layout);
    const again = [...frames].reverse().map(layout).reverse();
    assert.deepEqual(again, first);
    for (const boxes of first) {
      assert.ok(Object.keys(boxes).length > 3);
      for (const [name, [x, y, w, h]] of Object.entries(boxes)) {
        assert.ok([x, y, w, h].every(Number.isFinite), name);
        assert.ok(w > 0 && h > 0, `${name} has a size`);
      }
    }
  });

test("every macOS replica label has English and Russian text and names its .loctable source", () => {
  for (const [table, labels] of Object.entries({ settings: SETTINGS_LABELS, mail: MAIL_LABELS, telegram: TG_LABELS }))
    for (const [table, labels] of Object.entries({
      settings: SETTINGS_LABELS,
      mail: MAIL_LABELS,
      contacts: CONTACTS_LABELS,
      appStore: APP_STORE_LABELS,
      whatsapp: WA_LABELS,
      finder: FINDER_LABELS,
    }))
      for (const [key, label] of Object.entries(labels as Record<string, { en: string; ru: string; source: string }>)) {
        assert.ok(label.en.trim() || key === "signInTail", `${table}.${key}: en`);
        assert.ok(label.ru.trim(), `${table}.${key}: ru`);
        assert.match(label.source, /^[A-Z]+#/, `${table}.${key}: source`);
      }
});

test("Mail's status lines use Russian plural forms", () => {
  assert.equal(statusLine(129, 86, "en"), "129 messages, 86 unread");
  assert.equal(statusLine(1, 1, "ru"), "1 письмо, 1 непрочитанное");
  assert.equal(statusLine(23, 5, "ru"), "23 письма, 5 непрочитанных");
  assert.equal(newMessages(97, "ru"), "97 новых писем");
  assert.equal(newMessages(21, "ru"), "21 новое письмо");
});

test("Mail's sheet and alert: choosing Google raises the alert, whose buttons are the only targets", () => {
  const props = {
    script: [{ type: "choose" as const, at: 10, provider: "google" as const }],
    sheet: "providers" as const,
  };
  assert.ok(appleMailLayout(props, 5)["provider.google"]);
  const alert = appleMailLayout(props, 30);
  assert.ok(alert["alert.openBrowser"] && alert["alert.cancel"]);
  assert.equal(alert["provider.google"], undefined);
  // The Russian alert wraps to more lines and grows.
  const ru = appleMailLayout({ ...props, locale: "ru" }, 30);
  assert.ok(ru.alert![3] > alert.alert![3]);
});

test("Telegram's export dialog: sub-ticks follow their chat type, public ones are forced, media hides with no chats", () => {
  const live = exportRows(LIVE_TICKS, "en").rows;
  // Private groups is ticked by default, so its Only my messages shows; private channels is not.
  assert.ok(live.some((r) => r.kind === "sub" && r.id === "privateGroups"));
  assert.ok(!live.some((r) => r.kind === "sub" && r.id === "privateChannels"));
  const okko = exportRows(OKKO_TICKS, "en").rows;
  for (const id of ["privateGroups", "privateChannels", "publicGroups", "publicChannels"])
    assert.ok(
      okko.some((r) => r.kind === "sub" && r.id === id),
      id,
    );
  assert.equal(onlyMyOf(OKKO_TICKS, "privateGroups"), false);
  assert.equal(onlyMyOf(OKKO_TICKS, "publicGroups"), true);
  assert.deepEqual(toggleTick(OKKO_TICKS, "onlyMy.publicGroups"), OKKO_TICKS);
  let none = LIVE_TICKS;
  for (const id of ["personal", "privateGroups", "music"]) none = toggleTick(none, id);
  assert.equal(mediaShown(none), false);
  assert.ok(!exportRows(none, "en").rows.some((r) => r.kind === "header" && r.id === "media"));
  // Rows are laid out top to bottom without overlap.
  for (let i = 1; i < okko.length; i++) assert.ok(okko[i]!.y >= okko[i - 1]!.y + okko[i - 1]!.h - 0.01);
});

test("Telegram's export targets: Export only with something ticked, and the forced sub-tick is not a target", () => {
  const boxes = telegramLiteLayout({ view: "export", preset: "okko", exportScroll: 300 });
  assert.ok(boxes["export.start"] && boxes["export.cancel"]);
  assert.equal(boxes["export.onlyMy.publicGroups"], undefined);
  const nothing = telegramLiteLayout({
    view: "export",
    ticks: {
      checked: { info: false, contacts: false, stories: false, music: false, personal: false, privateGroups: false },
    },
  });
  assert.equal(nothing["export.start"], undefined);
  assert.ok(telegramLiteLayout({ view: "done" })["done.show"]);
});

test("Telegram's sizes and wrapped help text in both languages", () => {
  assert.equal(limitText(8, "en"), "8 MB");
  assert.equal(limitText(8, "ru"), "8 МБ");
  assert.equal(totalSizeText(61.4, "en"), "61.4 MB");
  assert.equal(totalSizeText(61.4, "ru"), "61,4 МБ");
  for (const [key, lines] of Object.entries(ABOUT_LINES)) {
    assert.ok(lines.en.length > 0 && lines.ru.length > 0, key);
    for (const line of [...lines.en, ...lines.ru]) assert.ok(line.trim() === line && line.length > 0, key);
  }
});

test("Telegram: scrolling to a row id lands on that row in English and Russian, so one script clicks in both", () => {
  for (const locale of ["en", "ru"] as const)
    for (const [to, target] of [
      ["publicGroups", "export.publicGroups"],
      ["privateChannels", "export.onlyMy.privateChannels"],
      ["format", "export.format.json"],
      ["other", "export.other"],
    ] as const) {
      const boxes = telegramLiteLayout({ view: "export", preset: "okko", locale, exportScroll: to });
      assert.ok(boxes[target], `${locale}: ${to} → ${target}`);
    }
  const scripted = telegramLiteLayout(
    { view: "export", preset: "okko", locale: "ru", script: [{ type: "scroll", at: 0, to: "media", duration: 1 }] },
    5,
  );
  assert.ok(scripted["export.photos"]);
  assert.ok(telegramLiteLayout({ view: "advanced", advancedScroll: "exportData" })["advanced.exportData"]);
});

test("Telegram's main menu: Settings is a target and opening Settings closes the menu", () => {
  const menu = telegramLiteLayout({ view: "menu" });
  assert.ok(menu["menu.settings"] && menu["menu.contacts"] && menu["menu.myProfile"]);
  assert.equal(menu["chat.design"], undefined);
  const after = telegramLiteLayout({ view: "menu", script: [{ type: "openSettings", at: 0 }] }, 20);
  assert.ok(after["settings.advanced"]);
  assert.equal(after["menu.settings"], undefined);
});

test("Contacts names the exported vCard after My Card and counts the selection, in both languages", () => {
  assert.equal(vcardName("Alex Morgan", 313, "en"), "Alex Morgan and 312 others");
  assert.equal(vcardName("Alex Morgan", 313, "en", true), "Alex Morgan and 312 others.vcf");
  assert.equal(vcardName("Alex Morgan", 313, "ru"), "Alex Morgan и\u00a0еще 312");
  assert.equal(vcardName("Alex Morgan", 1, "en"), "Alex Morgan");
  assert.equal(contactsSelected(13467, "en"), "13,467 Contacts Selected");
  assert.equal(contactsSelected(13467, "ru"), "Выбрано контактов: 13\u00a0467");
});

test("Contacts: the Export submenu and the save sheet appear as scripted, and the sheet takes the targets", () => {
  const props = {
    script: [
      { type: "openMenu" as const, at: 10 },
      { type: "highlight" as const, at: 20, item: "export" },
      { type: "exportVcard" as const, at: 40 },
    ],
  };
  assert.equal(macContactsLayout(props, 5)["menu.file"], undefined);
  assert.ok(macContactsLayout(props, 15)["menu.file.export"]);
  assert.equal(macContactsLayout(props, 15)["menu.export.vcard"], undefined);
  assert.ok(macContactsLayout(props, 25)["menu.export.vcard"]);
  const sheet = macContactsLayout(props, 60);
  assert.ok(sheet["sheet.save"] && sheet["sheet.name"]);
  assert.equal(sheet["contact.alex-morgan"], undefined);
  // «Сохранить как:» is wider than "Save As:", so the Russian sheet grows.
  assert.ok(macContactsLayout({ ...props, locale: "ru" }, 60).sheet![2] > sheet.sheet![2]);
});

test("App Store's offer goes Get, waiting ring, download ring, Open", () => {
  const input = {
    offer: "get" as const,
    progress: 0,
    script: [{ type: "get" as const, at: 10, wait: 10, duration: 40 }],
  };
  assert.equal(resolveAppStore(input, 5).offer, "get");
  assert.equal(resolveAppStore(input, 15).offer, "waiting");
  const mid = resolveAppStore(input, 40);
  assert.equal(mid.offer, "progress");
  assert.ok(mid.progress > 0 && mid.progress < 1);
  assert.equal(resolveAppStore(input, 70).offer, "open");
  // a click on Open (already installed) does not start another download
  const installed = { ...input, offer: "open" as const };
  assert.equal(resolveAppStore(installed, 30).offer, "open");
  assert.equal(ratingsCaption(26, "ru"), "26 оценок");
  assert.equal(ratingsCaption(21, "ru"), "21 оценка");
  assert.equal(ratingsCaption(26, "en"), "26 Ratings");
  // the Russian buttons are wider than the English ones
  assert.ok(appStoreLayout({ locale: "ru" }).offer![2] > appStoreLayout({}).offer![2]);
});

test("Finder speaks Russian with macOS's own folder names", () => {
  assert.equal(finderText("Downloads", "ru"), "Загрузки");
  assert.equal(finderText("Applications", "ru"), "Программы");
  assert.equal(finderText("Recents", "ru"), "Недавние");
  assert.equal(finderText("Telegram Lite", "ru"), "Telegram Lite");
  const tree = finderDownloadsProps("en").tree as Record<string, { name: string }[]>;
  const names = tree.Downloads!.map((e) => e.name);
  assert.ok(names.includes("Telegram Lite") && names.includes("OKKO.dmg"));
  assert.ok(names.some((n) => /^takeout-.*\.zip$/.test(n)));
  assert.ok(tree["Downloads/Telegram Lite"]!.some((e) => e.name.startsWith("DataExport_")));
});

test("app-store draws placeholders unless given the store's artwork", () => {
  assert.deepEqual(appStoreDefaults.previews, []);
  assert.equal(appStoreDefaults.icon, undefined);
});

test("whatsapp-mac: opening clears the count, a draft is typed, sent and read, a reply lands", () => {
  const chats = whatsAppMacDefaults.chats.map((c) => (c.id === "jordan" ? { ...c, unread: 2 } : c));
  const input = {
    chats,
    now: "11:00",
    script: [
      { type: "open" as const, at: 10, chat: "jordan" },
      { type: "type" as const, at: 20, text: "On my way", duration: 9 },
      { type: "send" as const, at: 40 },
      { type: "read" as const, at: 50 },
      { type: "receive" as const, at: 60, text: "Great" },
      { type: "receive" as const, at: 70, text: "Hello", chat: "sam" },
    ],
  };
  assert.equal(resolveWhatsApp(input, 5).unread.jordan, 2);
  assert.equal(resolveWhatsApp(input, 12).unread.jordan, 0);
  assert.equal(resolveWhatsApp(input, 24).draft, "On m");
  const count = chats.find((c) => c.id === "jordan")!.messages.length;
  const sent = resolveWhatsApp(input, 45);
  assert.equal(sent.draft, "");
  assert.deepEqual([sent.messages.jordan!.length, sent.messages.jordan!.at(-1)!.read], [count + 1, false]);
  const end = resolveWhatsApp(input, 90);
  assert.equal(end.messages.jordan!.at(-2)!.read, true);
  assert.equal(end.messages.jordan!.at(-1)!.text, "Great");
  assert.equal(end.unread.sam, 1);
});

test("export sites: every screen's target boxes are finite, inside the page and the same in any order of frames", () => {
  for (const [id, site] of Object.entries(EXPORT_SITES))
    for (const screen of Object.keys(site.screens)) {
      const props = {
        ...exportSiteDefaults,
        site: id as keyof typeof EXPORT_SITES,
        script: [{ type: "go" as const, at: 20, screen }],
      };
      const boxes = exportSiteLayout(props, 60);
      exportSiteLayout(props, 0);
      assert.deepEqual(exportSiteLayout(props, 60), boxes, `${id}/${screen}`);
      for (const [name, [x, y, w, h]] of Object.entries(boxes)) {
        assert.ok([x, y, w, h].every(Number.isFinite), `${id}/${screen}/${name}`);
        assert.ok(
          w > 0 && h > 0 && x >= 0 && y >= 0 && x + w <= props.width && y + h <= props.height,
          `${id}/${screen}/${name} is on the page`,
        );
      }
    }
});

test("export sites: Fireflies settings scroll to the API key, which stays masked, and the header stays", () => {
  const props = {
    ...exportSiteDefaults,
    site: "fireflies" as const,
    screen: "meetings",
    script: [
      { type: "click" as const, at: 10, target: "settings" },
      { type: "click" as const, at: 30, target: "mcp" },
      { type: "scroll" as const, at: 60, to: 229, duration: 24 },
    ],
  };
  assert.ok(exportSiteLayout(props, 5).settings);
  assert.ok(exportSiteLayout(props, 20).mcp);
  const before = exportSiteLayout(props, 40);
  const after = exportSiteLayout(props, 100);
  assert.equal(before["key.copy"], undefined, "the key is below the fold until the page scrolls");
  assert.ok(after["key.copy"]);
  assert.deepEqual(exportSiteLayout(props, 40), before);
  const site = EXPORT_SITES.fireflies;
  const texts = site.items.map((item) => item.t ?? "");
  assert.ok(texts.some((text) => /^•{20,}$/.test(text)));
  assert.ok(!texts.some((text) => /[0-9a-f]{8}-[0-9a-f]{4}-/i.test(text)), "no key in the page's data");
});
