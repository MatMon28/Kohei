# File map: shared components

> **Scope:** everything in `src/components/common/`.
>
> **Read when:** you look for a shared control or the shell pieces.
>
> **Related:** [file map index](README.md), [../navigation-gestures.md](../navigation-gestures.md), [../styles-guide.md](../styles-guide.md)

| File | Role |
| --- | --- |
| `Header.tsx` | Non-sticky top row (Profile, optional Focus Grip button in Gymnast Mode, wordmark, optional quick account-switch button, Settings) and sticky scroll-hiding floating tab pill (supports 6 `GYMNAST_TABS` and 7 `COACH_TABS`). |
| `ErrorBoundary.tsx` | Class `ErrorBoundary` (`scope="root"` around `<App/>` in `main.tsx`, outside `AppProvider`; `scope="tab"` per tab in `App.tsx`, keyed by tab). Context-free EN/IT recovery copy (language from `document.documentElement.lang` / boot cache), Reload / Retry / Go to Home tab, and "Download emergency JSON backup" via `storage/emergencyBackup.ts` + `saveLocalFile()`. |
| `PageFirstVisitTip.tsx` | Non-blocking first-visit contextual tip card shown once per tab (supporting both Gymnast `tips` and `coachTips`) and persisted in `kohei_ui_state.seenPageTips`. |
| `SelectorActionBar.tsx` | Shared Add / Added (`+` copy in routine mode) bar used by `ElementSelectorModal`, `SkillDetailModal`, and `ImageLightbox`. |
| `Brand.tsx` | `Wordmark`: lowercase `kohei`, the "o" drawn as a ring on straps. |
| `PageSwiper.tsx` | Generic horizontal swipe between tabs (`PageSwiper<T>`); mounts the neighbour page during a drag; publishes the fractional position; yields inner gestures to `[data-swipe-tabs]` until edge handoff. |
| `SwipeTabs.tsx` | Reusable swipeable sub-tabs (`SwipeTabs<T>`) with sliding indicator pill, body-only drag, dynamic active-pane auto-height, tap-vs-swipe isolation, and `PageSwiper` edge handoff. |
| `ToggleIconTooltip.tsx` | Floating hold-to-peek pill tooltip portal for `[data-toggle-hold-label]` icon toggles. |
| `PrepIcon.tsx` | Mapped Lucide icons for built-in and custom Prep categories (`DUMBBELL`, `FLAME`, `HEART_PULSE`, `SHIELD`, etc.). |
| `ActionDock.tsx` | Floating bottom bar per page (`DockAction`, `getDockTarget`), icon-only buttons with optional `liveDot` / `badge` indicators, transparent wrapper when `data-single="true"`, hides on scroll down. |
| `ImageLightbox.tsx` | Centered portal lightbox (`aria-modal="true"`) displaying a skill's illustration or shorthand at full size, with optional selector add/remove bar. |
| `Modal.tsx` | `Modal` (sheet / centred card, swipe-down, dock-suck exit, focus trap, Escape, Back), `ConfirmHost`, `PageUndoRemoval`, `getOpenModalCount()`, `closeTopModal()`. |
| `MonthCalendarModal.tsx` | Shared 7-column month grid modal supporting both single-day (`mode="day"`) and whole-week (`mode="week"`) selection. |
| `dialogExit.ts` | Live-node Web Animations exit pipeline (`createDialogHost`, `armTapRescue`, `finishExitAnimations`). |
| `UndoRemovalNotice.tsx` | 2-second swipeable Undo toast (`PageUndoRemoval` / inline inside top modal). |
| `Tile.tsx` | `Tile` (the full-width expandable row with full event/section title, stacked summary, and `+` next to the chevron), `ExpandRow` (expandable inner row), `EmptyHint`. |
| `Collapse.tsx` | Grid-based inline expand / collapse that mounts its children lazily. |
| `ColorSwatchPicker.tsx` | Visual 12-color + neutral swatch picker with localized color labels and active checkmark. |
| `NumericKeypad.tsx` | Shared tactile on-screen numeric keypad (`NumericKeypad`, `NumericKeypadProps`) used by Focus timers, Challenge entry, and modal numeric/time pickers without opening the OS keyboard. |
| `TimeKeypadModal.tsx` | Shared guided `h -> min -> Done` numeric keypad modals: `TimeKeypadModal` (24-hour clock) and `DurationKeypadModal` (schedule durations). |
| `SearchPicker.tsx` | The search-first picker: personal/recent first, natural-language bilingual & difficulty-aware ranking, `+ Create "[name]"`. |
| `SkillRowCompact.tsx` | Compact single-row CoP / FGI Silver / custom skill row (`[ShorthandSymbol] + Name + Code · Eponym + DV / Silver pill`). |
| `SilverProfileFields.tsx` | Shared Category + FGI Gold / Silver 2026 program/level controls (`Gold`/`Silver`, Allieve A1/A2/A3–A5, 4/3 apparatus formula, LA–LD Base/Avanzato with Note 7 restrictions) used in `Onboarding` and `ProfileModal` (delegates to `GamProfileFields` for MAG). |
| `GamProfileFields.tsx` | Shared MAG Category + FGI GAM 2026 Gold (`Allievi A1–A6`) / Silver (`LA`, `LB`, `LC`, `Eccellenza` + age groups `A1–A3`, `J1–J2`, `Senior`) controls used in `Onboarding` and `ProfileModal`. |
| `targetItems.tsx` | `useTargetItems(apparatus)` -> personal + CoP picker items (skills, routines, saved vaults, CoP vaults) + `typicalDV`; `VaultGroupLabel`. |
| `AttemptParts.tsx` | `AttemptLine` (one attempt with edit / delete), `MarkStrip`, `AttemptFields` (score, optional collapsible details: landing, length, environment, note), `HistoryByDay`, `CollapsibleHistory`, `useAttemptActions`. |
| `Controls.tsx` | `Field`, `Segmented`, `ChipChoice`, `ChipMulti`, `RatingPicker`, `Switch`, `SwitchRow`, `NumField` (comma or dot decimals), `Stepper`, `Mark` (✓ / ✗ badge), `FilterToggleButton`, `SearchInput`, `CheckboxRow`. |
| `ApparatusIcon.tsx` | Line glyphs of the ten apparatus (`FX`, `PH`, `SR`, `VT`, `PB`, `HB`, `UB`, `SB`, `BB`, `MT`). |
| `BodyPartIcon.tsx` | 24×24 anatomical outline SVG icons for soreness body areas (`WRISTS`, `SHOULDERS`, `LOWER_BACK`, `UPPER_BACK`, `KNEES`, `ANKLES`, `ELBOWS`, `HIPS`, `NECK`, `ARMS`, `FEET`) with custom-area fallback. |
| `GymnasticsGripIcon.tsx` | Custom 2-hole gymnastics palm-guard grip outline icon for Focus Mode. |
| `SkillStarIcon.tsx` | Custom 4-point star outline SVG icon for Skills (used in ActionDock & StatsView). |
| `ReturnToTodayButton.tsx` | Shared coloured `Undo2` return-to-today/current-week button and `useFitsSideButton` responsive placement hook. |
| `ShorthandSymbol.tsx` | `<ShorthandSymbol/>` (theme-colored official shorthand mask -> custom icon -> EG + letter badge) and `ElementIcon` (the eight element icons). |
| `SkillIllustration.tsx` | `<SkillIllustration/>` (theme-colored skill diagram mask via `.kh-mono-mask`, falling back to `<ShorthandSymbol/>`). |
