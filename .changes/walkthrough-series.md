---
category: command
bump: minor
breaking: false
pr: 179
authors: [ilyamk]
harness: claude-code
---

`walkthrough:series` makes many walkthroughs from one list: it runs only the steps that are missing or out of date, records and renders side by side in two lanes, tries a hung recording or a render that timed out again, pauses and resumes, keeps every earlier file, and can bring films to one loudness. Paid voices are only quoted until the user gives bounds.

Walkthroughs can make a phone film for Shorts, Reels and TikTok from the same landscape capture: `style.vertical.layout: "short"` renders a headline above the app window, a card with a moving crop per phrase, captions that light word by word and an end card. `walkthrough:shots` drafts and checks the framing, one file for every locale, and a render waits until it is approved. Styles without the setting keep their look and hash.

A chapter voiced as one take is cut into beats in its real silences. The voice's word times can run late, and a cut halfway between two words could leave the first sound of a word in the beat before, heard on its own as a stutter. `walkthrough:time` also listens for such a piece in every beat's take, old ones included, and warns where to listen.
