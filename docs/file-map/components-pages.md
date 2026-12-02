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
| `competition/CompetitionView.tsx` | `MeetCard` (compressed header + event finals, expandable scorecards), `EventRow`, the circular icon-only dock button. |
| `stats/StatsView.tsx` | Timeframe and apparatus controls, the five `StatCard`s in order, `FilterModal`, dock (`Filter`). |
| `stats/charts.tsx` | `LineChart` (responsive SVG with HTML labels and dots) and `BarRow`. |
