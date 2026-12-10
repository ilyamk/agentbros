import "./helpers/fal-no-network";
import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { compilePack, type MediaFacts } from "../src/lib/references/compile";
import { profileByFamily, profileForEndpoint } from "../src/lib/references/profiles";
import {
  approvePack,
  NO_PACK_WARNING,
  noPackWarning,
  preparePack,
  referencePackGate,
} from "../src/lib/references/packs";
import { buildFalOperation } from "../src/lib/providers/fal-operations";
import { importAsset } from "../src/lib/assets/registry";
import { resolveTarget } from "../src/lib/references/plan";

/**
 * Seedance 2.5 reference-to-video at Higgsfield (RFC 0006 G4 follow-up, 2026-12-10): its own reference profile, a
 * whole-episode pack with an integer duration, and the same no-pack gate as fal under AGENTBROS_REFERENCE_PACKS.
 * Offline: no provider calls; the compiled input is validated against the tracked Higgsfield schema.
 */

const REPO = process.cwd();
const ENDPOINT = "bytedance/seedance-2.5/reference-to-video";
const FAMILY = "seedance-2.5-higgsfield";
const hex = (seed: string) => seed.repeat(64).slice(0, 64);
const id = (seed: string) => `sha256:${hex(seed)}`;
const image = (): MediaFacts => ({ bytes: 200_000, contentType: "image/png", width: 1024, height: 1024 });
const audio = (seed: string, durationSec: number): MediaFacts => ({
  bytes: 300_000,
  contentType: "audio/mpeg",
  durationSec,
  sha256: hex(seed),
});
type Line = { lineId: string; speakerId: string; text: string; startSec: number; endSec: number };
const take = (seed: string, line: Line) => ({
  kind: "performed-lines" as const,
  sha256: hex(seed),
  receipt: `voiceover/${seed}.mp3.take.json`,
  receiptSha256: hex("9"),
  use: "reference" as const,
  lines: [{ language: "en", ...line }],
});
const still = (key: string, seed: string, order: number, roleSentence: string) => ({
  requirementKey: key,
  source: { assetId: id(seed) },
  slot: "images",
  order,
  roleSentence,
});

/** As generate:model plans it: asset refs become public URLs with measured media, then the Higgsfield schema. */
const higgsfieldSchema = (media: Record<string, MediaFacts>) => (input: Record<string, unknown>) => {
  const context: Record<string, MediaFacts> = {};
  const probe = JSON.parse(JSON.stringify(input), (_key, value) => {
    if (typeof value !== "string" || !value.startsWith("asset://sha256/")) return value;
    const url = `https://assets.example.invalid/${value.slice("asset://sha256/".length)}`;
    context[url] = media[`sha256:${value.slice("asset://sha256/".length)}`]!;
    return url;
  });
  buildFalOperation({ provider: "higgsfield", endpoint: ENDPOINT, input: probe, context: { media: context } });
};

test("the Higgsfield endpoint has its own profile; the fal one is unchanged", () => {
  assert.equal(profileForEndpoint(ENDPOINT, "higgsfield")?.family, FAMILY);
  assert.equal(profileForEndpoint(ENDPOINT)?.family, "seedance-2.5");
  const profile = profileByFamily(FAMILY)!;
  assert.equal(profile.provider, "higgsfield");
  assert.equal(profile.speechInput, "reference");
  assert.deepEqual(
    profile.slots.map((slot) => [slot.id, slot.pointer, slot.max, slot.durationSec?.combinedMax]),
    [
      ["images", "/image_urls", 30, undefined],
      ["videos", "/video_urls", 10, 30],
      ["audio", "/audio_urls", 10, 30],
    ],
  );
  assert.equal(profile.totals.max, 50);
  // refs:plan targets: the family picks the provider for a shared endpoint id; the endpoint alone stays on fal.
  assert.equal(resolveTarget({ family: FAMILY, endpoint: ENDPOINT }).profile?.family, FAMILY);
  assert.equal(resolveTarget({ endpoint: ENDPOINT }).profile?.family, "seedance-2.5");
  assert.equal(resolveTarget({ family: FAMILY }).profile?.family, FAMILY);
});

