---
category: provider
bump: minor
breaking: false
pr: 111
authors: [ilyamk]
harness: claude-code
---
Large local references in fal requests (over 10 MiB, or past a 10 MiB inline body) are uploaded to fal storage and sent as URLs; uploads are reused on resume, dry-run reports the split, and the submit timeout grows with the body
