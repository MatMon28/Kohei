# Canonical UI & UX Patterns

> **Scope:** canonical shared controls, navigation, filters, disclosures, row actions, modals, formatting, and Delete/Undo rules across Gymnast, Focus, Coach, Music, and Settings.
>
> **Read when:** you add or edit any page, modal, form, list, filter drawer, or delete flow.
>
> **Related:** [styles-guide.md](styles-guide.md), [navigation-gestures.md](navigation-gestures.md), [i18n.md](i18n.md), [file-map/components-common.md](file-map/components-common.md)

## Controls & Inputs

Native `<select>`, `<input type="date">`, `<input type="time">`, and raw OS numeric inputs are banned across all modes.

| Need | Canonical component / helper | Notes |
| --- | --- | --- |
| Date range | `DateRangePills` (`components/common/DateRangePills.tsx`) | Backed by `MonthCalendarModal` |
| Single date / week | `DatePickerField` (`components/common/DateTimeFields.tsx`) | Use `mode="day" \| "week"` |
| Clock time | `TimePickerField` + `TimeKeypadModal` (`components/common/TimeKeypadModal.tsx`) | Replaces native time inputs |
| Durations | `DurationKeypadModal` | Never `<Stepper>` for block or session durations |
| Numeric values | `NumericKeypad`, `KeypadNumField`, `NumericKeypadModal`, `MultiStepKeypadModal` | Accepts `.` and `,` decimal separators; `NumericKeypad` also supports `preserveLeadingZeros`, `maxLength`, and `hideSubmit` (used by `GroupPinModal` / `GroupPinRecoveryModal`); `NumericKeypadModal` accepts optional per-tile `onReset` / `resetLabel` action |
| Editable score tiles | `.kh-score-tile` (`RoutineScoreCard` in `FgiRoutineShared.tsx`) | Squared tap-to-edit score tile (`data-size="sm"`, `data-tone`, `data-edited="true"`) backed by `NumericKeypadModal` with optional per-tile `onReset` |
| Large pickers | `SearchSelectField` / `SearchPicker` | Smart fuzzy `matches()` / `rankSkillCandidates()` in `src/utils/search.ts` (athletes, prep plans, folders, skills) |
| Short choice lists | `ChipChoice`, `ChipMulti`, `Segmented` | Places, coaches, groups, subgroups |
| Search boxes | `SearchInput` | Always pass `onClear` + `clearLabel` |

## Navigation, Subviews & Period Controls

| Surface | Canonical pattern | Notes |
| --- | --- | --- |
| Static canvas subviews | `<Segmented uniform variant="pill" />` | Centered; use `grid-cols-[1fr_auto_1fr]` when paired with trailing Reset/Filter buttons |
| Swipeable subtabs & widget modes | `SwipeTabs` (`components/common/SwipeTabs.tsx`) | WAI-ARIA `tablist`/`tab`/`tabpanel` with `ArrowLeft`/`ArrowRight`/`Home`/`End` keyboard nav, `onTile`, `compactPill`, `fillHeight`, `hidePill`, `pillHiddenVisual`, `inert` on inactive panes, `spring.ts` physics |
| Day / week stepping | `PeriodNavigator` + `MonthCalendarModal` | Shared across `DayNavigator`, `PlanView`, `CoachScheduleView`, and `CoachPlanView` (`mode="day" \| "week"`) |
| Return to today | `ReturnToTodayButton` | Defaults to `TAB_TONE[activeTab]` |
| Widget pane split | `useWidgetPaneResize` + `WidgetResizeHandle` | Shared across Focus (`180px–72dvh` / `180px–60dvh` coexist) and Coach widgets; Group Mode (`GroupWidgetsArea.tsx`) uses `180px–62dvh` / `150px–42dvh` coexist on Mobile/Portrait and Landscape width (`280–580px`) + vertical (`160–680px`) resize handles |

## Filters, Lists, Disclosures & Empty States

