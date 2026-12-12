# File map: dialogs

> **Scope:** `src/components/modals/`.
>
> **Read when:** you change a form or the logging sheet.
>
> **Related:** [file map index](README.md), [../navigation-gestures.md](../navigation-gestures.md#dialogs), [../features.md](../features.md)

| File | Opened with | Role |
| --- | --- | --- |
| `ModalHost.tsx` | - | Renders the dialog stack from the context. |
| `LogAttemptModal.tsx` | `{ type: 'log', apparatus, date }` | Speed-first logging sheet: target, instant ✓ / ✗, live strip, details of the selected attempt. |
| `AttemptEditModal.tsx` | `{ type: 'attempt', kind, attemptId }` | Edit one attempt: result, date, time, details, delete. |
| `SkillFormModal.tsx` | `{ type: 'skill', skillId?, apparatus?, name?, stacked?, dockId?, onSaved? }` | New / edit skill: single-name custom skill form, or locked CoP technical metadata with editable personal status/tags/notes. |
| `SkillDetailModal.tsx` | `{ type: 'skillDetail', skillId, stacked?, selectorMode?, selectedCount?, onAddFromSelector?, onRemoveFromSelector? }` | Full skill inspection dialog with large skill illustration, shorthand symbol, bilingual names, CoP/custom metadata, learning info, and optional selector add/remove bar. |
| `ElementSelectorModal.tsx` | (shared component) | Visual Element Selector with skill illustrations, shorthand symbols, CoP group/difficulty filters, FGI Silver 2026 row-grouped cards & source switchers, scroll-up sticky filter bar, search scroll-to-top/restore, multi/single-select (`SelectorActionBar`), and `ElementSelectorParts` (`CopSkillCard`, `ElementSelectorFooter` with live D-Score and `data-variant="tone"` Done button). |
| `ElementSelectorParts.tsx` | (shared helper) | `CopSkillCard` and `ElementSelectorFooter` used by `ElementSelectorModal`. |
| `SilverSelectorParts.tsx` | (shared helper) | FGI Silver 2026 selector UI helpers (`SilverSourceControls`, `SilverBaseLevelChips`, `SilverRowGroupedList`, `SilverSkillCard` with grouped `"o"` alternatives and `silverRoleLabel`). |
| `AddSkillPickerModal.tsx` | `{ type: 'addSkill', apparatus?, dockId? }` | Delegates to `ElementSelectorModal` (`mode="skills"`) to add/remove CoP, FGI Silver, or custom skills in the athlete's working list. |
| `CopBrowserModal.tsx` | `{ type: 'copBrowser', apparatus }` | Delegates to `ElementSelectorModal` (`mode="skills"`) with `ElementSelectorParts` for browsing one apparatus's CoP 2025-2028 / Silver 2026 catalog. |
| `RoutineBuilderModal.tsx` | `{ type: 'routine' | 'vault', routineId?, apparatus?, name?, stacked?, dockId?, onSaved? }` | Unified Routine & Vault Builder: CoP 2025-2028, FGI Silver/Eccellenza 2026, and FGI Gold Base/Avanzato 2026 tracks, `SearchSelectField` copy from existing saved routines/vaults, ordered elements (`RoutineSlotList`), VT group/D-value or Silver/Gold 2-vault pair, `ManualDScoreField` (`FgiRoutineShared`), manual CV, notes, and `data-variant="tone"` Save footer. |
| `RoutineSlotList.tsx` | (shared helper in `RoutineBuilderModal`) | Ordered routine element list with FLIP pointer-event DnD reordering, Col. J fault toggle, CV link/unlink toggles, and keypad CV override. |
| `SilverRoutineParts.tsx` | (shared helper) | FGI Silver 2026 & Eccellenza routine scoring UI (`SilverCompositionChips`, clickable `SilverDeductionTags` with inline PT-FGI rule explanations, `SilverDScoreBar`, and `SilverVaultEditor` with mat height/run-up banner and 2-vault pair selector). |
| `GoldRoutineParts.tsx`, `GoldSelectorParts.tsx`, `GoldHybridCopModal.tsx` | (shared helpers & stacked modal) | FGI Gold Base (`L3`–`L5`) & Gold Avanzato (`L1`–`L5`) routine scoring & selector UI: per-row status pills, `Col. J` fault toggle, `SB` `[B]` link toggles, `L5` EC/CV steppers, matrix element selector, and Gold Avanzato Hybrid CoP element picker modal. |
| `GamRoutineParts.tsx`, `GamSelectorParts.tsx` | (shared helpers) | FGI GAM Gold (`A1`–`A6`) & Silver (`LA`–`LC`, Eccellenza) routine scoring & selector UI: `GamDScoreBar`, `GamBonusToggleList` (`GB1`–`GB6` single toggles), `GamA1CompulsoryCard`, `GamVaultEditor`, `GamMtPairEditor`, `GamSourceControls`, and `GamSkillCard`. |
| `FgiRoutineShared.tsx` | (shared helpers) | Shared FGI routine UI helpers (`DScoreWarningsList`, `DeductionRuleTags`, and `ManualDScoreField` backed by `KeypadNumField`). |
| `PrepPlanModal.tsx` | `{ type: 'prepPlan', planId?, categoryId?, duplicateFromId?, dockId? }` | Progressive Prep plan builder (`SIMPLE`, `TIMED`, `SETS_REPS` via `PrepExerciseModeFields` with uniform-set setup, individual set overrides, `restAfterExerciseSeconds`, and `KeypadNumField`, `TABATA`, `CIRCUIT`, `DURATION_FOCUS` via `PrepPlanTimingFields`) with pointer DnD, `prepPlanModalHelpers`, and `data-variant="tone"` Save footer. |
| `PrepLogModal.tsx` | `{ type: 'prepLog', logId?, categoryId?, planId?, date?, blockContext?, dockId? }` | Gymnast immediate-save `LogAttemptModal`-style quick-log sheet (`PrepLogQuickView` + `PrepSetDetailEditor`: last plan per category, `.kh-soft` header + `Change` picker, `.kh-verdict-lg` `✓`/`✗`, horizontal `.kh-mark[data-size="lg"]` strip, single selected-set details card, and Training-Mode Flexible Tabata launch) + full form (`DatePickerField`, `SearchSelectField`, `KeypadNumField`) with instant delete + 2s Undo. |
| `NumericKeypadModal.tsx` | (local via `KeypadNumField`) | Reusable tactile on-screen numeric keypad modal (`NumericKeypadModal` + `MultiStepKeypadModal` stepped tab-bar `Next` → `Done` with `renderFooter` slot, using `common/NumericKeypad`) avoiding the mobile OS soft keyboard. |
| `PrepCategoryModal.tsx` | `{ type: 'prepCategories', dockId? }` | Manage built-in and custom Prep categories (name, icon, tone). |
| `QuickStatsModal.tsx` | `{ type: 'quickStats', kind, targetId }` | Item-isolated Quick Stats modal for Apparatus routines/vaults/skills and Prep plans (KPIs, period deltas, `DateRangePills`, switchable line chart, environment/exercise breakdowns, `data-variant="solid"` Done footer). |
| `MeetModal.tsx` | `{ type: 'meet', meetId?, dockId? }` | Meet form with `DatePickerField`, `KeypadNumField`, `EventEditor` per competed event, one- / two-vault scoring, per-meet skill credit, and `data-variant="tone"` Save footer. |
| `ProfileModal.tsx` | `{ type: 'profile' }` | Gymnast or Coach profile details (name, discipline, category, nailed rule) plus creating and switching to the second profile type. |
| `SettingsModal.tsx` | `{ type: 'settings' }` | Top-level collapsed settings: Language, Theme (3 modes + compact 2-col styles + Mono hue), Training Schedule (`Rest`/`Training` rows + `h -> min` keypad durations) or Coach Places management, Training Page, Prep Page, Training Mode (Focus widgets / Coach Training widgets), Profile & data (dual-profile switch/add, storage, selective delete, selective single/dual-account JSON backup/restore, Excel export). |
| `SaveOrShareModal.tsx` | (local in Settings / Banner) | Chooses between native/Web Share (`Share…`) and `Save to device` once an export file is built. |
| `RestorePreviewModal.tsx` | (local in Settings) | Shows backup metadata/counts (Gymnast and/or Coach), selective account scope (`Both / Gymnast / Coach`), `Replace` vs `Merge`, and `device` vs `backup` conflict priority picker. |
| `DeleteDataModal.tsx` | (local in Settings) | Selective deletion across 15 macro categories with optional `DateRangePills` date range + full `Delete all data` wipe. |
| `ExcelExportModal.tsx` | (local in Settings, lazy) | Timeframe (`7d`, `30d`, `DateRangePills` custom range), selectable sheet checklist with live row counts for `.xlsx` export, and `data-variant="tone"` export footer. |
| `BackupReminderBanner.tsx` | (Training tab) | Compact, dismissible 7-day backup reminder banner with 1-tap `Back up now` and `SaveOrShareModal`. |
| `settings/SettingsPrepSection.tsx` | - | `Settings > Prep Page` section: 6-button Prep dock reorder/add/reset, category visibility grid, and inline category create/edit/delete. |
| `PlanTemplatesModal.tsx` | `{ type: 'planTemplates', initialTemplateId? }` | Manage and edit reusable plan templates (`N_DAYS` 1–14 or `WEEKDAYS` Mon–Sun) with `KeypadNumField`, post-confirm delete + 2s Undo, and `data-variant="tone"` Save / `data-variant="solid"` Done footers. |
| `SaveWeekAsPlanModal.tsx` | `{ type: 'saveWeekAsPlan', weekStart }` | Save a week's plan as a reusable template with optional generic slot conversion. |
| `ApplyPlanModal.tsx` | `{ type: 'applyPlanTemplate', templateId, defaultStartDate? }` | Apply a reusable plan template (`Replace` / `Merge`) with `DatePickerField`, `SearchSelectField` generic slot binding, and `data-variant="tone"` Apply footer. |
| `CopyFromPastModal.tsx` | `{ type: 'copyFromPast', targetType, ... }` | Strictly pull-only copy from earlier weeks, days, or apparatus blocks. |
| `../coach/modals/CoachBlockModal.tsx` | `{ type: 'coachBlock', ... }` | Single-source-of-truth Schedule/Plan block editor with always-visible Start/End times, unified `Apparatus \| Prep` selector, `DAY` vs `RECURRING`, `Shared` vs `Split by Subgroup`, coach overrides, and group-prioritized Prep plans. |
| `../coach/modals/CoachBlockModalParts.tsx` | (shared in `CoachBlockModal`) | Extracted activity pickers, subgroup lane editors, and time-range subparts for `CoachBlockModal`. |
| `../coach/modals/CoachModalParts.tsx` | (shared in Coach modals) | Shared Coach modal UI primitives including `AdvancedDisclosure`. |
| `../coach/modals/CoachBlockDetailModal.tsx` | (local in Schedule / Training) | Full-plan block detail modal (single-lane view when tapping a subgroup tile) showing full linked Prep plan details with `PrepFullscreenSheet` launch, Edit, and Delete + Undo. |
| `../coach/modals/CoachShiftSessionModal.tsx` | (local in Schedule) | Shift Group Time modal with vertically paired `±x` quick shift buttons (`±1h` / `±30m` / `±15m`) and `TimeKeypadModal` time input syncing shifted block times to Schedule/Plan. |
| `../coach/modals/CoachGroupModal.tsx` | `{ type: 'coachGroup', groupId? }` | Create/edit `CoachGroup` (discipline, inline category management via `CoachCategoryPicker`, days/hours, default Place, Coaches, Subgroups, and athlete membership). |
| `../coach/modals/AthleteProfileModal.tsx` | `{ type: 'coachAthlete', athleteId? }` | 4-tab Athlete modal (`Attendance`, `Injuries & Limitations`, `Skills to Learn`, `General Notes`) with inline category selection/management via `CoachCategoryPicker`. |
| `../coach/modals/CoachCategoryPicker.tsx` | (shared in Group & Athlete modals) | Inline `CoachCategory` selector with create, rename, and delete controls inside `CoachGroupModal` and `AthleteProfileModal`. |
| `../coach/modals/CoachInjuryModal.tsx` | `{ type: 'coachInjury', athleteId, injuryId? }` | Create/edit/archive/unarchive `CoachInjury` (`Archive` auto-sets `toDate = today`). |
| `../coach/modals/CoachPersonModal.tsx` | `{ type: 'coachPerson', personId? }` | Create/edit `CoachPerson` (name, initials, role, tone, `isMe`). |
| `../coach/modals/CoachHoursModal.tsx` | `{ type: 'coachHours', personId }` | View auto-calculated weekly coach gym hours and set/reset per-weekday manual overrides. |
| `../coach/modals/CoachPlanTemplatesModal.tsx` | `{ type: 'coachPlanTemplates', groupId, weekStart }` | Apply (`OVERRIDE` / `RECURRING`), edit/rename, and delete Coach weekly plan templates (`My plans`). |
| `../coach/modals/CoachSaveWeekModal.tsx` | `{ type: 'coachSaveWeek', groupId, weekStart }` | Smart Save Week modal offering replace-existing-template or create-new-template flow from a group's current week plan. |
| `../coach/modals/CoachCopyWeekModal.tsx` | `{ type: 'coachCopyWeek', groupId, toWeekStart }` | Pull-only copy of a past week's schedule/plan for a Coach group. |
| `settings/SettingsParts.tsx` | - | Collapsible `SettingsSection`, `SubSection`, `ToggleRow`, `ActionRow`. |
| `settings/SettingsAppearanceSection.tsx` | - | `Settings > Language` & `Theme` (color mode, 9 styles grid, Mono hue picker). |
| `settings/SettingsPagesSection.tsx` | - | `Settings > Pages` (show/hide/reorder tabs for Gymnast & Coach). |
| `settings/SettingsScheduleSection.tsx` | - | `Settings > Training Schedule` (Gymnast week start, weekday rest/duration defaults, session/apparatus durations) & `Places & default schedule` (Coach). |
| `settings/SettingsTrainingSection.tsx` | - | `Settings > Training Page` (quick-add dock DnD, visible tiles grid, Coach widget toggles) & `Training Mode` (Focus widgets, Android Pinning/DND). |
| `settings/SettingsDataSection.tsx` | - | `Settings > Profile & Data` (profile switch/add, storage stats, sample data, selective delete, JSON backup/restore, `.xlsx` export, Coach `.zip` music bundle). |
| `MusicImportModal.tsx` | `{ type: 'musicImport', initialItems, source? }` | Single/multi-track audio import with editable titles, batch folder creation, and 2-step Group → Person picker with sticky group memory. |
| `NewFolderModal.tsx` | `{ type: 'musicNewFolder', folderId? }` | Create/edit `CoachMusicFolder` with Quick import from a Group (select all or cherry-pick gymnasts & songs). |
| `AddSongToFolderModal.tsx` | `{ type: 'musicAddSong', targetType, targetId }` | Rich song picker with search bar and multi-facet Group/Prep Plan/Folder filters. |
| `TrimSilenceModal.tsx` | `{ type: 'musicTrim', assignmentId }` | Fork-on-edit visual lead-in silence & trim editor with live audio preview (`Play`, `Preview start`, `Preview last 3s`). |
| `CopyMusicModal.tsx` | `{ type: 'musicCopy', sourceAssignmentId }` | Zero-duplication link/copy of a track assignment to another Gymnast, Prep Plan, or Folder. |
| `MusicBundleModal.tsx` | `{ type: 'musicBundle' }` | Dedicated `.zip` Music Bundle export (`SaveOrShareModal`) and import with track deduplication and ID/name matching. |

`stacked: true` shows a Back button; `onSaved(id)` lets the dialog underneath select what was just created.
