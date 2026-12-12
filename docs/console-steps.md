# Console project page: header, step rail and agent control

Status: implemented for route steps and agent additions, 2026-12-12.

The project canvas's step rail had three problems the user named: too little spacing, labels wrapping onto two lines, and no way to tell how many steps there are, where they come from or what each icon means. Three concepts were shown side by side; the user chose A ("Orbit"), and the other two and the old rail were removed.

## The rail

Code: `apps/console/components/step-rail/` (`index.tsx` the rail, `marker.tsx` the status marker, `model.ts` motion map, origin, progress, keys; `parts.tsx` origin badge, legend, tooltip). See every status at once with `?fixture=view-step-rail`.

- **Layout.** A horizontal track of even columns (at least 8 rem each; the track scrolls sideways when the pane is narrower and keeps the current step in view). One ring per step, connectors that fill when a step closes (a third filled out of the current step), one-line labels truncated with the full title in the tooltip, the status in words under each label, and "Gate" on a step that needs the user's approval.
- **One motion per status.** running: an arc traces the ring like a loader; awaiting-gate: a halo pulses; done: the check draws in when the step closes; failing: one shake, then a solid red ring (blocked and invalid share the ring with their own icons); stale and unsealed: a dashed ring crawls slowly; skipped: muted with a struck-through label; ready and pending: the step number (pending dashed). The current step pops when it advances; a step that appears after the rail mounted animates in once. Every animation is a `motion-safe:` utility on the `rail-*` keyframes in `styles.css`, so `prefers-reduced-motion` shows the end state.
- **Truthful count and origin.** The header shows "Step n of total", "k of total closed", an overall bar and an origin badge: _Template steps_ (dashed amber), _Film chain_, _Footage chain_ or _Route steps_, with a tooltip naming the route and the playbook and saying what the origin means. The origin is derived in the browser (see the gaps below).
- **Legible icons.** "What the icons mean" shows the eight motions live; every step has a tooltip with its title, status, first reason and owner.
- **Keyboard.** One tab stop; arrows, Home and End move; `aria-current="step"` on the current step.

## Project header

### What the header is for

The header is the first thing read on every project page (Canvas, History, Timeline), often in a narrow pane beside the chat. In order of how often the user needs it:

| #   | The user's question        | Fact                                                                                               | Today                                                                                            |
| --- | -------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| 1   | Which project is this?     | Title; route, film type, playbook                                                                  | Title and a plain `film · promo · product-promo` line                                            |
| 2   | Is anything happening now? | Control state, the active agent and how long it has worked                                         | "Running" badge for the step next to "No agent running": two different "running"s side by side   |
| 3   | Where are we?              | Current step, its status, n of N                                                                   | Step title and status badge, no position                                                         |
| 4   | Does anything wait for me? | Pending decisions                                                                                  | Not in the header at all; only further down the canvas                                           |
| 5   | What has it cost?          | Spend against the ceiling                                                                          | A chip that looks like a button, no proportion                                                   |
| 6   | What can I do?             | Pause or resume (often), stop and autonomy (rarely), switch page, open Studio or the editing table | Pause and Stop as equal buttons, autonomy as a button-like chip, tools squeezed onto the tab row |

Problems with today's two bands: everything has the same weight (status badges, settings chips and actions look alike); the consequential Stop sits beside Pause; nothing says what waits for the user; the live state is split across three elements; on a phone the controls wrap into a pile.

### Rules the header follows

- **One fact, one element, one look.** Status is text with a dot or marker, never a button; actions are buttons; settings live behind "more".
- **The fitting action only.** Pause while running, Resume while paused or stopped (filled, the one thing to do); Stop in red in the ⋯ menu; autonomy is a quiet text setting beside the spend ("Change autonomy and budget"). Both still open the existing confirm dialogs (`ControlDialog`, `AutonomyDialog`).
- **"Waits for you" is a first-class pill** (amber, with the count): it scrolls to and focuses the first decision card on the canvas, or opens the canvas from other pages. Hidden when nothing waits.
- **Same language as the rail.** The current step uses the rail's marker (orbit, pulse, check …) and "Step n of N".
- **Money as a proportion.** Spent, "of" the ceiling, and a thin bar that turns amber past 80 %.
- **Responsive by priority.** On a phone: title, live state, waiting, money, the fitting action and the tabs. Studio and the editing table are desktop tools and appear from the `md` breakpoint.
- **Micro-motion with meaning, off under reduced motion.** The live dot breathes only while an agent works; the live text and the waiting count pop or slide in when they change; the money and progress bars ease to their new width.

### The shipped header: C · Live strip

Three concepts were shown side by side: A · Command bar (two dense rows), B · Status hero (a summary with tiles) and C · Live strip. The user chose C; A, B, the old `TopBar` and the preview switcher were removed.

- **The live strip** is a thin full-width band carrying only what is happening now, tinted by it (violet: an agent works, grey: idle, amber: paused, red: stopped): the live line, the current step with the rail's marker and "Step n of N" (from `md`), the waiting pill, Pause or Resume and the ⋯ menu with Stop.
- **Below**: the title with route and playbook, the spend meter and the autonomy setting; on the right a segmented page switch whose tabs carry icons (Canvas `LayoutDashboard`, History `History`, Timeline `ChartGantt`, the current one tinted) and the desktop tools (Studio, editing table).

Code: `apps/console/shell/header/` (`index.tsx` `ProjectHeader`, `parts.tsx` facts and parts, `header.test.tsx`), mounted by `shell/project.tsx`.

## How steps reach the rail today

`ProjectView.steps: StepRow[]` (`src/types/console.ts`) is built per route in `src/lib/console/view/build.ts`:

| Route            | Source                                                                                                         | Notes                                                               |
| ---------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| film, replica    | `readFilm` → the chain state `film:next` keeps                                                                 | Real steps with gates, owners, critic rounds, start and close times |
| footage          | `footage:next` answer (`footageSteps`)                                                                         | Real steps of the recut chain                                       |
| timeline, recipe | `timelineSteps`: `timelineNext()` (`src/lib/pipeline/timeline-next.ts`) mapped over the fixed `TIMELINE_STEPS` | Always render → qa → delivery → done                                |
| campaign         | none                                                                                                           | The container shows no rail                                         |

The journal already carries step facts: every event has an optional `step` (from the step lease), and `stepStarts` (`src/lib/console/view/activity.ts`) takes a step's start from its first `cli.start`, `agent.dispatch` or `agent.start`. `cli.end` (with `ok`, `error`, `elapsedMs`) and `job.state` carry the same `step` but are not used for step status. `view.current` is the next-step answer's step. `apps/console/panels/groups.ts` then groups step ids into panels (current, waiting, attention, closed).

## Agent additions and activity

The route owns gates, progress and its next command. The optional `stepsSource` records detection, playbook and origin. A journal writer can use `recordEvent` with kind `step.planned` and data `{ step, title, after?, reason }` to insert a descriptive row. A duplicate id or a missing anchor leaves the route intact. Extra steps cannot approve, skip or replace route steps, or initiate paid work. Campaign children retain their own steps.

A lease takes precedence over the optional `AGENTBROS_STEP` environment value for CLI attribution. Recent starts and queued or running work can mark a ready step as running. A planned row can close or fail from the result of its own command or job. Missing end events alone prove neither success nor failure. Timeline actions distinguish ready, stale, failing, awaiting a manual review and blocked. Delivery stays with the existing manual review tools.

See `tests/console-studio.test.ts` and `apps/console/components/step-rail/step-rail.test.tsx` for examples.
