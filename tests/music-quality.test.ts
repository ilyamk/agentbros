import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describeFetchError, MusicHttp } from "../src/lib/music/http";
import { archiveItemHit, searchProviders } from "../src/lib/music/providers";
import { assessHitQuality, assessPool, measureAudioQuality } from "../src/lib/music/quality";
import { rankHit, searchFreeStock } from "../src/lib/music/search";
import { buildShortlist } from "../src/lib/music/shortlist";
import { MUSIC_PATHS, MusicSearchFileSchema, type MusicHit, type ProviderStatus } from "../src/lib/music/types";

const NOW = "2026-11-28T00:00:00.000Z";
const json = (value: unknown) =>
  new Response(JSON.stringify(value), { status: 200, headers: { "content-type": "application/json" } });

/** Any request without a route throws, so a test never reaches the network. */
function mockFetch(routes: [RegExp, () => Response][], calls: string[] = []): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url = String(input);
    calls.push(url);
    const route = routes.find(([pattern]) => pattern.test(url));
    if (!route) throw new Error(`Unexpected request in a test: ${url}`);
    return route[1]();
  }) as typeof fetch;
}

const hit = (over: Partial<MusicHit> = {}): MusicHit => ({
  id: "internet-archive:item:a.mp3",
  route: "free-stock",
  provider: "internet-archive",
  title: "Track",
  creator: "Artist",
  sourceUrl: "https://archive.org/details/item",
  licence: { code: "CC BY 3.0", commercial: "yes", verifiedAt: NOW },
  acquisition: "direct",
  instrumental: "yes",
  tags: [],
  sourceVerified: true,
  syncAllowed: true,
  shareAlike: false,
  ...over,
});

// Measured on a real product film's free-stock pool (2026-11-28) and on Incompetech masters.
const CLIPPED_TRACK = {
  seconds: 90,
  sampleRate: 44_100,
  channels: 2,
  bitRate: 192_000,
  integratedLufs: -3.5,
  truePeakDbtp: 7.4,
};
const ANDERSTEIN = {
  seconds: 90,
  sampleRate: 22_050,
  channels: 2,
  bitRate: 128_000,
  integratedLufs: -14,
  truePeakDbtp: -1.1,
};
const RAVING_ENERGY = {
  seconds: 90,
  sampleRate: 44_100,
  channels: 2,
  bitRate: 320_000,
  integratedLufs: -13.9,
  truePeakDbtp: -0.2,
};

test("a clipped, crushed upload with no author is excluded", () => {
  const quality = assessHitQuality(
    hit({
      creator: undefined,
      licence: { code: "CC BY 2.5", commercial: "yes" },
      quality: { verdict: "pass", penalty: 0, issues: [], measured: CLIPPED_TRACK },
    }),
    { commercial: true },
  );
  assert.equal(quality.verdict, "exclude");
  const codes = quality.issues.filter((issue) => issue.severity === "exclude").map((issue) => issue.code);
  assert.deepEqual(new Set(codes), new Set(["no-author", "clipping", "crushed"]));
});

test("a 22 kHz netlabel encode is demoted; an Incompetech master passes clean", () => {
  const lofi = assessHitQuality(hit({ quality: { verdict: "pass", penalty: 0, issues: [], measured: ANDERSTEIN } }));
  assert.equal(lofi.verdict, "demote");
  assert.ok(lofi.issues.some((issue) => issue.code === "low-sample-rate"));
  assert.ok(lofi.issues.some((issue) => issue.code === "open-upload"));
  const master = assessHitQuality(
    hit({
      provider: "incompetech",
      creator: "Kevin MacLeod",
      licence: { code: "CC BY 4.0", commercial: "yes" },
      quality: { verdict: "pass", penalty: 0, issues: [], measured: RAVING_ENERGY },
    }),
    { commercial: true },
  );
  assert.equal(master.verdict, "pass", JSON.stringify(master.issues));
  assert.equal(master.penalty, 0);
});

test("licence evidence, vocals and ShareAlike are judged from metadata", () => {
  const unknown = hit({ licence: { code: "unknown", commercial: "unknown" } });
  assert.equal(assessHitQuality(unknown, { commercial: true }).verdict, "exclude");
  assert.equal(assessHitQuality(unknown, { commercial: false }).verdict, "demote");
  const cc0 = assessHitQuality(
    hit({ provider: "freesound", creator: undefined, licence: { code: "CC0 1.0", commercial: "yes" } }),
  );
  assert.equal(cc0.verdict, "demote", "CC0 needs no credit, so a missing author only demotes");
  const vocals = assessHitQuality(hit({ provider: "freesound", instrumental: "unknown" }));
  assert.ok(vocals.issues.some((issue) => issue.code === "vocals-unknown"));
  const sa = assessHitQuality(hit({ provider: "freesound", shareAlike: true }), { commercial: true });
  assert.ok(sa.issues.some((issue) => issue.code === "share-alike"));
  assert.ok(
    !assessHitQuality(hit({ provider: "freesound", shareAlike: true })).issues.some(
      (issue) => issue.code === "share-alike",
    ),
  );
});

