---
category: provider
bump: patch
breaking: false
pr: 133
authors: [ilyamk]
harness: claude-code
---
fal:sync keeps a pinned schema when an endpoint's OpenAPI document changes only in the queue cancel route, using contract hashes in fal-verified-contracts.json; the next fal plumbing change no longer demotes every verified endpoint
