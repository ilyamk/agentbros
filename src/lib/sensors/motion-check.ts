import { CliErrorObject, emitProgress } from "../cli";
import { withComposition, type CompositionSource } from "../vision/composition";
import {
  applyAllow,
  formatTable,
  mergeOccurrences,
  selectFrames,
  splitIntended,
  tally,
  type AllowRule,
  type CounterName,
  type Occurrence,
} from "./findings";
import { withFramePage, type FramePage, type PageEvents } from "./page";
import { cellsFromRgb, FlashTracker, flashOccurrences, measureFlashesInFile } from "./flash";
import {
  checkDeadFrames,
  checkFadedFinal,
  comparePixels,
  decodePng,
  differsVisibly,
  FADE_LOOKBACK_FRAMES,
  measurePixels,
  type FramePixels,
} from "./pixels";
import { checkRender, probeRender } from "./render-file";
import { ReadabilityCheck, readableText } from "./readability";
import { occlusionOccurrences, strayBlockOccurrences, type DarkBlockRecord, type OcclusionRecord } from "./occlusion";
import { slopFilmOccurrences, slopFrameOccurrences, type SampledText } from "./slop-signatures";
import {
  checkText,
  dropTransits,
  fallbackOccurrence,
  fallbackRuns,
  recordPositions,
  type PlatformFont,
  type SafeZone,
  type TextPositions,
} from "./text-checks";
import { FRAME_TIMEOUT_MS, overallLimitMs, Watchdog } from "./watchdog";

const MAX_FINDINGS = 40;
const MAX_FAILED_FRAMES = 3;
const DETERMINISM_SAMPLES = 3;

export type MotionCheckOptions = {
  source: CompositionSource;
  frames?: string;
  safeZone?: SafeZone & { name: string };
  allow: AllowRule[];
  loopFrames?: number;
  render?: string;
  codec?: string;
  /** A frame (or a determinism reopen) that makes no progress for this long ends the run with TIMEOUT. */
  frameTimeoutMs?: number;
  /** The whole run's limit. Default: setup plus a budget per frame to open, from overallLimitMs. */
  timeoutMs?: number;
  /** For tests: a watchdog with a fake clock or log. */
  watchdog?: Watchdog;
};

/** Every Nth frame gets a progress line, so a long walk prints about a hundred. */
export const progressEvery = (total: number) => Math.max(1, Math.ceil(total / 100));

/** The thrown message without the "Uncaught " prefix or the stack, whitespace collapsed. */
const errorHead = (key: string) =>
  key
    .replace(/^Uncaught\s+/, "")
    .split(/\s+at\s/)[0]!
    .replace(/\s+/g, " ")
    .trim();

/**
 * Chromium on Linux also logs an uncaught exception as `console.error("Uncaught Error: …")`; on macOS it does not.
 * That echo is the same event as the exception, so it is dropped rather than counted as a second, console finding.
 */
export function dropEchoedExceptions<T extends { code: string; frame: number; key: string }>(occurrences: T[]): T[] {
  const thrown = new Set(
    occurrences.filter((item) => item.code === "RUNTIME_ERROR").map((item) => `${item.frame}\0${errorHead(item.key)}`),
  );
  return occurrences.filter(
    (item) =>
      !(
        item.code === "CONSOLE_ERROR" &&
        /^Uncaught\s/.test(item.key) &&
        thrown.has(`${item.frame}\0${errorHead(item.key)}`)
      ),
  );
}

/** One short line, without the bundle server's port, which changes per page and would split one error into several findings. */
const clean = (message: string) =>
  message
    .split("\n")
    .slice(0, 3)
    .join(" ")
    .replace(/http:\/\/localhost:\d+/g, "")
    .slice(0, 400);
