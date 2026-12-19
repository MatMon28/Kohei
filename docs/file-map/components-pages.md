# File map: pages and onboarding

> **Scope:** `src/components/{onboarding,training,routines,plan,prep,focus,competition,stats,coach}/`.
>
> **Read when:** you change what a tab shows.
>
> **Related:** [file map index](README.md), [../features.md](../features.md), [../coach-mode.md](../coach-mode.md)

## Onboarding & Gymnast tabs

| File | Role |
| --- | --- |
| `onboarding/Onboarding.tsx` | One-screen first-launch setup: language, role picker (Gymnast / Coach), name, discipline/program/category, and optional sample diary or Coach demo club. |
| `onboarding/PwaInstallScreen.tsx` | First-visit browser PWA install instructions (iOS, Android, Desktop) shown once before `Onboarding` when not in standalone mode or the APK. |
| `training/TrainingView.tsx` | Training tab shell: layout switcher (`GRID` / `LIST` / `EXPANDED`), plan-driven tile ordering, Rest day & `Show all` filtering, and the Training dock. |
| `training/ApparatusDayTile.tsx` | `ApparatusDayTile` and `PlannedApparatusSessionEntry` (grouped attempts, From-yesterday suggestions, and planned targets per apparatus). |
| `training/PrepCategoryDayTile.tsx` | `PrepCategoryDayTile` with unified live plan list, inline `Pencil` edit, timer launch (`TABATA`/`FLEX_TABATA`/`COUNTDOWN`), `PrepSetRunner`, and `PrepFullscreenSheet`. |
| `training/TrainingPlanSummaryCard.tsx` | `TrainingPlanSummaryCard` (collapsible daily/weekly plan recap, hidden on Rest days) and `DailyLogTile`. |
| `training/DayNavigator.tsx` | `< Date >` switcher built on shared `PeriodNavigator` (horizontal swipe-to-step gesture, responsive `ReturnToTodayButton`) and `MonthCalendarModal`. |
| `training/DailyLogEditor.tsx` | Daily log editor (wellness ratings, soreness areas, session duration using weekday defaults, per-apparatus durations, notes, delete). |
| `routines/RoutinesView.tsx` | Unified Apparatus tab (`Apparatus` / `Attrezzi`): `Apparatus | History` sub-switcher (`RoutinesHistorySubview`), `ApparatusWorkTile` per apparatus including VT (plus hidden `SB`/`MT` reveal chips) with `SwipeTabs` `Routines | Skills`, `RoutineRow` & `SkillRow` (each with `Archived` disclosures), `Browse CoP`, and dock (`ListOrdered` + `SkillStarIcon`). |
| `routines/RoutineRow.tsx` | Expandable saved routine/vault row with automatic CoP / FGI 2026 D-Score breakdown, elements list, notes, history, Quick Stats trigger, and edit/duplicate/archive/delete actions. |
| `plan/PlanView.tsx` | Plan tab: shared `PeriodNavigator` week switcher (with responsive `ReturnToTodayButton`) and `MonthCalendarModal` (`mode="week"`), `Day by day | Weekly` subviews, `SB`/`MT` visibility gating, stacked Mon–Sun day tiles with apparatus icons, per-day `saveDayAsPlan` (`BookmarkPlus`), silent Rest Day toggle, Weekly tile picker (`PlanBlockBuilder`), per-apparatus weekly targets, and individual Prep plan weekly targets. |
| `plan/PlanDayEditor.tsx` | Shared multi-session & reorderable block editor (`APPARATUS`, `PREP`) with apparatus icon chips, canonical Prep chips, and block/session deletion Undo (delegating block bodies to `PlanApparatusBlockBody` and `PlanPrepBlockBody`). |
| `plan/PlanBlockBuilder.tsx` | Shared collapsible Top Builder for Gymnast and Coach Plan with uniform Settings-style Apparatus and Prep category tiles, count badges, icon-only selected-block recap pill strip with remove buttons, `+ New session`, optional `Copy from past day`, and `Next →` compression action. |
| `plan/PlanApparatusBlockBody.tsx` | Apparatus planned block editor (duration keypad, optional copy-from-past action, routine/vault targets, skill targets with `ChipChoice` environments), extracted from `PlanDayEditor.tsx`. |
| `plan/PlanPrepBlockBody.tsx` | Mode-specific planned Prep block editor (`SIMPLE`, `TIMED`, `SETS_REPS`, `TABATA`, `CIRCUIT`, `DURATION_FOCUS`) delegating exercise parameters to `prep/PrepExerciseModeFields.tsx`, with keypad inputs and template picker, extracted from `PlanDayEditor.tsx`. |
| `prep/PrepView.tsx` | Shared Prep tab (Gymnast & Coach): `Plans | History` switcher, canonical colour-ordered category tiles (filtered by `hiddenPrepCategories`), always-visible `All` + multi-select Coach group chip strip, filterable chronological History (`PrepLog`s, `FocusCounterLog`s, and `FocusChallengeLog`s with `RotateCcw` reset), and 6-button category-icon `ActionDock`. |
| `prep/PrepCategoryForm.tsx` | Shared create/edit form for custom Prep categories (`card` and `compact` variants) reused across `PrepCategoryModal`, `SettingsPrepSection`, and `PrepCompactPickers`. |
| `prep/PrepCompactPickers.tsx` | Compact last-3-used + `...` `PrepCategoryPicker` (with inline `+ New category`) and `PrepModePicker`. |
| `prep/PrepLogCard.tsx` | Expandable `PrepLog` card with items/sets, per-set outcomes (`✓`/`✗`/`Skipped`), weight overrides, notes, completion %, duration, full-screen view, edit, and instant delete + 2s Undo. |
| `prep/PrepLogQuickView.tsx` | Gymnast quick-log picker and live set/checklist logger extracted from `PrepLogModal.tsx`. |
| `prep/PrepFullscreenSheet.tsx` | Full-screen (`100dvh`) portal overlay for Prep plans, Prep logs, and interactive planned Prep blocks (delegating `SETS_REPS` execution to `PrepSetRunner`). |
| `prep/PrepSetRunner.tsx` | Reusable Gymnast Mode apparatus-style flat `ExpandRow` exercise runner (`MarkStrip`-style set badges, inline `✓`/`✗` verdicts with auto-expand on `✗`, `AttemptLine`-style set list delegating achieved stepper/Skipped/keypad weight override/note to `prep/PrepSetDetailEditor.tsx`, Focus auto-rest, and Training-Mode-only exercise-line Flexible Tabata trigger). |
| `prep/PrepPlanTimingFields.tsx` | Tabata and Circuit timing configuration cards with multi-step keypad triggers for `PrepPlanModal`. |
| `prep/PrepExerciseModeFields.tsx` | Shared `SIMPLE` / `TIMED` / `CIRCUIT` / `SETS_REPS` exercise parameter editor for `PrepPlanModal` and `PlanPrepBlockBody`. |
| `prep/PrepSetDetailEditor.tsx` | Shared set outcome/achieved stepper, skip/more-options controls, weight override, and note editor for `PrepLogModal` and `PrepSetRunner`. |
| `prep/prepPlanModalHelpers.ts` | Pure record-building helpers (`buildPrepPlanRecord`, `buildTodayPrepLog`) for `PrepPlanModal`. |
| `focus/FocusWorkspace.tsx` | Option A Focus Mode portal layout engine (`Strip`, `Half`, `Full`, draggable `WidgetResizeHandle`, and non-blocking `LogAttemptModal` + `PrepLogModal` coexistence). |
| `focus/FocusTimerWidget.tsx` | Focus Timer widget: Stopwatch (tap-anywhere), Countdown (presets + Auto-rest), and Tabata (4-step keypad, Focus-only saved setups, phase tones). |
| `focus/FocusTimerPanes.tsx` | Stopwatch, Countdown, and Tabata panes extracted for `FocusTimerWidget`. |
| `focus/FocusTimerPresetStrips.tsx` | Single-line overflow preset strips (`...` expand to horizontal scroll, auto-compress on Start/Reset) for `FocusTimerWidget`. |
| `focus/FocusTimerSubparts.tsx` | Extracted `TabataSetupModal` and `FocusTimerModals` for `FocusTimerWidget`. |
| `focus/FocusCounterWidget.tsx` | Focus Counter widget: `SwipeTabs` (`TAP | SUM`), `FocusWidgetStrip`, `EmptyHint`, big `+1` tap zone / `-1` / `Reset`, numeric keypad Sum entries with 2s Undo, and `Save & New` to Prep > History. |
| `focus/FocusChallengeWidget.tsx` | Focus Challenge widget: 2-step setup + Live Scoreboard (fixed order, crown, keypad or zero-drift Timed mode with prev/next & pencil edit) + Results view. |
| `focus/FocusChallengeSubparts.tsx` | Challenge setup and results/scoreboard subparts extracted for `FocusChallengeWidget`. |
| `focus/FocusWidgetHeader.tsx` | Shared Focus widget layout bar (`FocusWidgetHeader` for `Strip`/`Half`/`Full`/`Close` and `FocusWidgetStrip` compact strip shell). |
| `competition/CompetitionView.tsx` | `CompetitionView` (expandable meet cards with cross-meet PB/best-AA calculation, L1 drop support, conditional edit/delete footer) and the circular `Trophy` dock button. |
| `competition/EventScoreGrid.tsx` | 3-state pastel apparatus score grid (compressed grid tiles, whole-meet full-width rows, in-place expanded event scorecard with 2-vault/skill-override/note details) and `computeDisciplinePersonalBests` helper. |
| `stats/StatsView.tsx` | Pill timeframe & `DateRangePills`, multi-select `.kh-ap-circle` apparatus filters, inline filter drawer (no dock), and the five Option-1 `StatCard`s (Routines %, Skills %, Physical prep, Wellness, Training time). |
| `stats/StatCard.tsx` | Shared Option-1 Training-Tile `StatCard` primitive with `defaultOpen`, `headerMeta`, optional `summary`, and `.kh-inner` body used by Gymnast and Coach Stats views. |
| `stats/charts.tsx` | `BarRow`, `InteractiveLineChart` (`indexFromClientX`, multi-series, dashed comparison, tap/drag-to-inspect readout), and `formatBucketLabels`. |
| `stats/statsChartBlocks.tsx` | `VerticalTimeBarChart` (rounded vertical bars with apparatus icons), `ExpandableBreakdownRow`, and `EvolutionChartBlock` (series filters and period comparison controls). |
| `stats/SorenessHeatmap.tsx` | Sticky-column body-part × time-bucket soreness severity matrix (`.kh-sore-cell[data-level]`), top-4 toggle, and tap-to-inspect readout card. |

