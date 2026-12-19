/**
 * The app replicas a walkthrough can record (`source.adapter: "replica"`, `source.app`), as plain data: no React here,
 * so the script schema (src/types/walkthrough.ts) and the CLIs read it without loading the motion blocks. The adapter
 * that plays each one (component, layout, clicks) is in apps.ts, typed against these ids, so a new id without an
 * adapter does not compile.
 *
 * Adding a replica (docs/walkthroughs.md#app-replicas): build the block in src/motion/library/ui/ from a dated reference
 * screenshot, add one entry here and one adapter in apps.ts, then `pnpm test -- walkthrough-replica`.
 */

export type ReplicaEntry = {
  /** The motion-library block's source files (relative to the repository root): the host page rebuilds when they change. */
  sources: readonly string[];
  /** The app's name, bold in the menu bar while its window is in front, and the name of its Dock icon. */
  appName: string;
  /** The menu bar's menus after the app's name, from the same dated reference as the block. */
  menus: readonly string[];
  /**
   * The window the desktop draws round it: `none` for a native app replica that draws its own chrome (traffic lights,
   * toolbar); `browser` for a web page replica shown in a browser window, with `address` in its bar.
   */
  window: "none" | "browser" | "app";
  /** A web page replica's address, shown in the browser bar. */
  address?: string;
  /** The installed app whose icon stands in the Dock (default: appName). */
  dockName?: string;
};

const ui = (...files: string[]) => files.map((file) => `src/motion/library/ui/${file}`);

export const REPLICA_REGISTRY = {
  finder: {
    sources: ui("MacFinder.tsx", "finder"),
    appName: "Finder",
    menus: ["File", "Edit", "View", "Go", "Window", "Help"],
    window: "none",
  },
  codex: {
    sources: ui("CodexApp.tsx", "codex"),
    appName: "Codex",
    menus: ["File", "Edit", "View", "Window", "Help"],
    window: "none",
  },
  "claude-code": {
    sources: ui("ClaudeCodeApp.tsx", "claude-code"),
    appName: "Claude",
    menus: ["File", "Edit", "View", "Window", "Help"],
    window: "none",
  },
} as const satisfies Record<string, ReplicaEntry>;

export type ReplicaApp = keyof typeof REPLICA_REGISTRY;
export const REPLICA_APPS = Object.keys(REPLICA_REGISTRY) as [ReplicaApp, ...ReplicaApp[]];

export const replicaEntry = (app: ReplicaApp): ReplicaEntry => REPLICA_REGISTRY[app];
