# Data model

> **Scope:** the entities of `src/types/` (`index.ts` barrel + domain slices), how attempts are grouped, what "nailed" means and how the stats are derived.
>
> **Read when:** you add a field, change grouping or the nailed rule, or need to know which store a value lives in.
>
> **Related:** [storage-and-privacy.md](storage-and-privacy.md), [architecture.md](architecture.md), [known-gaps.md](known-gaps.md)

Conventions: UUID ids, `YYYY-MM-DD` local day keys, ISO timestamps. Schemas are **atomic** (one record per logged attempt, grouped only in the UI) and CoP-ready, so catalogues and rules plug in without destructive migrations.

## Entities

| Entity | Fields |
| --- | --- |
| `GymnastProfile` (`AppProfile`) | `id`, `role? ('GYMNAST'\|'COACH')`, `name`, `discipline (MAG\|WAG)`, `category (SENIOR\|JUNIOR\|ALLIEVE)`, `language (en\|it)`, `defaultNailedRule? (NO_FALL\|SCORE_4\|STUCK)`, `track? (GOLD\|SILVER)`, `silverLevel?`, `silverAgeGroup?`, `goldProgram?`, `goldLevel?`, `gamGoldLevel?`, `gamSilverLevel?`, `gamSilverAgeGroup?`, `onboardingCompleted` |
| `Settings` | `profileId` (in `settings` IDB key), `theme`, `monoHue`, `colorMode ('light'\|'lite-dark'\|'dark')`, `weekStartsOnMonday`, `trainingDockButtons[]` (ordered, max 6; apparatus ids, `'DAILY_LOG'`, `'PREP:<categoryId>'`), `prepDockButtons?`, `hiddenPrepCategories?`, `recentPrepCategories?`, `recentPrepModes?`, `visiblePrepCategories[]` (default `['conditioning']`), `hiddenApparatus?` (`Apparatus[]`), `showDailyLog?` (default `true`), `trainingTileLayout?` (`'GRID'\|'LIST'\|'EXPANDED'`, default `'LIST'`), `defaultSessionDurationMinutes` (120), `defaultApparatusDurationMinutes`, `weekdayScheduleDefaults?`, `sessionNameDefaults?`, `lastLogPreferences`, `focusTimerPresets?` (`number[]`, default `[30, 60, 120, 300]`), `lastPrepExerciseDefaults?`, `focusTabataPresets?`, `focusLastTabataConfig?`, `focusLastChallengeSetup?`, `focusMode?` (`{ enabledWidgets, hideDockInFull, androidPinScreen, androidDnd }`), `coach?` (`{ enabledWidgets, defaultBlockMinutes }`), `coachMusicPageEnabled?`, `pageOrder?` (`TabId[]`), `hiddenPages?` (`TabId[]`), `coachGymnastMusicOrder?`, `sorenessAreas?`, `recentSorenessAreas?`, `lastBackupAt?`, `backupReminderDismissedAt?` |
| `LastLogPreferences` | `byApparatus[apparatus] = { kind: 'ROUTINE'\|'SKILL', targetId? }`, `byTarget[targetId] = { routineType?, environmentTag? }`, `byPrepCategory?[categoryId] = { planId? }` |
| `Skill` | `id`, `source (CUSTOM\|COP_2025_2028\|FGI_SILVER_2026\|FGI_GOLD_BASE_2026\|FGI_GOLD_AVANZATO_2026\|FGI_GAM_GOLD_2026\|FGI_GAM_SILVER_2026)`, `discipline`, `apparatus`, `codeNumber?`, `elementGroup? (1..6)`, `nameEn`, `nameIt?`, `eponym?`, `difficultyLetter? (A..J)`, `difficultyValue?`, `isDismount?`, `hasLanding` (editable only for `CUSTOM`), `shorthandSvgPath (string\|null)`, `skillImagePath? (string\|null)`, `customIconId?`, `copMeta?`, `silverMeta?`, `goldBaseMeta?`, `goldAvanzatoMeta?`, `gamMeta?`, `tags[]`, `createdAt` |
| `LearningSkill` | `id`, `skillId`, `customName?`, `selectedAlternativeIndex?`, `status (WISHLIST\|LEARNING\|COMPETITION_READY\|ARCHIVED)`, `environmentTags[]`, `notes` |
| `Routine` (also saved vaults) | `id`, `name`, `discipline`, `category`, `apparatus`, `isVault`, `track?`, `silverLevel?`, `silverAgeGroup?`, `goldProgram?`, `goldLevel?`, `goldL5Bonus?`, `gamGoldLevel?`, `gamSilverLevel?`, `gamSilverAgeGroup?`, `gamBonusIds?`, `gamA1BonusEnabled?`, `gamPhNoPommels?`, `gamNationalExtraBonus?`, `vaultGroup? (1..5)`, `vaultGroupName?`, `manualDScore?`, `useManualDScore?`, `slots[]` (`slotId`, `skillId`, `order`, `selectedAlternativeIndex?`, `boundCopSkillIds?`, `colJFaultOrFall?`, `connectedToNext?`, `autoConnectionBonus?`, `manualConnectionOverride? { enabled, value }`), `notes`, `isArchived`, `updatedAt` |
| `RoutineAttempt` | `id`, `date`, `loggedAt`, `apparatus`, `routineId?`, `routineType (FULL\|HALF\|LONG)`, `nailed`, `landing?`, `execution? (1..5)`, `environmentTag?`, `notes?` |
| `VaultAttempt` | `id`, `date`, `loggedAt`, `vaultRoutineId?`, `vaultName?`, `vaultGroup?`, `dValue?` (snapshot of the saved vault at log time), `nailed`, `landing?`, `execution?`, `environmentTag?`, `notes?` |
| `SkillAttempt` | `id`, `date`, `loggedAt`, `apparatus`, `skillId`, `nailed`, `learningStatus?` (recorded at log time or backfilled on phase change), `landing?` / `execution?` (only when `skill.hasLanding`), `environmentTag?`, `notes?` |
| `PrepCategory` | `id`, `nameEn`, `nameIt?`, `icon (PrepIconId)`, `tone (PrepTone, 13 values)`, `isBuiltin?`, `order` (7 built-in + custom categories) |
| `PrepPlan` | `id`, `categoryId`, `name`, `mode ('SIMPLE'\|'TIMED'\|'SETS_REPS'\|'TABATA'\|'CIRCUIT'\|'DURATION_FOCUS')`, `items[]` (`PrepExerciseItem` with optional `restAfterExerciseSeconds`, `sets[]` of `PrepSet`), `tabata?`, `circuit?`, `durationMinutes?`, `notes?`, `groupIds?` (`string[]`, Coach group tags), `isArchived`, `updatedAt` |
| `PrepLog` | `id`, `date`, `loggedAt`, `categoryId`, `planId?`, `title`, `mode`, `items[]` (per-set `PrepSet` execution fields: `status`, `achievedReps`, `achievedHoldSeconds`, `actualWeightKg`, `note`), `tabata?`, `circuit?`, `durationMinutes?`, `notes?` |
| `TrainingDayMeta` (daily log) | `date`, `totalDurationMinutes?`, `apparatusDurations?`, `energyBefore?`, `satisfaction?`, `soreness?` (1..5), `sorenessAreas?[]`, `dayNotes?` |
| `Competition` | `id`, `name`, `date`, `location?`, `discipline`, `category`, `goldLevel?`, `gamGoldLevel?`, `gamSilverLevel?`, `competitionContext (INDIVIDUAL\|TEAM)`, `events[]`, `allAroundTotal`, `allAroundPlacement?` |
| `CompetitionEvent` | `apparatus`, `dScore?`, `eScore?`, `neutralDeduction?`, `finalScore?`, `fallCount`, `placement?`, `routineMode (NONE\|SAVED\|MODIFIED\|AD_HOC)`, `routineId?`, `skillOverrides[]` (`slotId`, `skillId`, `status`), `vaults?` (1 or 2 entries: `vaultRoutineId?`, `dScore?`, `eScore?`, `neutralDeduction?`, `score?`), `notes?` |
| `DayPlan` | `date` (`YYYY-MM-DD`), `isRest`, `sessions[]` (`id`, `name`, `durationMinutes`, `isDurationManual?`, `blocks[]` of `APPARATUS` with optional `done`, or unified `PREP` blocks) |
| `WeekPlanMeta` | `weekStart` (`YYYY-MM-DD`), `targetSessions?`, `targetConditioningSessions?`, `extraTargetByRoutineKey?`, `extraTargetBySkillKey?`, `weeklyOnlyRoutines?`, `weeklyOnlySkills?` |
| `PlanTemplate` | `id`, `name`, `discipline`, `shape ('N_DAYS'\|'WEEKDAYS')`, `days[]` (`label`, `weekday?`, `sessions[]`), `updatedAt` |
| `FocusTabataPreset` | `id`, `name`, `workSeconds`, `restSeconds`, `rounds`, `prepSeconds`, `earlyStartSeconds?` (`0\|1\|2\|3`) |
| `FocusCounterLog` | `id`, `date`, `loggedAt`, `count`, `note?` |
| `FocusChallengeLog` | `id`, `date`, `loggedAt`, `title`, `mode ('FIXED_ATTEMPTS'\|'TARGET_NUMBER'\|'TIMED')`, `rankingRule`, `results[]` (`participantId`, `name`, `attempts[]`, `rank`, `metricValue`), `note?` |

