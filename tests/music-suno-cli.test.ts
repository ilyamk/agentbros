import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { SunoBrief } from "../src/lib/audio-map/suno-score";

const brief = (): SunoBrief => ({
  title: "Test cue",
  durationSec: 16,
  tempoRange: [100, 140],
  style: "Cinematic trailer score, staccato strings, taiko, brass stabs, wide stereo",
  exclude: ["vocals", "choir"],
  events: [
    { atSec: 2, label: "first hit" },
    { atSec: 6, label: "break", kind: "silence", untilSec: 8 },
    { atSec: 8, label: "drop", kind: "drop" },
    { atSec: 14, label: "final", kind: "final-hit" },
  ],
  sections: [
    { name: "Intro", startSec: 0, cues: ["Rising whoosh"] },
    { name: "Build", startSec: 2.05, cues: ["Driving strings"] },
    { name: "Break", startSec: 6, cues: ["Silence"] },
    { name: "Drop", startSec: 8, cues: ["Big impact"] },
    { name: "Final Hit", startSec: 14, cues: ["Massive hit"] },
  ],
});

const map = () => ({
  schemaVersion: 1,
  source: { path: "take.mp3", sha256: "0".repeat(64), durationSec: 16.1 },
  tempo: { bpm: 120.4, confidence: 0.8, gridTrust: "reliable" },
  beatsSec: [],
  downbeatsSec: [0.02, 2.31, 4.05, 6.04, 8.03, 10.02, 12.0, 14.01],
  phrases: [],
  sections: [],
  events: [],
  keyMoments: [{ timeSec: 14.0, kind: "drop", strength: 1 }],
  silences: [{ startSec: 6.1, endSec: 7.4 }],
  risers: [],
  energyCurve: [],
});

test("music:suno CLI: tempo, design and check emit one JSON line each", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "music-suno-"));
  try {
    writeFileSync(path.join(dir, "brief.json"), JSON.stringify(brief()));
    writeFileSync(path.join(dir, "map.json"), JSON.stringify(map()));
    const run = (...args: string[]) => {
      const result = spawnSync(process.execPath, ["--import", "tsx", "scripts/music-suno.ts", ...args], {
        encoding: "utf8",
      });
      return { status: result.status, json: JSON.parse(result.stdout.trim().split("\n").at(-1)!) };
    };
    const tempo = run(
      "--action",
      "tempo",
      "--events",
      path.join(dir, "brief.json"),
      "--min-bpm",
      "100",
      "--max-bpm",
      "140",
    );
    assert.equal(tempo.json.metadata.candidates[0].bpm, 120);
    const design = run("--action", "design", "--brief", path.join(dir, "brief.json"), "--output-dir", dir);
    assert.equal(design.status, 0);
    assert.match(readFileSync(path.join(dir, "suno-prompt.md"), "utf8"), /# Suno score: Test cue/);
    const check = run(
      "--action",
      "check",
      "--design",
      path.join(dir, "suno-design.json"),
      "--map",
      path.join(dir, "map.json"),
    );
    assert.equal(check.json.ok, true);
    assert.equal(check.json.metadata.verdict, "retime-picture");
    const bad = run("--action", "design", "--brief", path.join(dir, "map.json"), "--output-dir", dir);
    assert.equal(bad.status, 1);
    assert.equal(bad.json.error, "VALIDATION");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
