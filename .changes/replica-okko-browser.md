---
category: library
bump: minor
breaking: false
pr: 181
authors: [ilyamk]
harness: claude-code
novelty: No existing block draws a browser window. The site replicas are pages only, and the desktop's browser frame is generic. This one plays OKKO Browser's own window, with its agent tab groups, and shows any static page written as data inside it, so one script clicks in both. telegram-lite and claude-code-app are existing blocks that gain chats and an empty session; their previews still resemble app-store, macos-contacts, macos-finder, macos-settings and whatsapp-mac only because all are dark Mac windows, and none of those plays Telegram or Claude.
---

New library block `okko-browser`: a dark OKKO Browser 1.3.0 window on macOS with vertical tabs, agent tab groups, the toolbar, the new tab page and the first run's import step, in English and Russian. Its page is static HTML given as data, optionally over a picture of a real page. `telegram-lite` opens chats: a thread with bubbles, ticks and unread badges, and a composer whose unsent text stays as a draft. `claude-code-app` plays `new`, an empty session.
