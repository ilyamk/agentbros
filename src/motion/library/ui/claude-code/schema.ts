import { z } from "zod";

/**
 * Props of the Claude desktop app's Code tab replica (dark theme), measured from a dated
 * reference screenshot (2026-12-14, retina 2x). Defaults are neutral, invented content;
 * reference-matching copy lives in a git-ignored props file, never here.
 */

const navIcon = z.enum(["new", "search", "projects", "artifacts", "plugins", "more", "code", "chat"]);

const navItemSchema = z.object({
  icon: navIcon.default("new"),
  label: z.string().default("New"),
  /** A small grey pill after the label, such as "Beta". */
  badge: z.string().nullable().default(null),
});

export const rowSchema = z.object({
  label: z.string().default("Session"),
  /** Leading glyph of a pinned row; session rows in a project group have none. */
  icon: z.enum(["code", "chat", "none"]).default("none"),
  /** Git branch glyph (purple) after the title. */
  branch: z.boolean().default(false),
  /** Number after the branch glyph; null hides it. */
  count: z.number().int().nullable().default(null),
  /** A disclosure chevron before the branch glyph (a row with child sessions). */
  chevron: z.boolean().default(false),
  /** A child row, indented under the row above. */
  indent: z.boolean().default(false),
  selected: z.boolean().default(false),
  /** Unread white dot at the right edge. */
  unread: z.boolean().default(false),
  /** Spinner at the right edge while the session works. Scripts can toggle it. */
  running: z.boolean().default(false),
});

const groupSchema = z.object({
  name: z.string().default("acme-web"),
  rows: z.array(rowSchema).default([]),
});

const taskItemSchema = z.object({
  label: z.string(),
  status: z.enum(["pending", "in_progress", "completed"]).default("pending"),
});

/** One block of the transcript, top to bottom. Text uses `backticks` for inline code. */
export const transcriptItemSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), text: z.string() }),
  z.object({ type: z.literal("user"), text: z.string() }),
  z.object({
    type: z.literal("edited"),
    files: z.number().int().min(1),
    added: z.number().int().min(0),
    removed: z.number().int().min(0),
  }),
  z.object({ type: z.literal("new"), label: z.string().default("New") }),
  z.object({ type: z.literal("tasks"), intro: z.string(), items: z.array(taskItemSchema) }),
  z.object({
    type: z.literal("activity"),
    label: z.string(),
    /** Elapsed seconds shown at the event's start; the timer counts on from here. */
    elapsed: z.number().min(0).default(0),
    /** Draw the thumbnail at the right: a drawn contact sheet, or `thumbnail` if given. */
    showThumbnail: z.boolean().default(true),
    /** Optional public/ path of a thumbnail image, loaded with staticFile(). */
    thumbnail: z.string().nullable().default(null),
  }),
]);

export const scriptEventSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("type"),
      at: z.number().int().min(0),
      text: z.string(),
      charsPerSecond: z.number().positive().default(28),
    })
    .describe("Types `text` into the composer from frame `at`, a character at a time, with a blinking caret."),
  z
    .object({ type: z.literal("send"), at: z.number().int().min(0) })
    .describe(
      "Presses the send button: the composer's text becomes a user message at the transcript's end and the composer clears.",
    ),
  z
    .object({ type: z.literal("append"), at: z.number().int().min(0), item: transcriptItemSchema })
    .describe("Appends any transcript item (edited-files line, New divider, task list, user message, text) at `at`."),
  z
    .object({
      type: z.literal("stream"),
      at: z.number().int().min(0),
      text: z.string(),
      wordsPerSecond: z.number().positive().default(14),
    })
    .describe("Appends an assistant paragraph that streams in word by word from `at`."),
  z
    .object({
      type: z.literal("task"),
      at: z.number().int().min(0),
      /** Index among task-list items in the transcript; -1 is the last task list. */
      list: z.number().int().default(-1),
      index: z.number().int().min(0),
      status: z.enum(["pending", "in_progress", "completed"]),
    })
    .describe("Sets task `index` of a task list to pending, in_progress (spinner) or completed (check)."),
  z
    .object({
      type: z.literal("activity"),
      at: z.number().int().min(0),
      label: z.string(),
      elapsed: z.number().min(0).default(0),
      /** Frame the row disappears (the work finished); null keeps it. */
      until: z.number().int().nullable().default(null),
      showThumbnail: z.boolean().default(true),
      thumbnail: z.string().nullable().default(null),
    })
    .describe(
      "Shows an activity row (animated dots, label, elapsed timer counting up from `elapsed` seconds, thumbnail) at the end of the transcript from `at` until `until`.",
    ),
  z
    .object({
      type: z.literal("running"),
      at: z.number().int().min(0),
      /** Sidebar row label to change (first match in pinned rows, then groups). */
      label: z.string(),
      running: z.boolean().default(true),
    })
    .describe("Turns a sidebar row's running spinner on or off."),
  z
    .object({ type: z.literal("title"), at: z.number().int().min(0), title: z.string() })
    .describe("Changes the window title; in a session opened by `new`, its sidebar row too."),
  z
    .object({
      type: z.literal("new"),
      at: z.number().int().min(0),
      /** Name the session takes with its first message; without it, the message's first line. */
      title: z.string().optional(),
    })
    .describe(
      "Opens a new empty session, as a click on New does: no messages, an empty focused composer, no sidebar row selected. Later events go to it; its first user message gives it a title and a selected sidebar row, first in the folder's group.",
    ),
]);

