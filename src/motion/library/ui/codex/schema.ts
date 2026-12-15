import { z } from "zod";

/** Glyphs the sidebar navigation can use. */
export const codexNavIcon = z.enum(["compose", "agent", "review", "plugins", "more", "search", "folder"]);

/** A sidebar chat's trailing state: a spinner while the agent works, a link badge, an unread dot. */
export const codexChatStatus = z.enum(["idle", "running", "link", "unread"]);

const chatSchema = z.object({
  title: z.string().describe("Chat title as shown in the sidebar (fades out when too long)."),
  status: codexChatStatus.default("idle"),
});

const projectSchema = z.object({
  name: z.string().describe("Project (workspace folder) name."),
  open: z.boolean().default(false).describe("Open folders list their chats beneath them."),
  chats: z.array(chatSchema).default([]),
});

const blockSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("paragraph"),
    text: z.string().describe("Inline markup: `code` chips and **bold**."),
  }),
  z.object({ type: z.literal("bullets"), items: z.array(z.string()) }),
  z.object({
    type: z.literal("links"),
    items: z.array(z.string()).describe("Link chips with an image glyph, joined by ·"),
  }),
]);
export type CodexBlock = z.infer<typeof blockSchema>;

const toolIcon = z.enum(["integration", "terminal", "search", "edit"]);

const itemSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("user"), text: z.string() }),
  z.object({
    kind: z.literal("assistant"),
    blocks: z.array(blockSchema),
    meta: z
      .string()
      .nullable()
      .default(null)
      .describe("Time in the copy/feedback row under a finished answer; null hides the row."),
  }),
  z.object({ kind: z.literal("tool"), text: z.string(), icon: toolIcon.default("integration") }),
  z.object({ kind: z.literal("thinking"), label: z.string().default("Thinking") }),
]);
export type CodexItem = z.infer<typeof itemSchema>;

const at = z.number().int().min(0).describe("Frame (30 fps) the event starts.");

/**
 * Timed events, applied in order of `at`. Every state they produce is a pure function of the frame.
 */
export const codexEventSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("type"),
      at,
      text: z.string(),
      charsPerFrame: z.number().positive().default(1.1),
    })
    .describe("Types `text` into the composer character by character with a caret."),
  z
    .object({
      type: z.literal("send"),
      at,
      title: z.string().nullable().default(null).describe("Thread title when sending from the empty state."),
    })
    .describe("Presses send: the composer text becomes a user bubble, the agent starts running (stop button)."),
  z
    .object({ type: z.literal("think"), at, frames: z.number().int().min(1), label: z.string().default("Thinking") })
    .describe("Shows the shimmering Thinking line for `frames` frames."),
  z
    .object({
      type: z.literal("stream"),
      at,
      blocks: z.array(blockSchema),
      wordsPerFrame: z.number().positive().default(0.9),
      meta: z.string().nullable().default(null),
    })
    .describe("Streams an assistant answer word by word; its meta row appears at `finish`."),
  z
    .object({ type: z.literal("tool"), at, text: z.string(), icon: toolIcon.default("integration") })
    .describe("Adds a tool-use line."),
  z
    .object({ type: z.literal("finish"), at })
    .describe("Ends the turn: stop button returns, the active chat's spinner stops, the last answer's meta row shows."),
  z
    .object({ type: z.literal("select"), at, target: z.string() })
    .describe('Selects a sidebar row by chat title or project name; "newChat" opens the empty state.'),
  z
    .object({
      type: z.literal("addChat"),
      at,
      title: z.string(),
      project: z.string().nullable().default(null).describe("Project to add it to; null adds it to Pinned."),
      status: codexChatStatus.default("running"),
      select: z.boolean().default(true),
    })
    .describe("Adds a chat row at the top of a project (or Pinned)."),
  z
    .object({ type: z.literal("status"), at, chat: z.string(), status: codexChatStatus })
    .describe("Changes a sidebar chat's trailing state (running spinner, link, unread)."),
  z
    .object({ type: z.literal("press"), at, target: z.string() })
    .describe("Press feedback on a layout target (e.g. `send`, `newChat`, `sidebar.<label>`)."),
]);
export type CodexEvent = z.infer<typeof codexEventSchema>;

