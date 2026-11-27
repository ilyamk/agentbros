# Free-stock music quality

Last updated: 2026-11-28

Structural fit (tempo, drop position, ending) says nothing about whether a track
is mastered, credited or licensed properly. `src/lib/music/quality.ts` adds that
signal to `music --action search`, `--analyse` and `--action shortlist` for the
`free-stock` route. They are measurements, not hearing: a track that passes can
still sound wrong, and the user still chooses by ear.

| Gate | Excluded | Demoted (rank penalty) |
| --- | --- | --- |
| Author | BY-family licence with no author to credit | CC0/PDM with no author |
| Licence | unknown on a commercial film | unknown otherwise; ShareAlike on a commercial film |
| Vocals | — | stated vocals; nobody states whether it has vocals |
| Source | — | Internet Archive netlabels (open uploads, uploader-claimed licence); Openverse rows |
| True peak (ffmpeg EBU R128) | above +3 dBTP | above 0 dBTP, more above +1 |
| Integrated loudness | louder than −7 LUFS | louder than −9 LUFS |
| Encode (ffprobe) | — | below 44.1 kHz, below 128 kbps, mono |

Incompetech (one professional composer) gets a positive rank prior. Thresholds
were calibrated on a real product film's free-stock pool (Internet Archive files from 0 to
+7.4 dBTP, two 22.05 kHz encodes, one at −3.5 LUFS) against Incompetech masters
(320 kbps, −0.2 to −2.4 dBTP). Internet Archive items now yield their uploaded
MP3 before Archive's 64/128 kbps derivatives.

Metadata exclusions leave the search (counted in `excluded`). Measured ones stay
in the search file marked `quality.verdict: "exclude"`, sorted last. The
shortlist refuses both (listed in `skipped` with the reason) and takes the next
track from the same search, never a weaker one to fill the count.
`assessPool` then decides whether the survivors are credible: not under three
survivors, when every one is an Internet Archive upload, or when most have an
amateur file (clipping, crushed, low rate or bitrate). A pool that is not
credible starts the notice with `NOT A CREDIBLE SHORTLIST`, names the providers
not reached and offers Pixabay Music, the YouTube Audio Library (both manual
downloads) or the user's own track (`user-supplied`). The report is
`pipeline/music/shortlist-quality.json`; `metadata.quality` carries it too.

Provider failures now name the transport's reason (`fetch failed
(UND_ERR_CONNECT_TIMEOUT)`). Incompetech's catalogue host takes over a second to
accept a connection, longer than Node's default 500 ms per address, so the music
client's own transport waits up to 3 s per address.

Tests: `tests/music-quality.test.ts`. Related: [audio integrations](audio-integrations.md) (Openverse), the
sound-director agent's music step, and [src/lib/AGENTS.md](../src/lib/AGENTS.md) (`music/`).
