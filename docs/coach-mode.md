# Coach Mode

> **Scope:** user-facing features, single-source-of-truth Schedule↔Plan resolution, persistent widgets, coach hour calculations, and selective backup for Coach Mode.
>
> **Read when:** you work on any Coach tab (`Training`, `Schedule`, `Plan`, `Prep`, `Groups`, `Stats`), dual-profile switching, or Coach data models.
>
> **Related:** [features.md](features.md), [data-model.md](data-model.md), [storage-and-privacy.md](storage-and-privacy.md), [architecture.md](architecture.md)

## Dual-Mode Accounts & Shell

- **Onboarding (`src/components/onboarding/Onboarding.tsx`):** first launch offers an account-type selector (**Gymnast** | **Coach**). Coach onboarding asks for Language and Coach Name, creates the `COACH` profile plus an `isMe: true` `CoachPerson` and default `CoachPlace` entries (or loads `buildCoachDemoState()`).
- **Adding & switching profiles (`ProfileModal.tsx`, `SettingsModal.tsx`, `Header.tsx`):** when a user has one profile type, `ProfileModal` and `SettingsModal > Profile & data` offer *Add Coach profile* or *Add Gymnast profile*. Once both profiles exist, a quick-switch icon button (`ArrowLeftRight`) renders next to Settings in `Header.tsx` to toggle immediately between Gymnast and Coach accounts.
- **No Focus Mode lock in Coach Mode:** the 2-hole `GymnasticsGripIcon` Focus Mode button is hidden when `activeProfile.role === 'COACH'`.
- **Six Coach tabs:** `Training`, `Schedule`, `Plan`, `Prep`, `Groups`, `Stats` (`COACH_TABS` in `src/data/apparatus.ts`), swipeable via generic `PageSwiper<T>`. On Tablet/PC (`>= 768px`), `<main>` expands to `md:max-w-6xl` for `Training` and `Schedule` while keeping the Header and `.kh-nav-pill` centered.

## Tabs

### 1. Training (`CoachTrainingView.tsx`)
- **Live Current Rotation Banner:** automatically shown when viewing Today and the current local clock falls within an active session; displays `NOW` and `NEXT` rotations with paired subgroups side by side under their parent group.
- **Group Switcher:** switches between active groups (subgroups always stay grouped under their parent group).
- **Today's Rotations (collapsible `Tile`):** lists blocks from `resolveEffectiveGroupDay()`; tapping a block opens `CoachBlockModal`.
- **Attendance & Limitations (collapsible `Tile`):** every athlete defaults to `PRESENT`. One tap cycles `PRESENT -> ABSENT -> LATE -> PRESENT` (`cycleCoachAttendance`). Active injury chips appear inline (tappable to edit) alongside a `+ Limitation` button per athlete.
- **Coach Notes (collapsible `Tile`):** tag notes to the whole group or a specific athlete (`CoachNote`), with timestamped entries and delete + 2s Undo.
- **Persistent Widgets (`CoachWidgetsContext.tsx`):** `Timer 1`, `Timer 2`, `Counter`, and `Challenge` (with 1-tap *Load from Active Group*) live in a root provider persisted to `kohei_coach_widgets`, so hiding a widget or switching tabs never stops or resets running timers or counters. Displays as a 2-pane layout on `md:` Tablet/PC and stacked on mobile.
- **ActionDock:** quick buttons for `Attendance`, `Notes`, `Timer 1` (with live running dot), and a `Widgets` popover picker for `Timer 2`, `Counter` (with badge count), and `Challenge` (with active dot).

### 2. Schedule (`CoachScheduleView.tsx`, `CoachScheduleGrid.tsx`)
- `DayNavigator`, `My groups` (default) vs `All gym` scope, Group filter chips, and Place (`CoachPlace`) filter chips.
- **Adaptive Grid:** renders an Aligned Rotation Matrix when one group is selected (filling 100% width) or when visible groups share identical block divisions (`groupsShareTimeDivisions`), and a Proportional Time-Axis Grid when groups have differing start/end times or divisions. Subgroups appear strictly side by side under their parent group header; shared blocks (`splitBySubgroup === false`) span across all subgroup columns.
- **Responsive Week View:** Tablet/PC toggles `Day matrix | Full week`; Smartphone opens a zoomable (`75%`–`150%`) Full Week modal.
- **Direct Editing:** tapping any block or `+` opens `CoachBlockModal` (`DAY` override vs `RECURRING` base), updating Plan automatically.

