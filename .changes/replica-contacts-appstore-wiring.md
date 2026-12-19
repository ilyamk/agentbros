---
category: command
bump: minor
breaking: false
pr: 171
authors: [ilyamk]
harness: claude-code
---

Walkthroughs can record the new `macos-contacts` and `app-store` replicas, alone or as segments of a lesson across several apps, and Finder is now localized. All three get the chapter's locale unless `data.locale` is set; in a segment the menu bar shows the app's Russian name and menus while the Dock keeps the English name. Contacts' menu, ⌘A and vCard sheet are `state` actions, since the replica does not receive the desktop's menu bar or keys. The App Store page shows the store's real Telegram Lite screenshots and icon by default: a new `app-store` asset family (`public/shared/app-store/sources.json`) pins them from the store page, `pnpm assets:sync --family app-store` fetches them into a git-ignored folder, and the host page ships them beside itself and draws placeholders without them.
