import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { replicaApps } from "../src/lib/walkthrough/replica-host/apps";
import { compileChapter, resolveUrl, type Take } from "../src/lib/walkthrough/time";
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