### 3. Plan (`CoachPlanView.tsx`)
- Group selector pills, Week navigator with `ReturnToTodayButton`, `Day by day | Weekly`, `My plans` (`CoachPlanTemplatesModal`), and `Copy past week` (`CoachCopyWeekModal`).
- **Single source of truth & auto-propagation:** recurring weekly plans (`coachRecurringPlans`) populate future weeks automatically unless overridden on a date (`coachDayPlans`).
- **Subgroup Split & Overrides:** inline 1-tap `Shared | Split by Subgroup` segmented toggle reveals side-by-side subgroup editors with apparatus/prep pickers, group-prioritized `PrepPlan` selection, notes, and per-block / per-subgroup coach overrides.

### 4. Prep (`PrepView.tsx`, `PrepPlanModal.tsx`)
- Reuses Kohei's `PrepPlan` / `PrepLog` / `PrepCategory` system with optional `groupIds?: string[]` tags and a Coach group filter chip bar.

### 5. Groups (`CoachGroupsView.tsx`)
- Sub-tabs: **Groups** (collapsible tiles + Gym Places tile + `CoachGroupModal`), **Athletes** (searchable roster opening the 4-tab `AthleteProfileModal`: Attendance, Injuries & Limitations, Skills to Learn without CoP catalog, General Notes), **Coaches** (`CoachPersonModal` + auto-calculated weekly gym hours & `CoachHoursModal` manual overrides), and **Categories** (built-in `Senior`/`Junior` + custom categories).
- **Injuries (`CoachInjuryModal.tsx`):** archiving an injury auto-sets `toDate` to today (`YYYY-MM-DD`) and moves it to history while keeping all fields editable.

### 6. Stats (`CoachStatsView.tsx`)
- Timeframe (`Week | Month | Custom`), Group filter chips, Athlete filter, and 4 collapsible `StatCard`s: **Attendance %** (with `LineChart` trend), **Injuries & limitations** (active/archived + avg recovery days), **Apparatus & Prep hours**, and **Coached hours**.

### Settings & Selective Backup
- Coach Settings replaces athlete schedule/dock sections with **Places & default schedule** and **Training Page** widget toggles, and hides Excel (`.xlsx`) export.
- When both Gymnast and Coach profiles exist, JSON export (`SettingsModal.tsx`) and import (`RestorePreviewModal.tsx`) let the user choose **Both accounts**, **Gymnast**, or **Coach**.

### 7. Music System (`CoachMusicView.tsx`, `CoachMusicStrip.tsx`, `CoachMusicContext.tsx`)
- **Unified Top Strip = Training Music Widget:** stays pinned at the top across all Coach pages when loaded/playing (`strip` mode), and expands inline on Training (`half` mode) with multi-facet search & quick-launch filters. Tapping opens the Full-View Player (`CoachMusicPlayerModal.tsx`) with visual silence/trim timeline, optional Delayed Start (`3s` / `5s` / `10s`, OFF by default), Swap song, and reorderable Up Next queue.
- **Music Tab (toggleable in `Settings > Training Page`):** collapsible Gymnasts (grouped by Group + Unassigned), Prep Plans, and Folders tiles with per-assignment archiving (`Archived (n)` strips remain playable), fork-on-edit `TrimSilenceModal.tsx`, zero-duplication `CopyMusicModal.tsx`, `NewFolderModal.tsx` (selective Group quick-import), and `MusicImportModal.tsx` (sticky group memory + batch folders).
- **Playback & Timer Mutual Exclusion:** Prep Plans & Folders auto-advance; Gymnast group queues cue the next gymnast paused in last-used order (`coachGymnastMusicOrder`). Timer/Tabata cues (`focusAudio.ts`) are boosted for gym-floor loudness and automatically muted while Coach Music is playing.
