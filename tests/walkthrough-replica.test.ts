import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { replicaApps } from "../src/lib/walkthrough/replica-host/apps";
import { REPLICA_REGISTRY, replicaMenuBar } from "../src/lib/walkthrough/replica-host/registry";
import { chapterSegments, compileChapter, resolveUrl, type Take } from "../src/lib/walkthrough/time";
import { walkthroughSchema } from "../src/types/walkthrough";

const fixtures = path.resolve("tests/fixtures/walkthrough");
const base = JSON.parse(readFileSync(path.join(fixtures, "walkthrough.json"), "utf8"));
const raw = JSON.parse(readFileSync(path.join(fixtures, "takes-en.json"), "utf8")) as Record<
  string,
  Omit<Take, "file">
>;
const takes = Object.fromEntries(Object.entries(raw).map(([beat, take]) => [beat, { ...take, file: `${beat}.mp3` }]));

const replica = (source: Record<string, unknown>) =>
  walkthroughSchema.safeParse({ ...base, source: { adapter: "replica", viewport: [1315, 830], ...source } });

test("a replica source names its app, and only a replica source does", () => {
  assert.equal(replica({}).success, false);
  assert.equal(replica({ app: "codex" }).success, true);
  assert.equal(walkthroughSchema.safeParse({ ...base, source: { ...base.source, app: "codex" } }).success, false);
});

test("a replica chapter records the host page with the app, its props and the frame rate as page data", () => {
  const parsed = replica({ app: "codex", data: { mode: "empty" } });
  assert.ok(parsed.success);
  const script = parsed.data;
  const chapter = script.chapters[0]!;
  assert.equal(resolveUrl(script, chapter, "en"), "replica:codex");
  const { capture } = compileChapter(script, chapter.id, "en", takes);
  assert.equal(capture.url, "replica:codex");
  assert.deepEqual(capture.data, { app: "codex", fps: capture.fps, props: { mode: "empty" } });
});

test("clicks on replica targets become the app's own events", () => {
  assert.deepEqual(replicaApps.finder.click("sidebar.Downloads", 12), { type: "sidebar", at: 12, label: "Downloads" });
  assert.deepEqual(replicaApps.finder.click("row.2.result.json", 30), {
    type: "select",
    at: 30,
    column: 2,
    name: "result.json",
  });
  assert.deepEqual(replicaApps.finder.click("back", 4), { type: "back", at: 4 });
  assert.deepEqual(replicaApps.codex.click("send", 9), { type: "send", at: 9 });
  assert.deepEqual(replicaApps.codex.click("sidebar.acme-web", 9), { type: "select", at: 9, target: "acme-web" });
  assert.deepEqual(replicaApps["claude-code"].click("send", 5), { type: "send", at: 5 });
  assert.equal(replicaApps["claude-code"].click("model", 5), null);
});

test("the host places every replica at the window's origin without its own shadow", () => {
  assert.deepEqual(replicaApps.codex.fixed({ x: 300, y: 80, shadow: true }), { x: 0, y: 0, shadow: false, scale: 1 });
  assert.equal(replicaApps.finder.fixed({}).shadow, false);
  assert.deepEqual(replicaApps["claude-code"].size({}), [1166, 786]);
});

test("macos-settings and apple-mail: sizes and clicks map to their script events", () => {
  assert.deepEqual(replicaApps["macos-settings"].size({}), [740, 522]);
  assert.deepEqual(replicaApps["apple-mail"].size({}), [1022, 617]);
  const settings = replicaApps["macos-settings"].click;
  assert.deepEqual(settings("sidebar.privacy", 3), { type: "navigate", at: 3, pane: "privacy" });
  assert.deepEqual(settings("account.alex", 3), { type: "open", at: 3, account: "alex" });
  assert.deepEqual(settings("switch.notes", 3), { type: "toggle", at: 3, target: "switch.notes" });
  assert.deepEqual(settings("fda.okko", 3), { type: "toggle", at: 3, target: "fda.okko" });
  assert.deepEqual(settings("back", 3), { type: "back", at: 3 });
  const mail = replicaApps["apple-mail"].click;
  assert.deepEqual(mail("sheet.chooseList", 5), { type: "showProviders", at: 5 });
  assert.deepEqual(mail("provider.google", 5), { type: "choose", at: 5, provider: "google" });
  assert.deepEqual(mail("alert.openBrowser", 5), { type: "closeAlert", at: 5 });
  assert.deepEqual(mail("sheet.cancel", 5), { type: "close", at: 5 });
  assert.deepEqual(mail("message.2", 5), { type: "select", at: 5, message: 2 });
});

