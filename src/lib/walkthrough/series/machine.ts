import { execFileSync, spawn } from "node:child_process";
import { closeSync, mkdirSync, openSync, readFileSync, statSync, statfsSync } from "node:fs";
import path from "node:path";
import { redactString } from "../../console/redact";

/** One command's JSON envelope, as every script of this repository prints it. */
export type Envelope = {
  ok: boolean;
  outputs?: string[];
  metadata?: Record<string, unknown>;
  error?: string;
  message?: string;
  retryAfterMs?: number;
};
export type RunOptions = {
  /** Called with the child's process number as soon as it runs. */
  started?: (pid: number) => void;
  /** Asked every second with the log so far; true ends the child. */
  stuck?: (log: string, quietMs: number) => boolean;
};
export type RunCommand = (args: string[], label: string, options?: RunOptions) => Promise<Envelope & { log: string }>;

const children = new Set<ReturnType<typeof spawn>>();
let ending = false;
/** Asks every command this queue started to end, so that a recording closes its own browser, and starts no other. */
export const stopChildren = () => {
  ending = true;
  children.forEach((child) => child.kill("SIGTERM"));
};

/** Runs repository scripts one process each, with their output in a log file. */
export const scriptRunner =
  (root: string, logs: string): RunCommand =>
  (args, label, { started, stuck } = {}) =>
    new Promise((resolve, reject) => {
      mkdirSync(logs, { recursive: true });
      const base = path.join(logs, `${new Date().toISOString().replace(/[:.]/g, "-")}.${label.replace(/[^\w-]+/g, "_")}`); // prettier-ignore
      const files = { out: `${base}.out`, err: `${base}.err` };
      const fds = [openSync(files.out, "w"), openSync(files.err, "w")] as const;
      const child = spawn(process.execPath, ["--import", "tsx", ...args], { cwd: root, stdio: ["ignore", ...fds] });
      fds.forEach((fd) => closeSync(fd));
      children.add(child);
      if (child.pid) started?.(child.pid);
      const watch = setInterval(() => {
        const quietMs = Date.now() - statSync(files.err).mtimeMs;
        if (stuck?.(readFileSync(files.err, "utf8"), quietMs)) child.kill("SIGTERM");
      }, 1000);
      const finish = () => {
        clearInterval(watch);
        children.delete(child);
      };
      child.on("error", (error) => (finish(), reject(error)));
      child.on("close", (code, signal) => {
        finish();
        const log = path.relative(root, files.err);
        const line = readFileSync(files.out, "utf8").trim().split("\n").at(-1) ?? "";
        try {
          const envelope = JSON.parse(line) as Envelope;
          resolve({ ...envelope, ok: envelope.ok === true && code === 0, log });
        } catch {
          const tail = redactString(readFileSync(files.err, "utf8").trim().slice(-400));
          resolve({ ok: false, error: signal ? "STOPPED" : "INTERNAL", message: tail || `ended with ${signal ?? code}`, log }); // prettier-ignore
        }
      });
    });

const sysctl = (name: string): string | null => {
  if (process.platform !== "darwin") return null;
  try {
    return execFileSync("sysctl", ["-n", name], { encoding: "utf8" }).trim();
  } catch {
    return null;
  }
};
export const machine = {
  /** The person ended the queue (Ctrl+C): what was cut short is not a failure to try again. */
  stopped: () => ending,
  freeGb: (root: string) => {
    const { bavail, bsize } = statfsSync(root);
    return (bavail * bsize) / 1e9;
  },
  /** Percent of memory macOS calls free; null elsewhere. */
  freeMemory: () => {
    const level = Number(sysctl("kern.memorystatus_level"));
    return level > 0 ? level : null;
  },
  /** Changes whenever this Mac has slept: a recording cut by sleep is not a failed attempt. */
  lastSleep: () => sysctl("kern.sleeptime"),
};
export type Machine = typeof machine;
