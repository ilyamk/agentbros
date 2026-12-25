import { dragPoint, followPoint } from "../../motion/library/screen/cursor-path";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { CliErrorObject } from "../cli";
import { launchChrome } from "./cdp";
import {
  MASTER_FILE,
  masterDirProblem,
  masterEncodeArgs,
  masterRecord,
  mp4EncodeArgs,
  recordedPath,
  type CaptureMaster,
  type CaptureMasterRecord,
} from "./encode";
import { pageClockSource } from "./page-clock";
import { planFrames, type CaptureMock, type CaptureStep, type FrameAction } from "./steps";
import { describeTarget, targetResolverSource, type Box, type BoxPoint, type CaptureTarget } from "./target";

/**
 * Chrome can stop drawing for minutes while a Mac sleeps or its lid is shut, and may never answer the screenshot it
 * was asked for then. The frame is asked for again; the page's clock stands still, so the picture is the same.
 */
const SCREENSHOT_TIMEOUT_MS = 30_000;
const SCREENSHOT_ATTEMPTS = 60;

export const retryTimeouts = async <T>(
  attempts: number,
  run: () => Promise<T>,
  onRetry: (attempt: number) => void = () => undefined,
): Promise<T> => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      if (attempt >= attempts || !(error instanceof Error) || !error.message.startsWith("timeout:")) throw error;
      onRetry(attempt);
    }
  }
};

export {
  captureMockSchema,
  captureScriptSchema,
  captureStepSchema,
  planFrames,
  type CaptureMock,
  type CaptureScript,
  type CaptureStep,
  type FrameAction,
} from "./steps";
export {
  CAPTURE_MASTERS,
  defaultMasterDir,
  MASTER_FILE,
  masterDirProblem,
  masterEncodeArgs,
  mp4EncodeArgs,
  type CaptureMaster,
  type CaptureMasterRecord,
} from "./encode";
export { captureTargetSchema, describeTarget, pointInBox, type Box, type BoxPoint, type CaptureTarget } from "./target";

/** One settle step before frame 0, in virtual milliseconds. */
const SETTLE_STEP_MS = 16;

export type CaptureAppOptions = {
  url: string;
  steps: CaptureStep[];
  fps: number;
  durationSec: number;
  output: string;
  width: number;
  height: number;
  scale: number;
  format: "png" | "mp4" | "both";
  chrome?: string;
  /** Virtual milliseconds the first page may load before frame 0 is taken. */
  settleMs: number;
  /** Seed for the page's Math.random. */
  seed: number;
  /** The text caret blinks on the wall clock, so it is hidden unless asked for; draw your own in the edit. */
  showCaret?: boolean;
  /** Named elements whose boxes are recorded on every frame into `tracks`. */
  track?: Record<string, CaptureTarget>;
  /**
   * `verify` runs every step on the page clock without screenshots or files, and reports each target it cannot
   * resolve (missing or ambiguous) in `issues` instead of stopping at the first.
   */
  mode?: "capture" | "verify";
  /**
   * Verify mode only: frames still screenshotted, written as `f%05d.png` into this folder (walkthrough:drift hashes
   * them against a finished video's screens without recording the whole chapter).
   */
  keyframes?: { frames: number[]; dir: string };
  /** Phone emulation: mobile viewport, touch and a mobile user agent. */
  mobile?: boolean;
  /** Network answers served instead of the real ones. */
  mocks?: CaptureMock[];
  /** Scenario data, readable by the page as `window.__tourData`. */
  data?: unknown;
  /**
   * Also keep `capture.master.mov` from the same frames before they are deleted: ProRes 4444 (10-bit 4:4:4) for later
   * editing, written into `dir`, which must lie outside `public/` (a folder under `out/`: see `defaultMasterDir`).
   * Large (see docs/walkthroughs.md); not with verify.
   */
  master?: { kind: CaptureMaster; dir: string };
  /** Repository root: the manifest records the master's path relative to it; `public/` under it is refused. */
  root?: string;
};

export type CaptureEvent = {
  frame: number;
  action: FrameAction["kind"];
  /** The pointer's CSS-pixel position for click and hover: the step's `point` inside the element's box. */
  x?: number;
  y?: number;
  text?: string;
  /** The element's box when the action ran, and the computed CSS cursor under the pointer (arrow, pointer, text…). */
  box?: Box;
  /** The panel the element sits in (card, dialog, sheet), when it has one that is smaller than most of the screen. */
  around?: Box;
  cursor?: string;
  target?: string;
  /** Drag, select and follow: the last frame of the travel, the release point, the text's line boxes. */
  until?: number;
  to?: [number, number];
  lines?: Box[];
};

