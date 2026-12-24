---
category: security
bump: patch
breaking: false
pr: 175
authors: [ilyamk]
harness: claude-code
---

Bump transformers to 5.25.0 for GHSA-p9cj-vqc4-6qf6, and accept Pillow's GHSA-rr9w-vmjp-9cg9 in the Python audit only until a fixed Pillow is released; no worker uses the affected ImageMath module.