export const claudeCodeAppSchema = z.object({
  /** Window size in CSS px; the reference window is 1166 x 786. */
  width: z.number().int().min(900).default(1166),
  height: z.number().int().min(600).default(786),
  /** Drop shadow outside the window; the area outside the rounded window stays transparent. */
  shadow: z.boolean().default(true),
  title: z.string().default("Polish checkout flow"),
  nav: z.array(navItemSchema).default([
    { icon: "new", label: "New", badge: null },
    { icon: "search", label: "Search", badge: null },
    { icon: "projects", label: "Projects", badge: "Beta" },
    { icon: "artifacts", label: "Artifacts", badge: null },
    { icon: "plugins", label: "Plugins", badge: null },
    { icon: "more", label: "More", badge: null },
  ]),
  pinnedLabel: z.string().default("Pinned"),
  pinned: z
    .array(rowSchema)
    .default([
      rowSchema.parse({ label: "Release notes for v2.4", icon: "code", unread: true }),
      rowSchema.parse({ label: "Polish checkout flow", icon: "code", selected: true }),
    ]),
  groups: z.array(groupSchema).default([
    {
      name: "acme-web",
      rows: [
        rowSchema.parse({ label: "Onboarding tour for new teams", branch: true, count: 8 }),
        rowSchema.parse({ label: "Uncommitted settings changes", branch: true }),
        rowSchema.parse({ label: "Merge billing fixes into main", branch: true, count: 3 }),
        rowSchema.parse({ label: "Draft pricing page copy", branch: true }),
        rowSchema.parse({ label: "Speed up image uploads", branch: true, count: 2 }),
        rowSchema.parse({ label: "Search filters for the dashboard" }),
        rowSchema.parse({ label: "Weekly metrics email" }),
        rowSchema.parse({ label: "Refactor auth middleware", chevron: true, branch: true, count: 4 }),
        rowSchema.parse({ label: "Session tokens: rotate on login", indent: true }),
        rowSchema.parse({ label: "Dark mode for settings" }),
      ],
    },
  ]),
  account: z
    .object({
      initial: z.string().default("J"),
      name: z.string().default("Jordan"),
      plan: z.string().default("Max"),
      /** Blue activity ring at the footer's right. */
      busy: z.boolean().default(true),
    })
    .default({ initial: "J", name: "Jordan", plan: "Max", busy: true }),
  transcript: z.array(transcriptItemSchema).default([
    {
      type: "text",
      text: "The first checkout test timed out on the payment step, and the stale fixture was already cleared.\nRunning the suite once more.",
    },
    { type: "edited", files: 6, added: 184, removed: 12 },
    { type: "new", label: "New" },
    {
      type: "text",
      text: "The suite passed. The summary card still reads the old tax field, so I switch it to `totals.tax` and rebuild the preview.",
    },
    {
      type: "tasks",
      intro: "Working through the checkout review: layout, validation, copy, tests.",
      items: [
        { label: "Align summary card with the cart grid", status: "completed" },
        { label: "Inline validation for card number and expiry", status: "completed" },
        { label: "Keep the pay button visible on small screens", status: "completed" },
        { label: "Show shipping estimate before address entry", status: "completed" },
        { label: "Replace the coupon modal with an inline field", status: "completed" },
        { label: "Error states for declined payments", status: "completed" },
        { label: "Persist the cart across sign-in", status: "completed" },
        { label: "Tax line reads from totals.tax", status: "completed" },
        { label: "Snapshot tests for every step", status: "completed" },
        { label: "Rebuild preview, run lint and e2e", status: "pending" },
      ],
    },
    { type: "activity", label: "Reading checkout-grid.png", elapsed: 754, showThumbnail: true, thumbnail: null },
  ]),
  composer: z
    .object({
      text: z.string().default("ping me when it's done"),
      placeholder: z.string().default("Reply to Claude…"),
      /** Show the caret at rest (scripts show it while typing). */
      caret: z.boolean().default(false),
    })
    .default({ text: "ping me when it's done", placeholder: "Reply to Claude…", caret: false }),
  footer: z
    .object({
      folder: z.string().default("acme-web"),
      location: z.string().default("Local"),
      branch: z.string().default("feat/checkout-polish"),
      model: z.string().default("Opus 5.5"),
      effort: z.string().default("Medium"),
      /** Fill of the small usage capsule at the far right, 0..1. */
      usage: z.number().min(0).max(1).default(0.62),
    })
    .default({
      folder: "acme-web",
      location: "Local",
      branch: "feat/checkout-polish",
      model: "Opus 5.5",
      effort: "Medium",
      usage: 0.62,
    }),
  /** Timed events at 30 fps, applied in order of `at`. Empty: a still of the props above. */
  script: z.array(scriptEventSchema).default([]),
});

export type ClaudeCodeAppProps = z.input<typeof claudeCodeAppSchema>;
export type ClaudeCodeAppResolved = z.output<typeof claudeCodeAppSchema>;
export type TranscriptItem = z.output<typeof transcriptItemSchema>;
export type ScriptEvent = z.output<typeof scriptEventSchema>;
export type SidebarRow = z.output<typeof rowSchema>;
export type NavItem = z.output<typeof navItemSchema>;
