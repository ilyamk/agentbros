import assert from "node:assert/strict";
import test from "node:test";
import { checkScript, pronunciationCandidates } from "../src/lib/walkthrough/script-check";
import { voiceFor, walkthroughSchema, type WalkthroughInput } from "../src/types/walkthrough";
import { rasterPaths } from "../src/lib/walkthrough/script-check";

const base = (patch: Partial<WalkthroughInput> = {}) =>
  walkthroughSchema.parse({
    version: 1,
    product: { name: "OKKO" },
    source: { adapter: "gallery", urlTemplate: "http://localhost/?s={scenario}" },
    locales: ["en", "ru"],
    voice: { engine: "elevenlabs", voice: "en-voice", model: "eleven_v4", pronunciations: { OKKO: "ˈoʊkoʊ" } },
    brief: { audience: "founders", goal: "see who helps a goal", cta: { en: "Download OKKO", ru: "Скачайте OKKO" } },
    chapters: [
      {
        id: "one",
        scenario: "home",
        beats: [
          {
            id: "hook",
            say: { en: "Meet OKKO.", ru: "Знакомьтесь, OKKO." },
            actions: [{ do: "hover", target: { tour: "goal" } }],
          },
          {
            id: "explain",
            say: {
              en: "It reads your mail and your chats and keeps every person you know in one quiet place.",
              ru: "Он читает почту и чаты в Telegram и держит всех знакомых в одном спокойном месте.",
            },
          },
          { id: "end", say: { en: "Download OKKO today.", ru: "Скачайте OKKO сегодня." } },
        ],
      },
    ],
    ...patch,
  } as WalkthroughInput);

const rules = (findings: { rule: string; beat?: string }[]) => findings.map((f) => `${f.rule}:${f.beat ?? ""}`);

test("a researched, briefed script with moving beats passes; a still explanation does not", () => {
  const found = rules(checkScript(base(), { locale: "en", hasResearch: true }));
  assert.deepEqual(found, ["static:explain"], "17 words at 2.5 a second is 6.8 s of a still screen");
  const marked = base();
  marked.chapters[0]!.beats[1]!.marks.push({
    target: { tour: "mail" },
    colour: "yellow",
    style: "marker",
    until: "beat",
  });
  assert.deepEqual(rules(checkScript(marked, { locale: "en", hasResearch: true })), []);
});

test("missing brief and research, a still hook and a lost call to action are reported", () => {
  const script = base({ brief: undefined });
  script.chapters[0]!.beats[0]!.actions = [];
  const found = rules(checkScript(script, { locale: "en", hasResearch: false }));
  assert.ok(found.includes("brief:") && found.includes("research:") && found.includes("hook:hook"));
  const lost = base();
  lost.chapters[0]!.beats[2]!.say = { en: "Thanks for watching.", ru: "Спасибо." };
  assert.ok(rules(checkScript(lost, { locale: "en", hasResearch: true })).includes("cta:end"));
});

test("pace uses the real takes: a rushed line and an overlong one are flagged", () => {
  const found = rules(checkScript(base(), { locale: "en", hasResearch: true, takes: { hook: 2, explain: 4, end: 2 } }));
  assert.ok(found.includes("pace:explain"), "17 words in 4 s is 4.25 a second");
  const long = base();
  long.chapters[0]!.beats[1]!.say = Array.from({ length: 31 }, () => "word").join(" ");
  assert.ok(rules(checkScript(long, { locale: "en", hasResearch: true })).includes("pace:explain"));
});

test("pronunciations: Latin words in a Russian line and caps words need an entry; locales override the voice", () => {
  const script = base();
  assert.deepEqual(pronunciationCandidates(script, "ru"), ["OKKO", "Telegram"]);
  const ru = checkScript(script, { locale: "ru", hasResearch: true }).find((f) => f.rule === "pronounce");
  assert.match(ru!.message, /Telegram/);
  assert.doesNotMatch(ru!.message, /OKKO/, "the shared entry covers the brand");
  const localised = base({
    voice: {
      engine: "elevenlabs",
      voice: "en-voice",
      model: "eleven_v4",
      pronunciations: { OKKO: "ˈoʊkoʊ" },
      locales: { ru: { voice: "ru-voice", pronunciations: { OKKO: "ˈokə", Telegram: "tʲɪlʲɪˈgram" } } },
    },
  } as Partial<WalkthroughInput>);
  assert.deepEqual(voiceFor(localised, "ru"), {
    engine: "elevenlabs",
    take: "line",
    voice: "ru-voice",
    model: "eleven_v4",
    pronunciations: { OKKO: "ˈokə", Telegram: "tʲɪlʲɪˈgram" },
  });
  assert.equal(voiceFor(localised, "en").voice, "en-voice");
  assert.equal(
    checkScript(localised, { locale: "ru", hasResearch: true }).some((f) => f.rule === "pronounce"),
    false,
  );
});

test("the vector rule flags raster icons in scenario data but not wallpapers or photos", () => {
  const found = rasterPaths(
    {
      apps: [{ name: "Slack", icon: "projects/x/icons/slack.png" }],
      wallpaper: "shared/wallpapers/a.jpg",
      user: { avatar: "projects/x/me.jpg" },
      files: [{ name: "app-icon.png" }],
      logo: "projects/x/logos/okko.svg",
    },
    "source.data",
  );
  assert.deepEqual(found, ["source.data.apps[0].icon (projects/x/icons/slack.png)"]);
});