/** A run of frames from `from` on in which a tracked element had this box (null: absent or hidden). */
export type TrackRun = { from: number; box: Box | null };

export type CaptureIssue = {
  frame: number;
  action: FrameAction["kind"];
  target: string;
  problem: "missing" | "ambiguous";
  count: number;
};

export type CaptureManifest = {
  url: string;
  fps: number;
  frames: number;
  width: number;
  height: number;
  scale: number;
  route: "injected-clock";
  chrome: string;
  events: CaptureEvent[];
  /** Per tracked name, its box over time as runs of frames. */
  tracks?: Record<string, TrackRun[]>;
  frameHashes: string[];
  /**
   * The page's visible text as runs of frames: a hash (sha256 of innerText, 16 hex) from each frame where it changed.
   * walkthrough:drift compares it with a fresh replay to spot a renamed or reworded screen.
   */
  texts?: { from: number; hash: string }[];
  outputs: string[];
  /** The ProRes master, when `master` was asked for: `file` relative to the repository root (under out/). */
  master?: CaptureMasterRecord;
  steps: CaptureStep[];
  /** Verify mode only: targets that could not be resolved. */
  issues?: CaptureIssue[];
};

const KEYS: Record<string, { code: string; keyCode: number; text?: string }> = {
  Enter: { code: "Enter", keyCode: 13, text: "\r" },
  Tab: { code: "Tab", keyCode: 9 },
  Escape: { code: "Escape", keyCode: 27 },
  Backspace: { code: "Backspace", keyCode: 8 },
  ArrowDown: { code: "ArrowDown", keyCode: 40 },
  ArrowUp: { code: "ArrowUp", keyCode: 38 },
  ArrowLeft: { code: "ArrowLeft", keyCode: 37 },
  ArrowRight: { code: "ArrowRight", keyCode: 39 },
  Space: { code: "Space", keyCode: 32, text: " " },
};

export const defaultChromePath = async (): Promise<string> => {
  const { ensureInstalledBrowser } = await import("../installed-browser");
  const status = await ensureInstalledBrowser({
    message: "Installed Chromium required; run `pnpm exec remotion browser ensure` first",
    logLevel: "error",
  });
  if (!("path" in status) || typeof status.path !== "string")
    throw new CliErrorObject({
      code: "VALIDATION",
      message: "Remotion did not report a headless Chromium path; pass --chrome",
    });
  return status.path;
};

export const toUrl = (input: string) =>
  /^[a-z][a-z0-9+.-]*:/i.test(input) ? input : pathToFileURL(path.resolve(input)).href;

