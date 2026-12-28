import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { CliErrorObject, emitProgress, parseArgs, runScript, type ErrorCode } from "../src/lib/cli";
import { directTake } from "../src/lib/speech/tone";
import { isPaidVoice, WALKTHROUGH_VOICES, type WalkthroughVoice } from "../src/types/walkthrough";

/**
 * Scripted product walkthroughs (RFC 0008, docs/walkthroughs.md). One script, one action per alias:
 * walkthrough:script validates and writes the readable view and voice request; walkthrough:voice makes the local draft
 * takes with word timings; walkthrough:time compiles capture steps and the timeline; walkthrough:capture records the
 * product; walkthrough:verify checks every target without recording; walkthrough:shots drafts and checks the framing of
 * a short vertical film.
 */

const ROOT = process.cwd();

const runJson = (args: string[], label: string): Record<string, unknown> => {
  const result = spawnSync(process.execPath, ["--import", "tsx", ...args], { cwd: ROOT, encoding: "utf8" });
  const line = result.stdout.trim().split("\n").at(-1) ?? "";
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(line) as Record<string, unknown>;
  } catch {
    throw new CliErrorObject({
      code: "INTERNAL",
      message: `${label} printed no JSON result: ${result.stderr.trim().slice(-400)}`,
    });
  }
  if (parsed["ok"] !== true)
    throw new CliErrorObject({
      code: ((parsed["error"] as string | undefined) ?? "INTERNAL") as ErrorCode,
      message: `${label}: ${String(parsed["message"] ?? "failed")}`,
    });
  return parsed;
};

const APP_DIRS = [
  "/Applications",
  "/Applications/Utilities",
  "/System/Applications",
  "/System/Applications/Utilities",
  "/System/Library/CoreServices",
  // An app installed elsewhere, such as one kept in another app's support folder: colon-separated absolute folders.
  ...(process.env.WALKTHROUGH_APP_DIRS ?? "").split(":").filter((d) => path.isAbsolute(d)),
];

/**
 * The Dock of a walkthrough's macOS desktop: each named app's icon file (CFBundleIconFile, an .icns) converted with
 * sips, at its largest size (up to 1024 px), into the project's walkthrough/desktop/icons. An app that is not installed, or has no icon file, gets a plain
 * tile and a warning. The app the film shows is marked running.
 */
const dockFor = (
  projectDir: string,
  apps: string[],
  shown: string | undefined,
  warnings: string[],
): { name: string; icon: string | null; running: boolean }[] => {
  const dir = path.join(projectDir, "walkthrough", "desktop", "icons");
  mkdirSync(dir, { recursive: true });
  return apps.map((name) => {
    const running = Boolean(shown) && name.toLowerCase() === shown!.toLowerCase();
    const bundle = APP_DIRS.map((d) => path.join(d, `${name}.app`)).find((p) => existsSync(p));
    if (!bundle) {
      warnings.push(`desktop.apps: ${name} is not installed here, so its Dock icon is a plain tile`);
      return { name, icon: null, running };
    }
    const real = realpathSync(bundle);
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    // The largest image in the .icns (up to 1024 px): a Dock icon stays sharp in a 4K close-up.
    const out = path.join(dir, `${slug}@1024.png`);
    if (!existsSync(out)) {
      const file = spawnSync(
        "plutil",
        ["-extract", "CFBundleIconFile", "raw", path.join(real, "Contents", "Info.plist")],
        {
          encoding: "utf8",
        },
      ).stdout.trim();
      const icns = file ? path.join(real, "Contents", "Resources", file.endsWith(".icns") ? file : `${file}.icns`) : "";
      if (
        !icns ||
        !existsSync(icns) ||
        spawnSync("sips", ["-s", "format", "png", "-Z", "1024", icns, "--out", out]).status !== 0
      ) {
        warnings.push(`desktop.apps: ${name} has no icon file, so its Dock icon is a plain tile`);
        return { name, icon: null, running };
      }
    }
    return { name, icon: path.relative(path.join(ROOT, "public"), out), running };
  });
};