export const codexAppSchema = z.object({
  width: z.number().default(1315).describe("Window width in CSS px (points)."),
  height: z.number().default(830).describe("Window height in CSS px (points)."),
  x: z.number().nullable().default(null).describe("Window left in the stage; null centres it."),
  y: z.number().nullable().default(null).describe("Window top in the stage; null centres it."),
  scale: z.number().positive().default(1),
  shadow: z.boolean().default(true).describe("macOS window shadow around the window."),
  mode: z.enum(["empty", "thread"]).default("thread"),
  appName: z.string().default("Codex"),
  nav: z.array(z.object({ icon: codexNavIcon, label: z.string() })).default([
    { icon: "compose", label: "New chat" },
    { icon: "agent", label: "Agents" },
    { icon: "review", label: "Code Review" },
    { icon: "plugins", label: "Plugins" },
    { icon: "more", label: "More" },
  ]),
  navDividerAfter: z
    .number()
    .int()
    .nullable()
    .default(2)
    .describe("Index of the first nav row under the hairline the scrolled sidebar shows; null for none."),
  pinned: z.array(chatSchema).default([
    { title: "Polish the onboarding flow", status: "running" },
    { title: "Summarise last week's incidents for the team", status: "idle" },
  ]),
  projects: z.array(projectSchema).default([
    { name: "acme-web", open: false, chats: [] },
    {
      name: "notes-app",
      open: true,
      chats: [
        { title: "Audit the settings screen for accessibility", status: "link" },
        { title: "Find alternatives to the charting library", status: "idle" },
        { title: "Speed up the search index rebuild", status: "idle" },
        { title: "Review the sync conflict handling", status: "link" },
      ],
    },
    { name: "design-system", open: false, chats: [] },
    { name: "billing-service", open: false, chats: [] },
    { name: "mobile-shell", open: false, chats: [] },
    {
      name: "docs-site",
      open: true,
      chats: [
        { title: "Write the release notes for 2.4", status: "idle" },
        { title: "Study how competitors document their APIs", status: "idle" },
      ],
    },
  ]),
  selected: z
    .string()
    .nullable()
    .default("Polish the onboarding flow")
    .describe("Highlighted sidebar row: a chat title or project name."),
  user: z
    .object({ name: z.string(), initials: z.string(), color: z.string() })
    .default({ name: "dev", initials: "DV", color: "#58B99D" }),
  title: z.string().default("Polish the onboarding flow").describe("Thread title in the title bar."),
  items: z.array(itemSchema).default([
    {
      kind: "assistant",
      blocks: [
        {
          type: "bullets",
          items: [
            "All 412 unit tests pass; one needed a retry.",
            "All 27 end-to-end checks pass.",
            "TypeScript and ESLint report no errors.",
            "Checked Safari and Chrome, both themes and 130% zoom.",
          ],
        },
        { type: "links", items: ["Welcome screen", "Plan picker", "Invite step"] },
        { type: "paragraph", text: "I have not run a full screen-reader pass on macOS yet." },
        {
          type: "paragraph",
          text: "**Commit** `4be81c2d0` on branch `codex/onboarding-polish`. The working tree is clean. Not merged into `main` yet.",
        },
      ],
      meta: "5:23 PM",
    },
    {
      kind: "user",
      text: "now audit every input, checkbox, select, switch and toggle in the app and make sure each one uses the shared component with all of its states, rules and responsive sizes. if you find gaps or mismatches, fix them, and check that the layout around these controls is tidy with no visual noise anywhere. our quality bar for components is shadcn",
    },
    {
      kind: "assistant",
      blocks: [
        {
          type: "paragraph",
          text: "I'll start with the shared components and check how forms, filters and settings use them. For the visual review I'll use the `page-composition` skill. I'll also look at narrow panels, long labels, larger text and keyboard control.",
        },
      ],
      meta: null,
    },
    { kind: "tool", text: "Used Codegraph integration, ran commands", icon: "integration" },
    { kind: "thinking", label: "Thinking" },
  ]),
  workspace: z.string().default("acme-web").describe("Workspace named in the empty-state headline."),
  headline: z
    .string()
    .default("What should we build in {workspace}?")
    .describe("Empty-state headline; {workspace} is underlined with a dotted rule."),
  suggestion: z.string().nullable().default("Retry the sync queue when one malformed record keeps failing"),
  environment: z.string().default("This computer").describe("First chip on the empty-state tab."),
  placeholder: z
    .object({ empty: z.string(), thread: z.string() })
    .default({ empty: "Do anything", thread: "Work with Codex" }),
  composerText: z.string().default("").describe("Text already in the composer."),
  branchLabel: z.string().default("main").describe("Grey label after + in the empty state."),
  accessLabel: z.string().default("Full access").describe("Orange access label after + in a thread."),
  model: z.string().default("GPT-6.3 Astra"),
  effort: z.string().default("High"),
  scrollback: z
    .number()
    .min(0)
    .default(28000)
    .describe("Height (px) of earlier conversation above the thread; sizes the scrollbar thumb. 0 for a fresh thread."),
  running: z.boolean().default(true).describe("Agent working: stop button and spinner."),
  panelFocused: z.boolean().default(false).describe("Blue focus ring on the right-panel button."),
  debugLayout: z.boolean().default(false).describe("Outline every layout target."),
  script: z.array(codexEventSchema).default([]),
});

export type CodexAppProps = z.input<typeof codexAppSchema>;
export type CodexAppConfig = z.output<typeof codexAppSchema>;
