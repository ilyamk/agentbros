import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { compilePack, type MediaFacts } from "../src/lib/references/compile";
import { profileByFamily } from "../src/lib/references/profiles";
import { preparePack } from "../src/lib/references/packs";
import { importAsset } from "../src/lib/assets/registry";
import { approveEntityVersion, saveEntityVersion } from "../src/lib/entities/service";
import type { EntityCardInput } from "../src/types/entities";

/**
 * RFC 0006 G4: a whole-episode pack, one Seedance 2.5 reference-to-video request with timed shot windows. The pure
 * compiler tests use the live seedance-2.5 profile; the prepare test needs ffmpeg for its fixture media.
 */

const ENDPOINT = "bytedance/seedance-2.5/reference-to-video";
const hex = (seed: string) => seed.repeat(64).slice(0, 64);
const id = (seed: string) => `sha256:${hex(seed)}`;
const ref = (seed: string) => `asset://sha256/${hex(seed)}`;
const image = (): MediaFacts => ({ bytes: 200_000, contentType: "image/png", width: 1024, height: 1024 });
const audio = (seed: string, durationSec = 3): MediaFacts => ({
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
const imageAttachment = (key: string, seed: string, order: number, roleSentence: string) => ({
  requirementKey: key,
  source: { assetId: id(seed) },
  slot: "images",
  order,
  roleSentence,
});

/** Five images (two characters, a location, a continuity frame) and two performed-line takes over three windows. */
function episodeArgs() {
  const spec = {
    schemaVersion: 1 as const,
    id: "ep02",
    shotId: "ep02",
    endpoint: ENDPOINT,
    profileFamily: "seedance-2.5",
    audioPolicy: "reference-driven" as const,
    params: { duration: "15", aspect_ratio: "9:16" },
    prompt: {
      action: "Episode 2: Mara returns to the café where Theo works; one continuous evening.",
      invariants: ["Mara wears the red scarf in every shot."],
    },
    attachments: [
      imageAttachment("mara-front", "a", 1, "Mara's face and hair, front view"),
      imageAttachment("mara-profile", "b", 2, "Mara's face, left profile"),
      imageAttachment("theo-front", "c", 3, "Theo's face, apron and build"),
      imageAttachment("cafe-plate", "d", 4, "the café interior: take only the place and light"),
      imageAttachment("ep01-last", "e", 5, "the last frame of episode 1: continue its light and blocking"),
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
        {
          shotId: "s2",
          startSec: 5,
          endSec: 10,
          action: "Theo looks up from the counter",
          camera: "Over Mara's shoulder",
          entities: ["theo", "mara", "cafe"],
        },
        {
          shotId: "s3",
          startSec: 10,
          endSec: 15,
          action: "Mara freezes; the cup slips from her hand",
          camera: "Slow push in",
          entities: ["mara"],
        },
      ],
    },
  };
  const media: Record<string, MediaFacts> = {
    [id("a")]: image(),
    [id("b")]: image(),
    [id("c")]: image(),
    [id("d")]: image(),
    [id("e")]: image(),
    [id("f")]: audio("f", 2),
    [id("7")]: audio("7", 2.5),
  };
  return { spec, media, profile: profileByFamily("seedance-2.5")! };
}
type Args = ReturnType<typeof episodeArgs>;
type Spec = Args["spec"];
const withSpec = (args: Args, over: (spec: Spec) => unknown): Args => ({
  ...args,
  media: { ...args.media },
  spec: over(structuredClone(args.spec)) as Spec,
});
const takeLine = (spec: Spec, index: number) =>
  (spec.attachments[index] as unknown as { speech: { lines: { endSec: number; speakerId: string }[] } }).speech
    .lines[0]!;

test("episode pack: 5 images and 2 audio takes get markers compiled once and reused in timed shot sections", () => {
  const args = episodeArgs();
  const out = compilePack(args);
  assert.deepEqual(out.input.image_urls, ["a", "b", "c", "d", "e"].map(ref));
  assert.deepEqual(out.input.audio_urls, [ref("f"), ref("7")]);
  assert.equal(out.input.generate_audio, true);
  assert.equal(out.input.duration, "15");
  assert.deepEqual(Object.keys(out.markerMap).sort(), [
    "@Audio1",
    "@Audio2",
    "@Image1",
    "@Image2",
    "@Image3",
    "@Image4",
    "@Image5",
  ]);
  assert.equal(new Set(out.attachments.map((a) => a.marker)).size, 7);
  const lines = out.compiledPrompt.split("\n");
  assert.equal(lines[0], args.spec.prompt.action);
  assert.equal(
    lines[1],
    "Shot 1, 0s to 5s: Mara pushes the café door open. On screen: mara (@Image1, @Image2); cafe (@Image4). Also use @Image5. " +
      'From 1s to 3s, mara speaks in en: "You kept it.", timed to @Audio1.',
  );
  assert.equal(
    lines[2],
    "Shot 2, 5s to 10s: Theo looks up from the counter. Camera: Over Mara's shoulder. " +
      "On screen: theo (@Image3); mara (@Image1, @Image2); cafe (@Image4). " +
      'From 6s to 8.5s, theo speaks in en: "I never left.", timed to @Audio2.',
  );
  assert.equal(
    lines[3],
    "Shot 3, 10s to 15s: Mara freezes; the cup slips from her hand. Camera: Slow push in. On screen: mara (@Image1, @Image2).",
  );
  // Bindings name each marker once, after the shots; lines are read in their windows, not again in the audio section.
  assert.equal(out.compiledPrompt.match(/@Image1 is /g)?.length, 1);
  assert.equal(out.compiledPrompt.match(/You kept it/g)?.length, 1);
  assert.deepEqual(out.warnings, []);
});

test("episode pack: profile limits refuse an overflowing pack and windows must fit the duration", () => {
  const args = episodeArgs();
  const images = Array.from({ length: 31 }, (_, i) => ({
    ...imageAttachment(`frame-${i + 1}`, (i + 10).toString(16).padStart(2, "0"), i + 1, `continuity frame ${i + 1}`),
  }));
  const overflow = withSpec(args, (spec) => ({
    ...spec,
    attachments: [...images, ...spec.attachments.slice(5)],
    episode: {
      entities: [{ ...spec.episode.entities[0], requirementKeys: ["frame-1"] }],
      shots: spec.episode.shots.map((shot) => ({ ...shot, entities: ["mara"], references: [] })),
    },
  }));
  for (const a of images) overflow.media[a.source.assetId] = image();
  assert.throws(() => compilePack(overflow), /Slot images has 31 attachments; seedance-2\.5 allows 30/);

  const elevenTakes = withSpec(args, (spec) => ({
    ...spec,
    attachments: [
      ...spec.attachments.slice(0, 5),
      ...Array.from({ length: 11 }, (_, i) => ({
        requirementKey: `ambience-${i + 1}`,
        source: { assetId: id((i + 0x30).toString(16)) },
        slot: "audio",
        order: i + 1,
        roleSentence: "room tone",
      })),
    ],
  }));
  for (let i = 0; i < 11; i++) elevenTakes.media[id((i + 0x30).toString(16))] = audio("0", 2);
  assert.throws(() => compilePack(elevenTakes), /Slot audio has 11 attachments; seedance-2\.5 allows 10/);

  const late = withSpec(args, (spec) => {
    spec.episode.shots[2]!.endSec = 16;
    return spec;
  });
  assert.throws(() => compilePack(late), /Shot s3 ends at 16 s, after the episode's 15 s/);
  const noDuration = withSpec(args, (spec) => ({ ...spec, params: { duration: "auto" } }));
  assert.throws(() => compilePack(noDuration), /episode pack needs params\.duration/);
});

test("episode pack: one final speech owner decides generate_audio; lines sit in one window and have a declared speaker", () => {
  const args = episodeArgs();
  // Reference-driven takes keep native audio on; an explicit off switch contradicts the owner.
  const off = withSpec(args, (spec) => ({ ...spec, params: { ...spec.params, generate_audio: false } }));
  assert.throws(() => compilePack(off), /generation audio switch conflicts with the shot's final speech owner/);
  // Replace-in-edit: the approved takes are laid over in assembly, so the video model generates no audio.
  const replace = compilePack(withSpec(args, (spec) => ({ ...spec, audioPolicy: "replace-in-edit" })));
  assert.equal(replace.input.generate_audio, false);
  const replaceOn = withSpec(args, (spec) => ({
    ...spec,
    audioPolicy: "replace-in-edit",
    params: { ...spec.params, generate_audio: true },
  }));
  assert.throws(() => compilePack(replaceOn), /conflicts with the shot's final speech owner/);
  // Native speech and performed takes are two owners.
  const both = withSpec(args, (spec) => ({
    ...spec,
    nativeSpeech: [{ lineId: "l3", speakerId: "mara", language: "en", text: "Wait.", startSec: 11, endSec: 12 }],
  }));
  assert.throws(() => compilePack(both), /one final audio owner|Native speech requires enabled native audio/);
  // Native speech alone, read in its window.
  const native = compilePack(
    withSpec(args, (spec) => ({
      ...spec,
      audioPolicy: "native",
      attachments: spec.attachments.slice(0, 5),
      nativeSpeech: [{ lineId: "l3", speakerId: "mara", language: "en", text: "Wait.", startSec: 11, endSec: 12 }],
    })),
  );
  assert.equal(native.input.generate_audio, true);
  assert.match(
    native.compiledPrompt.split("\n")[3]!,
    /Slow push in\..*From 11s to 12s, mara speaks in en: "Wait\."\.$/,
  );
  const crossing = withSpec(args, (spec) => {
    takeLine(spec, 6).endSec = 10.5;
    return spec;
  });
  assert.throws(() => compilePack(crossing), /Speech line l2 \(6–10\.5 s\) does not sit inside one shot window/);
  const stranger = withSpec(args, (spec) => {
    takeLine(spec, 6).speakerId = "narrator";
    return spec;
  });
  assert.throws(() => compilePack(stranger), /spoken by narrator, who is not a declared episode entity/);
  const offScreen = compilePack(
    withSpec(args, (spec) => {
      spec.episode.shots[1]!.entities = ["mara", "cafe"];
      return spec;
    }),
  );
  assert.ok(offScreen.warnings.some((w) => /l2 is spoken off screen: theo is not in shot s2/.test(w)));
});

test("episode pack: a shot naming an undeclared entity, or an entity naming a missing attachment, is refused", () => {
  const args = episodeArgs();
  const ghost = withSpec(args, (spec) => {
    spec.episode.shots[2]!.entities.push("ghost");
    return spec;
  });
  assert.throws(() => compilePack(ghost), /Shot s3 names undeclared entity ghost/);
  const missing = withSpec(args, (spec) => {
    spec.episode.entities[1]!.requirementKeys = ["theo-back"];
    return spec;
  });
  assert.throws(() => compilePack(missing), /Episode entity theo names requirement theo-back, which is not attached/);
  const overlap = withSpec(args, (spec) => {
    spec.episode.shots[1]!.startSec = 4;
    return spec;
  });
  assert.throws(() => compilePack(overlap), /Shot s2 starts before s1 ends/);
  const twice = withSpec(args, (spec) => {
    spec.episode.entities.push({ ...spec.episode.entities[0]!, key: "mara-again" });
    return spec;
  });
  assert.throws(() => compilePack(twice), /character\/mara is declared twice/);
});

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0 && spawnSync("ffprobe", ["-version"]).status === 0;

test(
  "episode pack prepare: each declared entity's attachments must come from its pinned, approved card revision",
  { skip: hasFfmpeg ? false : "needs ffmpeg and ffprobe" },
  (t: TestContext) => {
    const rootDir = mkdtempSync(path.join(tmpdir(), "reference-episode-"));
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
    const [mara, cafe, stray] = [add("mara", "0x336699"), add("cafe", "0x996633"), add("stray", "0x339966")];
    const approve = (card: EntityCardInput) => {
      saveEntityVersion("demo", card, { rootDir });
      approveEntityVersion(
        "demo",
        card.kind,
        card.id,
        1,
        { id: "fixture", kind: "human", authorizationEvidence: "Explicit test declaration only" },
        { expectedRevision: 1, rootDir },
      );
    };
    approve({
      kind: "character",
      id: "mara",
      name: "Mara",
      description: "Synthetic fictional character fixture",
      references: [{ assetId: mara.id, role: "front" }],
      appearance: { physical: "dark hair" },
      persona: { role: "lead" },
      likenessConsent: { status: "not-applicable" },
      createdBy: "fixture",
    } as EntityCardInput);
    approve({
      kind: "location",
      id: "cafe",
      name: "Café",
      description: "Synthetic location fixture",
      geography: "a corner street",
      layout: "counter on the left, door on the right",
      lighting: "warm practicals at night",
      references: [{ assetId: cafe.id, role: "plate-wide" }],
      createdBy: "fixture",
    } as EntityCardInput);
    const spec = (maraAsset: string, id = "ep01") => ({
      schemaVersion: 1,
      id,
      shotId: "ep01",
      endpoint: ENDPOINT,
      profileFamily: "seedance-2.5",
      audioPolicy: "native",
      params: { duration: "10" },
      prompt: { action: "Mara arrives at the café at night." },
      attachments: [
        {
          requirementKey: "mara-front",
          source: { assetId: maraAsset },
          slot: "images",
          order: 1,
          roleSentence: "Mara",
        },
        { requirementKey: "cafe-plate", source: { assetId: cafe.id }, slot: "images", order: 2, roleSentence: "café" },
      ],
      episode: {
        entities: [
          {
            key: "mara",
            entity: { kind: "character", entityId: "mara", revision: 1 },
            requirementKeys: ["mara-front"],
          },
          { key: "cafe", entity: { kind: "location", entityId: "cafe", revision: 1 }, requirementKeys: ["cafe-plate"] },
        ],
        shots: [
          { shotId: "s1", startSec: 0, endSec: 5, action: "Mara crosses the street", entities: ["mara", "cafe"] },
          { shotId: "s2", startSec: 5, endSec: 10, action: "She stops at the door", entities: ["mara"] },
        ],
      },
    });
    assert.throws(
      () => preparePack("demo", spec(stray.id, "ep01-stray"), rootDir),
      /mara-front is declared as episode entity mara but is not a reference of character mara@1/,
    );
    const unpinned = spec(mara.id, "ep01-rev2");
    unpinned.episode.entities[0]!.entity.revision = 2;
    assert.throws(() => preparePack("demo", unpinned, rootDir), /pins character mara@2, which is not an approved/);
    const pack = preparePack("demo", spec(mara.id), rootDir);
    assert.match(
      pack.receipt.compiledPrompt,
      /Shot 1, 0s to 5s: Mara crosses the street\. On screen: mara \(@Image1\); cafe \(@Image2\)\./,
    );
    assert.equal(pack.receipt.spec.episode?.shots.length, 2);

    // A script written shot by shot matches the episode pack through the window that holds each line.
    const line = { lineId: "l1", speakerId: "mara", language: "en", text: "Still open?" };
    const script = (shotId: string) =>
      writeFileSync(
        path.join(project, "pipeline/script.json"),
        JSON.stringify({
          narratorVoice: "custom",
          voiceoverEnabled: false,
          language: "en",
          beats: [],
          dialogue: [{ ...line, sceneId: "ep01", shotId }],
        }),
      );
    const spoken = (packId: string) => ({
      ...spec(mara.id, packId),
      nativeSpeech: [{ ...line, startSec: 6, endSec: 8 }],
    });
    script("s2");
    const speaking = preparePack("demo", spoken("ep01-speech"), rootDir);
    assert.match(
      speaking.receipt.compiledPrompt,
      /She stops at the door\. On screen: mara \(@Image1\)\. From 6s to 8s, mara speaks/,
    );
    script("s1");
    assert.throws(
      () => preparePack("demo", spoken("ep01-wrong-window"), rootDir),
      /differs from its current script lines/,
    );
  },
);
