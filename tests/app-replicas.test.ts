import assert from "node:assert/strict";
import test from "node:test";
import { claudeCodeAppDefaults, claudeCodeAppLayout } from "../src/motion/library/ui/ClaudeCodeApp";
import { codexAppDefaults, codexAppLayout } from "../src/motion/library/ui/CodexApp";
import { macFinderDefaults, macFinderLayout } from "../src/motion/library/ui/MacFinder";

const layouts = {
  "macos-finder": (frame: number) => macFinderLayout(macFinderDefaults, frame),
  "codex-app": (frame: number) => codexAppLayout(codexAppDefaults, frame),
  "claude-code-app": (frame: number) => claudeCodeAppLayout(claudeCodeAppDefaults, frame),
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