test("a localized replica gets the chapter's locale unless its data sets one; others keep their data as is", () => {
  for (const [data, expected] of [
    [{ sheet: "email" }, { sheet: "email", locale: "en" }],
    [{ locale: "ru" }, { locale: "ru" }],
  ] as const) {
    const parsed = replica({ app: "apple-mail", viewport: [1022, 617], data });
    assert.ok(parsed.success);
    const { capture } = compileChapter(parsed.data, parsed.data.chapters[0]!.id, "en", takes);
    assert.deepEqual(capture.data, { app: "apple-mail", fps: capture.fps, props: expected });
  }
});

test("a segment of a localized replica shows its Russian menu bar in a Russian chapter, with the English Dock name", () => {
  const { scenario: _scenario, ...first } = base.chapters[0];
  const parsed = walkthroughSchema.safeParse({
    ...base,
    locales: ["en", "ru"],
    chapters: [
      {
        ...first,
        segments: [
          {
            id: "settings",
            from: base.chapters[0].beats[0].id,
            scenario: "settings",
            source: { adapter: "replica", app: "macos-settings", viewport: [740, 522] },
          },
        ],
      },
    ],
  });
  assert.ok(parsed.success, parsed.success ? "" : parsed.error.message);
  const chapter = parsed.data.chapters[0]!;
  const [en] = chapterSegments(parsed.data, chapter)!;
  const [ru] = chapterSegments(parsed.data, chapter, "ru")!;
  assert.equal(en!.appName, "System Settings");
  assert.equal(ru!.appName, "Системные настройки");
  assert.deepEqual(ru!.menus, ["Правка", "Вид", "Окно", "Справка"]);
  assert.equal(ru!.dock, "System Settings");
});

test("telegram-lite: size, clicks map to its script events, and its Russian menu bar", () => {
  assert.deepEqual(replicaApps["telegram-lite"].size({}), [1005, 726]);
  const click = replicaApps["telegram-lite"].click;
  assert.deepEqual(click("menu", 4), { type: "openMenu", at: 4 });
  assert.deepEqual(click("menu.settings", 4), { type: "openSettings", at: 4 });
  assert.deepEqual(click("settings.advanced", 4), { type: "open", at: 4, page: "advanced" });
  assert.deepEqual(click("advanced.back", 4), { type: "back", at: 4 });
  assert.deepEqual(click("advanced.close", 4), { type: "closeSettings", at: 4 });
  assert.deepEqual(click("advanced.exportData", 4), { type: "openExport", at: 4 });
  assert.deepEqual(click("export.stories", 4), { type: "toggle", at: 4, option: "stories" });
  assert.deepEqual(click("export.onlyMy.privateGroups", 4), { type: "toggle", at: 4, option: "onlyMy.privateGroups" });
  assert.deepEqual(click("export.format.json", 4), { type: "format", at: 4, value: "json" });
  assert.deepEqual(click("export.start", 4), { type: "startExport", at: 4 });
  assert.deepEqual(click("export.cancel", 4), { type: "cancelExport", at: 4 });
  assert.deepEqual(click("done.close", 4), { type: "closeExport", at: 4 });
  assert.deepEqual(click("export.sizeLimit", 4), { type: "press", at: 4, target: "export.sizeLimit" });
  // Every click target the layout offers in the export window maps to an event.
  const boxes = replicaApps["telegram-lite"].layout({ view: "export", preset: "okko" }, 0);
  for (const target of Object.keys(boxes)) assert.ok(click(target, 0), target);
  assert.deepEqual(replicaMenuBar("telegram-lite", "ru"), {
    appName: "Telegram Lite",
    menus: ["Файл", "Правка", "Окно"],
  });
});

