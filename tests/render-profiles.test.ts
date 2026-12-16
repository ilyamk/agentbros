import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  captureScaleFor,
  outputSize,
  RENDER_PROFILES,
  renderCliFlags,
  renderMediaOptions,
  renderProfile,
} from "../src/lib/render-profiles";
import { compileChapter, type Take } from "../src/lib/walkthrough/time";
import { walkthroughSchema } from "../src/types/walkthrough";

test("profiles follow YouTube's upload settings: H.264, BT.709, AAC 384k, 4K at 45/68 Mbps", () => {
  const master = renderProfile("master-4k60");
  assert.deepEqual(outputSize(master, 1920, 1080), { width: 3840, height: 2160 });
  assert.equal(master.fps, 60);
  const options = renderMediaOptions(master);
  assert.equal("videoBitrate" in options && options.videoBitrate, "68M");
  assert.equal("crf" in options, false, "a bitrate profile sends no crf");
  assert.equal(options.colorSpace, "bt709");
  assert.equal(options.audioBitrate, "384k");
  assert.equal(renderProfile("master-4k").videoBitrate, "45M");
  assert.equal(renderProfile(undefined).id, "standard");
  const standard = renderMediaOptions(renderProfile("standard"));
  assert.equal("crf" in standard && standard.crf, 16);
  assert.throws(() => renderProfile("8k"), /Unknown render profile/);
  for (const profile of Object.values(RENDER_PROFILES))
    assert.ok(Boolean(profile.crf) !== Boolean(profile.videoBitrate), `${profile.id}: crf or bitrate, not both`);
});

test("CLI flags carry the same settings for remotion render", () => {
  assert.deepEqual(renderCliFlags(renderProfile("master-4k")), [
    "--codec=h264",
    "--scale=2",
    "--video-bitrate=45M",
    "--audio-bitrate=384k",
    "--x264-preset=slow",
    "--color-space=bt709",
    "--pixel-format=yuv420p",
  ]);
});

test("the capture scale a profile needs grows with the output and the zoom", () => {
  const stage = 1920 * 0.86;
  assert.equal(captureScaleFor(renderProfile("standard"), stage, 1440), 2);
  assert.equal(captureScaleFor(renderProfile("master-4k60"), stage, 1440), 4);
  assert.equal(captureScaleFor(renderProfile("master-4k60"), stage, 1440, 1), 2.5);
});

test("a walkthrough's profile sets the frame rate its timeline is compiled at", () => {
  const fixtures = path.resolve("tests/fixtures/walkthrough");
  const raw = JSON.parse(readFileSync(path.join(fixtures, "walkthrough.json"), "utf8"));
  const takes = JSON.parse(readFileSync(path.join(fixtures, "takes-en.json"), "utf8")) as Record<
    string,
    Omit<Take, "file">
  >;
  const withFile = Object.fromEntries(Object.entries(takes).map(([id, t]) => [id, { ...t, file: `${id}.mp3` }]));
  const chapter = raw.chapters[0].id as string;
  const at30 = compileChapter(walkthroughSchema.parse(raw), chapter, "en", withFile);
  const at60 = compileChapter(walkthroughSchema.parse({ ...raw, profile: "master-4k60" }), chapter, "en", withFile);
  assert.equal(at30.timeline.fps, 30);
  assert.equal(at60.timeline.fps, 60);
  assert.equal(at60.capture.fps, 60);
  assert.ok(Math.abs(at60.timeline.durationInFrames - 2 * at30.timeline.durationInFrames) <= 2);
});

test("typing, scrolling and drags keep their length in time at 60 fps", () => {
  const raw = {
    version: 1,
    product: { name: "Demo" },
    source: { adapter: "web", viewport: [1280, 800] },
    locales: ["en"],
    voice: { engine: "local" },
    chapters: [
      {
        id: "one",
        title: "One",
        url: "http://localhost:3000/",
        beats: [
          {
            id: "a",
            say: "Pull the slider, then read these words",
            actions: [
              { do: "drag", target: { css: "#s" }, by: [200, 0], on: "Pull", durationSec: 0.5 },
              { do: "type", target: { css: "#i" }, text: "hello", on: "then" },
              { do: "follow", target: { css: "#p" }, on: "words" },
            ],
          },
        ],
      },
    ],
  };
  const parsed = walkthroughSchema.safeParse(raw);
  assert.ok(parsed.success, JSON.stringify(parsed.error?.issues));
  const words = "Pull the slider, then read these words".split(" ");
  const take: Take = {
    durationSec: 4,
    file: "a.mp3",
    words: words.map((text, i) => ({ text, start: i * 0.55, end: i * 0.55 + 0.5 })),
  };
  const run = (fps: number) => compileChapter(parsed.data, "one", "en", { a: take }, { fps }).timeline.actions;
  const [slow, fast] = [run(30), run(60)];
  assert.deepEqual(
    slow.map((a) => a.do),
    ["drag", "type", "follow"],
  );
  slow.forEach((action, i) => {
    const seconds = (a: typeof action, fps: number) => (a.until! - a.frame) / fps;
    assert.ok(Math.abs(seconds(action, 30) - seconds(fast[i]!, 60)) < 0.04, `${action.do} lasts as long`);
  });
  assert.ok(Math.abs((slow[2]!.until! - slow[2]!.frame) / 30 - (4 - 3.3)) < 0.05, "reads to the end of the line");
});