| Pattern | Canonical rule |
| --- | --- |
| Filter toggles | Use `FilterToggleButton`; stays visually identical regardless of active filters (no dot, badge, or tint). |
| Filter panels | Animate open/closed with `<Collapse>`. |
| Expand-to-center scroll | `<Collapse>` enables `autoScroll` by default, calling `scheduleExpandScroll` on open to animate scroll in sync with `--dur-surface` on both the main page and inside `[data-dialog-scroll]` modals; Settings sections pass `scrollAlign="top"` and tall blocks shift up toward the top safe edge so maximum content fits. |
| History subviews (Apparatus & Prep) | Always-expanded day headings + always-expanded tinted apparatus/category groups with collapsible rows, `.kh-ap-circle` icon filters, and `useInfiniteSlice` pagination. |
| Empty states | Use `<EmptyHint variant="plain" \| "inset" />`; pass interactive CTAs via `action` prop and never nest `<div>` inside children. |
| Archived sections | Use `ArchivedDisclosure` (`Tile.tsx`) for archived entity lists. |
| Collapsible modal options | Use `AdvancedDisclosure` (`CoachModalParts.tsx`) for optional/advanced form fields. |
| Chevrons | Use `<ChevronDown>` rotating `0deg` (collapsed) to `180deg` (`rotate-180`, expanded) everywhere; never `-rotate-90` or `<ChevronRight>` swaps. |
| Duplicate trailing chevrons | Render trailing chevrons as `<span aria-hidden="true" onClick={...}>` when the row header button already receives focus, eliminating duplicate focus/screen-reader stops while keeping pointer taps working. |

## Row Actions, Modals, Formatting & Onboarding

| Area | Canonical rule |
| --- | --- |
| Inner-row actions | Use `.kh-mini-btn` for inner-row icon-only actions (never `.kh-icon-btn` or `.kh-btn` inside inner rows); `.kh-mini-btn` and `.kh-tile-btn` expand their tap target invisibly to `44×44 px` via `::after`. |
| Expanded row footers | Place `Maximize2` on the left and right-aligned icon-only actions under `border-t border-line`. |
| Icon-only accessibility | Every icon-only button requires both `aria-label` and `title`; `IconCornerBadge` (`Controls.tsx`) supports simultaneous `badge` + `dot` (shifting the dot to `left-0.5 top-0.5`, used by Group Mode Timer `1`/`2`). |
| Apparatus icons | Apparatus icons, selector chips, and apparatus badges/tags must always render the `<ApparatusIcon />` line-art drawing (never text abbreviations like `FX`/`PH`/`CL`/`CM` via `code(ap)` in place of the drawing), paired with accessible `aria-label` and `title` (`apparatusName(ap)` or `${code(ap)} · ${apparatusName(ap)}`). |
| Minimal theme tinting | Tinted glyphs, titles, and compact summaries inside `data-tone` surfaces carry `data-tone-ink`. |
| Big-Icon 2-column tile grid | Primary tile views (`TrainingView`, `RoutinesView`, `PrepView`, `PlanWeeklyView`, `CoachTrainingView`, `CoachGroupsView`, `CoachMusicView`) use `grid grid-cols-2 gap-2.5` with `Tile`/`StoredTile` `compact` + `spanFull` driven by `computeTileGridSpans` (`src/utils/tileGrid.ts`): paired collapsed tiles (`col-span-1`, `min-h-[6.5rem]`, `p-3.5`) place a `30–32px` bare outline icon top-left, `+` beside `<ChevronDown>` top-right (`44×44px` tap targets), and full-width title + 1-line summary below (`empty` softens empty text); lone/orphan collapsed tiles auto-span `col-span-2` with a `28–30px` icon on the left; tapping anywhere expands inline to `col-span-2`, and collapsing back into a half-row grid card uses `Collapse` `instant` + `useTileCollapseResize` (`src/utils/tileCollapseResize.ts`) to resize uniformly from the outer corner toward the center without half-width body squishing. |
| Plan 2-column dynamic day grid | Gymnast `PlanView` and Coach `CoachPlanView` share `PlanDayCard` (`src/components/plan/PlanDayCard.tsx`) + `computeTileGridSpans` + `formatPlanDayCardDate` (`dates.ts`, no month on cards — month stays in the top week `PeriodNavigator`): Mon–Sat pair (`min-h-[7.75rem]`, top-anchored `15px` day number + `17.5px` weekday, circular `bg-ink` pill & `1.5px` `.kh-plan-day-today` border on Today, bottom-pinned activity chips/status) and Sunday or any lone neighbor auto-spans `col-span-2`. |
| Two-tone card bodies | `Tile` / `StoredTile` accept `neutralBody` to wrap a rounded neutral inner well (`.kh-tile-neutral-body`, `--inner-radius`) inside the full four-sided tinted `.kh-tile` frame (used on Coach Training's Today's Rotations tile). |
| Modal footer variants | Use `data-variant="tone"` for primary Save/Apply/Export/Restore actions and `data-variant="solid"` for Done. |
| Modal sizing & scroll header | `Modal` accepts `tall` for full-height sheet/dialog sizing, `wide` + `fitContent` for compact wide dialogs (such as `CoachSharePlanModal`), `titleContent?: ReactNode` for interactive headers (keeping `title` as `sr-only`, drag handlers ignore `button, input, textarea`), and `hideHeaderOnScroll` to render a flush sticky dialog header (`[data-sticky-header="true"]` + `.kh-dialog-body-inner`) that hides on downward scroll (staying hidden at the bottom) and reappears on upward scroll or near the top. |
| Unsaved changes guard | Editable modals wire `useUnsavedGuard` via `Modal`'s `unsaved={{ dirty, onSave, canSave }}` prop. |
| Date & range formatting | Route all date, date-time, and date-range checks through `src/utils/dates.ts` (`formatDay`, `formatDateTime`, `normalizeDateRange`, `isDateInRange`). |
| Duration formatting | Format durations with `formatMinutes(..., t.common.min)` (`min`, never `′`). |
| Coach onboarding | Fresh Coach profiles launch the 11-step interactive `CoachTourOverlay` (via `GymnastSpotlightOverlay`, honouring `prefersReducedMotion()`), and `CoachSpotlightTour` handles per-tab guides from the single `(i)` (`Info`) `CoachInfoButton` trigger in `Header.tsx` (no inline per-page tour buttons). |