const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Spread across the checked frames, skipping the first because the page opens on it. */
export function determinismSample(frames: number[]): number[] {
  const later = frames.slice(1);
  if (later.length <= DETERMINISM_SAMPLES) return later;
  return [
    ...new Set(
      Array.from(
        { length: DETERMINISM_SAMPLES },
        (_, index) => later[Math.round(((index + 1) * (later.length - 1)) / DETERMINISM_SAMPLES)]!,
      ),
    ),
  ];
}

export type DeterminismVerdict = { verdict: "same" | "flaky" | "differs"; first: string; retry?: string };

/**
 * Compares a frame reached in sequence with the same frame opened directly. A first mismatch is captured once more on
 * both sides (a fresh direct open and a fresh seek from the previous frame), because a capture under heavy load can
 * read a raster that has not finished. Only a mismatch that persists is "differs"; one that clears is "flaky".
 */
export async function compareDeterminism(
  sequential: Buffer,
  captureDirect: () => Promise<Buffer>,
  captureSequential: () => Promise<Buffer>,
  width: number,
): Promise<DeterminismVerdict> {
  const direct = await captureDirect();
  if (!differsVisibly(sequential, direct)) return { verdict: "same", first: "" };
  const first = comparePixels(sequential, direct, width);
  const directAgain = await captureDirect();
  const sequentialAgain = await captureSequential();
  if (!differsVisibly(sequentialAgain, directAgain)) return { verdict: "flaky", first };
  return { verdict: "differs", first, retry: comparePixels(sequentialAgain, directAgain, width) };
}

export async function runMotionCheck(options: MotionCheckOptions) {
  const watchdog = options.watchdog ?? new Watchdog();
  if (options.timeoutMs !== undefined) watchdog.limitTotal(options.timeoutMs);
  return watchdog.run(checkComposition(options, watchdog, options.frameTimeoutMs ?? FRAME_TIMEOUT_MS));
}