test("ranking subtracts quality and lifts a curated catalogue over an equal netlabel upload", () => {
  const query = { query: "electronic", commercial: true, limit: 12 };
  const archive = rankHit(
    hit({ previewUrl: "https://ia1.us.archive.org/a.mp3", originalUrl: "https://ia1.us.archive.org/a.mp3" }),
    query,
  );
  const incompetech = rankHit(
    hit({
      id: "incompetech:1",
      provider: "incompetech",
      previewUrl: "https://incompetech.com/a.mp3",
      originalUrl: "https://incompetech.com/a.mp3",
    }),
    query,
  );
  assert.ok(incompetech.score! > archive.score!, `${incompetech.score} > ${archive.score}`);
  assert.match(archive.why!, /open upload archive/);
  assert.equal(archive.quality!.verdict, "demote");
});

test("a search drops a hit whose licence needs a credit but names no author", async () => {
  const row = {
    id: "ov-1",
    title: "Nameless",
    foreign_landing_url: "https://example.org/track/1",
    license: "by",
    license_version: "4.0",
    license_url: "https://creativecommons.org/licenses/by/4.0/",
    source: "wikimedia_audio",
  };
  const http = new MusicHttp({
    fetch: mockFetch([
      [/api\.openverse\.org/, () => json({ results: [row] })],
      [/ccmixter\.org/, () => json([])],
      [/archive\.org\/advancedsearch/, () => json({ response: { docs: [] } })],
      [/incompetech\.com/, () => json([])],
    ]),
    now: () => NOW,
  });
  const result = await searchFreeStock(http, { query: "calm", commercial: true, limit: 12 }, {});
  assert.equal(result.candidates.length, 0);
  assert.equal(result.excluded["no-author"], 1);
  assert.equal(result.commercial, true);
});

test("a failed provider's status names the transport's reason, not a bare 'fetch failed'", async () => {
  const failure = new TypeError("fetch failed", {
    cause: Object.assign(new Error(""), { code: "UND_ERR_CONNECT_TIMEOUT" }),
  });
  assert.equal(describeFetchError(failure), "fetch failed (UND_ERR_CONNECT_TIMEOUT)");
  const http = new MusicHttp({
    fetch: (async (input: string | URL | Request) => {
      if (/incompetech\.com/.test(String(input))) throw failure;
      if (/advancedsearch/.test(String(input))) return json({ response: { docs: [] } });
      if (/openverse/.test(String(input))) return json({ results: [] });
      return json([]);
    }) as typeof fetch,
    now: () => NOW,
  });
  const results = await searchProviders(http, { query: "calm", commercial: true, limit: 4 }, {});
  const incompetech = results.find((row) => row.status.provider === "incompetech")!.status;
  assert.equal(incompetech.status, "failed");
  assert.match(incompetech.message!, /UND_ERR_CONNECT_TIMEOUT/);
});

test("Internet Archive takes the uploaded MP3 over its 64 kbps derivative", () => {
  const meta = {
    server: "ia800.us.archive.org",
    dir: "/1/items/item",
    metadata: { title: "Album", creator: "Artist", licenseurl: "https://creativecommons.org/licenses/by/3.0/" },
    files: [
      { name: "track_64kb.mp3", format: "64Kbps MP3", source: "derivative", original: "track.mp3", length: "120" },
      { name: "track.mp3", format: "VBR MP3", source: "original", length: "120" },
    ],
  };
  assert.match(archiveItemHit("item", meta, 1, NOW)!.originalUrl!, /\/track\.mp3$/);
  const derivatives = {
    ...meta,
    files: [meta.files[0]!, { name: "track_128kb.mp3", format: "128Kbps MP3", source: "derivative", length: "120" }],
  };
  assert.match(archiveItemHit("item", derivatives, 1, NOW)!.originalUrl!, /track_128kb\.mp3$/);
});

test("a pool of Internet Archive uploads only is not credible and points to the manual routes", () => {
  const statuses: ProviderStatus[] = [
    { provider: "incompetech", status: "failed", count: 0, message: "fetch failed (UND_ERR_CONNECT_TIMEOUT)" },
    { provider: "freesound", status: "not-connected", count: 0, howToConnect: "set FREESOUND_API_KEY" },
    { provider: "internet-archive", status: "ok", count: 8 },
  ];
  const clean = { verdict: "demote" as const, penalty: 1.5, issues: [] };
  const pool = assessPool(
    Array.from({ length: 8 }, () => ({ provider: "internet-archive", quality: clean })),
    statuses,
    "cinematic",
  );
  assert.equal(pool.credible, false);
  assert.ok(pool.reasons.some((reason) => /Internet Archive/.test(reason)));
  assert.ok(pool.reasons.some((reason) => /incompetech \(failed\)/.test(reason)));
  assert.deepEqual(
    pool.manualRoutes.map((route) => route.provider),
    ["pixabay-music", "youtube-audio-library"],
  );
  assert.match(pool.ownTrack, /user-supplied/);
  assert.equal(assessPool([], statuses).credible, false);
  const mixed = assessPool(
    [
      { provider: "incompetech", quality: clean },
      { provider: "incompetech", quality: clean },
      { provider: "internet-archive", quality: clean },
    ],
    statuses,
  );
  assert.equal(mixed.credible, true, mixed.reasons.join("; "));
  const lofi = {
    verdict: "demote" as const,
    penalty: 2,
    issues: [{ code: "low-sample-rate", severity: "demote" as const, detail: "", penalty: 2 }],
  };
  assert.equal(
    assessPool(
      [
        { provider: "incompetech", quality: lofi },
        { provider: "ccmixter", quality: lofi },
        { provider: "incompetech", quality: clean },
      ],
      statuses,
    ).credible,
    false,
  );
});