### Coach Mode Entities (`src/types/coach.ts`)

| Entity | Fields |
| --- | --- |
| `CoachPerson` | `id`, `name`, `initials`, `role`, `tone`, `isMe`, `hourOverrides?` (by `WeekdayKey` or `YYYY-MM-DD`, decimal or `HH:mm-HH:mm`), `updatedAt` |
| `CoachCategory` | `id`, `name`, `isBuiltin?` (`senior`, `junior`), `order`, `updatedAt?` |
| `CoachPlace` | `id`, `name`, `tone?`, `order`, `updatedAt?` |
| `CoachGroup` | `id`, `name`, `discipline ('MAG'\|'WAG'\|'BOTH')`, `categoryIds[]`, `tone`, `coachIds[]`, `defaultPlaceId?`, `trainingDays[]`, `startTime`, `endTime`, `subgroups[]` (`id`, `name`, `short`, `defaultCoachId?`), `updatedAt` |
| `CoachAthlete` | `id`, `name`, `discipline ('MAG'\|'WAG')`, `categoryId?`, `groupIds[]`, `subgroupByGroup` (`Record<groupId, subgroupId?>`), `skillsToLearn[]` (`id`, `apparatus`, `name`, `status`, `notes?`), `notes`, `updatedAt` |
| `CoachInjury` | `id`, `athleteId`, `title`, `restrictedApparatus[]`, `fromDate`, `toDate?`, `notes?`, `archived`, `updatedAt` |
| `CoachAttendanceRecord` | `id` (`<date>:<groupId>:<athleteId>`), `date`, `groupId`, `athleteId`, `status ('PRESENT'\|'ABSENT'\|'LATE')`, `updatedAt` |
| `CoachNote` | `id`, `date`, `loggedAt`, `groupId`, `athleteId?`, `text`, `updatedAt` |
| `CoachRecurringPlan` | `id` (`<groupId>:<weekday>`), `groupId`, `weekday`, `isRest`, `sessions[]` (`CoachPlannedSession[]`), `updatedAt` |
| `CoachDayPlan` | `id` (`<date>:<groupId>`), `date`, `groupId`, `isRest`, `sessions[]` (`CoachPlannedSession[]`), `updatedAt` |
| `CoachPlanTemplate` | `id`, `name`, `groupId?`, `weeksCount`, `days[]` (`weekIndex`, `weekday`, `isRest`, `sessions[]`), `updatedAt` |

