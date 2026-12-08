# Reel pacing: measured numbers per intensity

Every number carries its source tier. Keep them apart: a vendor blog is not a measurement.

- **[OFFICIAL]** platform documentation.
- **[MEASURED, n=27]** Herk Edit Kit EDITING-PLAYBOOK (MIT): 27 top Instagram Reels, March–September 2026.
- **[MEASURED/worked]** video-use SKILL.md (MIT): rules from worked edits.
- **[VENDOR]** Opus Clip blogs: no stated method; the clip statistics describe Opus users' podcast clips, so they carry selection bias.
- **[PRACTICE]** common editing practice with no primary source found.

"A pattern interrupt every 2–4 s" was **not found in any primary source**: it is practice. The nearest data are the Herk shot lengths and the Opus "visual change every 1.5–3 s".

## Intensity levels (our starting points)

Not measured: these are Agent Bros. starting points ([Reel FX, Intensity](../../../../docs/reel-fx.md#intensity)), tuned per author by the planned `fx:calibrate`. Herk's numbers below describe level 5 and hype creators; level 3 is softer.

| Level | Genre | Gap between effects | Majors per 10 s | SFX | `FX_DEAD_VISUAL` after |
|---|---|---|---|---|---|
| 1 | lecture, case study | ≥ 8 s | ≤ 1 | transitions only | — |
| 2 | SaaS explainer, LinkedIn | 5–8 s | 1–2 | quiet UI ticks | — |
| 3 | expert talking head (default) | 3–6 s | 2 | pop or tick per effect, no whoosh on plain cuts | 6 s |
| 4 | UGC ad, creator | 2–4 s | 3 | every effect, varied samples | 4 s |
| 5 | hype reel, showreel | 0.5–2 s | 4+ | almost every beat | 2.5 s |

At every level: at most one major at a time; on reels over 30 s one calm breather of 4–6 s with no new effect.

## Herk Edit Kit [MEASURED, n=27]

- Speech starts within 0.1 s; the file ends right after the last word; no intro or outro card.
- Pauses between phrases under about 0.2 s; natural beats 0.2–0.4 s; 4.0–4.7 words/s.
- Shots average 1.1–1.4 s, none over about 2.8 s. The first cut lands at 0.6–1.0 s, on the first charged word.
- Layout shares of reel time: split 30–42 %, full B-roll 50–55 %, punch-in 5–15 % (a time share, not a zoom scale). Speaker on screen about 45 %, never gone for more than about 3.5 s.
- Hook in the first 3 s; check the first 2.5 s frame by frame so nothing covers the mouth.
- Captions 1–3 words per chunk, a hard swap, appearing 2 frames before the word; a serif accent on 5–20 % of chunks, colour on 25–45 %.
- Music about 11 dB under the voice (9–14 dB); master near −14 LUFS, true peak ≤ −1.5 dBTP on the encoded stereo file.

No verified source gives a zoom magnitude: punch 1.05–1.2× over a jump cut and 1.1–1.45× on a stressed word are [PRACTICE]. Total zoom stays ≤ 2× (our rule).

## video-use [MEASURED/worked]

- Informational overlays 5–7 s (floor 3 s; complex diagrams 8–14 s). Beat accents 0.5–2 s. The overlay's payoff frame lands on the spoken payoff word.
- About 8 SFX in 18 s reads designed; about 20 reads generic.
- Captions about 2 words; never a cue under 0.35 s; break on pauses of 0.3 s or more.
- Cuts: silences of 400 ms or more are clean, 150–400 ms need a visual check, under 150 ms is unsafe; pad 30–200 ms; 30 ms audio fades at every cut.
- Loudness −14 LUFS, TP ≤ −1 dBTP; music ducked 12–15 dB under speech.

## Opus Clip [VENDOR]

- Reels length: entertainment 7–15 s, education 15–30 s; over 45 s rarely holds 30 % retention.
- Hook window about 1.5 s; a cut or visual change every 1.5–3 s; static shots over 4 s are a risk.
- On-screen text element 1–2 s; payoff in the final 2 s for reels over 15 s.
- Captions 1–2 words per beat.

## Platform [OFFICIAL]

- TikTok Ads: the proposition in the first 3 s, the hook prioritised in the first 6 s; on-screen text 5–10 words per second.
- Safe zones are not published in pixels by any platform; our `CAPTION_SAFE_ZONE` and `AD_PLATFORMS` profiles are dated third-party numbers (organic: top 220, bottom 400, right 140 px at 1080×1920; TikTok ads bottom 660).
