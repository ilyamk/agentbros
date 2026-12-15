import type { CodexAppProps } from "../CodexApp";

/** The 12 s demo script: type a prompt in the empty state, send, think, tool lines, a streamed answer, finish. */
const prompt = "Add a dark mode toggle to the settings page and cover it with tests";

export const codexDemoProps: CodexAppProps = {
  mode: "empty",
  running: false,
  selected: "notes-app",
  workspace: "notes-app",
  branchLabel: "main",
  scrollback: 0,
  script: [
    { type: "type", at: 18, text: prompt, charsPerFrame: 1.1 },
    { type: "press", at: 96, target: "send" },
    { type: "send", at: 98, title: "Dark mode toggle for settings" },
    {
      type: "addChat",
      at: 98,
      title: "Dark mode toggle for settings",
      project: "notes-app",
      status: "running",
      select: true,
    },
    { type: "think", at: 104, frames: 40 },
    { type: "tool", at: 144, text: "Read 6 files, searched the theme store", icon: "search" },
    {
      type: "stream",
      at: 160,
      wordsPerFrame: 0.85,
      meta: "5:41 PM",
      blocks: [
        {
          type: "paragraph",
          text: "The settings page reads its colours from `useTheme`, so the toggle only needs a new `appearance` field in the settings store.",
        },
        {
          type: "bullets",
          items: [
            "Added an Appearance row with System, Light and Dark.",
            "The choice persists in `settings.json` and follows the system by default.",
            "Unit and end-to-end tests cover all three states.",
          ],
        },
      ],
    },
    { type: "tool", at: 268, text: "Ran tests: 214 passed", icon: "terminal" },
    {
      type: "stream",
      at: 282,
      wordsPerFrame: 0.9,
      blocks: [{ type: "paragraph", text: "**Done.** The toggle is live under Settings → Appearance." }],
      meta: "5:42 PM",
    },
    { type: "finish", at: 320 },
  ],
};
