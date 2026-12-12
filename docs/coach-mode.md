# Coach Mode

> **Scope:** user-facing features, single-source-of-truth Schedule↔Plan resolution, persistent widgets, coach hour calculations, and selective backup for Coach Mode.
>
> **Read when:** you work on any Coach tab (`Training`, `Schedule`, `Plan`, `Prep`, `Groups`, `Stats`, `Music`), dual-profile switching, or Coach data models.
>
> **Related:** [features.md](features.md), [data-model.md](data-model.md), [storage-and-privacy.md](storage-and-privacy.md), [architecture.md](architecture.md)

## Dual-Mode Accounts & Shell

- **Onboarding (`src/components/onboarding/Onboarding.tsx`):** first launch offers an account-type selector (**Gymnast** | **Coach**). Coach onboarding asks for Language and Coach Name, creates the `COACH` profile plus an `isMe: true` `CoachPerson` and default `CoachPlace` entries (or loads `buildCoachDemoState()`).
- **Adding & switching profiles (`ProfileModal.tsx`, `SettingsModal.tsx`, `Header.tsx`):** when a user has one profile type, `ProfileModal` and `SettingsModal > Profile & data` offer *Add Coach profile* or *Add Gymnast profile*. Once both profiles exist, a quick-switch icon button (`ArrowLeftRight`) renders next to Settings in `Header.tsx` to toggle immediately between Gymnast and Coach accounts.
- **No Focus Mode lock in Coach Mode:** the 2-hole `GymnasticsGripIcon` Focus Mode button is hidden when `activeProfile.role === 'COACH'`.
- **Seven Coach tabs:** `Training`, `Schedule`, `Plan`, `Prep`, `Groups`, `Stats`, `Music` (`COACH_TABS` in `src/data/apparatus.ts`, toggleable/reorderable in `Settings > Pages`), swipeable via generic `PageSwiper<T>`. On Tablet/PC (`>= 768px`), `<main>` expands to `md:max-w-6xl` for `Training` and `Schedule` while keeping the Header and `.kh-nav-pill` centered.

## Tabs

### 1. Training (`CoachTrainingView.tsx`)
- **Schedule-Matched Live Current Rotation Banner:** automatically shown when viewing Today and the current local clock falls within a Schedule-matched active session; displays `NOW` and `NEXT` rotations with paired subgroups side by side under their parent group.
- **Group Switcher:** switches between active groups (subgroups always stay grouped under their parent group).
- **Today's Rotations (collapsible `Tile`):** lists Schedule-matched blocks from `resolveEffectiveGroupDay()`; tapping a tile opens the full plan (`CoachBlockDetailModal`), and tapping its pencil icon opens `CoachBlockModal` to edit.
- **Attendance & Limitations (collapsible `Tile`):** every athlete defaults to `PRESENT`. One tap cycles `PRESENT -> ABSENT -> LATE -> PRESENT` (`cycleCoachAttendance`). Active injury chips appear inline (tappable to edit) alongside a `+ Limitation` button per athlete.
- **Coach Notes (collapsible `Tile` with `NotebookPen` icon):** tag notes to the whole group or a specific athlete (`CoachNote`), with timestamped entries and delete + 2s Undo.
- **Persistent Widgets (`CoachWidgetsContext.tsx`):** `Timer 1`, `Timer 2`, `Counter`, and `Challenge` (with 1-tap *Load from Active Group*) live in a root provider persisted to `kohei_coach_widgets`, so hiding a widget or switching tabs never stops or resets running timers or counters. Displays as a 2-pane layout on `md:` Tablet/PC and stacked on mobile.
- **ActionDock:** quick buttons for `Attendance`, `Notes`, `Timer 1` (with live running dot), and a `Widgets` popover picker for `Timer 2`, `Counter` (with badge count), and `Challenge` (with active dot).