## Delete & Undo Policy

All deletions use **inverse-only** state transitions (`offerRemovalUndo`); never snapshot whole `AppState`.

| Tier | Scope | Covered flows & entities |
| --- | --- | --- |
| **Instant delete + 2s Undo** | Individual logs & notes | `AttemptLine`, `PrepLogCard`, `FocusCounterLogCard`, `FocusChallengeLogCard`, `CoachNote` |
| **Instant delete + 2s Undo** | Focus, Coach & sets | Countdown/Tabata presets, Focus + Coach Counter SUM entries, `PrepSetRunner` set clears |
| **Instant delete + 2s Undo** | Plan & schedule items | `PlanDayEditor`, `CoachPlanDayEditor`, `CoachPlanView`, `CoachScheduleView`, `CoachTrainingView`, and `CoachBlockModal` block, lane & session deletes |
| **Confirm + 2s Undo** | Gymnast & Prep entities | `Routine`, `Skill`, `PrepPlan`, `PrepCategory`, `Meet`, `DailyLog`, `PlanTemplate` |
| **Confirm + 2s Undo** | Coach & Music entities | `CoachGroup`, `CoachAthlete`, `CoachPerson`, `CoachInjury`, `CoachPlace`, `CoachCategory`, `CoachPlanTemplate`, Music assignments & folders |

## Mechanical Guardrails

`tests/invariants.test.ts` mechanically enforces:
- No native `<select>`, `type="date"`, or `type="time"` inputs in `src/components/**/*.tsx`.
- No raw Tailwind palette classes, arbitrary hex classes, or hardcoded `font-family:` in `src/App.tsx` and `src/components/`.
- `src/styles/motion.css` is the sole allowed home for `@media (prefers-reduced-motion: reduce)` CSS rules, and `src/utils/spring.ts` is the sole allowed home for `prefers-reduced-motion` `matchMedia` checks in `src/`.
- `Intl.DateTimeFormat` is ratcheted out of `src/components/` into `src/utils/dates.ts` (sole allowlisted exception: `src/components/stats/charts.tsx`).
- Legacy CSS classes/selectors (`kh-mode-pill`, `kh-swipe-rail`, `kh-swipe-pane`, `input[type="date"|"time"]`) are banned in `src/styles/*.css` and `src/components/**/*.tsx`.
- `src/components/common/` never imports from `coach/`, `focus/`, or `modals/`.
- Swipe and spring physics constants stay centralized in `src/utils/spring.ts`, and deleted Focus duplicates (`FocusNumericKeypad.tsx`, `SwipeModePager.tsx`) cannot be resurrected.
- Only one `CoachInfoButton` (`(i)` tour trigger) exists across the codebase (in `Header.tsx`, passed from `App.tsx`).
- `-rotate-90` chevron classes are disallowed in `src/components/**/*.tsx`.
- Apparatus icons, selector chips, and apparatus badges/tags must use `<ApparatusIcon />` drawings rather than abbreviation-only `{code(...)}` labels in `src/components/**/*.tsx`.
- `offerRemovalUndo` remains inverse-only without whole-state snapshots.
