import { execFileSync } from "node:child_process";
import { CliErrorObject, emitProgress } from "../cli";

/** A frame that makes no progress for this long has hung: Remotion's own waits (a seek, delayRender) give up at 30 s. */
export const FRAME_TIMEOUT_MS = 120_000;
/** Bundling, launching the browser and selecting the composition, each. A cold bundle takes about 40 s. */
export const SETUP_TIMEOUT_MS = 600_000;
/** The default overall budget: setup, then this much per page operation (a frame, or a determinism reopen). */
export const OVERALL_PER_FRAME_MS = 15_000;
const HEARTBEAT_MS = 15_000;
const CLEANUP_MS = 10_000;

export type WatchdogOptions = {
  log?: (message: string) => void;
  heartbeatMs?: number;
  now?: () => number;
};

const seconds = (ms: number) => `${Math.round(ms / 1000)} s`;

/**
 * Turns a hang into a `TIMEOUT` error. The caller races its work against `expired`, outside any page pipeline, so a
 * call that never returns (a CDP request, a page.evaluate on a blocked main thread, a bundle) cannot hold the run.
 *
 * `arm(stage, ms)` starts a step deadline (a frame, a setup stage); `note(detail)` only names where inside the step
 * the run is, so the timeout message says which call hung. `limitTotal(ms)` caps the whole run from its start.
 * A heartbeat prints the stage whenever nothing has progressed for `heartbeatMs`, so a slow run and a dead one differ.
 */
export class Watchdog {
  readonly expired: Promise<never>;
  private reject!: (error: Error) => void;
  private stage = "starting";
  private detail = "";
  private stepTimer: NodeJS.Timeout | undefined;
  private totalTimer: NodeJS.Timeout | undefined;
  private readonly heartbeat: NodeJS.Timeout;
  private readonly startedAt: number;
  private lastProgressAt: number;
  private readonly cleanups: Array<() => Promise<void> | void> = [];
  private fired: Error | undefined;
  private readonly log: (message: string) => void;
  private readonly now: () => number;

  constructor(options: WatchdogOptions = {}) {
    this.log = options.log ?? emitProgress;
    this.now = options.now ?? Date.now;
    this.startedAt = this.lastProgressAt = this.now();
    this.expired = new Promise<never>((_, reject) => {
      this.reject = reject;
    });
    // Nobody may race it (a run that finishes first); the rejection must still count as handled.
    this.expired.catch(() => undefined);
    const heartbeatMs = options.heartbeatMs ?? HEARTBEAT_MS;
    this.heartbeat = setInterval(() => {
      const idle = this.now() - this.lastProgressAt;
      if (idle >= heartbeatMs) this.log(`Still at ${this.where()}: ${seconds(idle)} without progress`);
    }, heartbeatMs);
    this.heartbeat.unref();
  }

  get timedOut(): Error | undefined {
    return this.fired;
  }

  private where(): string {
    return this.detail ? `${this.stage} (${this.detail})` : this.stage;
  }

  /**
   * Starts a step with its own deadline; the previous step's deadline ends. After a timeout it throws instead, so the
   * abandoned work, which carries on once its browser is closed, stops at its next step rather than walking on.
   */
  arm(stage: string, ms: number): void {
    if (this.fired) throw this.fired;
    this.stage = stage;
    this.detail = "";
    this.lastProgressAt = this.now();
    if (this.stepTimer) clearTimeout(this.stepTimer);
    this.stepTimer = setTimeout(
      () =>
        this.fire(`${this.where()} made no progress for ${seconds(ms)}`, {
          stage: this.stage,
          detail: this.detail,
          limitMs: ms,
        }),
      ms,
    );
    this.stepTimer.unref();
  }

  /** Names the call the current step is in, without extending its deadline. */
  note(detail: string): void {
    if (this.fired) throw this.fired;
    this.detail = detail;
  }