### 2. Schedule (`CoachScheduleView.tsx`, `CoachScheduleGrid.tsx`, `CoachScheduleWeekView.tsx`)
- **View Switcher & Navigation:** centered inline `Day | Week` view switcher pairing `DayNavigator` (Day mode) with an inline Week Navigator + `ReturnToTodayButton` (Week mode), with Week view maintaining visual and filtering coherence with Day view.
- **Filter Popover & Group Chips:** neutral Filter button opening multi-select Scope (`My groups` | `All gym`), Places (`CoachPlace`), and Coaches (`CoachPerson`) filters, paired with a consistent icon-only Reset button when any filter is active. Below it, a direct multi-select group chip bar with smooth right-edge overflow fade (all groups in scope auto-selected by default, no "All" button) sits alongside the persistent double-button `Timeline | Cards` icon toggle (switching Timeline Matrix vs Cards in Day mode, and coherent 7-column Week Grid vs Week Cards in Week mode).
- **Timeline Matrix & Live "Now":** flush sticky time ruler and group headers (subgroups strictly side by side under their parent group header; shared blocks spanning across subgroup columns), initial auto-scroll to 1 tile before the current time, centered icon-only Apparatus & Prep tiles showing `startTime–endTime` and top-right block durations (without coach tags or conflict warnings), and a no-line Live "Now" highlight on today's time ruler and active blocks.
- **Inspect, Shift, Drag & Edit:** tapping a block opens the full-plan block detail modal (`CoachBlockDetailModal.tsx`, showing a single-lane view when tapping a subgroup tile, full linked Prep plan details with `PrepFullscreenSheet` launch, Edit, and Delete + Undo); group headers open the Shift Group Time modal (`CoachShiftSessionModal.tsx` with vertically paired `±x` shift buttons and `TimeKeypadModal`); press-and-hold or grip-handle pointer drag-and-drop (`useCoachScheduleDrag.ts`) moves blocks within and across groups with live sibling shifting (and subgroup split adaptation, defaulting to `DAY` override synced with Plan); and `CoachBlockModal.tsx` provides always-visible Start/End times with a unified `Apparatus | Prep` selector (`DAY` override vs `RECURRING` base).

### 3. Plan (`CoachPlanView.tsx`, `CoachPlanDayEditor.tsx`, `CoachPlanBlockList.tsx`, `CoachPlanSplitEditor.tsx`)
- **Canvas-Floating Header & Day Cards:** Week navigator with `ReturnToTodayButton`, `Day by day | Weekly`, `My plans` (`CoachPlanTemplatesModal`), smart `Save week` (`CoachSaveWeekModal` replace-or-create-new template flow), `Copy past week` (`CoachCopyWeekModal`), and group selector chips matching Gymnast Plan; collapsed day cards show training time ranges and tinted apparatus/prep icons, while the scope tag (`This week` / `Recurring` / `From previous week`) sits inside the expanded day alongside `Set as recurring` and `Reset to recurring` (with 2s Undo).
- **Override-Only Day Editing & Previous-Week Inheritance:** All Plan edits write to `coachDayPlans` overrides (or promote directly via `Set as recurring` / `Save week`). When a date has no explicit override or recurring plan, it automatically inherits the most recent earlier week's plan (`From previous week`).
- **Custom Durations, Top Builder, Multi-Line Notes & Split A Lanes (`CoachPlanDayEditor.tsx`, `CoachPlanSplitEditor.tsx`):** Supports flat single-session vs named multi-session containers with "rotations" terminology, custom session/block durations via `DurationKeypadModal` (updating `session.endTime` with `↺ Sync`), per-session collapsible `PlanBlockBuilder` (uniform Settings-style tiles, configurable `Add another block` / `Toggle` setting, and removable rotation pill strip), `CoachNoteLinesEditor` multi-line exercise/note rows synced across Plan/Schedule/Training, and Split A side-by-side colored lane tiles (drag handle in the first subgroup, expand chevron on each subgroup, subgroup-by-subgroup `Next →`, top-right per-subgroup delete + bottom delete-rotation button with 2s Undo, and labeled `Advanced options` for coach/notes overrides).
- **Single source of truth & auto-propagation:** recurring weekly plans (`coachRecurringPlans`) populate future weeks automatically unless overridden on a date (`coachDayPlans`).

### 4. Prep (`PrepView.tsx`, `PrepPlanModal.tsx`)
- Reuses Kohei's `PrepPlan` / `PrepLog` / `PrepCategory` system with optional `groupIds?: string[]` tags and an always-visible `All` + multi-select Coach group chip strip (with icon-only filter reset).

