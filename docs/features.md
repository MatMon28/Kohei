# Implemented features (v1)

> **Scope:** every user-visible behaviour that exists in the code today, tab by tab.
>
> **Read when:** you need to know whether something is implemented, or you changed a behaviour and must record it.
>
> **Related:** [roadmap.md](roadmap.md) (what is *not* implemented), [data-model.md](data-model.md), [navigation-gestures.md](navigation-gestures.md)

## Shell

- **First launch:** with no saved profile a one-screen setup asks for Language (EN / IT), Athlete name, Discipline (MAG / WAG) and Category (Senior / Junior), then opens Training. A secondary button starts with a sample diary (`src/data/demoData.ts`).
- **Header:** circular Profile button (name, MAG / WAG, Junior / Senior, default nailed rule) and adjacent 2-hole Gymnastics Grip button (enters Focus / Training Mode), the `kohei` wordmark (tap = back to Training / scroll to top), circular Settings button.
- **Training Mode:** activated from the 2-hole Grip icon (or a planned `TABATA` Prep block on Training when Timer is enabled). Locks the shell to Training and the active day, hides Profile/Settings/tab pill/tab swiping and `DayNavigator` arrows, shows the Training Mode Header (Exit Grip button with confirmation, static date + Wake Lock indicator, and Timer / Counter / Challenge toggles starting hidden), and optionally hides `ActionDock` in Full view (`hideDockInFull`, default `true`). Option A per-widget layout controls (`Strip`, `Half`, `Full`, `Close`) include continuous pointer-drag resizing in Half view (`180px`–`72dvh` normal, `180px`–`60dvh` shared) and coexist non-blockingly with `LogAttemptModal` (a single expanded widget stays in resizable Half view while other open widgets collapse to Strip above it). Tools:
  - **Timer (`COND`):** zero-drift `Date.now()` + `rAF` Stopwatch (body tap-to-start/pause), Countdown (compact top Auto-rest toggle, customizable presets defaulting to `30s`/`1m`/`2m`, auto-repeat ready), and Tabata (guided 4-step keypad `Work -> Rest -> Rounds -> Prep` defaulting Prep to `10s`, optional early-start bell lead `Off | 1s | 2s | 3s` during `PREP`/`REST`, active-phase `Skip` control in both regular and Strip views, Training Mode saved setups, phase-toned card `PB`/`OK`/`SR`). Minimal running/paused state hides mode bar, presets, setup, and mute. Web Audio ringing start bell, descending end-of-work chime, and `PREP`/`REST`-only countdown beeps, plus Wake Lock.
  - **Counter (`DAILY`):** large `+1` tap area, `-1`, `Reset`, and `Save & New` with optional note persisted to Prep > History.
  - **Challenge (`PB`):** remembered setup (`Fixed Attempts`, `Target #`, `Timed`; 7 ranking rules; Turn-based/Free order), fixed-order Live Scoreboard with 1st-place crown(s), numeric keypad or zero-drift Timed stopwatch with pencil-gated manual edit and `←`/`→` recorded-time navigation, and Results view with explicit Save to Prep > History, Rematch, and New Challenge.