test("macos-contacts and app-store: sizes and clicks map to their script events", () => {
  assert.deepEqual(replicaApps["macos-contacts"].size({}), [931, 438]);
  assert.deepEqual(replicaApps["app-store"].size({}), [1180, 724]);
  const contacts = replicaApps["macos-contacts"].click;
  assert.deepEqual(contacts("contact.alex-morgan", 4), { type: "select", at: 4, contact: "alex-morgan" });
  assert.deepEqual(contacts("group.icloud", 4), { type: "group", at: 4, group: "icloud" });
  assert.deepEqual(contacts("menu.file.export", 4), { type: "highlight", at: 4, item: "export" });
  assert.deepEqual(contacts("menu.export.vcard", 4), { type: "exportVcard", at: 4 });
  assert.deepEqual(contacts("sheet.save", 4), { type: "closeSheet", at: 4 });
  assert.deepEqual(replicaApps["app-store"].click("offer", 7), { type: "get", at: 7 });
  // the layouts the host lays its targets over: the sheet's buttons once Export vCard… is chosen
  const sheet = replicaApps["macos-contacts"].layout({ script: [{ type: "exportVcard", at: 0 }] }, 20);
  assert.ok(sheet["sheet.save"] && sheet["sheet.cancel"]);
  assert.ok(replicaApps["app-store"].layout({}, 0).offer);
});

test("Finder, Contacts and the App Store show their Russian menu bars in a Russian chapter", () => {
  for (const [app, viewport, appName, menus] of [
    ["finder", [920, 436], "Finder", ["Файл", "Правка", "Вид", "Переход", "Окно", "Справка"]],
    ["macos-contacts", [931, 438], "Контакты", ["Файл", "Правка", "Вид", "Карточка", "Окно", "Справка"]],
    ["app-store", [1180, 724], "App Store", ["Правка", "Магазин", "Окно", "Справка"]],
    ["whatsapp-mac", [1200, 800], "WhatsApp", ["Файл", "Правка", "Чат", "Звонок", "Вид", "Окно", "Справка"]],
  ] as const) {
    const { scenario: _scenario, ...first } = base.chapters[0];
    const parsed = walkthroughSchema.safeParse({
      ...base,
      locales: ["en", "ru"],
      chapters: [
        {
          ...first,
          segments: [
            {
              id: app,
              from: base.chapters[0].beats[0].id,
              scenario: app,
              source: { adapter: "replica", app, viewport },
            },
          ],
        },
      ],
    });
    assert.ok(parsed.success, parsed.success ? "" : parsed.error.message);
    const [ru] = chapterSegments(parsed.data, parsed.data.chapters[0]!, "ru")!;
    assert.equal(ru!.appName, appName, app);
    assert.deepEqual(ru!.menus, menus, app);
  }
});

test("app-store gets the store's real artwork by default, and the walkthrough's data wins", () => {
  const host = globalThis as { __hostAssets?: string[] };
  try {
    const shipped = ["shared/app-store/telegram-lite/screen-1.jpg", "shared/app-store/telegram-lite/icon.png"];
    host.__hostAssets = shipped;
    const props = replicaApps["app-store"].fixed({});
    // Only the files the host page ships are shown; a missing one is left out (the block draws its placeholder).
    assert.deepEqual(props.previews, ["./public/shared/app-store/telegram-lite/screen-1.jpg"]);
    assert.equal(props.icon, "./public/shared/app-store/telegram-lite/icon.png");
    assert.deepEqual(replicaApps["app-store"].fixed({ previews: [] }).previews, []);
    host.__hostAssets = [];
    assert.equal(replicaApps["app-store"].fixed({}).icon, undefined);
  } finally {
    delete host.__hostAssets;
  }
  // Outside the host page the public/ paths pass through for staticFile.
  assert.equal(replicaApps["app-store"].fixed({}).icon, "shared/app-store/telegram-lite/icon.png");
});

