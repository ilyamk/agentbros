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
