import assert from "node:assert/strict";
import test from "node:test";
import { claudeCodeAppDefaults, claudeCodeAppLayout } from "../src/motion/library/ui/ClaudeCodeApp";
import { codexAppDefaults, codexAppLayout } from "../src/motion/library/ui/CodexApp";
import { macFinderDefaults, macFinderLayout } from "../src/motion/library/ui/MacFinder";
import { macSettingsDefaults, macSettingsLayout } from "../src/motion/library/ui/MacSettings";
import { appleMailDefaults, appleMailLayout } from "../src/motion/library/ui/AppleMail";
import { MAIL_LABELS, newMessages, statusLine } from "../src/motion/library/ui/mail/labels";
import { SETTINGS_LABELS } from "../src/motion/library/ui/settings/labels";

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
  for (const [table, labels] of Object.entries({ settings: SETTINGS_LABELS, mail: MAIL_LABELS }))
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
