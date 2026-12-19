---
category: command
bump: minor
breaking: false
pr: 0
authors: [ilyamk]
harness: claude-code
---

App captures can keep a ProRes 4444 master for later editing: `capture:app --master prores4444` writes `capture.master.mov` beside `capture.mp4` from the same frames before they are deleted, and records its size and SHA-256 in `capture.json`. Walkthroughs set it with `source.master` (`prores4444` or `none`); unset, it is on for the `master-4k60` profile. Each segment of a lesson across several apps keeps its own master, the merged capture lists them, and `walkthrough:package` never ships them. A 5760×3600, 60 fps master measured about 36 MB a second.
