---
category: library
bump: minor
breaking: false
pr: 170
authors: [ilyamk]
harness: claude-code
novelty: The overlap is with macos-finder, macos-settings and apple-mail, the other macOS 26 window replicas that share the window chrome, sidebar look and string tables, and with claude-code-app and telegram-lite, other dark desktop app window replicas. macos-contacts and app-store draw different apps: Contacts with ⌘A selection, the File ▸ Export menu and the vCard save sheet, and the App Store product page with its Get, download ring and Open states, none of which the others show. The Finder change adds Russian and a Downloads builder to the existing block instead of a new one.
---

Two more macOS 26 app replicas join the motion library for walkthroughs that leave the product: `macos-contacts` (sidebar groups, the list with initials avatars, a card, ⌘A, File ▸ Export ▸ Export vCard… and its save sheet named after My Card) and `app-store` (a product page whose offer button goes Get, waiting ring, download ring, Open). `macos-finder` now speaks Russian with macOS's own folder names, and `finderDownloadsProps` builds a Downloads holding a Telegram export folder, a Google Takeout archive, a disk image and a vCard. All draw demo data only, in English and Russian, each Russian label citing the macOS string table and key it comes from; a shared `ui/macos/menu.tsx` draws macOS 26 menus and submenus. The App Store block takes the store's real Preview screenshots and icon (`previews`, `icon`) and draws placeholders without them.
