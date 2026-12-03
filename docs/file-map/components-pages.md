# File map: pages and onboarding

> **Scope:** `src/components/{onboarding,training,routines,skills,prep,competition,stats}/`.
>
> **Read when:** you change what a tab shows.
>
> **Related:** [file map index](README.md), [../features.md](../features.md)

| File | Role |
| --- | --- |
| `onboarding/Onboarding.tsx` | One-screen first-launch setup; creates the profile and default settings; optional sample diary. |
| `onboarding/PwaInstallScreen.tsx` | First-visit browser PWA install instructions (iOS, Android, Desktop) shown once before `Onboarding` when not in standalone mode or the APK. |
| `training/TrainingView.tsx` | Training tab: `TrainingPlanSummaryCard`, planned session/block rendering (`ApparatusDayTile`, `PlannedConditioningTile`, `PlannedChecklistTile`), Rest day & `Show all` filtering with auto-surfaced logged apparatus, `ConditioningDayTile`, `DailyLogTile`, and the Training dock built from `settings.trainingDockButtons`. |
| `training/DayNavigator.tsx` | `< Date >` switcher with horizontal swipe-to-step gesture on the date pill and month calendar with highlighted days. |
| `training/DailyLogEditor.tsx` | Daily log editor (wellness ratings, soreness areas, session duration using weekday defaults, per-apparatus durations, notes, delete). |
| `routines/RoutinesView.tsx` | Unified Routines & Skills tab: `ApparatusWorkTile` per apparatus including VT with `Routines \| Skills` switcher, `RoutineRow` (elements, D-score, notes, Edit / Duplicate / Archive / Delete, history, archived group), `SkillRow` (status, tags, quick phase switcher, hit-rate, history, edit / delete), and `Browse CoP`; dock (`+ Routine`, `+ Skill`). |
| `plan/PlanView.tsx` | Plan tab: week navigator, `Day by day | Weekly` subviews, stacked Mon–Sun day tiles with silent Rest Day toggle, weekly session & per-apparatus/conditioning roll-ups. |
| `plan/PlanDayEditor.tsx` | Shared multi-session & reorderable block editor (`APPARATUS`, `CONDITIONING`, `WARMUP`, `REHAB`, `OTHER`) used by `PlanView` and `PlanTemplatesModal`. |
| `prep/PrepView.tsx` | Prep tab: `Plans \| History` switcher, category tiles with `PrepPlan`s, filterable chronological `PrepLog` history, dock (`+ Plan`, `Categories`). |
| `prep/PrepLogCard.tsx` | Expandable `PrepLog` card with items/sets, duration, notes, full-screen view, edit and delete + Undo. |
| `prep/PrepFullscreenSheet.tsx` | Full-screen (`100dvh`) portal overlay for Prep plans, Prep logs, and interactive planned Prep blocks. |
| `focus/FocusWorkspace.tsx` | Option A Focus Mode portal layout engine (`Strip`, `Half`, `Full`, and non-blocking `LogAttemptModal` coexistence). |
| `focus/FocusTimerWidget.tsx` | Focus Timer widget: Stopwatch (tap-anywhere), Countdown (presets + Auto-rest), and Tabata (4-step keypad, Focus-only saved setups, phase tones). |
| `focus/FocusCounterWidget.tsx` | Focus Counter widget: big `+1` tap zone, `-1`, `Reset`, and `Save & New` with note to Prep > History. |
| `focus/FocusChallengeWidget.tsx` | Focus Challenge widget: 2-step setup + Live Scoreboard (fixed order, crown, keypad or zero-drift Timed mode with prev/next & pencil edit) + Results view. |
| `focus/FocusWidgetHeader.tsx`, `FocusNumericKeypad.tsx` | Shared Focus widget layout bar (`Strip`/`Half`/`Full`/`Close`) and tactile on-screen numeric keypad. |
| `competition/CompetitionView.tsx` | `MeetCard` (compressed header + event finals, expandable scorecards), `EventRow`, the circular icon-only dock button. |
| `stats/StatsView.tsx` | Timeframe and apparatus controls, the five `StatCard`s in order, `FilterModal`, dock (`Filter`). |
| `stats/charts.tsx` | `LineChart` (responsive SVG with HTML labels and dots) and `BarRow`. |
