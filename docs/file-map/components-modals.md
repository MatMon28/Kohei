# File map: dialogs

> **Scope:** `src/components/modals/`, `src/components/modals/settings/`, and `src/components/coach/modals/`.
>
> **Read when:** you change a form, Settings section, or logging sheet.
>
> **Related:** [file map index](README.md), [../navigation-gestures.md](../navigation-gestures.md#dialogs-undo), [../features.md](../features.md), [../coach-mode.md](../coach-mode.md)

## Core & Gymnast modals (`src/components/modals/`)

| File | Opened with | Role |
| --- | --- | --- |
| `ModalHost.tsx` | — | Renders the dialog stack from `AppUiContext`. |
| `LogAttemptModal.tsx` | `{ type: 'log', apparatus, date, dockId? }` | Speed-first logging sheet (`tall` height when not coexisting with Focus): target, instant ✓ / ✗, live strip, details of the selected attempt. |
| `AttemptEditModal.tsx` | `{ type: 'attempt', kind, attemptId }` | Edit one attempt: result, date, time, details, delete. |
| `SkillFormModal.tsx` | `{ type: 'skill', skillId?, apparatus?, name?, stacked?, dockId?, addToLearning?, onSaved? }` | New / edit skill: single-name custom skill form, or locked technical metadata for non-`CUSTOM` catalog skills (CoP & FGI 2026) with editable custom display name, status, environments, and notes. |
| `SkillDetailModal.tsx` | `{ type: 'skillDetail', skillId, stacked?, selectorMode?, selectedCount?, onAddFromSelector?, onRemoveFromSelector? }` | Full skill inspection dialog with large skill illustration, shorthand symbol, bilingual names, CoP/FGI/custom metadata, learning info, and optional selector add/remove bar. |
| `ElementSelectorModal.tsx` | (shared component) | Visual Element Selector with skill illustrations, shorthand symbols, Option A 2-level filters (`ElementSelectorFilters` with CoP-only regional program gate), always-visible Personal toggle, inline CoP group/difficulty chips, FGI Silver/Gold/GAM 2026 row-grouped cards & source switchers, scroll-up sticky filter bar, search scroll-to-top/restore, multi/single-select (`SelectorActionBar`), and `ElementSelectorParts` (`CopSkillCard`, `ElementSelectorFooter` with live D-Score and `data-variant="tone"` Done button). |
| `ElementSelectorParts.tsx` | (shared helper) | `ElementCatalog`, `resolveElementSelectorDefaults`, `ElementSelectorFilters`, `ElementSelectorCopFacets`, `ElementSelectorStickyBar`, `CopSkillCard`, and `ElementSelectorFooter` used by `ElementSelectorModal`. |
| `SilverSelectorParts.tsx` | (shared helper) | FGI Silver 2026 selector UI helpers (`SilverColBadge`, `SilverOptionPickerModal`, `SilverRowGroupedList`, `SilverSkillCard` with grouped `"o"` alternatives and `silverRoleLabel`). |
| `AddSkillPickerModal.tsx` | `{ type: 'addSkill', apparatus?, dockId? }` | Delegates to `ElementSelectorModal` (`mode="skills"`) to add/remove CoP, FGI 2026, or custom skills in the athlete's working list. |
| `CopBrowserModal.tsx` | `{ type: 'copBrowser', apparatus }` | Thin wrapper delegating to `AddSkillPickerModal` (which opens `ElementSelectorModal` for one apparatus's CoP 2025-2028 / FGI 2026 catalog). |
| `RoutineBuilderModal.tsx` | `{ type: 'routine' | 'vault', routineId?, apparatus?, name?, stacked?, dockId?, onSaved? }` | Unified Routine & Vault Builder: CoP 2025-2028, FGI Silver/Eccellenza 2026, FGI Gold Base/Avanzato 2026, and MAG GAM 2026 tracks, collapsible copy-from-existing list, ordered elements (`RoutineSlotList`), VT group/D-value or Silver/Gold/GAM 2-vault pair, `ManualDScoreField` (`FgiRoutineShared`), manual CV, notes, and `data-variant="tone"` Save footer. |
| `RoutineSlotList.tsx` | (shared helper in `RoutineBuilderModal`) | Ordered routine element list with FLIP pointer-event DnD reordering, `Col. J` fault toggle, CV link/unlink toggles, and keypad CV override. |
| `SilverRoutineParts.tsx` | (shared helper) | FGI Silver 2026 & Eccellenza routine scoring UI (`SilverCompositionChips`, clickable `SilverDeductionTags` with inline PT-FGI rule explanations, `SilverDScoreBar`, and `SilverVaultEditor` with mat height/run-up banner and 2-vault pair selector). |
| `GoldRoutineParts.tsx`, `GoldSelectorParts.tsx`, `GoldHybridCopModal.tsx` | (shared helpers & stacked modal) | FGI Gold Base (`L3`–`L5`) & Gold Avanzato (`L1`–`L5`) routine scoring & selector UI: per-row status pills, `Col. J` fault toggle, `SB` `[B]` link toggles, `L5` EC/CV steppers, matrix element selector, and Gold Avanzato Hybrid CoP element picker modal. |
| `GamRoutineParts.tsx`, `GamSelectorParts.tsx` | (shared helpers) | FGI GAM Gold (`A1`–`A6`) & Silver (`LA`–`LC`, Eccellenza) routine scoring & selector UI: `RoutineDScoreBar`, `GamDScoreBar`, `GamPairOrVaultSection`, `GamBonusToggleList` (`GB1`–`GB6` single toggles), `GamA1CompulsoryCard`, `GamVaultEditor`, `GamMtPairEditor`, `GamSourceControls`, and `GamSkillCard`. |
| `FgiRoutineShared.tsx` | (shared helpers) | Shared FGI routine UI helpers (`DScoreWarningsList`, `DeductionRuleTags`, and `ManualDScoreField` backed by `KeypadNumField`). |
| `PrepPlanModal.tsx` | `{ type: 'prepPlan', planId?, categoryId?, duplicateFromId?, dockId?, trainingContext? }` | Progressive Prep plan builder (`SIMPLE`, `TIMED`, `SETS_REPS` via `PrepExerciseModeFields` with uniform-set setup, individual set overrides, `restAfterExerciseSeconds`, and `KeypadNumField`, `TABATA`, `CIRCUIT`, `DURATION_FOCUS` via `PrepPlanTimingFields`) with pointer DnD, `prepPlanModalHelpers`, and `data-variant="tone"` Save footer. |
| `PrepLogModal.tsx` | `{ type: 'prepLog', logId?, categoryId?, planId?, date?, blockContext?, dockId? }` | Gymnast immediate-save `LogAttemptModal`-style quick-log sheet (`PrepLogQuickView` + `PrepSetDetailEditor`: last plan per category, `.kh-soft` header + `Change` picker, `.kh-verdict-lg` `✓`/`✗`, horizontal `.kh-mark[data-size="lg"]` strip, single selected-set details card, and Training-Mode Flexible Tabata launch) + full form (`DatePickerField`, `SearchSelectField`, `KeypadNumField`) with instant delete + 2s Undo. |
| `NumericKeypadModal.tsx` | (local via `KeypadNumField`) | Reusable tactile on-screen numeric keypad modal (`NumericKeypadModal` + `MultiStepKeypadModal` stepped tab-bar `Next` → `Done` with `renderFooter` slot, using `common/NumericKeypad`) avoiding the mobile OS soft keyboard. |
| `PrepCategoryModal.tsx` | `{ type: 'prepCategories', dockId? }` | Manage built-in and custom Prep categories (name, icon, tone, delete + 2s Undo). |
| `QuickStatsModal.tsx` | `{ type: 'quickStats', kind, targetId }` | Item-isolated Quick Stats modal for Apparatus routines/vaults/skills and Prep plans (KPIs, period deltas, `DateRangePills`, switchable line chart, environment/exercise breakdowns, `data-variant="solid"` Done footer). |
| `MeetModal.tsx` | `{ type: 'meet', meetId?, dockId? }` | Meet form with `DatePickerField`, `MultiStepKeypadModal` score strip, `EventEditor` per competed event, auto-computed routine D-score with overrides/falls, one- / two-vault scoring, per-meet skill credit, and `data-variant="tone"` Save footer. |
| `PlanTemplatesModal.tsx` | `{ type: 'planTemplates', initialTemplateId? }` | Manage and edit reusable plan templates (`N_DAYS` 1–14 or `WEEKDAYS` Mon–Sun) with `KeypadNumField`, post-confirm delete + 2s Undo, and `data-variant="tone"` Save / `data-variant="solid"` Done footers. |
| `SaveWeekAsPlanModal.tsx` | `{ type: 'saveWeekAsPlan', weekStart }` / `{ type: 'saveDayAsPlan', date }` | Save a week's or single day's plan as a reusable template with optional generic slot conversion. |
| `ApplyPlanModal.tsx` | `{ type: 'applyPlanTemplate', templateId, defaultStartDate? }` | Apply a reusable plan template (`Replace` / `Merge`) with `DatePickerField`, `SearchSelectField` generic slot binding, and `data-variant="tone"` Apply footer. |
| `CopyFromPastModal.tsx` | `{ type: 'copyFromPast', targetType, ... }` | Strictly pull-only copy from earlier weeks, days, or apparatus blocks. |
| `ProfileModal.tsx` | `{ type: 'profile' }` | Gymnast or Coach profile details (name, discipline, regional program `CoP only` / `FGI`, category, FGI track/level via `SilverProfileFields`/`GamProfileFields`) in a `tall` modal with `hideHeaderOnScroll`, plus creating and switching to the second profile type with dynamic switch/add labels. |
| `SettingsModal.tsx` | `{ type: 'settings' }` | Top-level collapsed settings (`tall` + `hideHeaderOnScroll`): `Language`, `Appearance` (4 colour modes + 9 styles + Mono hue + Animations + Haptics), `Training Page` (Gymnast dock/tiles or Coach 4 widget toggles), `Training Mode` (Gymnast-only Focus widgets, `Hide dock in Full view`, Android Pinning/DND), `Plan Page`, `Prep Page`, `Pages`, `Training Schedule` / `Places & default schedule`, and `Data & backup` (2-col storage, selective delete, selective JSON backup/restore, `.xlsx` or Coach `.zip` bundle). |
| `SaveOrShareModal.tsx` | (local in Settings / Banner) | Chooses between native/Web Share (`Share…`) and `Save to device` once an export file is built. |
| `RestorePreviewModal.tsx` | (local in Settings) | Shows backup metadata/counts (Gymnast and/or Coach), selective account scope (`Both / Gymnast / Coach`), `Replace` vs `Merge`, and `device` vs `backup` conflict priority picker. |
| `DeleteDataModal.tsx` | (local in Settings) | Selective deletion across 15 macro categories with optional `DateRangePills` date range + full `Delete all data` wipe. |
| `ExcelExportModal.tsx` | (local in Settings, lazy) | Timeframe (`7d`, `30d`, `DateRangePills` custom range), selectable sheet checklist with live row counts for `.xlsx` export, and `data-variant="tone"` export footer. |
| `BackupReminderBanner.tsx` | (Training tab) | Compact, dismissible 7-day backup reminder banner with 1-tap `Back up now` and `SaveOrShareModal`. |

## Settings sections (`src/components/modals/settings/`)

| File | Role |
| --- | --- |
| `settings/SettingsParts.tsx` | Collapsible `SettingsSection`, `SubSection`, `ToggleRow`, `ActionRow`, `DockReorderEditor` (`DockEditorItem`), and `VisibilityTileButton`. |
| `settings/SettingsAppearanceSection.tsx` | `Settings > Language` & `Appearance` (4 colour modes `Light`/`Lite Dark`/`Dark`/`System`, 9 styles grid, Mono hue picker, `Animations`, and `Haptic feedback`). |
| `settings/SettingsTrainingSection.tsx` | `Settings > Training Page` (quick-add dock DnD, visible tiles grid, Coach widget toggles) & Gymnast-only `Training Mode` (Focus widgets, `Hide dock in Full view`, Android Pinning/DND). |
| `settings/SettingsPagesSection.tsx` | `Settings > Pages` (show/hide/reorder tabs for Gymnast & Coach) and `SettingsPlanSection` (`Settings > Plan Page` block tap behavior). |
| `settings/SettingsPrepSection.tsx` | `Settings > Prep Page` section: 6-button Prep dock reorder/add/reset, category visibility grid, and inline category create/edit/delete (with 2s Undo). |
| `settings/SettingsScheduleSection.tsx` | `Settings > Training Schedule` (Gymnast week start, weekday `Rest`/`Training` rows with keypad durations, expandable session & per-apparatus durations) & `Places & default schedule` (Coach week start, default block duration & gym places). |
| `settings/SettingsDataSection.tsx` | `Settings > Data & backup` (2-col storage stats, sample data, selective delete, JSON backup/restore, `.xlsx` export in Gymnast Mode, Coach `.zip` music bundle in Coach Mode). |

## Coach modals (`src/components/coach/modals/`)

| File | Opened with | Role |
| --- | --- | --- |
| `../coach/modals/CoachBlockModal.tsx` | `{ type: 'coachBlock', ... }` | Single-source-of-truth Schedule/Plan block editor (`CoachBlockModalParts`) with Start/End times (`TimePickerField`/`DurationKeypadModal`), unified `Apparatus | Prep` selector, batch-queue add, `DAY` vs `RECURRING`, `Split by Subgroup` toggle (permanent subgroups or ad-hoc parallel lanes), `CoachNoteLinesEditor`, coach/place overrides, and 2s Undo deletion. |
| `../coach/modals/CoachBlockModalParts.tsx` | (shared in `CoachBlockModal`) | Extracted `CoachBlockModal` subparts (`ActivitySectionPicker` with `SearchSelectField` Prep plans, `QueuedBlocksPreview`, `ParallelLanesEditor`, `CoachBlockTimingCard`, `CoachBlockAdvancedSection` via `AdvancedDisclosure`, `computeChainedStartTime`, and `buildInitialBySubgroup`). |
| `../coach/modals/CoachModalParts.tsx` | (shared in Coach modals) | Shared Coach modal UI primitives (`AdvancedDisclosure` collapsible section). |
| `../coach/modals/CoachBlockDetailModal.tsx` | (local in Schedule / Training) | Full-plan block detail modal (single-lane view when tapping a subgroup tile) showing full linked Prep plan details with `PrepFullscreenSheet` launch, Edit, and Delete + Undo. |
| `../coach/modals/CoachShiftSessionModal.tsx` | (local in Schedule) | Shift Group Time modal with vertically paired `±x` quick shift buttons (`±1h` / `±30m` / `±15m`), `TimePickerField`, and `DAY` vs `RECURRING` scope syncing shifted block times to Schedule/Plan. |
| `../coach/modals/CoachGroupModal.tsx` | `{ type: 'coachGroup', groupId?, dockId? }` | Create/edit `CoachGroup`: top-level discipline, days/`TimePickerField` hours, tone `ColorSwatchPicker`, and athlete membership + quick inline athlete creation; `AdvancedDisclosure` for `CoachCategoryPicker`, default Place, Coaches, and Subgroups + 2s Undo deletion. |
| `../coach/modals/AthleteProfileModal.tsx` | `{ type: 'coachAthlete', athleteId?, initialTab?, defaultGroupId?, dockId? }` | 4-tab `SwipeTabs` Athlete modal (`Attendance`, `Injuries & Limitations`, `Skills to Learn`, `General Notes`) with inline category selection/management via `CoachCategoryPicker` + 2s Undo deletion. |
| `../coach/modals/CoachCategoryPicker.tsx` | (shared in Group & Athlete modals) | Inline `CoachCategory` selector with create and delete controls (custom categories, with 2s Category Undo bundle) inside `CoachGroupModal` and `AthleteProfileModal`. |
| `../coach/modals/CoachInjuryModal.tsx` | `{ type: 'coachInjury', athleteId, injuryId?, dockId? }` | Create/edit/archive/unarchive `CoachInjury` (`DatePickerField` start, `AdvancedDisclosure` end date & notes; `Archive` auto-sets `toDate = today`) + 2s Undo deletion. |
| `../coach/modals/CoachPersonModal.tsx` | `{ type: 'coachPerson', personId?, dockId? }` | Create/edit `CoachPerson`: top-level name, tone (`ColorSwatchPicker`), and `isMe` (`SwitchRow`); `AdvancedDisclosure` for initials and role + 2s Undo deletion. |
| `../coach/modals/CoachHoursModal.tsx` | `{ type: 'coachHours', personId }` | View auto-calculated weekly coach gym hours and set/reset per-weekday manual overrides. |
| `../coach/modals/CoachPlanTemplatesModal.tsx` | `{ type: 'coachPlanTemplates', groupId, weekStart }` | Apply (`OVERRIDE` / `RECURRING`) and delete (with 2s Undo) Coach weekly plan templates (`My plans`), with discipline-compatibility filtering and `Show all` toggle. |
| `../coach/modals/CoachSaveWeekModal.tsx` | (local in `CoachPlanView`) | Smart Save Week modal offering replace-existing-template or create-new-template flow from a group's current week plan. |
| `../coach/modals/CoachCopyWeekModal.tsx` | `{ type: 'coachCopyWeek', groupId, toWeekStart }` | Pull-only copy of a past week's schedule/plan for a Coach group. |
| `../coach/modals/CoachSchedulePdfModal.tsx` | (local in `CoachScheduleView`, lazy) | Classic Light A4 Landscape Day/Week schedule PDF export modal (`Segmented`, `DatePickerField`, group chips, `Hide date`, `Separate timetable per group` / `Show rest days` / optional Location & Coach `SwitchRow`s, live rotation/plan summary, and `SaveOrShareModal`). |
| `../coach/modals/CoachShareChooserModal.tsx` | (chooser from `CoachScheduleView`) | Chooses between sharing an importable Coach plan link (`data-variant="solid"`) or exporting a printable Schedule PDF (`border border-line`). |
| `../coach/modals/CoachSharePlanModal.tsx` | `{ type: 'coachSharePlan', groupId?, weekStart?, date?, scope?, dockId? }` | Share a group's single day, selected multi-days, or full week as a compressed link (with automatic `.kohei-plan.json` file fallback via `SaveOrShareModal` when oversized), group/scope/week/day pickers, and apparatus/prep icon summary. |
| `../coach/modals/CoachImportPlanModal.tsx` | `{ type: 'coachImportPlan', initialRaw?, defaultWeekStart?, onImported? }` | 1-tap Coach Import Plan modal with manual link/code/file intake, Received Plan preview (week stepper, single-day expanded / multi-day collapsible rows, in-place `Reorder` toggle), Target Group chips defaulting to temporary unless exact saved match exists, and collapsed `Advanced` disclosure (`Apply as`, `Save to My plans`, `Save to Prep library`, `Places & coaches` mapping). |
| `../coach/modals/CoachImportReorderList.tsx` | (shared in `CoachImportPlanModal`) | In-place pointer drag-and-drop weekday reorder list for shared Coach plans (`HOLD_DRAG_MS`, immediate handle drag, swap/clear, unassigned days tray with tap-to-assign, inline quick-pick chips, and shared day summary/icon tag helpers). |

## Coach Music modals (`src/components/modals/`)

| File | Opened with | Role |
| --- | --- | --- |
| `MusicImportModal.tsx` | `{ type: 'musicImport', initialItems, source?, pendingShare? }` | Mobile-friendly single/multi-track audio import with editable titles, batch folder creation, full-width `Segmented` target mode, optional `ChipChoice` Group filter, `SearchSelectField` Gymnast / Prep Plan pickers with sticky group memory, and inline `+ New gymnast` creation & assignment. |
| `NewFolderModal.tsx` | `{ type: 'musicNewFolder', folderId? }` | Create/edit `CoachMusicFolder` with `ChipChoice` Quick import from a Group (select all or cherry-pick gymnasts & songs). |
| `AddSongToFolderModal.tsx` | `{ type: 'musicAddSong', targetType, targetId }` | Rich song picker with search bar, `ChipChoice` Group filter, and `SearchSelectField` Prep Plan & Folder filters. |
| `TrimSilenceModal.tsx` | `{ type: 'musicTrim', assignmentId }` | Fork-on-edit timeline-first workbench with inline editable title, sampled waveform timeline (`musicWaveform.ts`), Play/Pause/Start/+Mark transport, single-mode `Intro \| Trim \| Marks` inspector (`Segmented`), session `Reset`, and `useUnsavedGuard`. |
| `TrimSilenceParts.tsx` | (shared in `TrimSilenceModal`) | Presentational `TrimHeroTimeline`, `TrimIntroInspector`, `TrimCutInspector`, and `TrimMarksInspector` subcomponents for `TrimSilenceModal`. |
| `CopyMusicModal.tsx` | `{ type: 'musicCopy', sourceAssignmentId }` | Zero-duplication link/copy of a track assignment to another Gymnast, Prep Plan, or Folder using `ChipChoice` and `SearchSelectField` target pickers. |
| `MusicBundleModal.tsx` | `{ type: 'musicBundle' }` | Dedicated `.zip` Music Bundle export (`SaveOrShareModal`) and import with track deduplication and ID/name matching. |

`stacked: true` shows a Back button; `onSaved(id)` lets the dialog underneath select what was just created.
