---
category: command
bump: minor
breaking: false
pr: 166
authors: [ilyamk]
harness: claude-code
---

App captures can keep a ProRes 4444 master for later editing: `capture:app --master prores4444` writes `capture.master.mov` from the same frames as `capture.mp4` before they are deleted, into a folder under `out/` (never `public/`, which bundlers copy), and records its size and SHA-256 in `capture.json`. Walkthroughs set it with `source.master` (`prores4444` or `none`); unset, it is on for the `master-4k60` profile. Walkthrough masters go to `out/<project>/masters/<chapter>/<locale>/[<segment>/]`, the merged capture lists each segment's, and `walkthrough:package` never ships them. A 5760×3600, 60 fps master of a still screen measured about 36 MB a second (2.2 GB a minute), more with motion.
