import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { replicaApps } from "../src/lib/walkthrough/replica-host/apps";
import { replicaMenuBar } from "../src/lib/walkthrough/replica-host/registry";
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