- **Six tabs in a pill**, swipeable left / right: Training, Apparatus (`Attrezzi`), Plan, Prep, Competition, Stats. Only the active tab displays its short label next to its icon; the other five remain compact icon-only buttons.
- **First-visit page tips & actionable empty states:** each of the six pages displays a compact, dismissible first-visit tip (`PageFirstVisitTip`, persisted in `kohei_ui_state.seenPageTips`) and direct CTA buttons inside empty tiles/views.
- **Full-width expandable tiles everywhere:** compressed by default, expand inline on tap. `+` sits next to the chevron. Apparatus tiles show the localised full event name with the summary underneath and never a progress bar.
- **Search-first picker** wherever a skill, routine or vault is chosen: recent suggestions on focus, live filter on EN and IT names while typing, and `+ Create "[typed name]"`.
- **Universal CRUD & unsaved-changes guard:** every attempt, prep session, daily log, routine, saved vault, skill, plan, template and meet can be edited and deleted. Form dialogs (`RoutineBuilderModal`, `SkillFormModal`, `PrepPlanModal`, `PrepLogModal`, `MeetModal`, and Plan template/save/apply modals) guard unsaved edits with a 3-action prompt (`Save`, `Discard`, `Cancel`) on close/Back/Escape/scrim/swipe; silent inline toggles (such as Rest day) save immediately without prompting.
- **Settings:** 7 top-level collapsed sections (`Language`, `Theme`, `Training Schedule`, `Training Page`, `Prep Page`, `Training Mode`, `Profile & data`), with subsections expanded by default and icon-first controls: language (`English | Italiano`), theme mode (`Light | Lite Dark | Dark`, legacy `system` normalizes to `light`), 9 compact styles (with Mono hue picker), week start (`Monday | Sunday`), training days (`Rest` with `SR` sky accent | `Training` with `FX` green accent and guided `h -> min -> Done` keypad durations formatted `Xh YY min`), training duration (`Total` expandable tile revealing per-apparatus keypad durations), Training quick-add dock buttons (add / remove / reorder, max 6, reset) and visible tiles icon grid, Prep Page 6-button dock + category visibility grid + inline category creator/editor, Training Mode (`Widgets` toggles for Timer/Counter/Challenge + Android-only `Distraction blocking` toggles for Screen Pinning and Do Not Disturb), storage info, load sample data, selective data deletion (`DeleteDataModal` with 10 macro categories, optional date range, and full `Delete all data` wipe), JSON backup & restore (`RestorePreviewModal` with `Replace` / `Merge` and conflict priority, last backup timestamp, and 7-day reminder banner on Training), and zero-dependency Excel `.xlsx` export (`ExcelExportModal` with timeframe + 8 selectable sheets, delivered via `SaveOrShareModal` when sharing is supported).

## A. Training (daily diary)

- `< Date >` switcher (with horizontal swipe on the date pill to step previous/next day, plus automatic rollover when a new calendar day starts while viewing today) and a month calendar that highlights days holding entries.
- **Collapsible `Training plan` recap card** at the top (expanded by default; hidden automatically when the day has no rest day, no planned sessions with blocks, and no weekly anytime targets): lists today's planned apparatus and prep blocks with high-contrast completion checkboxes (auto-checked when targets/tasks are met, plus manual toggle) and full-row tap redirection (with `→` affordance) that expands and scrolls to each tile, any "This week" anytime targets (tappable to expand and scroll to the apparatus tile) with remaining counts, and an `Edit plan` (`Modifica piano`) shortcut.
- **Plan integration & 3-way tile layout switcher:** a right-aligned 3-button icon-only segmented pill (`GRID` 2-column / `LIST` 1-per-line compressed / `EXPANDED` all expanded) sits above the tiles list and below `TrainingPlanSummaryCard`; `training:*` tile expansion resets on app reopen. On a planned day, tiles interleave `APPARATUS` and `PREP` blocks in planned order, shifting completed Session 1 ahead of Session 2 once Session 1 is fully ticked/completed. `From yesterday` is collapsible and defaults to collapsed when a plan is active. Planned Prep block checklists are independently collapsible (expanded by default). Apparatus toggled off in Settings or unplanned apparatus are hidden behind `Show all apparatus (+N)` unless an attempt is logged on them.
- **Full-screen Prep lists:** expanded Prep plans, Prep logs, and planned Prep blocks in Training include a full-screen (`100dvh`) expand button (`PrepFullscreenSheet`), with live interactive checkboxes for planned Prep blocks in Training.
- **Apparatus row, compressed:** icon, full event name, and below it `R n/t` and `S n/t` (IT: `Es`, `El`) = nailed / total for routines-or-vaults and skills (plus a subtle `{n} from yesterday` hint when today is empty and unlogged day-before targets exist), `+`, chevron.
- **Expanded:** segmented `Routines | Skills` (`Vaults | Skills` on VT), one row per group, and a **From yesterday** suggestion block for targets logged the previous day that haven't been logged today (excluding deleted/archived items) with 1-tap ✓ / ✗ quick-log buttons.
  - Attempts of the same day for the exact same routine, vault or skill form **one group**, even when logged in separate sessions.
  - Routines of different lengths (Full / Half / Long) are **separate groups**.
  - Different environments are **merged**; each attempt keeps its own environment tag.
  - Each group row has inline **✓** and **✗**: one tap saves an attempt with the current timestamp and the item's last-used environment (never the score or landing).
  - Tapping a group lists every attempt (`#1..#N`) with ✓ / ✗, saved `HH:mm`, optional 1-5 score, landing, environment, note, and edit / delete. Timestamps are hidden while collapsed.