## Coach Mode

| File | Role |
| --- | --- |
| `coach/AGENTS.md` | Scoped Coach Mode invariants (Quick-Start checklist, Spotlight Tour, `coachTourPreview.ts` parity, Music/timer auto-mute coupling, canonical UI & Header tour trigger, `kohei_ui_state.coachFilters` persistence). |
| `coach/coachTabs.ts` | Lazy-loaded barrel exporting Coach Mode tab views, `CoachMusicStrip`, `CoachWidgetsPane`, `CoachInfoButton`, and `triggerCoachTour` so Coach code stays split from the Gymnast bundle. |
| `coach/CoachTrainingView.tsx` | Coach Training tab: Schedule-matched Live Current Rotation Banner (via `useNowMinutes`), Group switcher (all groups, dimming inactive), Today's Rotations (`CoachTrainingRotations`; `+` add, DnD reorder, tap tile for full plan, pencil to edit), Attendance/Notes/Quick-Start tiles (`CoachTrainingTiles`) + Undo, and ActionDock (`Attendance`, `Notes`, `Music`, `Timer 1`, `Widgets` popover). |
| `coach/CoachTrainingRotations.tsx` | Extracted Live Rotations banner and reorderable `TrainingSessionBlocksList` for `CoachTrainingView`. |
| `coach/CoachTrainingTiles.tsx` | Extracted Training tab cards (`CoachQuickStartCard`, `CoachAttendanceTile` 3-state attendance & icon-only limitation button, and `CoachNotesTile` `NotebookPen` note list) for `CoachTrainingView`. |
| `coach/CoachBlockTile.tsx` | Shared `CoachBlockTile`, `SubgroupHeaderStrip`, and `resolveCoachActivity` rendering proportional timeline, compact week, or card blocks (parallel subgroup lanes, place badges, drag handles, trailing actions) across Schedule, Week, and Training rotation views. |
| `coach/CoachScheduleView.tsx`, `CoachScheduleGrid.tsx`, `CoachScheduleWeekView.tsx` | Coach Schedule tab: inline `Day | Week` switcher (`DayNavigator` / `PeriodNavigator` + `MonthCalendarModal` `mode="week"` with `ReturnToTodayButton`), collapsible Filter Drawer (`Segmented` Scope + multi-select Place/Coach `ChipMulti` + icon-only Reset), multi-select group chip bar with left/right overflow fades, persistent `Timeline | Cards` toggle, flush sticky Timeline Matrix (`CoachBlockTile`) with top-right block durations, auto-scroll before current time & Live "Now" highlight (`useNowMinutes`), press-and-hold + grip-handle DnD (`useCoachScheduleDrag`) with live sibling shifting & keyboard `ArrowUp`/`ArrowDown` reorder, `+` `ActionDock`, 2s Undo block delete, and Day-coherent 7-column Week Grid / Week Cards. |
| `coach/CoachPlanView.tsx` | Coach Plan tab: `PeriodNavigator` week switcher + `MonthCalendarModal`, `My plans` / `Save week` (`CoachSaveWeekModal`) / `Copy past week` actions with group chips below, Mon–Sun accordion day cards with `Moon` Rest Day toggle, recurring base vs custom day overrides (`Set as recurring` / `Reset to recurring` with 2s Undo), delegating day editing to `CoachPlanDayEditor`. |
| `coach/CoachPlanDayEditor.tsx` | Athlete-aligned day-by-day Coach Plan editor with shared collapsible `PlanBlockBuilder`, `TimeKeypadModal` / `DurationKeypadModal`, expandable block tiles (`CoachSessionBlocks`), inline parallel subgroup lanes, group-prioritized Prep pickers, always-visible notes, and `Advanced options` coach/place overrides. |
| `coach/CoachPlanBlockList.tsx` | Extracted reorderable session block list (`CoachSessionBlocks`) with inline activity changer, `SearchSelectField` Prep plans, duration keypad, Split A trigger, always-visible `CoachNoteLinesEditor`, and `Advanced options` coach/place overrides for `CoachPlanDayEditor`. |
| `coach/CoachPlanSplitEditor.tsx` | Split A parallel subgroup lane editor (`CoachPlanSplitEditor`) with side-by-side colored `.kh-tile` lane strips, `+ Add split` lanes with custom `laneName`, first-subgroup drag handle, per-subgroup chevron and `Next →`, top-right per-subgroup delete + bottom delete-rotation button (2s Undo), always-visible notes, and `Advanced options` coach/place overrides. |
| `coach/CoachNoteLinesEditor.tsx` | Shared multi-line exercise/note row editor (`CoachNoteLinesEditor`) with per-line inputs, remove buttons, and Enter/Add quick-entry backed by `parseNoteLines` / `joinNoteLines`. |
| `coach/CoachGroupsView.tsx` | Coach Groups tab: `SwipeTabs` `Groups | Athletes | Coaches` 3-subtab view (with athlete search/group filters and inline category management inside `CoachGroupModal` / `AthleteProfileModal`), `CoachPlacesManager`, and context-aware ActionDock. |
| `coach/CoachPlacesManager.tsx` | Shared Coach gym-places list and create/edit/delete form (with 2s Place Undo bundle) reused in `CoachGroupsView` and `SettingsModal`. |
| `coach/CoachMusicStrip.tsx` | Unified top Coach Music widget (`strip` | `half` | `full`, in normal document flow above `<main>`; `half` is Training-tab only and auto-collapses to `strip` elsewhere), with `MusicGroupChips` / `MusicQueueList` (`CoachMusicParts`), timeline scrubbing (`timelineSecFromClientX`), Delayed Start, and close-stops-playback. |
| `coach/CoachMusicView.tsx` | Coach Music tab: drag-and-drop / file picker import, `SwipeTabs` section tabs with Search & Filter below (single-select `MusicGroupChips`, color-changing `Show archived` toggle, icon-only reset), collapsible Gymnast (`GymnastMusicSection`), Prep Plan (`PrepPlanMusicSection`), and Folder (`ReorderableAssignmentList`) tiles with per-assignment archiving, reorder, 2s Undo deletion, and 3-button `ActionDock` (`Import audio`, `New folder`, `Music bundle`). |
| `coach/CoachMusicParts.tsx` | Extracted Coach Music UI subparts (`MusicGroupChips`, `AssignmentRow`, `ReorderableAssignmentList`, `GymnastMusicSection`, `PrepPlanMusicSection`, and `MusicQueueList`) shared by `CoachMusicView` and `CoachMusicStrip`. |
| `coach/CoachStatsView.tsx` | Coach Stats tab: timeframe & `DateRangePills` selector, collapsible filter drawer (single-select group chips + `SearchSelectField` athlete filter + Reset), and Attendance % (`InteractiveLineChart`), Injuries & Limitations, Apparatus & Prep Hours, and Coached Hours `StatCard`s. |
| `coach/CoachSpotlightTour.tsx` | Exports the single Header `(i)` info button (`CoachInfoButton`, rendered top-left in `Header.tsx`), `triggerCoachTour`, `useCoachPageTour`, and portal Live Spotlight Tour overlay highlighting `[data-tour-id]` targets on Coach pages. |
| `coach/CoachWidgetSync.tsx` | Renderless Android sync component publishing Coach Schedule/Plan, theme palette, music state, and single timer snapshots to native home-screen widgets and reconciling widget-originated timer updates on resume/visibility change. |
| `coach/widgets/CoachWidgetsPane.tsx`, `CoachTimerCard.tsx`, `CoachCounterCard.tsx`, `CoachChallengeCard.tsx` | Floating, pinned, resizable `document.body` portal workspace (`CoachWidgetsPane`, `STRIP` | `HALF` | `FULL` + `WidgetResizeHandle`, mounted on Coach `Training` via `App.tsx`) hosting persistent Timer 1, Timer 2, Counter, and Challenge (with 1-tap Load from Active Group) cards. |