test("Higgsfield episode pack: 5 images and 2 takes, integer duration, markers once, valid against the schema", () => {
  const profile = profileByFamily(FAMILY)!;
  const media: Record<string, MediaFacts> = {
    [id("a")]: image(),
    [id("b")]: image(),
    [id("c")]: image(),
    [id("d")]: image(),
    [id("e")]: image(),
    [id("f")]: audio("f", 2),
    [id("7")]: audio("7", 2.5),
  };
  const spec = {
    schemaVersion: 1 as const,
    id: "ep02-hf",
    shotId: "ep02",
    endpoint: ENDPOINT,
    profileFamily: FAMILY,
    audioPolicy: "reference-driven" as const,
    params: { duration: 15, resolution: "720p", aspect_ratio: "9:16" },
    prompt: { action: "Episode 2: Mara returns to the café where Theo works." },
    attachments: [
      still("mara-front", "a", 1, "Mara's face and hair, front view"),
      still("mara-profile", "b", 2, "Mara's face, left profile"),
      still("theo-front", "c", 3, "Theo's face, apron and build"),
      still("cafe-plate", "d", 4, "the café interior: take only the place and light"),
      still("ep01-last", "e", 5, "the last frame of episode 1: continue its light and blocking"),
      {
        requirementKey: "mara-take",
        source: { assetId: id("f") },
        slot: "audio",
        order: 1,
        roleSentence: "Mara's performed line",
        speech: take("f", { lineId: "l1", speakerId: "mara", text: "You kept it.", startSec: 1, endSec: 3 }),
      },
      {
        requirementKey: "theo-take",
        source: { assetId: id("7") },
        slot: "audio",
        order: 2,
        roleSentence: "Theo's performed line",
        speech: take("7", { lineId: "l2", speakerId: "theo", text: "I never left.", startSec: 6, endSec: 8.5 }),
      },
    ],
    episode: {
      entities: [
        {
          key: "mara",
          entity: { kind: "character" as const, entityId: "mara", revision: 2 },
          requirementKeys: ["mara-front", "mara-profile"],
        },
        {
          key: "theo",
          entity: { kind: "character" as const, entityId: "theo", revision: 1 },
          requirementKeys: ["theo-front"],
        },
        {
          key: "cafe",
          entity: { kind: "location" as const, entityId: "cafe", revision: 1 },
          requirementKeys: ["cafe-plate"],
        },
      ],
      shots: [
        {
          shotId: "s1",
          startSec: 0,
          endSec: 5,
          action: "Mara pushes the café door open",
          entities: ["mara", "cafe"],
          references: ["ep01-last"],
        },
        { shotId: "s2", startSec: 5, endSec: 10, action: "Theo looks up", entities: ["theo", "mara", "cafe"] },
        { shotId: "s3", startSec: 10, endSec: 15, action: "Mara freezes", entities: ["mara"] },
      ],
    },
  };
  let validated = false;
  const guard = (input: Record<string, unknown>) => {
    higgsfieldSchema(media)(input);
    validated = true;
  };
  const out = compilePack({ spec, profile, media, guard });
  assert.equal(validated, true);
  assert.equal(out.input.duration, 15);
  assert.equal(out.input.generate_audio, true);
  assert.equal((out.input.image_urls as string[]).length, 5);
  assert.equal((out.input.audio_urls as string[]).length, 2);
  assert.deepEqual(Object.keys(out.markerMap).sort(), [
    "@Audio1",
    "@Audio2",
    "@Image1",
    "@Image2",
    "@Image3",
    "@Image4",
    "@Image5",
  ]);
  const lines = out.compiledPrompt.split("\n");
  assert.equal(
    lines[1],
    "Shot 1, 0s to 5s: Mara pushes the café door open. On screen: mara (@Image1, @Image2); cafe (@Image4). Also use @Image5. " +
      'From 1s to 3s, mara speaks in en: "You kept it.", timed to @Audio1.',
  );
  assert.match(lines[2]!, /^Shot 2, 5s to 10s: Theo looks up\. On screen: theo \(@Image3\);.*timed to @Audio2\.$/);
  // The speech owner decides generate_audio here too.
  const replace = compilePack({ spec: { ...spec, audioPolicy: "replace-in-edit" }, profile, media, guard });
  assert.equal(replace.input.generate_audio, false);
  assert.throws(
    () => compilePack({ spec: { ...spec, params: { ...spec.params, generate_audio: false } }, profile, media }),
    /conflicts with the shot's final speech owner/,
  );
  // The tracked schema refuses a fal-style string duration; the episode check refuses a missing one.
  assert.throws(
    () => compilePack({ spec: { ...spec, params: { ...spec.params, duration: "15" } }, profile, media, guard }),
    /duration/,
  );
  assert.throws(
    () => compilePack({ spec: { ...spec, params: { resolution: "720p" } }, profile, media }),
    /episode pack needs params\.duration/,
  );
  // Over the published 30 s audio budget, which Higgsfield would trim silently.
  assert.throws(
    () => compilePack({ spec, profile, media: { ...media, [id("f")]: audio("f", 28.5) } }),
    /Slot audio carries 31 s combined; seedance-2\.5-higgsfield allows 30 s/,
  );
});

