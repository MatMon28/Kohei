# File map: shared components

> **Scope:** everything in `src/components/common/`.
>
> **Read when:** you look for a shared control or the shell pieces.
>
> **Related:** [file map index](README.md), [../navigation-gestures.md](../navigation-gestures.md), [../ui-patterns.md](../ui-patterns.md), [../styles-guide.md](../styles-guide.md)

## Shell, navigation & overlays

| File | Role |
| --- | --- |
| `Header.tsx` | Non-sticky top row (Profile, Focus Grip button in Gymnast Mode or injected `coachInfoAction` prop in Coach Mode decoupling Coach tour from `common/`, wordmark, optional quick account-switch button, Settings), sticky scroll-hiding floating tab pill (supports 6 `GYMNAST_TABS` and 7 `COACH_TABS`), Focus Header (with `IconCornerBadge`), and exported `TAB_ICON` + `PrepTabIcon`. |
| `Brand.tsx` | `Wordmark`: lowercase `kohei`, the "o" drawn as a ring on straps. |
| `PageSwiper.tsx` | Generic horizontal swipe between tabs (`PageSwiper<T>`); keeps visited tabs mounted via `<Activity>` with per-tab scroll save/restore; shows the neighbour page during a drag; publishes the fractional position; uses shared swipe helpers from `utils/spring.ts` to yield inner gestures to `[data-swipe-tabs]` until edge handoff. |
| `SwipeTabs.tsx` | Reusable swipeable sub-tabs (`SwipeTabs<T>`) with sliding indicator pill, `fillHeight`/`compactPill`/`hidePill`/`pillHiddenVisual` options for on-tile Focus/Coach widgets, body-only drag, dynamic active-pane auto-height, tap-vs-swipe isolation, shared swipe helpers (`utils/spring.ts`), and `PageSwiper` edge handoff. |
| `ActionDock.tsx` | Floating bottom bar per page (`DockAction`, `getDockTarget`), icon-only buttons with optional `liveDot` / `badge` indicators via shared `IconCornerBadge`, hides on scroll down. |
| `Modal.tsx` | `Modal` (sheet / centred card, `tall`, `wide`, `fitContent`, `fullscreen`, `hideHeaderOnScroll`, swipe-down, dock-suck exit, focus trap, Escape, Back), `ConfirmHost`, `PageUndoRemoval`, `getOpenModalCount()`, `closeTopModal()`. |
| `dialogExit.ts` | Live-node Web Animations exit pipeline (`createDialogHost`, `armTapRescue`, `finishExitAnimations`). |
| `UndoRemovalNotice.tsx` | 2-second swipeable Undo toast (`UndoRemovalNotice`, `useRemovalScope`) rendered via `PageUndoRemoval` above the dock or inline inside the top modal. |
| `ImageLightbox.tsx` | Centered portal lightbox (`aria-modal="true"`) displaying a skill's illustration or shorthand at full size, with optional selector add/remove bar. |
| `ErrorBoundary.tsx` | Class `ErrorBoundary` (`scope="root"` around `<App/>` in `main.tsx`, outside `AppProvider`; `scope="tab"` per tab in `App.tsx`, keyed by tab). Context-free EN/IT recovery copy (language from `document.documentElement.lang` / boot cache), Reload / Retry / Go to Home tab, and "Download emergency JSON backup" via `storage/emergencyBackup.ts` + `saveLocalFile()`. |
| `ToggleIconTooltip.tsx` | Floating hold-to-peek pill tooltip portal for `[data-toggle-hold-label]` icon toggles. |
| `WidgetResizeHandle.tsx` | Shared drag-resize separator bar (`WidgetResizeHandle`) with snap-hint indicator for floating Focus and Coach widget panes. |

## Pickers, dates, keypads & form controls

| File | Role |
| --- | --- |
| `Controls.tsx` | `Field`, `Segmented`, `ChipChoice` (`allowDeselect`/`compact`/per-option `tone`/`ariaLabel`/`title`), `ChipMulti` (per-option `tone`/`ariaLabel`/`title`), `RatingPicker`, `Switch`, `SwitchVisual`, `SwitchRow`, `Stepper`, `Mark` (✓ / ✗ badge), `FilterToggleButton`, `SearchInput`, `CheckboxRow`, and `IconCornerBadge`. |
| `PeriodNavigator.tsx` | Shared swipeable `< pill >` (`CalendarDays` + `label`/`sublabel`) + responsive `ReturnToTodayButton` period navigator unifying day and week navigation across Gymnast & Coach views. |
| `ReturnToTodayButton.tsx` | Shared coloured `Undo2` return-to-today/current-week button (defaults tone to `TAB_TONE[activeTab]`, overridable via `tone` prop) and `useFitsSideButton` responsive placement hook. |
| `MonthCalendarModal.tsx` | Shared 7-column month grid modal supporting single-day (`mode="day"`) and whole-week (`mode="week"`) selection, `minDate`/`maxDate` bounds, optional `clear` action, and swipe month navigation using shared helpers from `utils/spring.ts`. |
| `DateTimeFields.tsx` | App-coherent `DatePickerField` (`mode="day"` / `"week"`, `MonthCalendarModal`) and `TimePickerField` (`TimeKeypadModal`) replacing native date/time inputs. |
| `DateRangePills.tsx` | Shared single-line two-tile From / To date-range picker opening app-coherent `MonthCalendarModal` (`mode="day"`), with optional `min`/`max` bounds and `clearable` support. |
| `NumericKeypad.tsx` | Shared tactile on-screen numeric keypad base (`NumericKeypad`, `NumericKeypadProps`) used by Focus timers, Challenge entry, and modal numeric/time pickers without opening the OS keyboard. |
| `TimeKeypadModal.tsx` | Shared guided `h -> min -> Done` numeric keypad modals (`TimeKeypadModal` 24-hour clock and `DurationKeypadModal` schedule durations) built on `NumericKeypad` with `tablist` step tabs, header `Done` button, and dynamic `maxHours`. |
| `SearchPicker.tsx` | The search-first picker: personal/recent first, natural-language bilingual & difficulty-aware ranking, `+ Create "[name]"`. |
| `SearchSelectField.tsx` | App-coherent searchable inline-dropdown select field (`SearchSelectField`, with optional `disabled` state) replacing native `<select>` controls. |
| `PlanItemsEditor.tsx` | Unified `Routine \| Skill \| Note` plan-items editor shared by Coach Plan (whole-group, athlete overrides, split lanes, `CoachBlockModal`) and Athlete Plan (`PlanApparatusBlockBody`): strict `Routine -> Skill -> Note` ordering, static kind pills, `2×` badge with auto-collapsing inline target/tag editor, focus-only suggestion popover, and below-input target/tag panel. |
| `ColorSwatchPicker.tsx` | Visual 12-color + neutral swatch picker with localized color labels and active checkmark. |
| `TaskCheckBox.tsx` | Standalone shared rounded checkbox indicator (`TaskCheckBox`) with `OK` tone highlight when checked. |