// --- Shortlist, end to end with real files ---

function tone(file: string, filter: string) {
  mkdirSync(path.dirname(file), { recursive: true });
  const result = spawnSync("ffmpeg", [
    "-v",
    "error",
    "-nostdin",
    "-y",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=220:duration=3",
    "-ac",
    "2",
    "-af",
    filter,
    file,
  ]);
  assert.equal(result.status, 0, String(result.stderr));
  return readFileSync(file);
}

test("the meter reads a crushed file as crushed and a quiet one as clean", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "music-quality-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  tone(path.join(root, "loud.wav"), "volume=30dB");
  tone(path.join(root, "quiet.wav"), "volume=-6dB");
  const loud = measureAudioQuality(path.join(root, "loud.wav"))!;
  const quiet = measureAudioQuality(path.join(root, "quiet.wav"))!;
  assert.ok(loud.integratedLufs! > -7, `loud ${loud.integratedLufs}`);
  assert.ok(quiet.integratedLufs! < -9 && quiet.truePeakDbtp! < 0, JSON.stringify(quiet));
  assert.equal(quiet.channels, 2);
  assert.equal(quiet.sampleRate, 44_100);
});

test("a shortlist refuses gated tracks, never pads, and says the pool is not credible", async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "music-quality-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const projectDir = path.join(root, "public/projects/demo");
  mkdirSync(path.join(projectDir, "pipeline/music"), { recursive: true });
  writeFileSync(path.join(projectDir, "project.json"), "{}");
  const clean = tone(path.join(root, "clean.wav"), "volume=-6dB");
  const crushed = tone(path.join(root, "crushed.wav"), "volume=30dB");
  const search = path.join(projectDir, "pipeline/music/search-a.json");
  writeFileSync(
    search,
    JSON.stringify(
      MusicSearchFileSchema.parse({
        schemaVersion: 1,
        kind: "free-stock",
        brief: "trailer; commercial",
        commercial: true,
        providers: [
          { provider: "incompetech", status: "failed", count: 0, message: "fetch failed" },
          { provider: "internet-archive", status: "ok", count: 3 },
        ],
        candidates: [
          hit({
            id: "internet-archive:a:crushed.mp3",
            title: "Crushed",
            previewUrl: "https://ia1.us.archive.org/crushed.wav",
          }),
          hit({
            id: "internet-archive:b:anon.mp3",
            title: "Anonymous",
            creator: undefined,
            previewUrl: "https://ia1.us.archive.org/anon.wav",
          }),
          hit({
            id: "internet-archive:c:clean.mp3",
            title: "Clean",
            previewUrl: "https://ia1.us.archive.org/clean.wav",
          }),
        ],
      }),
    ),
  );
  const calls: string[] = [];
  const http = new MusicHttp({
    fetch: mockFetch(
      [
        [/crushed\.wav/, () => new Response(crushed)],
        [/clean\.wav/, () => new Response(clean)],
      ],
      calls,
    ),
    now: () => NOW,
  });
  const result = await buildShortlist(http, projectDir, { from: [search], top: 3, repositoryRoot: root });
  assert.ok(!calls.some((url) => /anon/.test(url)), "a metadata exclusion is not downloaded");
  assert.deepEqual(
    result.shortlist.candidates.map((row) => row.id),
    ["internet-archive:c:clean.mp3"],
  );
  const reasons = Object.fromEntries(result.skipped.map((row) => [row.id, row.reason]));
  assert.match(reasons["internet-archive:a:crushed.mp3"]!, /quality gate: .*crushed/);
  assert.match(reasons["internet-archive:b:anon.mp3"]!, /quality gate: .*no author/);
  assert.equal(result.quality!.credible, false);
  assert.match(result.notice, /^NOT A CREDIBLE SHORTLIST/);
  assert.match(result.notice, /Pixabay Music/);
  assert.ok(result.quality!.gaps.some((gap) => gap.provider === "incompetech"));
  const report = JSON.parse(readFileSync(path.join(projectDir, MUSIC_PATHS.shortlistQuality), "utf8"));
  assert.equal(report.credible, false);
  assert.equal(report.rejected.length, 2);
  assert.ok(existsSync(result.listen[0]!.file));
  assert.equal(result.listen[0]!.quality, "demote");
});
