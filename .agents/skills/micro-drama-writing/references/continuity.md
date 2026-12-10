# Continuity across episodes

Identity in a micro-drama season comes from approved references, not from seeds. Faces, wardrobe, props, places and voices are pinned on entity cards; each episode's reference pack draws from those pins and from the previous episode's approved continuity frames. These are writing-side rules the script-writer and the asset planner share; the tools are the playbook's.

## One authority per controlled dimension

For each reference in an episode's pack, record what it **controls** (face, wardrobe, location, first frame, voice) and what it must **not** control. Each controlled dimension has exactly one winning reference.

- Drop a reference that controls nothing; never infer authority from upload order.
- Keep **canonical** identity (who the subject is: card fields, the fixed sentence) apart from **transient** state (this episode's pose, wet clothes, a wound, which hand holds the prop). Transient state lives in the story state's facts, never in the card.
- Characters who must never share a reference (two siblings who look alike, a double) are listed in the bible's notes.

## Continuity frames from before the first drift

Approved stills from episode N become references for episode N+1 only from the stretch **before the first drift point** of an accepted episode: the first frame where a face, a wardrobe item or a prop starts to change. A frame after drift carries the drift forward, and a clip's last frame alone propagates it. Find the first drift time on the frame sheet and take stills only from before it.

The chosen stills are imported and attached to a new revision of the entity card with the **same** fixed sentence; the bible then pins that revision, and episode N+1's pack uses it. Identity drifts only through reviewed revisions, never through ad-hoc stills. A visible change the story needs (a scar, a new coat) is a new revision the user approves, with the change named.

## Locations: one master plate, two derived views

Each location card gets one full-view **master plate**, then at most two views derived from it: forward and reverse, on the same side of the axis. Check each derived view against the master for fixtures, light direction and colour. More angles invite a set that rebuilds itself between cuts.

## Character turnarounds

When characters are generated rather than photographed (always with the playbook's consent rules for any real person):

- Make one **front full-body anchor** first, then derive each other view from it separately: head and shoulders, side, back, a detail.
- Do not ask for a "character sheet" or "turnaround" in one image; models then draw several small views in one frame.
- Put the change of composition in the prompt's first sentence; edit models follow it most closely.
- Keep the consistency list short and specific to the view: a head shot names face, hair and top, not shoes.
- For a photographic look, describe the light's effect on the subject, not the light source, or the model draws the window.
- Regenerating a view's parent marks every view derived from it stale; re-derive before the card is approved.

## Voices

When a character speaks in two or more shots or episodes, bind their approved voice reference **at generation time** (the playbook's `reference-driven` speech) or lay approved takes over in the edit (`replace-in-edit`). Converting a generated voice into a real person's voice after the fact is not offered: it loses performance, and it needs that person's consent like any clone.

## Sources

Ideas paraphrased from open-source short-drama skills (credited in CREDITS.md): one authority per dimension, canonical versus transient state and no child from drifted media from xixihhhh/ai-short-drama-skill; the location master plate with two derived views and voice binding at generation from zenstory-ai/drama-skills; turnaround prompt rules from eternityspring/shuohao-skills; one portrait per character chosen by facing from HKUDS/ViMax. Card revisions: [entity workflow](../../../../docs/entity-workflow.md), [RFC 0006 §5](../../../../docs/rfcs/0006-micro-drama-series.md#5-the-series-bible).
