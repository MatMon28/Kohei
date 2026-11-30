# File map: pages and onboarding

> **Scope:** `src/components/{onboarding,training,routines,skills,conditioning,competition,stats}/`.
>
> **Read when:** you change what a tab shows.
>
> **Related:** [file map index](README.md), [../features.md](../features.md)

| File | Role |
| --- | --- |
| `onboarding/Onboarding.tsx` | One-screen first-launch setup; creates the profile and default settings; optional sample diary. |
| `training/TrainingView.tsx` | Training tab: `ApparatusDayTile` (counts, `Routines | Skills`), `GroupRow` (grouped attempts, inline ✓ / ✗), `ConditioningDayTile`, `DailyLogTile`, and the Training dock built from `settings.trainingDockButtons`. |
| `training/DayNavigator.tsx` | `< Date >` switcher with horizontal swipe-to-step gesture on the date pill and month calendar with highlighted days. |
| `training/DailyLogEditor.tsx` | Daily log editor (wellness ratings, soreness areas, session and per-apparatus durations, notes, delete). |
| `routines/RoutinesView.tsx` | Routines tab: `RoutinesTile` per apparatus including VT, `RoutineRow` (elements, D-score, notes, Edit / Duplicate / Archive / Delete, history), archived group, dock (`+ Routine`, `+ Vault`). |
| `skills/SkillsView.tsx` | Skills tab: `SkillsTile` (count, hit-rate), `SkillRow` (status, tags, quick phase switcher, own hit-rate, history, edit / delete), dock (`+ Skill`). |
| `conditioning/ConditioningView.tsx` | Chronological list grouped by day, dock (`+ Conditioning`). |
| `conditioning/ConditioningCard.tsx` | One session (also used on the Training tile); `summarizeSets()`. |
| `competition/CompetitionView.tsx` | `MeetCard` (compressed header + event finals, expandable scorecards), `EventRow`, the circular icon-only dock button. |
| `stats/StatsView.tsx` | Timeframe and apparatus controls, the five `StatCard`s in order, `FilterModal`, dock (`Filter`). |
| `stats/charts.tsx` | `LineChart` (responsive SVG with HTML labels and dots) and `BarRow`. |
