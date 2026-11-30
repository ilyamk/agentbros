---
category: fix
bump: patch
breaking: false
pr: 88
authors: [ilyamk]
harness: claude-code
---
The film chain's script-on-music check no longer fails a script whose beat lengths sum to the track's length with floating-point rounding noise.
