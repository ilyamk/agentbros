---
category: library
bump: minor
breaking: false
pr: 161
authors: [ilyamk]
harness: claude-code
---

The Mac desktop block can play several apps in one recording: each app gets its own window below the menu bar, comes forward from its Dock icon with the menu bar switching to it, earlier windows stay behind frozen on their last frame, and the camera holds the whole desktop across a switch. `MacDesktop` now exports its menu bar, Dock and title bar for reuse.