### 5. Groups (`CoachGroupsView.tsx`)
- **3 Subtabs:** **Groups** (collapsible tiles + Gym Places tile + `CoachGroupModal`), **Athletes** (searchable roster opening the 4-tab `AthleteProfileModal`: Attendance, Injuries & Limitations, Skills to Learn without CoP catalog, General Notes), and **Coaches** (`CoachPersonModal` + auto-calculated weekly gym hours & `CoachHoursModal` manual overrides).
- **Inline Categories (`CoachCategoryPicker.tsx`):** built-in `Senior`/`Junior` and custom categories are created, edited, and deleted inline directly inside `AthleteProfileModal` and `CoachGroupModal`.
- **Injuries (`CoachInjuryModal.tsx`):** archiving an injury auto-sets `toDate` to today (`YYYY-MM-DD`) and moves it to history while keeping all fields editable.

### 6. Stats (`CoachStatsView.tsx`)
- Timeframe (`Week | Month | Custom`), Group filter chips, Athlete filter (with consistent icon-only filter reset), and 4 collapsible `StatCard`s: **Attendance %** (with `LineChart` trend), **Injuries & limitations** (active/archived + avg recovery days), **Apparatus & Prep hours**, and **Coached hours**.

### Settings & Selective Backup
- Coach Settings replaces athlete schedule/dock sections with **Places & default schedule** and **Training Page** widget toggles, and hides Excel (`.xlsx`) export.
- When both Gymnast and Coach profiles exist, JSON export (`SettingsModal.tsx`) and import (`RestorePreviewModal.tsx`) let the user choose **Both accounts**, **Gymnast**, or **Coach**.

### 7. Music System (`CoachMusicView.tsx`, `CoachMusicStrip.tsx`, `CoachMusicContext.tsx`)
- **Unified Closable Top Music Widget (`strip` | `half` | `full`):** stays pinned at the top across all Coach pages when open/playing (`closed` by default; auto-opens to `strip` on play, `half` from Training dock; `×` always stops playback, clears the queue, and closes the widget). Full mode renders inline with visual silence/trim timeline, optional Delayed Start (`3s` / `5s` / `10s`), Swap song, and reorderable Up Next queue.
- **Music Tab (toggleable/reorderable in `Settings > Pages`):** Search & Filter controls positioned below the section tabs with coherent multi-select group chips, a color-changing `Show archived` toggle, and consistent icon-only filter reset buttons (matching other Coach pages); collapsible Gymnasts (grouped by Group + Unassigned), Prep Plans, and Folders tiles with per-assignment archiving, unified **Modify (`TrimSilenceModal.tsx`)** modal (rename title + trim/lead-in + archive toggle), zero-duplication `CopyMusicModal.tsx`, `NewFolderModal.tsx`, and `MusicImportModal.tsx`. Single-song gymnasts hide the Star/`Main` badge until 2+ active songs exist.
- **Playback & Timer Mutual Exclusion:** Prep Plans & Folders auto-advance; Gymnast group queues cue the next gymnast paused in last-used order (`coachGymnastMusicOrder`). Timer/Tabata cues (`focusAudio.ts`) are automatically muted while Coach Music is playing, and `CoachTimerCard` syncs its `VolumeX` icon automatically.

### 8. Quick-Start Checklist & Per-Page `(i)` Live Spotlight Tour (`CoachSpotlightTour.tsx`, `coachTourPreview.ts`)
- **Quick-Start Checklist (`CoachTrainingView.tsx`):** dismissible 4-step onboarding checklist for new/empty Coach profiles (`kohei_ui_state.coachQuickStartDismissed`).
- **Per-Page `(i)` Live Spotlight Tour:** top-right `(i)` button on all 7 Coach pages (auto-opens on first visit via `seenCoachTours`), highlighting live `[data-tour-id]` targets with temporary localized read-only example data (`getCoachTourPreview`) when empty (never persisted to `AppState`).
- **Maintenance invariant:** whenever any Coach Mode page, control, or workflow changes, update the Quick-Start steps, per-page Spotlight Tour targets/copy (`CoachSpotlightTour` + `en.ts`/`it.ts`), and `coachTourPreview.ts` in the same task.