- **Conditioning tile** below the apparatus rows: the day's sessions, `+` to add.
- **Daily log tile** below it, every field optional and saved immediately: Energy before training, Satisfaction, Soreness (1-5) with body areas, whole-session duration (default from Settings), per-apparatus durations (30 min by default, per-apparatus defaults in Settings), free-text notes, delete.
- **Dock:** up to 6 buttons. MAG default = the 6 apparatus, WAG default = the 4 apparatus; Daily log and Conditioning can replace or join them in Settings.
- **Logging sheet** (dock button or tile `+`), immediate save:
  1. `Routine | Skill` (`Vault | Skill` on VT) and the target, via the search-first picker. It opens on the last-used mode and target of that apparatus.
  2. Large **✓ Nailed** / **✗ Missed** buttons save on tap (timestamp, last-used environment and routine length of that item). Below them the day's attempts for the target appear as a strip of ✓ / ✗; the newest is selected automatically and any can be tapped.
  3. Details of the selected attempt with a trash button in the corner: 1-5 execution score stays visible for scorable attempts, while optional fields (landing, routine length for non-VT routines, environment, note) sit inside a collapsible `More details` section whose open/closed state persists in `kohei_ui_state`. There is no Team / Individual here.

## B. Apparatus

- Uniform-width **Apparatus | History** segmented switcher at the top; one tile per apparatus **including VT**, with a `Routines | Skills` (`Vaults | Skills` on VT) segmented switcher inside each expanded tile. Compressed: the most recently edited active routine/vault and its D-score alongside the apparatus's working skill count / hit-rate.
- **Vault group display:** the group number alone in narrow rows (`III`), number and name when the row is wide enough (`III · Tsukahara / Kasamatsu`), by container query.
- **Expanded routine:** ordered elements with their symbol, manual D-score, manual CV total, notes, collapsible chronological training history (`CollapsibleHistory`), and Edit / Duplicate / Archive / Delete actions. No quick-log buttons on this tab.
- **Saved vaults:** name, vault group (I-V), manual D-value, notes, collapsible history; same actions.
- **Routine Builder:** name, apparatus, **Copy from existing** (appends slots with connections/CV overrides for non-VT routines, or copies vault skill/group/D-score and appends notes for VT, including archived items of the same apparatus and discipline), add skills via the visual **Element Selector** (`ElementSelectorModal`) with skill illustrations (tappable for `ImageLightbox`), shorthand symbols, multi-select group (`gr {g}`) / difficulty filters (unselected by default, Reset shown only when active), sticky scroll-up quick-search + filter bar, scroll-to-top on search with restore on `X` when unconfirmed, direct add/remove (+ auto-close on add) inside `SkillDetailModal` and `ImageLightbox`, live D-Score and Element Group pills (`I–IV`), smooth FLIP drag-and-drop reordering (instant grip handle + 260ms long-press on non-interactive row areas), per-element manual connection value, manual D-score, notes. Elements are optional (name-only routines can be saved for quick planning). Adding a skill to a routine does not auto-add it to `learningSkills`. `+ Create` opens the New Skill form on top with a **Back** button (`addToLearning: false`).
- Archived routines collapse into an `Archived (n)` group per tile.
- **Skills view (inside each tile):** `Browse CoP` button (opens `ElementSelectorModal`) and working skills (`learningSkills` / logged `skillAttempts`) with symbol, element group, difficulty letter (or D-value for VT), learning status (Wishlist, Learning, Competition Ready, Archived), environment tags, and hit-rate.
- **Tap a skill** to expand its collapsible logged history (`CollapsibleHistory`), Edit / Delete actions, and quick **Change phase** chips.
- **Skill form:** name, apparatus, one of eight element icons, optional element group and difficulty, **Has landing** toggle, Dismount toggle, learning status, environments, notes. For official CoP skills technical metadata is locked, while the athlete can customize the display name (`LearningSkill.customName`, clear to restore official name) alongside status, environments, and notes.