test("no pack on Higgsfield Seedance: warn by default, refused under enforce, silent when off", () => {
  const input = { prompt: "Mara walks.", image_urls: ["https://example.com/mara.png"], duration: 5 };
  const raw = { provider: "higgsfield", endpoint: ENDPOINT, input };
  const gate = (env: Record<string, string>) =>
    referencePackGate({ raw, provider: "higgsfield", endpoint: ENDPOINT, input, resuming: false, dryRun: true, env });
  const warned = gate({});
  assert.equal(warned.warnings.length, 1);
  assert.ok(warned.warnings[0]!.startsWith(NO_PACK_WARNING));
  assert.match(warned.warnings[0]!, /seedance-2\.5-higgsfield: \/image_urls/);
  assert.throws(
    () => gate({ AGENTBROS_REFERENCE_PACKS: "enforce" }),
    (error: Error & { code?: string }) => {
      assert.equal(error.code, "VALIDATION");
      assert.match(error.message, /refs:pack/);
      return true;
    },
  );
  assert.deepEqual(gate({ AGENTBROS_REFERENCE_PACKS: "off" }).warnings, []);
  // The submission-time rule (executeFalOperation) applies the same check to the provider id.
  const execution = (env: Record<string, string>) =>
    noPackWarning({ provider: "higgsfield", endpoint: ENDPOINT, input, env });
  assert.match(execution({})!, /seedance-2\.5-higgsfield/);
  assert.throws(() => execution({ AGENTBROS_REFERENCE_PACKS: "enforce" }), /without a reference pack/);
  // Text-to-video has no reference slot, so nothing to gate; fal enforcement is unchanged.
  assert.equal(
    noPackWarning({
      provider: "higgsfield",
      endpoint: "bytedance/seedance-2.5/text-to-video",
      input: { prompt: "x" },
      env: { AGENTBROS_REFERENCE_PACKS: "enforce" },
    }),
    undefined,
  );
  assert.throws(
    () => noPackWarning({ provider: "fal", endpoint: ENDPOINT, input, env: { AGENTBROS_REFERENCE_PACKS: "enforce" } }),
    /seedance-2\.5: \/image_urls/,
  );
});

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0 && spawnSync("ffprobe", ["-version"]).status === 0;

function generateModel(rootDir: string, request: unknown, env: Record<string, string> = {}) {
  const file = path.join(rootDir, `request-${Math.random().toString(36).slice(2)}.json`);
  writeFileSync(file, JSON.stringify(request));
  const run = spawnSync(
    process.execPath,
    [
      "--import",
      path.join(REPO, "node_modules/tsx/dist/loader.mjs"),
      "--import",
      path.join(REPO, "tests/helpers/fal-no-network.ts"),
      path.join(REPO, "scripts/generate-model.ts"),
      "--request",
      file,
      "--project",
      "demo",
      "--output",
      "public/projects/demo/assets/videos/episode.mp4",
      "--dry-run",
      "--max-cost-usd",
      "5",
    ],
    {
      cwd: rootDir,
      encoding: "utf8",
      timeout: 120_000,
      env: {
        AGENTBROS_NO_DOTENV: "1",
        PATH: process.env.PATH,
        ...(process.env.AGENTBROS_MEMORY_ROOT ? { AGENTBROS_MEMORY_ROOT: process.env.AGENTBROS_MEMORY_ROOT } : {}),
        ...env,
      },
    },
  );
  const lines = run.stdout.trim().split("\n");
  assert.equal(lines.length, 1, `${run.stdout}\n${run.stderr}`);
  return { status: run.status, envelope: JSON.parse(lines[0]!), stderr: run.stderr };
}