Schedule↔Plan resolution (`src/utils/coachSchedule.ts`): `resolveEffectiveGroupDay()` checks `coachDayPlans` override -> `coachRecurringPlans` weekday base -> `group.trainingDays` default skeleton. `CoachPlannedBlock` supports `splitBySubgroup` (`bySubgroup` map) and per-block/per-subgroup `coachIdOverride`. Coach hours (`src/utils/coachHours.ts`) merge overlapping intervals and respect date/weekday manual overrides. Coach stats (`src/utils/coachStats.ts`) derive Attendance %, Injury recovery, Planned Apparatus/Prep hours, and Coached hours.

Enumerations: `Landing = STUCK | SMALL_STEP | BIG_STEP | BIG_ERROR | FALL`; `EnvironmentTag = COMP_SURFACE | SOFT_MAT | FOAM_PIT | SPOTTED | IN_ROUTINE`; `ElementIconId = SALTO | TWIST | STRENGTH | SWING | CIRCLE | FLIGHT | DANCE | DISMOUNT`; `SorenessArea = WRISTS | SHOULDERS | ELBOWS | LOWER_BACK | UPPER_BACK | HIPS | KNEES | ANKLES` (plus `NECK | ARMS | FEET` built-in icons in `BodyPartIcon.tsx` and user-defined areas in `Settings.sorenessAreas`). Apparatus ids are the 10 FIG/FGI codes (`FX PH SR VT PB HB UB SB BB MT`); Italian codes and contextual aliases (`Fungo`, `Cavallo senza maniglie`, `Sbarra bassa`) are display only.