## C. Plan (weekly & daily planning)

- **Header card (no top stats strip):** `< [Date range] >` week navigator with offset tag and `Today's week` quick-jump, `Day by day | Weekly` segmented control, and `My plans`, `Save week as plan` (shown only when `scheduledSessions > 0`), `Copy past week` (pull-only).
- **Day by day:** 7 stacked Mon–Sun day tiles with session count, apparatus tags, and a silent quick Rest Day toggle button on the header (preserves underlying sessions; rest days use the `SR` sky accent on the card, tag, and active moon button). Expanding a day opens its first block by default with a default `Training` session (remembering custom single/multi session names), supports multi-session planning, apparatus/conditioning/+Warm-up (top)/+Rehab/+Other blocks with Tasks, FLIP pointer-event DnD reordering (instant grip + 260ms row long-press, edge auto-scroll, two-finger scroll), saved or free-text generic routine/skill targets (`Attempts | Nailed ✓` segmented pill, lengths, environments), `Copy from past day` / `Copy {code} from past`, and guided `Next →` navigation.
- **Weekly view:** `Planned sessions` target card, per-apparatus collapsible cards listing each individual routine and skill across Mon–Sun with extra/anytime weekly targets and `+ Add weekly routine/skill`, plus a Weekly Conditioning card.
- **Reusable plans:** create/edit templates (`N_DAYS` 1–14 or `WEEKDAYS` Mon–Sun), save an existing week (optionally converting specific routines/skills to generic slots), and apply a template (`Replace` / `Merge`) while binding generic slots.

## D. Prep

- **Plans | History** segmented switcher.
- **Plans:** expandable tiles per `PrepCategory` (7 built-in + custom categories via `PrepCategoryModal`), listing active & archived `PrepPlan`s (`SIMPLE`, `TIMED`, `SETS_REPS`, `TABATA`, `CIRCUIT`, `DURATION_FOCUS`) with per-plan `PrepLog` history and Edit / Duplicate / Archive / Delete actions.
- **History:** search, date range, type (`All | Prep | Counters | Challenges`), category, and mode filters over chronological day-by-day `PrepLog`s, `FocusCounterLog`s, and expandable `FocusChallengeLog`s with Edit (Prep) & Delete + 2s Undo.

## E. Competition

- Dock: a single circular icon-only *new meet* button.
- **Meet form:** name, date, location, **Team | Individual** (per meet), the competed events selected at once, and per event: attached routine / vault (search-first, create inline), D, E, neutral deduction, final (auto = D + E − ND, still editable), falls, placement, notes.
- **VT:** 1 vault or 2 vaults (final = average).
- **Per-meet skill credit:** Credited / Not recognized / Not executed / Downgraded per element of the attached routine; the saved routine is never changed.
- **Meet card, compressed:** date, name, Team / Individual badge, All-Around total, placement, event finals. Expanded: scorecards per event, edit / delete.

## F. Stats

- **Top controls:** Timeframe (Week = last 7 days, Month = last 30 days, Custom range) and Apparatus (All or one).
- **Filters** (dock button): Score ≥ 4, Stuck only, routine lengths, specific skills, Team / Individual for competition. The profile's default nailed rule pre-selects the first two.
- **Cards, compressed first, in this order:**
  1. Routines % per apparatus (KPI, change against the previous period, bars; expanded: by routine and length).
  2. Skills % (same; expanded: by skill).
  3. Training time per event (total, days logged, average; expanded: per-apparatus bars).
  4. Wellness trends (Energy, Satisfaction, Soreness averages; expanded: trend lines and the most frequent soreness areas).
  5. Progression & competition (training days including Physical Prep days when `All` is selected, latest meet; expanded: daily nailed % with the previous period overlaid, competition score trend).
  6. Physical prep (when `All` is selected; total prep sessions, period-over-period delta, total duration, category breakdown bars; expanded: logged prep sessions grouped by category).
