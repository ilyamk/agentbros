---
category: command
bump: patch
breaking: false
pr: 177
authors: [ilyamk]
harness: claude-code
---

`capture:app` settles a page in 16 ms steps, so a page that opens in stages (each awaiting the one before) is ready at frame 0. It retries removing its temporary browser profile while the closing browser still writes to it, and `walkthrough:voice` cuts takes from integer samples, which ffmpeg 9.1's MP3 encoder needs for some short last frames.