  /** Caps the whole run at `ms` from the watchdog's start. Calling it again replaces the cap. */
  limitTotal(ms: number): void {
    if (this.totalTimer) clearTimeout(this.totalTimer);
    const left = Math.max(0, this.startedAt + ms - this.now());
    this.totalTimer = setTimeout(
      () =>
        this.fire(`the run passed its overall limit of ${seconds(ms)} at ${this.where()}`, {
          stage: this.stage,
          detail: this.detail,
          limitMs: ms,
          overall: true,
        }),
      left,
    );
    this.totalTimer.unref();
  }

  /** Registers what the run started, to release on a timeout (its own `finally` blocks never run then). */
  onTimeout(cleanup: () => Promise<void> | void): () => void {
    this.cleanups.push(cleanup);
    return () => {
      const at = this.cleanups.indexOf(cleanup);
      if (at >= 0) this.cleanups.splice(at, 1);
    };
  }

  private fire(reason: string, details: Record<string, unknown>): void {
    if (this.fired) return;
    this.fired = new CliErrorObject({
      code: "TIMEOUT",
      message: `motion:check stopped: ${reason}. It closed the browser it had started. Rerun it; if the same stage hangs again, that call is the cause.`,
      details: { ...details, elapsedMs: this.now() - this.startedAt },
    });
    this.dispose();
    this.reject(this.fired);
  }

  /** Runs the registered cleanups, newest first, each bounded so a stuck close cannot hold the exit. */
  async cleanup(): Promise<void> {
    for (const cleanup of this.cleanups.splice(0).reverse()) {
      let timer: NodeJS.Timeout | undefined;
      try {
        await Promise.race([
          Promise.resolve().then(cleanup),
          new Promise<void>((resolve) => {
            timer = setTimeout(resolve, CLEANUP_MS);
          }),
        ]);
      } catch {
        /* The next cleanup still runs. */
      } finally {
        clearTimeout(timer);
      }
    }
  }

  dispose(): void {
    clearInterval(this.heartbeat);
    if (this.stepTimer) clearTimeout(this.stepTimer);
    if (this.totalTimer) clearTimeout(this.totalTimer);
  }

  /** `work` raced against the watchdog; on a timeout the cleanups run before the `TIMEOUT` error is thrown. */
  async run<T>(work: Promise<T>): Promise<T> {
    work.catch(() => undefined);
    try {
      return await Promise.race([work, this.expired]);
    } catch (error) {
      if (this.fired) {
        await this.cleanup();
        throw this.fired;
      }
      throw error;
    } finally {
      this.dispose();
    }
  }
}

/** The default overall limit for a run that opens `operations` frames or pages after setup. */
export const overallLimitMs = (operations: number, frameTimeoutMs = FRAME_TIMEOUT_MS) =>
  3 * SETUP_TIMEOUT_MS + Math.max(frameTimeoutMs, operations * OVERALL_PER_FRAME_MS);

/** Processes whose parent is `parent` and whose command matches `pattern`: the browsers this process launched. */
export function childProcesses(pattern: RegExp, parent = process.pid): number[] {
  try {
    return execFileSync("ps", ["-A", "-o", "pid=,ppid=,comm="], { encoding: "utf8" })
      .split("\n")
      .map((line) => /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line))
      .filter((match): match is RegExpExecArray => !!match && Number(match[2]) === parent && pattern.test(match[3]!))
      .map((match) => Number(match[1]));
  } catch {
    return [];
  }
}

export const pidAlive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
};

/**
 * Kills the process groups led by `pids` (Remotion launches Chromium detached, as a group leader), then the pids
 * themselves. Only pids this process started may be passed: there is no name-based or global kill.
 */
export function killGroups(pids: number[]): void {
  for (const pid of pids) {
    if (!pidAlive(pid)) continue;
    try {
      process.kill(-pid, "SIGKILL");
    } catch {
      try {
        process.kill(pid, "SIGKILL");
      } catch {
        /* Already gone. */
      }
    }
  }
}
