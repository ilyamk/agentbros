import { RenderInternals, type ensureBrowser } from "@remotion/renderer";

export type InstalledBrowserStatus = Awaited<ReturnType<typeof ensureBrowser>>;
type InstalledBrowserRequest = {
  message: string;
  browserExecutable?: string | null;
  logLevel?: "trace" | "verbose" | "info" | "warn" | "error";
};

/** The internalEnsureBrowser options that use an installed browser and refuse any download. */
export function installedBrowserOptions(options: InstalledBrowserRequest) {
  return {
    browserExecutable: options.browserExecutable ?? null,
    indent: false,
    logLevel: options.logLevel ?? "error",
    chromeMode: "headless-shell",
    preferRequestedVersion: false,
    onBrowserDownload: (): never => {
      throw new Error(options.message);
    },
  } satisfies Parameters<typeof RenderInternals.internalEnsureBrowser>[0];
}

/**
 * Returns the installed Chromium and never downloads one; throws `message` when none is installed.
 *
 * Since Remotion 4.0.547 the public `ensureBrowser()` calls `onBrowserDownload` on every call to ask which version to
 * prefer, even when a browser is already installed, so a callback that throws to forbid downloads fails every time.
 * The internal call with `preferRequestedVersion: false` keeps the earlier contract: an installed browser or a
 * user-defined path is returned without asking, and the callback runs only when a download would be needed.
 */
export async function ensureInstalledBrowser(options: InstalledBrowserRequest): Promise<InstalledBrowserStatus> {
  return RenderInternals.internalEnsureBrowser(installedBrowserOptions(options));
}
