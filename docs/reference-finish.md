# Reference finish

Part of [reference analysis](reference-analysis.md). Last updated: 2026-11-28.

`finish.json` measures what the surface of the picture does, from ffmpeg frames only, so `ref:compare` measures a render with the same code. Per shot, at most 48 frame pairs:

- `tone`: luma percentiles (p1, p5, p50, p95, p99 at 320 px), `contrast` (p95 − p5), `crushedShare` and `clippedShare` (luma ≤ 8 and ≥ 247), `saturation`, `cornerToCentre` (a vignette reads under about 0.85) and `sharpness` (mean gradient at 640 px).
- `noise`: in the flattest still 16 px blocks of a pair of neighbour frames (at most 1280 px wide, since a downscale averages grain away), `spatial` is the SD a 5 px blur removes and `temporal` the SD of its change to the next frame over √2. `kind`: `clean` (both under 1), `animated grain` (temporal ≥ 0.6 × spatial), `static texture` (print or paper that does not move), `mixed`.
- `chroma`: red and blue offsets against green by gradient correlation (±4 px, refined by a parabola), `offsetPx` at the source's width and `jitterPx` between neighbour frames.
- `flicker`: mean jumps of exposure and colour balance (R−G, B−G) between neighbour frames that differ, and the share that reverse. A shot flickers at 3 code values or more (`FLICKER_FLOOR`); a slow grade drift does not.

`film` holds the medians, `noiseKinds` (share of shots of each kind; a median hides a texture on 40% of shots), `staticTextureSpatial`, `flickerShare`, `cadence` from `motion.json` and `perShotSpread` (how far shots' median luma and saturation differ: a pushed per-plate grade). `recipes` name what rebuilds it: `film-finish` grain, aberration or vignette, `texture-overlay`, `film-damage`, or `missing:` blocks (`chroma-jitter`, `colour-flicker`, `plate-grade`, `plate-cadence`); `estimate: true` props are starting points to check on a strip. `notMeasured` lists what is left to the eye: halation, gate weave, light leaks, lens distortion, dust.

`ref:compare` reads the reference's `finish.json`, measures the render with the same code and reports `finish` rows (reference, render, difference, tolerance) and findings: a row beyond its tolerance is minor, beyond twice major; crispness outside 0.7-1.4× the reference ([comparing a recreation](reference-analysis.md#comparing-a-recreation)).