runScript(async () => {
  const args = parseArgs([
    {
      name: "action",
      required: true,
      choices: ["script", "voice", "time", "capture", "verify", "shots", "render", "style", "package", "drift"],
      description: "Fixed by the command alias",
    },
    { name: "project", required: true, description: "Project ID; the script is public/projects/<id>/walkthrough.json" },
    { name: "locale", description: "Locale to work on (default: the script's first)" },
    { name: "chapter", description: "One chapter ID (default: every chapter)" },
    {
      name: "voice",
      description: "voice: installed Apple voice identifier (default: the script's voice.voice, else the system voice)",
    },
    {
      name: "engine",
      choices: WALKTHROUGH_VOICES,
      description:
        "voice: override the script's voice.engine (local draft, a registered voice cloned here, or a paid final voice)",
    },
    {
      name: "execute",
      type: "boolean",
      default: false,
      description: "voice (elevenlabs): make the paid takes; without it the action only plans and quotes them",
    },
    {
      name: "max-cost-usd",
      type: "number",
      description: "voice (elevenlabs): the user's authorised bound per take, required with --execute",
    },
    {
      name: "accept-licence",
      type: "boolean",
      description: "voice, clone engine: the user agreed to the credit the model's licence asks for (higgs3)",
    },
    {
      name: "retake",
      type: "number",
      description:
        "voice (elevenlabs): a new paid attempt number, only after the user agreed to pay again for a take whose submit stayed ambiguous",
    },
    {
      name: "format",
      choices: ["landscape", "vertical", "square", "all"],
      description: "render: one format, or all of the script's formats (default)",
    },
    {
      name: "photo",
      type: "boolean",
      default: false,
      description:
        "render: the photographic route. The screen renders alone, Blender Cycles maps it onto the real device model's glass, and the plate gets the captions, keys and sound. Slow: about 30 s a frame at 64 samples; resumes where it stopped",
    },
    {
      name: "samples",
      type: "number",
      default: 64,
      description: "render --photo: Cycles samples per frame",
    },
    {
      name: "style-action",
      choices: ["list", "show", "save"],
      default: "show",
      description:
        "style: list presets and saved topic styles, show the resolved style, or save it as a topic style (--name)",
    },
    { name: "name", description: "style save: the topic style's name (lowercase, dashes)" },
    {
      name: "out",
      description: "package: folder for the finished files (default: out/<topic>/)",
    },
    {
      name: "manifest",
      description: "drift: one packaged video's .screens.json (default: every one of the project's in --out)",
    },
    {
      name: "date",
      description: "package: render date for the file names as YYYY-MM-DD (default: the render file's date)",
    },
    {
      name: "replace",
      type: "boolean",
      default: false,
      description:
        "capture: delete this chapter and locale's previous capture first (the user has said it may be replaced); shots: draft the framing again, keeping the old file as shots.replaced-<n>.json",
    },
  ] as const);
  const { walkthroughPaths, readScript, scriptMarkdown, linesFor, loadTakes, estimatedTakes, lineHash } =
    await import("../src/lib/walkthrough/project");
  const { compileChapter, markWarnings, WalkthroughTimeError } = await import("../src/lib/walkthrough/time");
  const { chapterSpeech, splitHeardTake, splitTake, strayPieces, takeSound } =
    await import("../src/lib/walkthrough/whole-take");
  // Word times only say roughly where a beat ends: takes are cut, and then checked, by their own silences.
  const soundOf = (file: string) => {
    const run = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], {
      maxBuffer: 1 << 30,
    });
    if (run.status !== 0)
      throw new CliErrorObject({ code: "FFMPEG_MISSING", message: `Cannot read ${file}: ${run.stderr}` });
    const bytes = new Uint8Array(run.stdout);
    return takeSound(new Float32Array(bytes.buffer, 0, Math.floor(bytes.length / 4)), 16_000);
  };
  const { readWords } = await import("../src/lib/film/narration");
  const { checkScript, formatFinding } = await import("../src/lib/walkthrough/script-check");
  const { voiceFor } = await import("../src/types/walkthrough");
  const paths = walkthroughPaths(ROOT, args.project!);
  if (!existsSync(paths.project))
    throw new CliErrorObject({ code: "PROJECT_NOT_FOUND", message: `No project ${args.project} in public/projects` });

  const guard = <T>(work: () => T): T => {
    try {
      return work();
    } catch (error) {
      if (error instanceof WalkthroughTimeError)
        throw new CliErrorObject({ code: "VALIDATION", message: error.message });
      throw error;
    }
  };
  const { script, hash } = guard(() => readScript(paths.script));
  const guardStyle = <T>(work: () => T): T => {
    try {
      return work();
    } catch (error) {
      throw new CliErrorObject({ code: "VALIDATION", message: error instanceof Error ? error.message : String(error) });
    }
  };
  const locale = args.locale ?? script.locales[0]!;
  if (!script.locales.includes(locale))
    throw new CliErrorObject({
      code: "INVALID_INPUT",
      message: `Locale ${locale} is not one of ${script.locales.join(", ")}`,
    });
  const chapters = args.chapter ? script.chapters.filter((c) => c.id === args.chapter) : script.chapters;
  if (!chapters.length) throw new CliErrorObject({ code: "INVALID_INPUT", message: `No chapter ${args.chapter}` });

  switch (args.action) {
    case "script": {
      const warnings: string[] = [];
      for (const chapter of script.chapters)
        for (const beat of chapter.beats) {
          const targets = [
            ...beat.actions.flatMap((a) => ("target" in a && a.target ? [a.target] : [])),
            ...(beat.focus ? [beat.focus.target] : []),
          ];
          if (targets.some((t) => "css" in t))
            warnings.push(
              `beat ${beat.id}: a CSS target breaks when the product's markup changes; prefer tour, testId or role + name`,
            );
        }
      warnings.push(...checkScript(script, { locale, hasResearch: existsSync(paths.research) }).map(formatFinding));
      const lines = guard(() => linesFor(script, locale));
      mkdirSync(paths.voiceDir(locale), { recursive: true });
      writeFileSync(paths.markdown, scriptMarkdown(script, locale, hash));
      const request = {
        version: 1,
        kind: "scenes",
        sourceLanguage: locale,
        units: lines.map((line) => ({ id: line.beat, text: line.text })),
      };
      writeFileSync(paths.voiceRequest(locale), `${JSON.stringify(request, null, 2)}\n`);
      return {
        outputs: [paths.markdown, paths.voiceRequest(locale)],
        metadata: { scriptHash: hash, locale, chapters: script.chapters.length, beats: lines.length, warnings },
      };
    }

    case "voice": {
      const lines = guard(() => linesFor(script, locale)).filter((line) => chapters.some((c) => c.id === line.chapter));
      const engine = (args.engine ?? script.voice.engine) as WalkthroughVoice;
      const paidVoice = isPaidVoice(engine);
      const voiced = voiceFor(script, locale);
      const voice = args.voice ?? voiced.voice ?? (engine === "local" ? "system" : undefined);
      if (!voice)
        throw new CliErrorObject({
          code: "INVALID_INPUT",
          message: `The ${engine} voice needs a voice id: voice.voice in walkthrough.json or --voice`,
        });
      // The engine is part of a take's identity: a new engine or voice re-voices every line. Since the v4 model came in,
      // so are the model, a whole-chapter take, the pronunciations and each beat's tone (a v2 per-line take keeps its key).
      const model =
        engine === "fish"
          ? "s3-pro"
          : engine === "minimax"
            ? "speech-2.8-hd"
            : (voiced.model ?? (engine === "clone" ? "voxcpm2" : "eleven_multilingual_v2"));
      const wholeTake = paidVoice && script.voice.take === "chapter";
      const pronunciations = engine === "elevenlabs" && model === "eleven_v4" ? (voiced.pronunciations ?? {}) : {};
      const baseKey =
        engine === "local"
          ? voice
          : engine === "elevenlabs" && model === "eleven_multilingual_v2" && !wholeTake
            ? `${engine}:${voice}`
            : `${engine}:${voice}:${model}${wholeTake ? ":chapter" : ""}${
                Object.keys(pronunciations).length ? `:${JSON.stringify(pronunciations)}` : ""
              }`;
      const toneOf = new Map(
        script.chapters.flatMap((c) => c.beats.map((b) => [b.id, engine === "local" ? undefined : b.tone])),
      );
      const keyFor = (beat: string) => (toneOf.get(beat) ? `${baseKey}#${toneOf.get(beat)}` : baseKey);
      const indexFile = paths.takesIndex(locale);
      const index = existsSync(indexFile)
        ? (JSON.parse(readFileSync(indexFile, "utf8")) as Record<
            string,
            { textHash: string; voice: string; durationSec: number; engine?: string }
          >)
        : {};
      const stale = lines.filter(
        (line) =>
          // A cloned voice is free to read again: --retake gives every chosen line another take.
          (engine === "clone" && args.retake !== undefined) ||
          index[line.beat]?.textHash !== lineHash(line.text, keyFor(line.beat)) ||
          !existsSync(paths.take(locale, line.beat)) ||
          !existsSync(paths.takeWords(locale, line.beat)),
      );
      mkdirSync(paths.voiceDir(locale), { recursive: true });
      const cloneWarnings: string[] = [];
      const encode = (from: string, to: string) => {
        const run = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", from, "-c:a", "libmp3lame", "-b:a", "256k", to], {
          encoding: "utf8",
        });
        if (run.status !== 0)
          throw new CliErrorObject({ code: "FFMPEG_MISSING", message: `Cannot encode ${from}: ${run.stderr}` });
      };
      const timeTake = (beat: string) => {
        emitProgress(`Word timings for ${beat}`);
        hear(paths.take(locale, beat), paths.takeWords(locale, beat));
      };
      const hear = (audio: string, words: string) =>
        runJson(
          [
            "scripts/speech-local.ts",
            "--input",
            audio,
            "--output",
            words,
            "--language",
            locale,
            "--no-vad",
            "--no-diarize",
            "--force",
          ],
          "speech:local",
        );
      const probeSeconds = (file: string) => {
        const probe = spawnSync(
          "ffprobe",
          ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file],
          { encoding: "utf8" },
        );
        const seconds = Number(probe.stdout.trim());
        if (!(seconds > 0)) throw new CliErrorObject({ code: "FFMPEG_MISSING", message: `Cannot read ${file}` });
        return seconds;
      };

      if (paidVoice && stale.length) {
        if (args.execute && !(args["max-cost-usd"]! > 0))
          throw new CliErrorObject({
            code: "INVALID_INPUT",
            message: "--execute needs --max-cost-usd: the user's authorised bound per take (this voice is paid)",
          });
        const dir = path.join(paths.voiceDir(locale), engine);
        mkdirSync(dir, { recursive: true });
        const planned: Record<string, unknown>[] = [];
        // A whole-chapter take re-voices its chapter when any of its lines changed; otherwise each stale line alone.
        const groups = wholeTake
          ? chapters
              .filter((c) => stale.some((l) => l.chapter === c.id))
              .map((c) => ({ id: c.id, lines: lines.filter((l) => l.chapter === c.id) }))
          : stale.map((l) => ({ id: l.beat, lines: [l] }));
        const cut = (file: string, from: number, to: number, out: string) => {
          const run = spawnSync(
            "ffmpeg",
            [
              "-v",
              "error",
              "-y",
              "-i",
              file,
              "-ss",
              from.toFixed(3),
              "-to",
              to.toFixed(3),
              // Integer samples: with float input ffmpeg 9.1's libmp3lame rejects some short last frames
              // ("inadequate AVFrame plane padding").
              "-c:a",
              "libmp3lame",
              "-sample_fmt",
              "s32p",
              "-q:a",
              "2",
              out,
            ],
            { encoding: "utf8" },
          );
          if (run.status !== 0)
            throw new CliErrorObject({ code: "FFMPEG_MISSING", message: `Cannot cut ${file}: ${run.stderr}` });
        };
        // Neither Fish nor MiniMax says when each word is spoken: the local recogniser hears the take instead.
        const keepTake = (file: string, spoken: typeof lines) => {
          const pieces = wholeTake
            ? (() => {
                const heard = file.replace(/\.mp3$/, ".words.json");
                hear(file, heard);
                return guard(() => splitHeardTake(readWords(heard), spoken, probeSeconds(file), soundOf(file)));
              })()
            : [{ beat: spoken[0]!.beat, from: 0, to: 0, words: [] }];
          for (const piece of pieces) {
            const line = spoken.find((l) => l.beat === piece.beat)!;
            const take = paths.take(locale, piece.beat);
            if (wholeTake) {
              cut(file, piece.from, piece.to, take);
              writeFileSync(
                paths.takeWords(locale, piece.beat),
                `${JSON.stringify({ version: 1, source: path.relative(ROOT, file), timing: "local-recognition", words: piece.words }, null, 2)}\n`,
              );
            } else {
              copyFileSync(file, take);
              timeTake(piece.beat);
            }
            index[piece.beat] = {
              textHash: lineHash(line.text, keyFor(piece.beat)),
              voice: keyFor(piece.beat),
              engine,
              durationSec: probeSeconds(take),
            };
          }
        };
        for (const group of groups) {
          const speech = chapterSpeech(
            group.lines.map((l) => ({ beat: l.beat, text: l.text, tone: toneOf.get(l.beat) })),
            pronunciations,
          );
          // A retake is a new asset and operation: the ambiguous attempt keeps its own.
          const id = `${lineHash(speech.directedText, baseKey).slice(0, 10)}${args.retake ? `-r${args.retake}` : ""}`;
          const output = path.relative(ROOT, path.join(dir, `${group.id}-${id}.mp3`));
          const requestFile = path.join(dir, `${group.id}-${id}.request.json`);
          const directed = speech.directedText !== speech.approvedText;
          if (engine !== "elevenlabs") {
            const direction = directTake(
              engine === "fish" ? "fish" : "minimax",
              group.lines.map((l) => ({ text: l.text, tone: toneOf.get(l.beat) })),
            );
            const words = path.join(dir, `${group.id}-${id}.txt`);
            writeFileSync(words, `${direction.text}\n`);
            // The file name holds the take's hash, so a file already there is this very take, paid for earlier.
            const made = args.execute === true && existsSync(path.join(ROOT, output));
            const result = made
              ? { metadata: { state: "published" } }
              : runJson(
                  [
                    "scripts/voice-take.ts",
                    "--action",
                    "take",
                    "--engine",
                    engine,
                    "--project",
                    args.project!,
                    "--voice",
                    voice,
                    "--language",
                    locale,
                    "--text-file",
                    words,
                    ...(direction.emotion ? ["--emotion", direction.emotion] : []),
                    "--output",
                    output,
                    "--operation-id",
                    `walkthrough-${group.id}-${id}`,
                    ...(args.execute ? ["--execute", "--max-cost-usd", String(args["max-cost-usd"])] : []),
                  ],
                  "voice:take",
                );
            const metadata = (result["metadata"] ?? {}) as Record<string, unknown>;
            planned.push({
              take: group.id,
              beats: group.lines.map((l) => l.beat),
              characters: direction.text.length,
              state: metadata["state"],
              quote: metadata["quote"],
              output,
              ...(direction.dropped
                ? {
                    warning: `${engine} cannot read ${wholeTake ? "these lines' tones in one take" : "this tone"}; read plainly`,
                  }
                : {}),
            });
            if (args.execute) keepTake(path.join(ROOT, output), group.lines);
            continue;
          }
          writeFileSync(
            requestFile,
            `${JSON.stringify(
              {
                version: 1,
                task: "tts",
                projectId: args.project,
                output,
                language: locale.split("-")[0],
                model,
                text: speech.directedText,
                ...(directed ? { approvedText: speech.approvedText } : {}),
                ...(speech.pronunciations.length ? { pronunciations: speech.pronunciations } : {}),
                voiceId: voice,
                sceneId: group.id,
                operationId: `walkthrough-${group.id}-${id}`,
              },
              null,
              2,
            )}\n`,
          );
          const result = runJson(
            [
              "scripts/generate-voiceover.ts",
              "--project",
              args.project!,
              "--request",
              path.relative(ROOT, requestFile),
              ...(args.execute ? ["--no-dry-run", "--max-cost-usd", String(args["max-cost-usd"])] : []),
            ],
            "generate:voiceover",
          );
          const metadata = (result["metadata"] ?? {}) as Record<string, unknown>;
          planned.push({
            take: group.id,
            beats: group.lines.map((l) => l.beat),
            characters: speech.directedText.length,
            state: metadata["state"],
            quote: metadata["quote"],
            output,
          });
          const file = path.join(ROOT, output);
          if (!args.execute || !existsSync(file)) continue;
          // The provider's own word alignment times the beats; the local recognizer only when it gave none.
          const sidecar = file.replace(/\.mp3$/, ".words.json");
          const words = existsSync(sidecar) ? readWords(sidecar) : undefined;
          const pieces =
            group.lines.length > 1 || wholeTake
              ? words
                ? guard(() => splitTake(words, group.lines, probeSeconds(file), soundOf(file)))
                : undefined
              : [{ beat: group.lines[0]!.beat, from: 0, to: 0, words: words ?? [] }];
          if (!pieces)
            throw new CliErrorObject({ code: "VALIDATION", message: `${output}: no word alignment to cut it by` });
          for (const piece of pieces) {
            const line = group.lines.find((l) => l.beat === piece.beat)!;
            if (pieces.length > 1 || wholeTake) cut(file, piece.from, piece.to, paths.take(locale, piece.beat));
            else copyFileSync(file, paths.take(locale, piece.beat));
            if (words)
              writeFileSync(
                paths.takeWords(locale, piece.beat),
                `${JSON.stringify({ version: 1, source: output, timing: "provider-alignment", words: piece.words }, null, 2)}\n`,
              );
            else timeTake(piece.beat);
            index[piece.beat] = {
              textHash: lineHash(line.text, keyFor(piece.beat)),
              voice: keyFor(piece.beat),
              engine,
              durationSec: probeSeconds(paths.take(locale, piece.beat)),
            };
          }
        }
        if (args.execute) writeFileSync(indexFile, `${JSON.stringify(index, null, 2)}\n`);
        return {
          outputs: args.execute ? stale.map((l) => paths.take(locale, l.beat)) : [],
          metadata: {
            locale,
            engine,
            voice,
            state: args.execute ? "published" : "planned",
            lines: planned,
            cached: lines.length - stale.length,
            next: args.execute
              ? "Run walkthrough:time, then walkthrough:capture --replace: new takes move the click frames"
              : "Show the user the quotes; with their authorised bound run again with --execute --max-cost-usd <usd>",
          },
        };
      }

      if (stale.length) {
        const work = path.join(paths.voiceDir(locale), "tts");
        rmSync(work, { recursive: true, force: true });
        mkdirSync(work, { recursive: true });
        const request = path.join(work, "request.json");
        writeFileSync(
          request,
          JSON.stringify({
            version: 1,
            kind: "scenes",
            sourceLanguage: locale,
            units: stale.map((l) => ({
              id: l.beat,
              text: l.text,
              ...(toneOf.get(l.beat) ? { tone: toneOf.get(l.beat) } : {}),
            })),
          }),
        );
        emitProgress(`Voicing ${stale.length} changed line(s) with the local voice`);
        const clone = engine === "clone";
        runJson(
          [
            "scripts/local-task.ts",
            "--task",
            "speech.synthesise",
            "--input",
            request,
            "--output",
            path.join(work, "result.json"),
            ...(voice === "system" ? [] : ["--voice", voice]),
            ...(clone ? ["--engine", "clone", "--model", model] : []),
            ...(clone && args.retake ? ["--seed", String(7 + args.retake)] : []),
            ...(clone && args["accept-licence"] ? ["--accept-licence"] : []),
          ],
          "voiceover:local",
        );
        const synth = JSON.parse(readFileSync(path.join(work, "result.json"), "utf8")) as {
          result: { units: { id: string; file: string; words?: string; durationSec: number }[] };
          warnings?: string[];
        };
        cloneWarnings.push(...(synth.warnings ?? []));
        for (const unit of synth.result.units) {
          const line = stale.find((l) => l.beat === unit.id)!;
          if (clone) {
            encode(unit.file, paths.take(locale, unit.id));
            copyFileSync(unit.words!, paths.takeWords(locale, unit.id));
          } else {
            copyFileSync(unit.file, paths.take(locale, unit.id));
            timeTake(unit.id);
          }
          index[unit.id] = {
            textHash: lineHash(line.text, keyFor(unit.id)),
            voice: keyFor(unit.id),
            engine,
            durationSec: unit.durationSec,
          };
        }
        writeFileSync(indexFile, `${JSON.stringify(index, null, 2)}\n`);
        rmSync(work, { recursive: true, force: true });
      }
      return {
        outputs: lines.map((l) => paths.take(locale, l.beat)),
        metadata: {
          locale,
          engine,
          voice,
          voiced: stale.map((l) => l.beat),
          cached: lines.length - stale.length,
          ...(cloneWarnings.length ? { warnings: cloneWarnings } : {}),
          spendUsd: 0,
        },
      };
    }

    case "time": {
      const results = chapters.map((chapter) => {
        const takes = guard(() => loadTakes(paths, script, chapter.id, locale));
        const { capture, timeline, warnings, segments } = guard(() =>
          compileChapter(script, chapter.id, locale, takes),
        );
        for (const [beat, take] of Object.entries(takes))
          for (const { at, sec } of strayPieces(soundOf(path.join(ROOT, "public", take.file))))
            warnings.push(
              `beat ${beat}: a ${Math.round(sec * 1000)} ms sound stands alone at ${at.toFixed(2)} s of its take, as when a word is cut in two; listen to it, and re-voice the chapter if it is heard`,
            );
        mkdirSync(paths.chapterDir(chapter.id, locale), { recursive: true });
        // A chapter of several apps: one capture script per segment, each rebased to its own frame 0.
        const stepFiles = segments
          ? segments.map((segment) => {
              const file = paths.segmentSteps(chapter.id, locale, segment.segment);
              writeFileSync(file, `${JSON.stringify(segment, null, 2)}\n`);
              return file;
            })
          : [paths.captureSteps(chapter.id, locale)];
        if (!segments) writeFileSync(paths.captureSteps(chapter.id, locale), `${JSON.stringify(capture, null, 2)}\n`);
        const placed = timeline.segments
          ? {
              ...timeline,
              segments: timeline.segments.map((segment) => ({
                ...segment,
                capture: paths.segmentCapturePublic(chapter.id, locale, segment.id),
              })),
            }
          : timeline;
        writeFileSync(
          paths.timeline(chapter.id, locale),
          `${JSON.stringify({ ...placed, capture: paths.capturePublic(chapter.id, locale), scriptHash: hash }, null, 2)}\n`,
        );
        return {
          chapter: chapter.id,
          durationSec: timeline.durationInFrames / timeline.fps,
          steps: (segments ?? [capture]).reduce((n, c) => n + c.steps.length, 0),
          ...(segments ? { segments: segments.map((c) => c.segment) } : {}),
          warnings,
          takes: Object.fromEntries(Object.entries(takes).map(([beat, take]) => [beat, take.durationSec])),
          files: [...stepFiles, paths.timeline(chapter.id, locale)],
        };
      });
      // The craft checks again on the real takes: pace and still screens are measured, no longer estimated.
      const spoken = Object.fromEntries(results.flatMap((r) => Object.entries(r.takes)));
      const craft = checkScript(script, { locale, hasResearch: existsSync(paths.research), takes: spoken })
        .filter((f) => f.beat && f.beat in spoken && ["hook", "static", "pace"].includes(f.rule))
        .map(formatFinding);
      return {
        outputs: results.flatMap((r) => r.files),
        metadata: { locale, chapters: results.map(({ files, takes, ...r }) => r), craft },
      };
    }

    case "package": {
      const { packageChapters } = await import("../src/lib/walkthrough/package-run");
      const formats =
        !args.format || args.format === "all" ? script.formats : [args.format as (typeof script.formats)[number]];
      const result = guard(() =>
        packageChapters({
          root: ROOT,
          projectId: args.project!,
          script,
          scriptHash: hash,
          locale,
          chapters: chapters.map((c) => c.id),
          formats,
          outDir: args.out,
          date: args.date,
        }),
      );
      return { outputs: result.outputs, metadata: { videos: result.videos, warnings: result.warnings } };
    }

    case "drift": {
      const { driftOne, findManifests } = await import("../src/lib/walkthrough/drift");
      const { slugify } = await import("../src/lib/package/naming");
      const manifests = args.manifest
        ? [path.resolve(ROOT, args.manifest)]
        : findManifests(
            path.resolve(ROOT, args.out ?? path.join("out", slugify(script.publish?.topic ?? script.product.name))),
            args.project!,
            args.chapter,
            args.locale,
          );
      if (!manifests.length)
        throw new CliErrorObject({
          code: "STAGE_INCOMPLETE",
          message: `No packaged screens for ${args.project}; run walkthrough:package, or pass --manifest or --out`,
        });
      let host: string | undefined;
      const openUrl = async (url: string) => {
        if (!url.startsWith("replica:")) return url;
        host ??= await (
          await import("../src/lib/walkthrough/replica-host/build")
        ).buildReplicaHost(ROOT, (line) => emitProgress(line));
        return host;
      };
      const reports = [];
      for (const file of manifests)
        reports.push(await driftOne(ROOT, script, hash, file, openUrl, (line) => emitProgress(line)));
      const stale = reports.filter((r) => r.stale.length);
      return {
        outputs: manifests,
        metadata: { checked: reports.length, stale: stale.length, reports },
      };
    }

    case "style": {
      const { WALKTHROUGH_PRESETS, listTopicStyles, resolveStyle, writeTopicStyle } =
        await import("../src/lib/walkthrough/styles");
      if (args["style-action"] === "list")
        return {
          outputs: [],
          metadata: {
            presets: Object.fromEntries(Object.entries(WALKTHROUGH_PRESETS).map(([id, p]) => [id, p.description])),
            topics: listTopicStyles(ROOT),
            using: script.style.use,
          },
        };
      const resolved = guardStyle(() => resolveStyle(script.style, ROOT));
      if (args["style-action"] === "save") {
        if (!args.name) throw new CliErrorObject({ code: "INVALID_INPUT", message: "style save needs --name <topic>" });
        const file = writeTopicStyle(
          ROOT,
          args.name,
          `${args.project}:${resolved.use}`,
          resolved.style,
          new Date().toISOString(),
        );
        return {
          outputs: [file],
          metadata: {
            name: args.name,
            hash: resolved.hash,
            next: `Set "style": { "use": "${args.name}" } in each walkthrough.json on this topic`,
          },
        };
      }
      return {
        outputs: [],
        metadata: { use: resolved.use, source: resolved.source, hash: resolved.hash, style: resolved.style },
      };
    }

    case "shots": {
      const { frameChapter } = await import("../src/lib/walkthrough/short");
      const reports = chapters.map((chapter) =>
        frameChapter({ root: ROOT, project: args.project!, chapter: chapter.id, locale }, args.replace),
      );
      return {
        outputs: reports.map((report) => report.file),
        metadata: { locale, chapters: reports.map(({ file: _file, ...report }) => report) },
      };
    }

    case "render": {
      const { renderClip } = await import("../src/lib/vision/composition");
      const { resolveStyle, resolveSounds } = await import("../src/lib/walkthrough/styles");
      const resolved = guardStyle(() => resolveStyle(script.style, ROOT));
      const { sounds, warnings } = resolveSounds(resolved.style, ROOT);
      const formats =
        !args.format || args.format === "all" ? script.formats : [args.format as (typeof script.formats)[number]];
      // A short vertical film has its own composition and needs an approved framing: refused here, before any format
      // renders and before the style lock moves.
      const shorts = new Map<string, string>();
      if (formats.includes("vertical") && resolved.style.vertical?.layout === "short") {
        if (args.photo)
          throw new CliErrorObject({
            code: "VALIDATION",
            message: 'style.vertical.layout "short" has no photographic route; drop --photo or pass another --format',
          });
        const { shortProps } = await import("../src/lib/walkthrough/short");
        const ready = chapters.map((chapter) => ({
          file: path.join(paths.chapterDir(chapter.id, locale), "render-props.short.json"),
          props: shortProps(
            { root: ROOT, project: args.project!, chapter: chapter.id, locale },
            script,
            resolved.style,
          ),
        }));
        for (const { file, props } of ready) {
          writeFileSync(file, `${JSON.stringify(props)}\n`);
          shorts.set(props.chapter, file);
        }
        if (Object.values(sounds).some(Boolean))
          warnings.push("the short vertical film plays the voice alone: style.sounds is not used in it");
      }
      const resolveDock = (style: typeof resolved.style, notes: string[]) =>
        style.desktop.show === "off"
          ? []
          : dockFor(paths.project, style.desktop.apps, style.desktop.appName ?? style.frame.label, notes);
      // A real device model where the style asks for one and it is synced (docs/photoreal-3d.md).
      const frameStyle = resolved.style.frame;
      let device: string | null = null;
      if (
        frameStyle.render === "3d" &&
        frameStyle.model === "photo" &&
        (frameStyle.kind === "phone" || frameStyle.kind === "laptop")
      ) {
        const rel = `shared/3d/${frameStyle.kind}.glb`;
        if (existsSync(path.join(ROOT, "public", rel))) device = rel;
        else
          warnings.push(
            `frame.model "photo": public/${rel} is not synced, so the drawn ${frameStyle.kind} is used; run pnpm assets:sync --family 3d`,
          );
      }
      const wallpaper = resolved.style.desktop.wallpaper;
      if (wallpaper) {
        // Same rule as wallpaperPath in WalkthroughChapter.tsx (a short name is a shared collection entry).
        const rel = /\.[a-z0-9]+$/i.test(wallpaper) ? wallpaper : `shared/wallpapers/${wallpaper}.jpg`;
        const file = path.join(ROOT, "public", rel);
        if (!existsSync(file))
          warnings.push(
            `desktop.wallpaper ${wallpaper}: ${path.relative(ROOT, file)} is missing; run pnpm assets:sync --family wallpapers`,
          );
      }
      // The Dock's icons, extracted from the installed apps into the project (git-ignored, never tracked).
      const dockApps = resolveDock(resolved.style, warnings);
      // A project remembers the style hash it last rendered with, so a topic style edited since is never a surprise.
      const lockFile = path.join(paths.root, "style.lock.json");
      const lock = existsSync(lockFile)
        ? (JSON.parse(readFileSync(lockFile, "utf8")) as { use: string; hash: string })
        : undefined;
      if (lock && (lock.use !== resolved.use || lock.hash !== resolved.hash))
        warnings.push(
          `style changed since the last render (${lock.use}@${lock.hash} → ${resolved.use}@${resolved.hash}); earlier chapters on this topic may look different`,
        );
      writeFileSync(lockFile, `${JSON.stringify({ use: resolved.use, hash: resolved.hash }, null, 2)}\n`);
      const { renderProfile, renderMediaOptions, captureScaleFor } = await import("../src/lib/render-profiles");
      const profile = renderProfile(script.profile);
      // The capture must hold enough pixels for the profile's output at the camera's usual depth (about 1.6x).
      const wantScale = captureScaleFor(profile, 1920 * 0.86, script.source.viewport[0]);
      if (script.source.scale < wantScale && !chapters.every((c) => c.segments))
        warnings.push(
          `profile ${profile.id} wants source.scale ${wantScale} or more (it is ${script.source.scale}): close-ups would be upscaled`,
        );
      // A chapter of several apps: each segment's own capture.
      const { segmentSource } = await import("../src/types/walkthrough");
      for (const chapter of chapters)
        for (const segment of chapter.segments ?? []) {
          const own = segmentSource(script.source, segment.source);
          const want = captureScaleFor(profile, 1920 * 0.86, own.viewport[0]);
          if (own.scale < want)
            warnings.push(
              `${chapter.id}/${segment.id}: profile ${profile.id} wants scale ${want} or more (it is ${own.scale}): close-ups would be upscaled`,
            );
        }
      const COMPOSITIONS = {
        landscape: "WalkthroughLandscape",
        vertical: "WalkthroughVertical",
        square: "WalkthroughSquare",
      } as const;
      const SIZES = { landscape: "1920x1080", vertical: "1080x1920", square: "1080x1080" } as const;
      /**
       * The photographic route for one chapter and format: the screen alone as PNG frames, Blender's screen_swap shot
       * with them on the real model's glass (resuming any frames already made), and props that play that plate under
       * the captions, keys and sound. Returns the props file for the final pass.
       */
      const photoPlate = (chapterId: string, format: keyof typeof COMPOSITIONS, propsFile: string): string => {
        const kind = resolved.style.frame.kind;
        if (kind !== "phone" && kind !== "laptop")
          throw new CliErrorObject({
            code: "VALIDATION",
            message: `--photo needs frame.kind phone or laptop (a real model in public/shared/3d), not ${kind}`,
          });
        if (!existsSync(path.join(ROOT, "public", "shared", "3d", `${kind}.glb`)))
          throw new CliErrorObject({
            code: "ASSET_MISSING",
            message: `public/shared/3d/${kind}.glb is not synced; run pnpm assets:sync --family 3d`,
          });
        const work = path.join(ROOT, "out", args.project!, "walkthrough-photo", `${chapterId}-${locale}-${format}`);
        const screenDir = path.join(work, "screen");
        mkdirSync(screenDir, { recursive: true });
        const base = JSON.parse(readFileSync(propsFile, "utf8")) as Record<string, unknown>;
        const screenProps = path.join(work, "screen-props.json");
        writeFileSync(screenProps, `${JSON.stringify({ ...base, screenOnly: true })}\n`);
        const timeline = JSON.parse(readFileSync(paths.timeline(chapterId, locale), "utf8")) as {
          durationInFrames: number;
        };
        const frames = timeline.durationInFrames;
        if (readdirSync(screenDir).filter((f) => f.endsWith(".png")).length < frames) {
          emitProgress(`Rendering the screen of ${chapterId} (${locale}) alone, ${frames} frames`);
          const result = spawnSync(
            path.join(ROOT, "node_modules", ".bin", "remotion"),
            [
              "render",
              "src/components/WalkthroughRoot.tsx",
              "WalkthroughLandscape",
              screenDir,
              `--props=${screenProps}`,
              "--sequence",
              "--image-format=png",
              "--gl=angle",
              "--log=error",
            ],
            { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "ignore", "pipe"] },
          );
          if (result.status !== 0)
            throw new CliErrorObject({
              code: "INTERNAL",
              message: `screen render failed: ${result.stderr.slice(-400)}`,
            });
        }
        const shot = resolved.style.shot;
        const plate = path.join(paths.chapterDir(chapterId, locale), `photo-plate-${format}.mp4`);
        emitProgress(`Blender Cycles: ${frames} frames on the ${kind} model at ${args.samples} samples`);
        runJson(
          [
            "scripts/blender-run.ts",
            "--script",
            "scripts/blender/screen_swap.py",
            "--output",
            path.join(work, "plate"),
            "--samples",
            String(args.samples),
            "--resolution",
            SIZES[format],
            "--engine",
            "cycles",
            "--resume",
            "--encode",
            "h264",
            "--encode-to",
            plate,
            "--project",
            args.project!,
            "--script-args",
            JSON.stringify([
              JSON.stringify({
                device: kind,
                screen: screenDir,
                frames,
                fps: 30,
                look: resolved.style.frame.tone === "light" ? "light" : "dark",
                view: "Khronos PBR Neutral",
                screenGlare: 0.06,
                fstop: 11,
                lens: 50,
                yawFrom: shot.yaw - 6 * shot.intensity,
                yawTo: shot.yaw + 14 * shot.intensity,
                tiltFrom: Math.max(0, shot.pitch * 0.4),
                tiltTo: 0,
                height: 0.35,
              }),
            ]),
          ],
          "blender-run",
        );
        const plateProps = path.join(work, "plate-props.json");
        writeFileSync(
          plateProps,
          `${JSON.stringify({ ...base, device: null, plate: path.relative(path.join(ROOT, "public"), plate) })}\n`,
        );
        return plateProps;
      };
      const outputs: string[] = [];
      const { chapterSegments } = await import("../src/lib/walkthrough/time");
      for (const chapter of chapters) {
        // A chapter of several apps plays on one flat Mac desktop: each app's Dock icon is there, none running yet.
        const segmented = guard(() => chapterSegments(script, chapter));
        if (segmented && (args.photo || resolved.style.frame.render === "3d"))
          throw new CliErrorObject({
            code: "VALIDATION",
            message: `${chapter.id} has segments (several apps): it renders flat on the desktop; drop --photo and frame.render "3d"`,
          });
        const chapterDock = segmented
          ? (() => {
              const names = [...resolved.style.desktop.apps];
              for (const segment of segmented) {
                const name = segment.dock ?? segment.appName ?? resolved.style.desktop.appName;
                if (name && !names.some((n) => n.toLowerCase() === name.toLowerCase())) names.push(name);
              }
              return dockFor(paths.project, names, undefined, warnings);
            })()
          : dockApps;
        for (const file of [
          paths.timeline(chapter.id, locale),
          path.join(paths.captureDir(chapter.id, locale), "capture.json"),
        ])
          if (!existsSync(file))
            throw new CliErrorObject({
              code: "STAGE_INCOMPLETE",
              message: `${chapter.id} (${locale}): no ${path.basename(file)}; run walkthrough:time and walkthrough:capture`,
            });
        const props = path.join(paths.chapterDir(chapter.id, locale), "render-props.json");
        writeFileSync(
          props,
          `${JSON.stringify({
            project: args.project,
            chapter: chapter.id,
            locale,
            style: resolved.style,
            sounds,
            device,
            dockApps: chapterDock,
            seed: script.source.seed,
            outputScale: profile.scale,
          })}\n`,
        );
        const timed = JSON.parse(readFileSync(paths.timeline(chapter.id, locale), "utf8")) as {
          fps: number;
          marks?: Parameters<typeof markWarnings>[0];
        };
        const timelineFps = timed.fps;
        const { tracks } = JSON.parse(
          readFileSync(path.join(paths.captureDir(chapter.id, locale), "capture.json"), "utf8"),
        ) as { tracks?: Parameters<typeof markWarnings>[1] };
        warnings.push(...markWarnings(timed.marks ?? [], tracks, timelineFps).map((w) => `${chapter.id}: ${w}`));
        if (timelineFps !== profile.fps)
          throw new CliErrorObject({
            code: "STAGE_INCOMPLETE",
            message: `${chapter.id} (${locale}) was timed at ${timelineFps} fps but profile ${profile.id} renders ${profile.fps}; run walkthrough:time and walkthrough:capture --replace`,
          });
        for (const format of formats) {
          const output = path.join(
            ROOT,
            "out",
            args.project!,
            `walkthrough-${chapter.id}-${locale}-${format}${args.photo ? "-photo" : ""}.mp4`,
          );
          const short = format === "vertical" ? shorts.get(chapter.id) : undefined;
          let renderProps = short ?? props;
          if (args.photo) renderProps = photoPlate(chapter.id, format, props);
          emitProgress(`Rendering ${chapter.id} (${locale}, ${format})`);
          await renderClip(
            {
              entry: "src/components/WalkthroughRoot.tsx",
              composition: short ? "WalkthroughShort" : COMPOSITIONS[format],
              publicDir: "public",
              gl: "angle",
              propsFile: renderProps,
            },
            // A 4K frame may wait out a sleeping Mac instead of failing the whole render.
            { output, ...renderMediaOptions(profile), timeoutMs: 900_000 },
          );
          outputs.push(output);
        }
      }
      return { outputs, metadata: { locale, formats, style: { use: resolved.use, hash: resolved.hash }, warnings } };
    }

    case "capture":
    case "verify": {
      const { captureApp } = await import("../src/lib/capture-app");
      const { captureMasterFor, segmentSource } = await import("../src/types/walkthrough");
      const verify = args.action === "verify";
      const reports = [];
      const replicaHost = async (url: string) =>
        url.startsWith("replica:")
          ? await (
              await import("../src/lib/walkthrough/replica-host/build")
            ).buildReplicaHost(ROOT, (line) => emitProgress(line))
          : url;
      /** One page's capture (a chapter, or one segment of a chapter of several apps). */
      const record = async (
        label: string,
        capture: import("../src/lib/walkthrough/time").ChapterCapture,
        output: string,
        source: import("../src/types/walkthrough").WalkthroughSource,
        masterDir: string,
      ) => {
        // A lossless-for-editing master (master-4k60 by default) under out/, never public/; read from the script,
        // not the compiled steps, so turning it on or off needs no walkthrough:time.
        const kind = verify ? undefined : captureMasterFor(source, script.profile);
        const master = kind ? { kind, dir: masterDir } : undefined;
        emitProgress(`${verify ? "Verifying" : "Capturing"} ${label} (${locale}): ${capture.durationSec.toFixed(1)} s`);
        // A replica plays on the host page, built (or reused) here and opened from a file.
        const manifest = await captureApp(
          {
            url: await replicaHost(String(capture.url)),
            ...(capture.data === undefined ? {} : { data: capture.data }),
            ...(capture.mocks ? { mocks: capture.mocks } : {}),
            steps: capture.steps,
            track: capture.track,
            fps: capture.fps,
            durationSec: capture.durationSec,
            output,
            width: capture.viewport[0],
            height: capture.viewport[1],
            scale: capture.scale,
            format: "mp4",
            settleMs: capture.settleMs,
            seed: capture.seed,
            mode: verify ? "verify" : "capture",
            ...(master ? { master, root: ROOT } : {}),
          },
          (line) => emitProgress(`${label}: ${line}`),
        );
        const absentFocus = Object.entries(manifest.tracks ?? {})
          .filter(([, runs]) => runs.every((run) => run.box === null))
          .map(([name]) => name);
        return { manifest, absentFocus };
      };
      for (const chapter of chapters) {
        let capture;
        let segments: import("../src/lib/walkthrough/time").SegmentCapture[] | undefined;
        if (verify) {
          // Real takes when they exist, else estimated timing: verify must run before any voice is made.
          let takes;
          try {
            takes = loadTakes(paths, script, chapter.id, locale);
          } catch {
            takes = estimatedTakes(script, chapter.id, locale);
          }
          ({ capture, segments } = guard(() => compileChapter(script, chapter.id, locale, takes)));
        } else if (chapter.segments) {
          segments = chapter.segments.map((segment) => {
            const file = paths.segmentSteps(chapter.id, locale, segment.id);
            if (!existsSync(file))
              throw new CliErrorObject({
                code: "STAGE_INCOMPLETE",
                message: `No capture steps for ${chapter.id} segment ${segment.id}; run walkthrough:time`,
              });
            return JSON.parse(readFileSync(file, "utf8"));
          });
          capture = segments![0]!;
        } else {
          const file = paths.captureSteps(chapter.id, locale);
          if (!existsSync(file))
            throw new CliErrorObject({
              code: "STAGE_INCOMPLETE",
              message: `No capture steps for ${chapter.id}; run walkthrough:time`,
            });
          capture = JSON.parse(readFileSync(file, "utf8"));
        }
        const output = paths.captureDir(chapter.id, locale);
        if (!verify && existsSync(output)) {
          if (!args.replace)
            throw new CliErrorObject({
              code: "FILE_EXISTS",
              message: `${chapter.id} (${locale}) is already captured; pass --replace once the user agrees to record it again`,
            });
          rmSync(output, { recursive: true, force: true });
          rmSync(paths.masterDir(chapter.id, locale), { recursive: true, force: true });
        }
        if (!segments) {
          const { manifest, absentFocus } = await record(
            chapter.id,
            capture,
            output,
            script.source,
            paths.masterDir(chapter.id, locale),
          );
          reports.push({
            chapter: chapter.id,
            frames: manifest.frames,
            issues: manifest.issues ?? [],
            focusNeverVisible: absentFocus,
            outputs: manifest.outputs,
          });
          continue;
        }
        // Several apps: each segment on its own page and clock, then merged onto the chapter's frames.
        const { mergeSegmentCaptures } = await import("../src/lib/walkthrough/segments");
        const parts = [];
        const issues = [];
        const absent: string[] = [];
        const outputs: string[] = [];
        for (const segment of segments) {
          const dir = paths.segmentCaptureDir(chapter.id, locale, segment.segment);
          const own = chapter.segments?.find((s) => s.id === segment.segment)?.source;
          const { manifest, absentFocus } = await record(
            `${chapter.id}/${segment.segment}`,
            segment,
            dir,
            segmentSource(script.source, own),
            paths.masterDir(chapter.id, locale, segment.segment),
          );
          issues.push(
            ...(manifest.issues ?? []).map((issue) => ({
              ...issue,
              frame: issue.frame + segment.from,
              target: `${segment.segment}: ${issue.target}`,
            })),
          );
          absent.push(...absentFocus.map((name) => `${name} (${segment.segment})`));
          outputs.push(...manifest.outputs);
          parts.push({
            id: segment.segment,
            from: segment.from,
            to: segment.to,
            file: paths.segmentCapturePublic(chapter.id, locale, segment.segment),
            ...(manifest.master ? { master: manifest.master.file } : {}),
            // The script's address (replica:<app>), not the host page's file path on this machine.
            manifest: { ...manifest, url: segment.url },
          });
        }
        if (!verify) {
          const merged = path.join(output, "capture.json");
          writeFileSync(merged, `${JSON.stringify(mergeSegmentCaptures(parts), null, 2)}\n`);
          outputs.push(merged);
        }
        reports.push({
          chapter: chapter.id,
          frames: parts.at(-1)?.to ?? 0,
          segments: parts.map((p) => p.id),
          issues,
          focusNeverVisible: absent,
          outputs,
        });
      }
      const problems = reports.reduce((sum, r) => sum + r.issues.length + r.focusNeverVisible.length, 0);
      if (verify && problems)
        throw new CliErrorObject({
          code: "VALIDATION",
          message: reports
            .flatMap((r) => [
              ...r.issues.map(
                (i) =>
                  `${r.chapter} frame ${i.frame}: ${i.action} ${i.target} ${i.problem}${i.count > 1 ? ` (${i.count} matches)` : ""}`,
              ),
              ...r.focusNeverVisible.map((name) => `${r.chapter}: focus ${name} is never visible`),
            ])
            .join("; "),
          details: { reports },
        });
      return { outputs: reports.flatMap((r) => r.outputs), metadata: { locale, reports } };
    }
  }
  throw new CliErrorObject({ code: "INVALID_INPUT", message: `Unknown action ${args.action}` });
});
