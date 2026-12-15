/**
 * Preview entry for the Claude Code replica:
 * - `ClaudeCodeRef`: a still at the reference's exact point size (1278 x 898, window at 56,38).
 *   Render with `--props=public/projects/app-replicas/claude-code-ref-props.json` (git-ignored) to
 *   match the reference copy, at `--scale=2` to compare with the retina screenshot.
 * - `ClaudeCodeDemo`: 12 s at 1920 x 1080, window centred, typing, sending, a task list advancing
 *   under an activity row, a streamed reply and an "Edited N files" line.
 */
import React from "react";
import { AbsoluteFill, Composition, registerRoot, useCurrentFrame } from "remotion";
import { ClaudeCodeApp, claudeCodeAppLayout, claudeCodeAppSchema, type ClaudeCodeAppProps } from "../ClaudeCodeApp";

const RefStill: React.FC<ClaudeCodeAppProps> = (props) => (
  <AbsoluteFill style={{ background: "transparent" }}>
    <div style={{ position: "absolute", left: 56, top: 38 }}>
      <ClaudeCodeApp {...props} />
    </div>
  </AbsoluteFill>
);

export const claudeCodeDemoProps: ClaudeCodeAppProps = {
  title: "Dark mode for settings",
  pinned: [
    { label: "Release notes for v2.4", icon: "code", unread: true },
    { label: "Dark mode for settings", icon: "code", selected: true },
  ],
  transcript: [
    {
      type: "text",
      text: "The settings page now loads its sections lazily, and the bundle for `/settings` dropped from 412 kB to 268 kB.",
    },
    { type: "edited", files: 3, added: 58, removed: 41 },
    { type: "new", label: "New" },
  ],
  composer: { text: "", placeholder: "Reply to Claude…", caret: false },
  script: [
    { type: "type", at: 12, text: "Add a dark mode toggle to the settings page and test it", charsPerSecond: 30 },
    { type: "send", at: 82 },
    { type: "running", at: 84, label: "Dark mode for settings", running: true },
    {
      type: "stream",
      at: 96,
      text: "On it. I'll add the toggle, wire it to the theme store and cover it with tests.",
      wordsPerSecond: 14,
    },
    {
      type: "append",
      at: 140,
      item: {
        type: "tasks",
        intro: "Plan for the dark mode toggle:",
        items: [
          { label: "Add a theme field to the settings store", status: "pending" },
          { label: "Toggle under Settings → Appearance", status: "pending" },
          { label: "Follow the system theme by default", status: "pending" },
          { label: "Unit and e2e tests for the toggle", status: "pending" },
        ],
      },
    },
    { type: "task", at: 152, index: 0, status: "in_progress" },
    { type: "activity", at: 152, label: "Reading settings/store.ts", elapsed: 0, until: 296 },
    { type: "task", at: 186, index: 0, status: "completed" },
    { type: "task", at: 188, index: 1, status: "in_progress" },
    { type: "task", at: 222, index: 1, status: "completed" },
    { type: "task", at: 224, index: 2, status: "in_progress" },
    { type: "task", at: 256, index: 2, status: "completed" },
    { type: "task", at: 258, index: 3, status: "in_progress" },
    { type: "task", at: 292, index: 3, status: "completed" },
    { type: "append", at: 300, item: { type: "edited", files: 4, added: 126, removed: 9 } },
    {
      type: "stream",
      at: 312,
      text: "Done. The toggle lives under Settings → Appearance and follows the system theme until changed.",
      wordsPerSecond: 16,
    },
    { type: "running", at: 350, label: "Dark mode for settings", running: false },
  ],
};

/**
 * The window is drawn at its native 1166 x 786 and scaled to fill most of the 1080p frame.
 * Stage px = DEMO_ORIGIN + window px * DEMO_SCALE (layout boxes from claudeCodeAppLayout).
 */
export const DEMO_SCALE = 1.3;
export const DEMO_ORIGIN = { x: (1920 - 1166 * DEMO_SCALE) / 2, y: (1080 - 786 * DEMO_SCALE) / 2 };

const Demo: React.FC<ClaudeCodeAppProps & { showLayout?: boolean }> = ({ showLayout, ...props }) => {
  const frame = useCurrentFrame();
  const boxes = showLayout ? claudeCodeAppLayout(props, frame) : {};
  return (
    <AbsoluteFill
      style={{
        background: "radial-gradient(120% 90% at 30% 20%, #3a3f63 0%, #1d2033 45%, #0d0e15 100%)",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: DEMO_ORIGIN.x,
          top: DEMO_ORIGIN.y,
          transform: `scale(${DEMO_SCALE})`,
          transformOrigin: "0 0",
        }}
      >
        <ClaudeCodeApp {...props} />
        {Object.entries(boxes)
          .filter(([k]) => /^(composer|send|newSession|model|message\.|task\.\d+$|activity)/.test(k))
          .map(([k, [x, y, w, h]]) => (
            <div
              key={k}
              style={{ position: "absolute", left: x, top: y, width: w, height: h, outline: "1px solid #00e5ff" }}
            />
          ))}
      </div>
    </AbsoluteFill>
  );
};

const Root: React.FC = () => (
  <>
    <Composition
      id="ClaudeCodeRef"
      component={RefStill}
      schema={claudeCodeAppSchema}
      defaultProps={claudeCodeAppSchema.parse({})}
      width={1278}
      height={898}
      fps={30}
      durationInFrames={1}
    />
    <Composition
      id="ClaudeCodeDemo"
      component={Demo}
      schema={claudeCodeAppSchema}
      defaultProps={claudeCodeAppSchema.parse(claudeCodeDemoProps)}
      width={1920}
      height={1080}
      fps={30}
      durationInFrames={360}
    />
    {/* QA: the demo with claudeCodeAppLayout boxes outlined in cyan. */}
    <Composition
      id="ClaudeCodeDemoLayout"
      component={Demo}
      defaultProps={{ ...claudeCodeAppSchema.parse(claudeCodeDemoProps), showLayout: true }}
      width={1920}
      height={1080}
      fps={30}
      durationInFrames={360}
    />
  </>
);

registerRoot(Root);
