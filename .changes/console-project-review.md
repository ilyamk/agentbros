---
category: fix
bump: minor
breaking: true
pr: 120
authors: [ilyamk]
harness: codex
---
Keep studio costs, media and review requests visible across projects, separate reservations from spend and refresh the console layout.

Migration: Rebuild the console with `pnpm console:build`, restart the server and reload open tabs together. Update standalone strict clients to accept the new optional fields, `step.planned` and job identifiers up to 200 characters. Existing projects and financial records need no migration.