function checkComposition(options: MotionCheckOptions, watchdog: Watchdog, frameTimeoutMs: number) {
  return withComposition({ ...options.source, watchdog }, async (session) => {
    const { composition } = session;
    const { durationInFrames, width, height, id, fps } = composition;
    const last = durationInFrames - 1;
    const { loopFrames, safeZone, render } = options;
    if (loopFrames !== undefined && (!Number.isInteger(loopFrames) || loopFrames < 1 || loopFrames > last))
      throw new CliErrorObject({
        code: "INVALID_INPUT",
        message: `--loop-frames must be a whole frame between 1 and ${last}: frame N has to exist to compare it with frame 0. Register the composition one frame longer if the loop is as long as the video.`,
      });

    const selected = selectFrames(options.frames, durationInFrames);
    const hasFinal = selected.includes(last) && last >= FADE_LOOKBACK_FRAMES;
    const frames = [
      ...new Set([
        ...selected,
        ...(hasFinal ? [last - FADE_LOOKBACK_FRAMES] : []),
        ...(loopFrames ? [0, loopFrames] : []),
      ]),
    ].sort((a, b) => a - b);
    const sample = determinismSample(frames);
    // A determinism reopen opens up to four pages.
    if (options.timeoutMs === undefined)
      watchdog.limitTotal(overallLimitMs(frames.length + 4 * sample.length, frameTimeoutMs));
    const every = progressEvery(frames.length);
    /** One frame's deadline starts; the previous frame's ends. */
    const step = (index: number) => {
      const frame = frames[index]!;
      watchdog.arm(`frame ${frame} (${index + 1}/${frames.length})`, frameTimeoutMs);
      if (index % every === 0 || index === frames.length - 1)
        emitProgress(`frame ${index + 1}/${frames.length} (frame ${frame} of ${durationInFrames})`);
    };
    const keepRaw = new Set([...sample, ...(loopFrames ? [0, loopFrames] : [])]);

    const skipped: Partial<Record<CounterName, string>> = {};
    if (!safeZone) skipped.textOutsideSafeZone = "pass --safe-zone";
    if (loopFrames === undefined) skipped.loopSeam = "pass --loop-frames";
    if (!render) skipped.renderFile = "pass --render";
    if (!hasFinal)
      skipped.fadedFinal = selected.includes(last)
        ? `the composition has under ${FADE_LOOKBACK_FRAMES + 1} frames`
        : "--frames does not include the last frame";
    if (!sample.length) skipped.nonDeterministic = "needs at least two frames";
    /** Flashes need every frame: the encoded file when there is one, else a consecutive --frames range. */
    const flashFromCaptures =
      !render &&
      selected.length > 1 &&
      selected.every((frame, index) => index === 0 || frame === selected[index - 1]! + 1);
    if (!render && !flashFromCaptures)
      skipped.flashRisk = "needs every frame: pass --render, or a consecutive --frames a-b";
    const flashCells = new Map<number, Float32Array>();

    const occurrences: Occurrence[] = [];
    const positions: TextPositions = new Map();
    const pixels = new Map<number, FramePixels>();
    const raws = new Map<number, Buffer>();
    const usedFonts = new Map<string, PlatformFont[]>();
    const sampledTexts: SampledText[] = [];
    const occlusions: OcclusionRecord[] = [];
    const darkBlocks: DarkBlockRecord[] = [];
    const selectedSet = new Set(selected);
    const readability = new ReadabilityCheck({ width, height, fps, durationInFrames });
    let readabilityBackdropFailures = 0;
    let currentFrame = frames[0]!;
    let textNodes = 0;
    const events: PageEvents = {
      onException: (message) =>
        occurrences.push({
          code: "RUNTIME_ERROR",
          frame: currentFrame,
          key: clean(message),
          message: `Uncaught exception at frame ${currentFrame}: ${clean(message)}`,
          fix: "Fix the exception at the top of this stack; the composition must render every frame without throwing.",
        }),
      onConsoleError: (message) =>
        occurrences.push({
          code: "CONSOLE_ERROR",
          frame: currentFrame,
          key: clean(message),
          message: `console.error at frame ${currentFrame}: ${clean(message)}`,
          fix: "Fix its cause: a missing asset, an invalid prop or an unhandled state. Rendering carries on past these, so they ship silently.",
        }),
    };

    const readFrame = async (page: FramePage, frame: number) => {
      const measurement = await page.measure();
      textNodes += measurement.texts.length;
      recordPositions(positions, frame, measurement.texts);
      if (selected.includes(frame)) sampledTexts.push({ frame, texts: measurement.texts });
      occurrences.push(...slopFrameOccurrences(frame, measurement));
      occurrences.push(...checkText(frame, measurement.texts, { width, height }, safeZone));
      for (const occlusion of measurement.occlusions ?? []) occlusions.push({ frame, occlusion });
      for (const block of measurement.darkBlocks ?? []) darkBlocks.push({ frame, block });
      if (!("fallbackFonts" in skipped))
        for (const item of measurement.texts) {
          const key = [item.text, item.family, item.weight, item.style].join("\0");
          try {
            const used = usedFonts.get(key) ?? (await page.platformFonts(item.index));
            usedFonts.set(key, used);
            const runs = fallbackRuns(item.family, used, measurement.customFamilies);
            if (runs.length) occurrences.push(fallbackOccurrence(frame, item, runs));
          } catch (error) {
            skipped.fallbackFonts = `CSS.getPlatformFontsForNode is unavailable: ${clean(errorText(error))}`;
            break;
          }
        }
      const raw = decodePng(await page.capture(), width, height);
      if (selectedSet.has(frame)) {
        let backdrop: Buffer | undefined;
        if (measurement.texts.some(readableText)) {
          try {
            backdrop = decodePng(await page.captureTextBackdrop(), width, height);
          } catch {
            readabilityBackdropFailures++;
          }
        }
        readability.add(frame, measurement.texts, raw, backdrop);
      }
      pixels.set(frame, measurePixels(frame, raw));
      if (flashFromCaptures && selected.includes(frame)) flashCells.set(frame, cellsFromRgb(raw, width, height));
      if (keepRaw.has(frame)) raws.set(frame, raw);
    };

    const walk = async () => {
      let next = 0;
      let failures = 0;
      const fail = (frame: number, message: string) => {
        failures++;
        occurrences.push({
          code: "RUNTIME_ERROR",
          frame,
          key: clean(message),
          message: `Frame ${frame} could not render: ${clean(message)}`,
          fix: "Fix this error first; the other counters cannot see a frame that does not render.",
        });
      };
      while (next < frames.length && failures < MAX_FAILED_FRAMES) {
        const opening = frames[next]!;
        currentFrame = opening;
        step(next);
        emitProgress(`Opening frame ${opening}`);
        const failed = await withFramePage(session, opening, events, async (page) => {
          for (; next < frames.length; next++) {
            const frame = frames[next]!;
            currentFrame = frame;
            if (frame !== opening) step(next);
            const thrown = page.exceptions;
            if (frame !== opening)
              try {
                await page.seek(frame);
              } catch (error) {
                if (page.exceptions === thrown) fail(frame, errorText(error));
                else failures++;
                next++;
                return;
              }
            if (page.exceptions > thrown) {
              failures++;
              next++;
              return;
            }
            await readFrame(page, frame);
          }
        });
        if (failed) {
          if (occurrences.some((item) => item.code === "RUNTIME_ERROR" && item.frame === opening)) failures++;
          else fail(opening, failed);
          next++;
        }
      }
      return next >= frames.length;
    };

    const startedAt = Date.now();
    const finished = await walk();
    const walkMs = Date.now() - startedAt;

    if (!pixels.size) {
      const reason = "no frame rendered";
      Object.assign(skipped, {
        textOffStage: reason,
        textOutsideRegion: reason,
        textOverlap: reason,
        textOccluded: reason,
        strayBlocks: reason,
        fallbackFonts: reason,
        deadFrames: reason,
        simultaneousEntry: reason,
        textCentredAlways: reason,
        emojiText: reason,
        slopPalette: reason,
        ...(safeZone ? { textOutsideSafeZone: reason } : {}),
      });
    }
    occurrences.push(...checkDeadFrames([...pixels.values()], last));
    occurrences.push(...occlusionOccurrences(occlusions, { width, height }));
    occurrences.push(...strayBlockOccurrences(darkBlocks));
    occurrences.push(
      ...slopFilmOccurrences(
        sampledTexts.sort((a, b) => a.frame - b.frame),
        { width },
      ),
    );
    const final = pixels.get(last);
    const beforeFinal = pixels.get(last - FADE_LOOKBACK_FRAMES);
    if (hasFinal && final && beforeFinal) occurrences.push(...checkFadedFinal(final, beforeFinal));
    else if (hasFinal) skipped.fadedFinal = "the last frames did not render";

    if (loopFrames !== undefined) {
      const first = pixels.get(0);
      const seam = pixels.get(loopFrames);
      if (!first || !seam) skipped.loopSeam = "frame 0 or the seam frame did not render";
      else if (first.hash !== seam.hash)
        occurrences.push({
          code: "LOOP_SEAM",
          frame: loopFrames,
          key: "seam",
          message: `Frame 0 and frame ${loopFrames} differ: ${comparePixels(raws.get(0)!, raws.get(loopFrames)!, width)}.`,
          fix: `Something in that area is not periodic. Make every animated value a function of frame % ${loopFrames}, with whole cycles per loop, and end easings where they start.`,
        });
    }

    const determinismChecked: number[] = [];
    /** Mismatches that were captured again: `cleared` ones were a flaky capture and are not findings. */
    const determinismRetried: { frame: number; cleared: boolean; first: string; retry?: string }[] = [];
    const notDeterministic = (frame: number, message: string): void => {
      occurrences.push({
        code: "NON_DETERMINISTIC",
        frame,
        key: "determinism",
        message,
        fix: "Parallel rendering will flicker here. Derive that area from useCurrentFrame() alone: replace Math.random() with random(seed), remove Date.now() and performance.now(), and do not accumulate state across frames in useState, useRef or module variables.",
      });
    };
    if (!finished) skipped.nonDeterministic = "the walk stopped early";
    else
      for (const frame of sample.filter((item) => pixels.has(item))) {
        currentFrame = frame;
        emitProgress(`Reopening frame ${frame} directly to compare`);
        const previous = frames[frames.indexOf(frame) - 1] ?? frame;
        const capture = async (opening: number): Promise<Buffer> => {
          watchdog.arm(`determinism reopen of frame ${frame} from frame ${opening}`, frameTimeoutMs);
          let raw: Buffer | undefined;
          const failed = await withFramePage(session, opening, events, async (page) => {
            if (opening !== frame) await page.seek(frame);
            raw = decodePng(await page.capture(), width, height);
          });
          if (!raw)
            throw new Error(
              opening === frame
                ? `not when opened directly: ${clean(failed ?? "the page threw")}`
                : `not when reached again from frame ${opening}: ${clean(failed ?? "the page threw")}`,
            );
          return raw;
        };
        try {
          const result = await compareDeterminism(
            raws.get(frame)!,
            () => capture(frame),
            () => capture(previous),
            width,
          );
          determinismChecked.push(frame);
          if (result.verdict !== "same")
            determinismRetried.push({
              frame,
              cleared: result.verdict === "flaky",
              first: result.first,
              ...(result.retry ? { retry: result.retry } : {}),
            });
          if (result.verdict === "differs")
            notDeterministic(
              frame,
              `Frame ${frame} opened directly differs from the same frame reached after earlier frames, and still differs when both are captured again: ${result.retry} (first capture: ${result.first}).`,
            );
        } catch (error) {
          notDeterministic(frame, `Frame ${frame} renders when reached after earlier frames but ${errorText(error)}.`);
        }
      }

    watchdog.arm("checks after the walk", frameTimeoutMs);
    if (render) occurrences.push(...flashOccurrences(measureFlashesInFile(render, fps)));
    else if (flashFromCaptures) {
      if (selected.every((frame) => flashCells.has(frame))) {
        const tracker = new FlashTracker();
        for (const frame of selected) tracker.push(flashCells.get(frame)!);
        occurrences.push(...flashOccurrences(tracker.report(fps), selected[0]));
      } else skipped.flashRisk = "a frame in the range did not render";
    }
    if (render)
      occurrences.push(
        ...checkRender(render, probeRender(render), {
          codec: options.codec ?? composition.defaultCodec ?? "h264",
          width,
          height,
          fps,
          durationInFrames,
          lastFrame: last,
        }),
      );

    const { kept: undeclared, intended: intendedOverflow } = splitIntended(
      dropTransits(dropEchoedExceptions(occurrences), positions, { width, height }),
    );
    const { kept, allowed, unusedAllow } = applyAllow(undeclared, options.allow);
    const counters = tally(kept, skipped);
    const findings = mergeOccurrences(kept);
    return {
      failing: kept.length > 0,
      table: formatTable(pixels.size, counters),
      metadata: {
        composition: { id, width, height, fps, durationInFrames },
        frames: pixels.size,
        framesChecked: [...pixels.keys()],
        counters,
        findings: findings.slice(0, MAX_FINDINGS),
        findingsOmitted: Math.max(0, findings.length - MAX_FINDINGS),
        skipped,
        allowed,
        unusedAllow,
        intendedOverflow,
        readability: {
          ...readability.report(selected.filter((frame) => pixels.has(frame))),
          backdropFailures: readabilityBackdropFailures,
        },
        textNodes,
        determinismChecked,
        determinismRetried,
        walkMs,
        msPerFrame: pixels.size ? Math.round(walkMs / pixels.size) : null,
        ...(finished ? {} : { abortedAfterFailedFrames: MAX_FAILED_FRAMES }),
        ...(safeZone ? { safeZone } : {}),
      },
    };
  });
}