test("the app-store default artwork is a pinned, untracked shared asset", async () => {
  const { loadAssets } = await import("../src/lib/shared-assets");
  const art = loadAssets().filter((asset) => asset.family === "app-store");
  const defaults = REPLICA_REGISTRY["app-store"];
  assert.deepEqual(
    art.map((asset) => asset.target.replace(/^public\//, "")),
    "assets" in defaults ? defaults.assets : [],
  );
  for (const asset of art) assert.ok(asset.sha256 && asset.source.kind === "url", asset.id);
});

test("whatsapp-mac: size, clicks, and the newest message as message.last", () => {
  const app = replicaApps["whatsapp-mac"];
  assert.deepEqual(app.size({}), [1200, 800]);
  assert.deepEqual(app.click("chat.jordan", 4), { type: "open", at: 4, chat: "jordan" });
  assert.deepEqual(app.click("send", 4), { type: "send", at: 4 });
  const boxes = app.layout({ chat: "jordan" }, 0);
  assert.deepEqual(boxes["message.last"], boxes["message.3"]);
});

test("google-takeout: size, and clicks map to its script events", () => {
  const app = replicaApps["google-takeout"];
  assert.deepEqual(app.size({}), [1440, 813]);
  assert.deepEqual(app.click("deselectAll", 4), { type: "deselect", at: 4 });
  assert.deepEqual(app.click("product.mail", 4), { type: "toggle", at: 4, product: "mail" });
  assert.deepEqual(app.click("size.4", 4), { type: "pickSize", at: 4, index: 4 });
});

test("the export sites: a path of clicks reaches the last screen of every site", () => {
  const paths = {
    "linkedin-export": ["feed", ["me", "settings", "dataPrivacy", "download", "larger"], "request"],
    "x-export": ["home", ["more", "settings", "archive"], "password"],
    "facebook-export": ["info", ["export", "create", "profile", "toDevice", "format", "json", "format.save"], "start"],
    "fireflies-export": ["form-end", ["reason.backup", "team.no"], "submit"],
  } as const;
  for (const [id, [screen, clicks, end]] of Object.entries(paths)) {
    const app = replicaApps[id as keyof typeof paths];
    const script: unknown[] = [];
    clicks.forEach((target, i) => {
      assert.ok(app.layout({ screen, script }, i * 10 + 9)[target], `${id}: ${target} is on the screen`);
      script.push(app.click(target, (i + 1) * 10));
    });
    assert.ok(app.layout({ screen, script }, 300)[end], `${id} ends with ${end}`);
  }
});

test("a web page replica stands in a browser window with its site's address", () => {
  for (const id of ["google-takeout", "linkedin-export", "x-export", "facebook-export", "fireflies-export"] as const) {
    const entry: { window?: string; address?: string; appName: string } = REPLICA_REGISTRY[id];
    assert.equal(entry.window, "browser", id);
    assert.ok(entry.address, id);
    assert.equal(entry.appName, "Chrome", id);
  }
});

test("the OKKO Browser's window targets and an open chat map to script events", () => {
  const browser = replicaApps["okko-browser"];
  assert.deepEqual(browser.click("tab.t1", 4), { type: "tab", at: 4, tab: "t1" });
  assert.deepEqual(browser.click("tab.t1.close", 4), { type: "close", at: 4, tab: "t1" });
  assert.deepEqual(browser.click("group.g1", 4), { type: "group", at: 4, group: "g1" });
  assert.deepEqual(browser.click("ublock.mode.0", 4), { type: "ublock", at: 4, mode: 0 });
  assert.equal(browser.click("ublock.popup", 4), null);
  assert.deepEqual(browser.click("newTab", 4), { type: "newTab", at: 4 });

  const telegram = replicaApps["telegram-lite"];
  assert.deepEqual(telegram.click("chat.maya", 4), { type: "open", at: 4, chat: "maya" });
  assert.deepEqual(telegram.click("send", 4), { type: "send", at: 4 });

  const claude = replicaApps["claude-code"];
  assert.deepEqual(claude.click("newSession", 4), { type: "new", at: 4 });
  assert.deepEqual(claude.click("sidebar.New", 4), { type: "new", at: 4 });
});
