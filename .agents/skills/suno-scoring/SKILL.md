---
name: suno-scoring
description: Score film music for Suno; check each take.
---

# Suno scoring

Suno writes the music; you design it. The design is a score laid on the film's timeline: a tempo chosen so the film's events fall on bar starts, sections a whole number of bars long, and three fields for Suno's form. Suno follows tempo and length closely and structure loosely, so every take is measured, and the picture moves to the track, not the reverse.

**You cannot hear.** The map and the check are measurements. The user listens and chooses. Never say a take sounds good.

## When

| Need | Route |
|---|---|
| Music written for this cut, the user has Suno | this skill |
| A track from stock, charts or the reference | `pnpm music --action options` ([sound-design-and-mix](../sound-design-and-mix/SKILL.md)) |
| Generated through the harness budget (ElevenLabs) | the "Generate music" row of [sound-design-and-mix](../sound-design-and-mix/SKILL.md) |

## Rights first

Suno's terms (first-party, effective 2026-09-03, [suno.com/blog/suno-updates-tos](https://suno.com/blog/suno-updates-tos)):

- A song **downloaded while on a paid plan** (Pro, Premier) carries commercial rights.
- **Free-plan trial downloads** are personal only, and subscribing later does not license them.
- **Download limits:** Pro 20 a month, Premier 60.

Before the film is delivered, record which plan was active when the take was downloaded, in the user's words. Use the existing route:

```bash
pnpm music --action record --project <id> --route user-supplied --answer "<user's words: plan and download>" --reason "Suno take designed for this cut"
```

No answer, no delivery: say the rights are open.

## Method

1. **Events.** List the moments the music must mark, in seconds from the first frame of the music: cuts that matter, hits, the drop, planned silences (`kind: silence` with `untilSec`), the final hit, the end of the ring-out. Weight what matters most. Three to eight events; not every cut.
2. **Tempo.** `pnpm music:suno --action tempo --events <brief.json> --min-bpm 90 --max-bpm 140`. Take a whole BPM whose bars hold the events within a few frames. If an event is off by more than an eighth of a bar, move the cut rather than pick a strange tempo.
3. **Brief.** Write `pipeline/music/suno-brief.json`. The fields are in [prompt fields](references/prompt-fields.md):
   - **style:** positive words only, genre first;
   - **exclude:** a list;
   - **sections:** one per part of the film, each with bracketed cues;
   - optional key and lyrics.
4. **Design.** `pnpm music:suno --action design --brief <brief.json> --output-dir public/projects/<id>/pipeline/music`. It writes the design (suno-design.json) and the prompt sheet (suno-prompt.md) there. Fix every warning: negatives in the style, a field over its limit, an event off its bar.
5. **Generate.** Choose one of the two routes below.
6. **Measure every take.** Put each file in `public/projects/<id>/music/`, then:
   - `pnpm audio:map --input <take> --output <map.json> --stems`;
   - `pnpm music:suno --action check --design <suno-design.json> --map <map.json> --output <check.json>`.

   Act on the verdict:

   | Verdict | Meaning | What to do |
   |---|---|---|
   | `fits` | Events are on their bars | Cut as designed |
   | `retime-picture` | Tempo and length hold, events drifted | Move the listed cuts to the measured downbeats (`retime`). Use `edit:snap`, and `music:backtime` for the end card. Make an ignored silence in the mix with music keyframes, not with a new take |
   | `regenerate` | Tempo is more than 3% off, or most events are missing | Revise the prompt and generate again |

7. **The user listens** to the fitted takes, loudness-matched, and picks one. Then mix as in [sound-design-and-mix](../sound-design-and-mix/SKILL.md).

## The two generation routes

**A. The user generates (default, proven).**
- Give the user the prompt sheet. They paste the three fields into Suno's custom mode.
- Ask for two to four takes. If their form has a Variety control, ask them to keep it low; this is reported by guides, not by Suno.
- Ask them to download while on a paid plan.
- They send the files; import each with `asset:import` or copy it into the project's `music/`.

**B. The official Suno MCP, if the user connected it.**
- Read [Suno MCP](references/suno-mcp.md) first.
- Setup and sign-in are the user's. Never add the server to their configuration yourself.
- It spends the user's Suno credits, outside the harness budget. Before every generation, show the fields and the number of takes, and get their yes. Then record it with `pnpm memory --add` as a decision in their words.
- Suno has not published the tool names: list the `suno` tools and read their schemas at run time.

Never use third-party Suno wrappers (SunoAPI.org, KIE, AceDataCloud and similar). They are unofficial, need another credential, and act on Suno's service outside its terms. The repository's rule also applies: no ad hoc provider calls.

## What a measured take taught us

See [lessons](references/lessons.md). In short, Suno reliably follows:
- the tempo, within 1%;
- the length, within a quarter of a second;
- the late anchors: a final hit designed on bar 15 measured on it, 31 ms off.

It follows loosely:
- **the first bars:** they started about 0.3 s late, which reads as a long pickup;
- **a requested two-bar silence:** it was not made;
- **risers:** they moved.

Design tempo and length with care. Treat the sections as a wish, and make the silences in the mix.
