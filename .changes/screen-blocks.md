---
category: library
bump: minor
breaking: false
pr: 142
authors: [ilyamk]
harness: claude-code
novelty: The overlaps are poster similarity only, a light panel centred on a plain ground. None of these shows a supplied product screen inside a browser, a Mac desktop or a modelled device, or moves a pointer along a hand path: technical-part-outline, acc-focus-lock, gltf-clip-cue, focus-pull, ui-interface-dive, ui-cursor-click, re-place-in-grid, re-place-in-grid-tiles, ui-data-table, ui-touch-hotspot, reel-live-cursor, ui-device-handoff.
---
Add four blocks for showing a real product screen: `ui-stage-frame`, `ui-mac-desktop`, `device-screen-stage` and `ui-human-cursor`, a pointer that travels like a hand. Their parts (pointer path, region camera, click effects, highlights, loupe) live in `src/motion/library/screen/`.