/** Captures a real page frame by frame on an injected page clock, with scripted input on exact frames. */
export const captureApp = async (
  options: CaptureAppOptions,
  progress: (line: string) => void = () => {},
): Promise<CaptureManifest> => {
  const verify = options.mode === "verify";
  const wantsMp4 = !verify && options.format !== "png";
  const master = verify ? undefined : options.master;
  const root = path.resolve(options.root ?? process.cwd());
  const masterFile = master ? path.resolve(root, master.dir, MASTER_FILE) : undefined;
  if (master) {
    const problem = masterDirProblem(root, master.dir);
    if (problem) throw new CliErrorObject({ code: "INVALID_INPUT", message: problem });
    if (existsSync(masterFile!))
      throw new CliErrorObject({
        code: "FILE_EXISTS",
        message: `${masterFile} already holds a capture master; remove it or choose another folder`,
      });
  }
  if ((wantsMp4 || master) && spawnSync("ffmpeg", ["-version"]).status !== 0)
    throw new CliErrorObject({
      code: "FFMPEG_MISSING",
      message: "ffmpeg not found; install it with `brew install ffmpeg`",
    });
  const frames = Math.round(options.durationSec * options.fps);
  if (frames < 1) throw new CliErrorObject({ code: "INVALID_INPUT", message: "Duration gives no frames" });
  const chrome = options.chrome ?? (await defaultChromePath());
  if (!existsSync(chrome))
    throw new CliErrorObject({ code: "FILE_NOT_FOUND", message: `Chromium not found at ${chrome}` });

  if (!verify) mkdirSync(options.output, { recursive: true });
  if (!verify && readdirSync(options.output).some((name) => /^f\d{5}\.png$|^capture\.(mp4|json)$/.test(name)))
    throw new CliErrorObject({
      code: "FILE_EXISTS",
      message: `${options.output} already holds a capture; choose an empty directory`,
    });
  const framesDir =
    verify || options.format === "mp4" ? mkdtempSync(path.join(tmpdir(), "capture-app-frames-")) : options.output;
  const profile = mkdtempSync(path.join(tmpdir(), "capture-app-profile-"));
  const plan = planFrames(options.steps, options.fps, frames);
  const events: CaptureEvent[] = [];
  const issues: CaptureIssue[] = [];
  const frameHashes: string[] = [];
  const trackNames = Object.keys(options.track ?? {});
  const trackTargets = trackNames.map((name) => options.track![name]!);
  const tracks: Record<string, TrackRun[]> = Object.fromEntries(trackNames.map((name) => [name, []]));
  const texts: { from: number; hash: string }[] = [];
  const cdp = await launchChrome(chrome, profile);

  try {
    const { targetId } = (await cdp.send("Target.createTarget", { url: "about:blank" })) as { targetId: string };
    const { sessionId } = (await cdp.send("Target.attachToTarget", { targetId, flatten: true })) as {
      sessionId: string;
    };
    const page = (method: string, params: Record<string, unknown> = {}, ms?: number) =>
      cdp.send(method, params, sessionId, ms);
    const evaluate = async <T>(expression: string): Promise<T> => {
      const result = (await page("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })) as {
        result: { value: T };
        exceptionDetails?: { text: string };
      };
      if (result.exceptionDetails) throw new Error(`Page script failed: ${result.exceptionDetails.text}`);
      return result.result.value;
    };
    /** Calls a function in the page with values sent as data, never pasted into its source. */
    const call = async <T>(declaration: string, values: unknown[]): Promise<T> => {
      const scope = (await page("Runtime.evaluate", { expression: "globalThis" })) as { result: { objectId?: string } };
      const result = (await page("Runtime.callFunctionOn", {
        functionDeclaration: declaration,
        objectId: scope.result.objectId,
        arguments: values.map((value) => ({ value })),
        returnByValue: true,
        awaitPromise: true,
      })) as { result: { value?: T }; exceptionDetails?: { text?: string; exception?: { description?: string } } };
      if (result.exceptionDetails)
        throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text ?? "page error");
      return result.result.value as T;
    };
    const open = async (url: string) => {
      const load = cdp.once("Page.loadEventFired", 60_000);
      const { errorText } = (await page("Page.navigate", { url: toUrl(url) })) as { errorText?: string };
      if (errorText) throw new CliErrorObject({ code: "NETWORK", message: `Cannot open ${url}: ${errorText}` });
      await load;
      await evaluate("document.fonts.ready.then(() => true)");
    };
    const advance = (ms: number) => evaluate<number>(`window.__captureAdvance(${ms})`);
    type Found = { count: number; box?: Box; around?: Box; x?: number; y?: number; cursor?: string };
    /** Resolves a target on the page; a missing or ambiguous one stops a capture and is reported by verify. */
    const find = async (
      target: CaptureTarget,
      frame: number,
      action: FrameAction["kind"],
      point?: BoxPoint,
    ): Promise<(Required<Omit<Found, "around">> & Pick<Found, "around">) | undefined> => {
      const found = await evaluate<Found>(
        `window.__captureFind(${JSON.stringify(target)}, ${JSON.stringify(point ?? null)})`,
      );
      if (found.box) return found as Required<Omit<Found, "around">> & Pick<Found, "around">;
      const problem = found.count === 0 ? "missing" : "ambiguous";
      if (verify) {
        issues.push({ frame, action, target: describeTarget(target), problem, count: found.count });
        return undefined;
      }
      throw new CliErrorObject({
        code: "VALIDATION",
        message:
          problem === "missing"
            ? `Frame ${frame}: no visible element matches ${describeTarget(target)}`
            : `Frame ${frame}: ${found.count} visible elements match ${describeTarget(target)}; add nth or a narrower target`,
      });
    };
    const key = async (name: string, text?: string) => {
      const known = KEYS[name];
      const typed = text ?? known?.text;
      await page("Input.dispatchKeyEvent", {
        type: "keyDown",
        key: name,
        code: known?.code,
        windowsVirtualKeyCode: known?.keyCode,
        ...(typed ? { text: typed, unmodifiedText: typed } : {}),
      });
      await page("Input.dispatchKeyEvent", {
        type: "keyUp",
        key: name,
        code: known?.code,
        windowsVirtualKeyCode: known?.keyCode,
      });
    };
    let currentFrame = 0;
    /** The drag, selection or reading under way: where its pointer is at a share of its time. */
    let travel: { at: (t: number) => { x: number; y: number }; held: boolean } | undefined;
    const run = async (frame: number, action: FrameAction) => {
      switch (action.kind) {
        case "state": {
          const ok = await call<boolean>(
            `async (name, data) => {
              const tour = window.__tour;
              if (!tour || typeof tour.state !== "function") return false;
              await tour.state(name, data);
              return true;
            }`,
            [action.name, action.data ?? null],
          );
          if (!ok) {
            if (verify) {
              issues.push({ frame, action: "state", target: `state ${action.name}`, problem: "missing", count: 0 });
              return;
            }
            throw new CliErrorObject({
              code: "VALIDATION",
              message: `Frame ${frame}: the page has no state bridge (window.__tour.state) for state "${action.name}"; see docs/capture-app.md`,
            });
          }
          events.push({ frame, action: "state", text: action.name });
          return;
        }
        case "navigate":
          await open(action.url);
          events.push({ frame, action: "navigate", text: action.url });
          return;
        case "click":
        case "hover": {
          const found = await find(action.target, frame, action.kind, action.point);
          if (!found) return;
          const { x, y } = found;
          await page("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
          if (action.kind === "click") {
            await page("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
            await page("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
          }
          events.push({
            frame,
            action: action.kind,
            x,
            y,
            box: found.box,
            ...(found.around ? { around: found.around } : {}),
            cursor: found.cursor,
            target: describeTarget(action.target),
          });
          return;
        }
        case "drag":
        case "select":
        case "follow": {
          travel = undefined;
          const found = await find(
            action.target,
            frame,
            action.kind,
            action.kind === "drag" ? action.point : undefined,
          );
          if (!found) return;
          const held = action.kind !== "follow";
          let from = { x: found.x, y: found.y };
          let to: { x: number; y: number } | undefined;
          let lines: Box[] | undefined;
          if (action.kind === "drag") {
            if (action.to) {
              const end = await find(action.to, frame, "drag", action.toPoint);
              if (!end) return;
              to = { x: end.x, y: end.y };
            } else to = { x: from.x + action.by![0], y: from.y + action.by![1] };
          } else {
            lines = await evaluate<Box[]>(`window.__captureLines(${JSON.stringify(action.target)})`);
            const [first, last] = [lines[0], lines.at(-1)];
            if (!first || !last) {
              if (verify) {
                issues.push({
                  frame,
                  action: action.kind,
                  target: describeTarget(action.target),
                  problem: "missing",
                  count: 0,
                });
                return;
              }
              throw new CliErrorObject({
                code: "VALIDATION",
                message: `Frame ${frame}: ${describeTarget(action.target)} has no text to ${action.kind}`,
              });
            }
            if (action.kind === "select") {
              from = { x: first[0] + 0.5, y: first[1] + first[3] / 2 };
              to = { x: last[0] + last[2] - 0.5, y: last[1] + last[3] / 2 };
            } else from = followPoint(lines, 0);
          }
          const at = to ? (t: number) => dragPoint(from, to, t) : (t: number) => followPoint(lines!, t);
          travel = { at, held };
          await page("Input.dispatchMouseEvent", { type: "mouseMoved", ...from });
          if (held)
            await page("Input.dispatchMouseEvent", { type: "mousePressed", ...from, button: "left", clickCount: 1 });
          events.push({
            frame,
            action: action.kind,
            ...from,
            until: frame + action.frames,
            ...(to ? { to: [to.x, to.y] as [number, number] } : {}),
            ...(action.kind === "follow" && lines ? { lines } : {}),
            box: found.box,
            ...(found.around ? { around: found.around } : {}),
            cursor: action.kind === "select" ? "text" : found.cursor,
            target: describeTarget(action.target),
          });
          return;
        }
        case "travel": {
          if (!travel) return;
          const point = travel.at(action.t);
          const held = travel.held ? { button: "left", buttons: 1 } : {};
          await page("Input.dispatchMouseEvent", { type: "mouseMoved", ...point, ...held });
          if (action.t >= 1) {
            if (travel.held)
              await page("Input.dispatchMouseEvent", {
                type: "mouseReleased",
                ...point,
                button: "left",
                clickCount: 1,
              });
            travel = undefined;
          }
          return;
        }
        case "focus": {
          const found = await find(action.target, frame, "focus");
          if (!found) return;
          await evaluate(`window.__captureFocus(${JSON.stringify(action.target)})`);
          events.push({
            frame,
            action: "focus",
            box: found.box,
            ...(found.around ? { around: found.around } : {}),
            target: describeTarget(action.target),
          });
          return;
        }
        case "char":
          await key(action.text, action.text);
          events.push({ frame, action: "char", text: action.text });
          return;
        case "key":
          await key(action.key);
          events.push({ frame, action: "key", text: action.key });
          return;
        case "scroll":
          if (action.target) {
            if (!(await find(action.target, frame, "scroll"))) return;
            await evaluate(`window.__captureScroll(${JSON.stringify(action.target)}, ${action.dy})`);
          } else await evaluate(`window.scrollBy({ top: ${action.dy}, behavior: "instant" })`);
          events.push({ frame, action: "scroll", text: String(action.dy) });
          return;
      }
    };

    await page("Page.enable");
    await page("Emulation.setDeviceMetricsOverride", {
      width: options.width,
      height: options.height,
      deviceScaleFactor: options.scale,
      mobile: Boolean(options.mobile),
    });
    if (options.mobile) {
      await page("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
      await page("Emulation.setUserAgentOverride", {
        userAgent:
          "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
      });
    }
    if (options.data !== undefined)
      await page("Page.addScriptToEvaluateOnNewDocument", {
        source: `window.__tourData = ${JSON.stringify(options.data)};`,
      });
    if (options.mocks?.length) {
      const mocks = options.mocks;
      cdp.on("Fetch.requestPaused", (params) => {
        const { requestId, request } = params as { requestId: string; request: { url: string; method: string } };
        const mock = mocks.find(
          (m) =>
            request.url.includes(m.url) &&
            (!m.method || m.method.toUpperCase() === request.method.toUpperCase()) &&
            (m.fromFrame === undefined || currentFrame >= m.fromFrame),
        );
        if (!mock) {
          void page("Fetch.continueRequest", { requestId }).catch(() => {});
          return;
        }
        const body = mock.json !== undefined ? JSON.stringify(mock.json) : (mock.body ?? "");
        const headers = {
          "content-type": mock.json !== undefined ? "application/json" : "text/plain; charset=utf-8",
          "access-control-allow-origin": "*",
          ...mock.headers,
        };
        void page("Fetch.fulfillRequest", {
          requestId,
          responseCode: mock.status,
          responseHeaders: Object.entries(headers).map(([name, value]) => ({ name, value })),
          body: Buffer.from(body).toString("base64"),
        }).catch(() => {});
      });
      await page("Fetch.enable", { patterns: mocks.map((m) => ({ urlPattern: `*${m.url}*` })) });
    }
    await page("Page.addScriptToEvaluateOnNewDocument", {
      source: pageClockSource(options.seed, 1_767_225_600_000, !options.showCaret),
    });
    await page("Page.addScriptToEvaluateOnNewDocument", { source: targetResolverSource });
    await open(options.url);
    // In frame-sized steps: a page that opens in stages (a step awaits the one before) moves on only between calls.
    for (let settled = 0; settled < options.settleMs; settled += SETTLE_STEP_MS)
      await advance(Math.min(SETTLE_STEP_MS, options.settleMs - settled));
    progress(`Loaded ${options.url}; capturing ${frames} frames at ${options.fps} fps`);

    const step = 1000 / options.fps;
    for (let frame = 0; frame < frames; frame++) {
      currentFrame = frame;
      for (const action of plan.get(frame) ?? []) await run(frame, action);
      await evaluate("window.__captureSeek && window.__captureSeek()");
      // Frame n shows the page at settle + (n + 1) frame steps; rounding keeps the clock on whole milliseconds.
      await advance(Math.round(step * (frame + 1)) - Math.round(step * frame));
      {
        const text = await evaluate<string>("document.body ? document.body.innerText : ''");
        const hash = createHash("sha256").update(text).digest("hex").slice(0, 16);
        if (texts.at(-1)?.hash !== hash) texts.push({ from: frame, hash });
      }
      if (trackNames.length) {
        const boxes = await evaluate<(Box | null)[]>(`window.__captureBoxes(${JSON.stringify(trackTargets)})`);
        trackNames.forEach((name, i) => {
          const runs = tracks[name]!;
          const box = boxes[i] ?? null;
          if (!runs.length || JSON.stringify(runs.at(-1)!.box) !== JSON.stringify(box)) runs.push({ from: frame, box });
        });
      }
      if (verify && options.keyframes?.frames.includes(frame)) {
        const shot = (await page("Page.captureScreenshot", { format: "png", captureBeyondViewport: false })) as {
          data: string;
        };
        mkdirSync(options.keyframes.dir, { recursive: true });
        writeFileSync(
          path.join(options.keyframes.dir, `f${String(frame).padStart(5, "0")}.png`),
          Buffer.from(shot.data, "base64"),
        );
      }
      if (verify) continue;
      // Lightly compressed: lossless all the same, and compressing is most of the time a 4K frame takes.
      const { data } = (await retryTimeouts(
        SCREENSHOT_ATTEMPTS,
        () =>
          page(
            "Page.captureScreenshot",
            { format: "png", captureBeyondViewport: false, optimizeForSpeed: true },
            SCREENSHOT_TIMEOUT_MS,
          ),
        (attempt) => progress(`frame ${frame}: no picture yet, asking again (${attempt})`),
      )) as { data: string };
      const png = Buffer.from(data, "base64");
      writeFileSync(path.join(framesDir, `f${String(frame).padStart(5, "0")}.png`), png);
      frameHashes.push(createHash("sha256").update(png).digest("hex"));
      if (process.env.CAPTURE_DEBUG || frame % 30 === 29) progress(`frame ${frame + 1}/${frames}`);
    }

    if (verify)
      return {
        url: options.url,
        fps: options.fps,
        frames,
        width: options.width,
        height: options.height,
        scale: options.scale,
        route: "injected-clock",
        chrome: cdp.version,
        events,
        ...(trackNames.length ? { tracks } : {}),
        frameHashes,
        texts,
        outputs: [],
        steps: options.steps,
        issues,
      };
    const outputs: string[] = [];
    if (options.format !== "mp4") outputs.push(path.join(options.output, "f%05d.png"));
    const encode = (args: string[]) => {
      const run = spawnSync("ffmpeg", args, { encoding: "utf8" });
      if (run.status !== 0)
        throw new CliErrorObject({ code: "FFMPEG_FAILED", message: run.stderr.trim() || "ffmpeg failed" });
    };
    const framePattern = path.join(framesDir, "f%05d.png");
    if (wantsMp4) {
      const mp4 = path.join(options.output, "capture.mp4");
      encode(mp4EncodeArgs(options.fps, framePattern, mp4));
      outputs.push(mp4);
    }
    let masterInfo: CaptureMasterRecord | undefined;
    if (master && masterFile) {
      mkdirSync(path.dirname(masterFile), { recursive: true });
      progress(`encoding the ${master.kind} master into ${recordedPath(root, masterFile)}`);
      encode(masterEncodeArgs(master.kind, options.fps, framePattern, masterFile));
      masterInfo = await masterRecord(master.kind, masterFile);
      outputs.push(masterFile);
    }
    const manifestPath = path.join(options.output, "capture.json");
    outputs.push(manifestPath);
    const manifest: CaptureManifest = {
      url: options.url,
      fps: options.fps,
      frames,
      width: options.width,
      height: options.height,
      scale: options.scale,
      route: "injected-clock",
      chrome: cdp.version,
      events,
      ...(trackNames.length ? { tracks } : {}),
      frameHashes,
      texts,
      outputs,
      ...(masterInfo ? { master: { ...masterInfo, file: recordedPath(root, masterInfo.file) } } : {}),
      steps: options.steps,
    };
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    return manifest;
  } finally {
    cdp.close();
    // The closing browser may still write into its profile for a moment (ENOTEMPTY on a busy machine).
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    if (framesDir !== options.output) rmSync(framesDir, { recursive: true, force: true });
  }
};