## Unified attempts and grouping (`src/utils/attempts.ts`)

`unifiedAttempts(state)` maps the three stores to `UAttempt { kind: 'routine'|'vault'|'skill', targetId, apparatus, scorable, ... }`, oldest first. `scorable` is true for routines, vaults and skills with `hasLanding`.

`groupKey(a)`:

- routine -> `routine:<routineId>:<routineType>` (lengths never merge),
- vault -> `vault:<vaultRoutineId>`,
- skill -> `skill:<skillId>`.

The environment is not part of the key, so environments merge and each attempt shows its own tag.

## Nailed rule

Base rule: no fall, `nailed === true`. Two stricter, combinable conditions (`NailedFilter`): `scoreMin4` (`execution >= 4`) and `stuckOnly` (`landing === 'STUCK'`). They apply only to **scorable** attempts; a skill without a landing is judged on ✓ / ✗ alone. The profile's `defaultNailedRule` only pre-selects the conditions when Stats opens.

## Scores

- Event final = `D + E − neutral deduction` as soon as D and E are entered; the field stays editable (a final can be entered alone).
- VT with two vaults: each vault's score the same way, event final = their average; with one vault the event mirrors that vault.
- All-Around total = sum of the event finals.
- `routineMode`: `NONE` without a routine, `SAVED` with one, `MODIFIED` when at least one per-meet skill override deviates from Credited. Only deviations are stored. `AD_HOC` is typed for the future and not produced by the v1 UI.

## Coach Music (`src/types/coach.ts`)

- **`CoachMusicTrack`:** `id`, `title`, `mimeType`, `durationSeconds`, `sizeBytes`, optional `nativeFilePath` (Android `filesDir/audio/<id>.<ext>`), `createdAt`.
- **`CoachMusicFolder`:** `id`, `name`, `tone`, `createdAt`, `updatedAt`.
- **`CoachMusicAssignment`:** `id`, `trackId`, `targetType` (`'GYMNAST' | 'PREP_PLAN' | 'FOLDER'`), `targetId`, `trimStartSec`, `trimEndSec`, `leadInSilenceSec`, `isPrimary?`, `archived` (per-assignment), `order`, `addedAt`. Raw audio binaries are never stored in `AppState` or JSON backups.

## Stats (`src/utils/stats.ts`)

Week = the last 7 days, Month = the last 30 days (both include today), Custom = the chosen dates; the comparison period is the same length immediately before. Routine filters by length apply to `routine` attempts only (vaults have no length). Training time comes from the daily logs: a day counts its whole-session value, or the sum of its per-apparatus minutes when no session value exists; the remainder not assigned to an apparatus is shown as *Other*.