test(
  "generate:model --dry-run on Higgsfield: an approved pack is executable under enforce; an unpacked request warns or is refused",
  { skip: hasFfmpeg ? false : "needs ffmpeg and ffprobe" },
  (t: TestContext) => {
    const rootDir = mkdtempSync(path.join(tmpdir(), "reference-higgsfield-"));
    t.after(() => rmSync(rootDir, { recursive: true, force: true }));
    const project = path.join(rootDir, "public/projects/demo");
    mkdirSync(path.join(project, "pipeline"), { recursive: true });
    writeFileSync(path.join(project, "project.json"), "{}");
    const add = (name: string, colour: string) => {
      const file = path.join(rootDir, `${name}.png`);
      const made = spawnSync(
        "ffmpeg",
        ["-v", "error", "-nostdin", "-y", "-f", "lavfi", "-i", `color=c=${colour}:s=512x512`, "-frames:v", "1", file],
        { encoding: "utf8" },
      );
      assert.equal(made.status, 0, made.stderr);
      return importAsset({
        rootDir,
        projectId: "demo",
        sourceFile: file,
        provenance: { origin: "provider", tool: "offline-fixture", referenceAssetIds: [] },
      }).asset;
    };
    const [plate, street] = [add("plate", "0x996633"), add("street", "0x336699")];
    const pack = preparePack(
      "demo",
      {
        schemaVersion: 1,
        id: "ep01-hf",
        shotId: "ep01",
        endpoint: ENDPOINT,
        profileFamily: FAMILY,
        audioPolicy: "native",
        params: { duration: 10, resolution: "720p" },
        prompt: { action: "Night falls on the café street." },
        attachments: [
          { requirementKey: "cafe", source: { assetId: plate.id }, slot: "images", order: 1, roleSentence: "the café" },
          {
            requirementKey: "street",
            source: { assetId: street.id },
            slot: "images",
            order: 2,
            roleSentence: "the street",
          },
        ],
      },
      rootDir,
    );
    const request = JSON.parse(readFileSync(path.join(pack.directory, "request.json"), "utf8"));
    assert.equal(request.provider, "higgsfield");
    assert.equal(request.input.duration, 10);
    assert.ok(pack.receipt.warnings.some((w: string) => /dialect is unverified/.test(w)));
    const unapproved = generateModel(rootDir, request);
    assert.equal(unapproved.envelope.ok, true, JSON.stringify(unapproved.envelope));
    assert.deepEqual(unapproved.envelope.metadata.notExecutableReasons, ["pack not approved"]);
    approvePack(
      "demo",
      pack.spec.id,
      "Yes, use these two.",
      {
        packSha256: pack.packSha256,
        reviewer: "fixture reviewer",
        evidence: "Inspected board.html and every attachment at full size.",
        markersVerified: true,
        promptReviewed: true,
        attachments: pack.receipt.attachments.map((a) => ({
          sha256: a.media.sha256,
          requirementKey: a.requirementKey,
          suitable: true,
          evidence: "Shows what its role sentence asks for.",
        })),
      },
      rootDir,
    );
    const approved = generateModel(rootDir, request, { AGENTBROS_REFERENCE_PACKS: "enforce" });
    assert.equal(approved.envelope.ok, true, JSON.stringify(approved.envelope));
    assert.equal(approved.envelope.metadata.referencePack.status, "approved");
    assert.equal(approved.envelope.metadata.executable, true, JSON.stringify(approved.envelope.metadata));
    const loose = { provider: "higgsfield", endpoint: ENDPOINT, input: request.input };
    const warned = generateModel(rootDir, loose);
    assert.equal(warned.envelope.ok, true, JSON.stringify(warned.envelope));
    assert.match(
      warned.stderr,
      /without a reference pack \(RFC 0003 D8\): prepare one with refs:pack \(seedance-2\.5-higgsfield/,
    );
    const enforced = generateModel(rootDir, loose, { AGENTBROS_REFERENCE_PACKS: "enforce" });
    assert.equal(enforced.envelope.ok, false);
    assert.equal(enforced.envelope.error, "VALIDATION");
    assert.notEqual(enforced.status, 0);
  },
);
