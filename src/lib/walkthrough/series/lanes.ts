import { execFileSync } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync, writeSync } from "node:fs"; // prettier-ignore
import path from "node:path";
import type { Lane } from "./steps";

/**
 * One job at a time in each lane, across every process of this repository. The lock names its owner and the child that
 * does the work, each with its start time: a recording that outlives a killed queue still holds its lane, and a process
 * number the system has given to another program does not.
 */
type Holder = { pid: number; started: string };
type Claim = { token: string; label: string; holders: Holder[] };

/** When a process started, as the system tells it; null when there is no such process. */
export const startedAt = (pid: number): string | null => {
  try {
    const out = execFileSync("ps", ["-o", "lstart=,stat=", "-p", String(pid)], { encoding: "utf8" }).trim();
    // A zombie has ended; only its parent has not looked yet.
    return !out || /\sZ\S*$/.test(out) ? null : out.replace(/\s+\S+$/, "");
  } catch {
    return null;
  }
};
const alive = ({ pid, started }: Holder) => startedAt(pid) === started;

const readClaim = (file: string): Claim | null => {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as Claim;
  } catch {
    return null;
  }
};

/** Creates a file nobody else has. A guard its maker left behind is ignored after half a minute. */
const exclusively = <T>(file: string, work: () => T): T | undefined => {
  try {
    closeSync(openSync(file, "wx"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    const age = Date.now() - (statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? Date.now());
    if (age > 30_000) rmSync(file, { force: true });
    return undefined;
  }
  try {
    return work();
  } finally {
    rmSync(file, { force: true });
  }
};

export class LaneLock {
  readonly file: string;
  private readonly queue: string;
  private readonly me: Holder = { pid: process.pid, started: startedAt(process.pid) ?? "" };

  constructor(
    dir: string,
    readonly lane: Lane,
  ) {
    this.file = path.join(dir, `${lane}.lock`);
    this.queue = path.join(dir, `${lane}.queue`);
    mkdirSync(this.queue, { recursive: true });
  }

  /** What holds the lane now, or null. */
  holder(): string | null {
    const claim = readClaim(this.file);
    if (claim) return claim.holders.some(alive) ? claim.label : null;
    return existsSync(this.file) ? "a job that is starting" : null;
  }

  /** Takes the lane if it is free. */
  private claim(label: string, token: string): boolean {
    return (
      exclusively(`${this.file}.guard`, () => {
        if (existsSync(this.file)) {
          if (this.holder()) return false;
          rmSync(this.file, { force: true });
        }
        const fd = openSync(this.file, "wx");
        writeSync(fd, JSON.stringify({ token, label, holders: [this.me] } satisfies Claim));
        closeSync(fd);
        return true;
      }) ?? false
    );
  }

  /** Is anyone still running ahead of this ticket? First come, first served, so films are not starved by recordings. */
  private behind(ticket: string): boolean {
    for (const name of readdirSync(this.queue).sort()) {
      if (name >= ticket) return false;
      const waiting = readClaim(path.join(this.queue, name));
      if (waiting?.holders.some(alive)) return true;
      rmSync(path.join(this.queue, name), { force: true });
    }
    return false;
  }

  /** Waits for the lane, then runs the work. `allowed` is asked before each try: a reason to wait, or null. */
  async hold<T>(
    label: string,
    work: (follow: (childPid: number) => void) => Promise<T>,
    {
      waiting = () => undefined,
      allowed = () => null,
      pollMs = 3000,
    }: { waiting?: (why: string) => void; allowed?: () => string | null; pollMs?: number } = {},
  ): Promise<T> {
    const token = `${String(Date.now()).padStart(15, "0")}-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
    const ticket = path.join(this.queue, token);
    writeFileSync(ticket, JSON.stringify({ token, label, holders: [this.me] } satisfies Claim));
    let told: string | undefined;
    try {
      for (;;) {
        const why = allowed() ?? (this.behind(token) ? "an earlier job in the queue" : null);
        if (!why && this.claim(label, token)) break;
        const reason = why ?? this.holder() ?? "the lane is changing hands";
        if (reason !== told) waiting(reason);
        told = reason;
        await new Promise((done) => setTimeout(done, pollMs));
      }
    } finally {
      rmSync(ticket, { force: true });
    }
    try {
      return await work((childPid) => {
        const started = startedAt(childPid);
        if (!started) return;
        const part = `${this.file}.${process.pid}.part`;
        const holders = [this.me, { pid: childPid, started }];
        writeFileSync(part, JSON.stringify({ token, label, holders } satisfies Claim));
        renameSync(part, this.file);
      });
    } finally {
      if (readClaim(this.file)?.token === token) rmSync(this.file, { force: true });
    }
  }
}