## Tiles, gymnastics domain rows & icons

| File | Role |
| --- | --- |
| `Tile.tsx` | `Tile` / `StoredTile` (Big-Icon 2-column compact vertical card, automatic lone-tile full-width layout via `spanFull`, muted `empty` summary state, `tourId`, `neutralBody`, inline expand, and `+` next to `<ChevronDown>`), `ExpandRow` (expandable inner row), `EmptyHint` (`plain` and `inset` variants), and `ArchivedDisclosure`. |
| `Collapse.tsx` | Grid-based inline expand / collapse that mounts its children lazily and supports synchronized expand-to-focus scrolling. |
| `SelectorActionBar.tsx` | Pure `SelectorActionBar` + `SelectorMode` (zero modal imports): shared Add / Added (`+` copy in routine mode) bar used by `ElementSelectorModal`, `SkillDetailModal`, and `ImageLightbox`. |
| `SkillRowCompact.tsx` | Compact single-row CoP / FGI Silver / custom skill row (`[ShorthandSymbol] + Name + Code · Eponym + DV / Silver pill` using `SplitColBadge`). |
| `SplitColBadge.tsx` | Neutral split-pill badge (`tag` left + optional `value` right, highlighted or muted) matching Silver / Gold column badges. |
| `SilverProfileFields.tsx` | Shared Category + FGI Gold / Silver 2026 program/level controls (`Gold`/`Silver`, Allieve A1/A2/A3–A5, 4/3 apparatus formula, `LA–LE` Base/Avanzato with Note 7 restrictions) used in `Onboarding` and `ProfileModal` (delegates to `GamProfileFields` for MAG). |
| `GamProfileFields.tsx` | Shared MAG Category + FGI GAM 2026 Gold (`Allievi A1–A6`) / Silver (`LA`, `LB`, `LC`, `Eccellenza` + age groups `A1–A3`, `J1–J2`, `Senior`) controls used in `Onboarding` and `ProfileModal`. |
| `targetItems.tsx` | `useTargetItems(apparatus)` -> personal + CoP picker items (skills, routines, saved vaults, CoP vaults) + `typicalDV`; `VaultGroupLabel`. |
| `AttemptParts.tsx` | `AttemptLine` (one attempt with edit / instant delete), `MarkStrip`, `AttemptFields` (score, optional collapsible details: landing, length, environment, note), `CollapsibleHistory` (day-grouped history), and `useDeleteAttemptWithUndo` hook (2s Undo). |
| `ApparatusIcon.tsx` | Line glyphs of the ten apparatus (`FX`, `PH`, `SR`, `VT`, `PB`, `HB`, `UB`, `SB`, `BB`, `MT`) — canonical drawing used for every apparatus icon, chip, and badge (never text abbreviations). |
| `BodyPartIcon.tsx` | 24×24 anatomical outline SVG icons for soreness body areas (`WRISTS`, `SHOULDERS`, `LOWER_BACK`, `UPPER_BACK`, `KNEES`, `ANKLES`, `ELBOWS`, `HIPS`, `NECK`, `ARMS`, `FEET`) with custom-area fallback. |
| `PrepIcon.tsx` | Mapped Lucide icons for built-in and custom Prep categories (`DUMBBELL`, `FLAME`, `HEART_PULSE`, `SHIELD`, etc.). |
| `GymnasticsGripIcon.tsx` | Custom 2-hole gymnastics palm-guard grip outline icon for Focus Mode. |
| `SkillStarIcon.tsx` | Custom 4-point star outline SVG icon for Skills (used in Apparatus add chooser & StatsView). |
| `ShorthandSymbol.tsx` | `<ShorthandSymbol/>` (theme-colored official shorthand mask -> custom icon -> EG + letter badge) and `ElementIcon` (the eight element icons). |
| `SkillIllustration.tsx` | `<SkillIllustration/>` (theme-colored skill diagram mask via `.kh-mono-mask`, falling back to `<ShorthandSymbol/>`). |
