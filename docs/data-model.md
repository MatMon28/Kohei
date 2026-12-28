# Data model

> **Scope:** the entities of `src/types/` (`index.ts` barrel + domain slices), how attempts are grouped, scoring rules, and how stats are derived.
>
> **Read when:** you add a field, change grouping or scoring rules, or need to know which store a value lives in.
>
> **Related:** [storage-and-privacy.md](storage-and-privacy.md), [architecture.md](architecture.md), [known-gaps.md](known-gaps.md)

Conventions: UUID ids, `YYYY-MM-DD` local day keys, ISO timestamps. Schemas are **atomic** (one record per logged attempt, grouped only in the UI) and CoP-ready, so catalogues and rules plug in without destructive migrations.

## Entities

| Entity | Fields |
| --- | --- |
| `GymnastProfile` (`AppProfile`) | `id`, `role? ('GYMNAST'\|'COACH')`, `name`, `discipline (MAG\|WAG)`, `regionalProgram? ('FGI'\|'NONE')`, `category (SENIOR\|JUNIOR\|ALLIEVE)`, `language (en\|it)`, `defaultNailedRule?` (retained legacy field), `track? (GOLD\|SILVER)`, `silverLevel?`, `silverAgeGroup?`, `goldProgram?`, `goldLevel?`, `gamGoldLevel?`, `gamSilverLevel?`, `gamSilverAgeGroup?`, `onboardingCompleted` |
| `Settings` | `profileId` (in `settings` IDB key), `theme`, `monoHue`, `colorMode ('light'\|'lite-dark'\|'dark'\|'system')`, `animationStyle ('normal'\|'fast')`, `hapticsEnabled`, `weekStartsOnMonday`, `trainingDockButtons[]` (ordered, max 6; apparatus ids, `'DAILY_LOG'`, `'PREP:<categoryId>'`), `prepDockButtons?`, `hiddenPrepCategories?`, `recentPrepCategories?`, `recentPrepModes?`, `visiblePrepCategories[]` (default `['conditioning']`), `hiddenApparatus?` (`Apparatus[]`), `showDailyLog?` (default `true`), `trainingTileLayout?` (`'GRID'\|'LIST'\|'EXPANDED'`, default `'GRID'`), `planBlockTapBehavior?` (`'ADD'\|'TOGGLE'`), `defaultSessionDurationMinutes` (120), `defaultApparatusDurationMinutes`, `weekdayScheduleDefaults?`, `sessionNameDefaults?`, `lastLogPreferences`, `focusTimerPresets?` (`number[]`, default `[30, 60, 120, 300]`), `lastPrepExerciseDefaults?`, `focusTabataPresets?`, `focusLastTabataConfig?`, `focusLastChallengeSetup?`, `focusMode?` (`{ enabledWidgets, hideDockInFull, androidPinScreen, androidDnd }`), `coach?` (`{ enabledWidgets, defaultBlockMinutes, lastSplitCount?, showAthleteNotesOnTile?, groupMode?: { pinHash?, recoveryQuestion?, recoveryAnswerHash?, pin? (legacy, auto-upgraded), lockApparatusTab, keepScreenAwake, androidPinScreen, lastGroupId? } }`), `coachMusicPageEnabled?`, `pageOrder?` (`TabId[]`), `hiddenPages?` (`TabId[]`), `coachGymnastMusicOrder?`, `sorenessAreas?`, `recentSorenessAreas?`, `lastBackupAt?`, `backupReminderDismissedAt?` |
| `LastLogPreferences` | `byApparatus[apparatus] = { kind: 'ROUTINE'\|'SKILL', targetId? }`, `byTarget[targetId] = { routineType?, environmentTag? }`, `byPrepCategory?[categoryId] = { planId? }` |
| `Skill` | `id`, `source (CUSTOM\|COP_2025_2028\|FGI_SILVER_2026\|FGI_GOLD_BASE_2026\|FGI_GOLD_AVANZATO_2026\|FGI_GAM_GOLD_2026\|FGI_GAM_SILVER_2026)`, `discipline`, `apparatus`, `codeNumber?`, `elementGroup? (1..6)`, `nameEn`, `nameIt?`, `eponym?`, `difficultyLetter? (A..J)`, `difficultyValue?`, `isDismount?`, `hasLanding` (editable only for `CUSTOM`), `shorthandSvgPath (string\|null)`, `skillImagePath? (string\|null)`, `customIconId?`, `copMeta?`, `silverMeta?`, `goldBaseMeta?`, `goldAvanzatoMeta?`, `gamMeta?`, `tags[]`, `createdAt` |
| `LearningSkill` | `id`, `skillId`, `customName?`, `selectedAlternativeIndex?`, `status (WISHLIST\|LEARNING\|COMPETITION_READY\|ARCHIVED)`, `environmentTags[]`, `notes` |
| `Routine` (also saved vaults) | `id`, `name`, `discipline`, `regionalProgram?`, `category`, `apparatus`, `isVault`, `track?`, `silverLevel?`, `silverAgeGroup?`, `goldProgram?`, `goldLevel?`, `goldL5Bonus?`, `gamGoldLevel?`, `gamSilverLevel?`, `gamSilverAgeGroup?`, `gamBonusIds?`, `gamA1BonusEnabled?`, `gamPhNoPommels?`, `gamNationalExtraBonus?`, `vaultGroup? (1..5)`, `vaultGroupName?`, `manualDScore?`, `useManualDScore?`, `dScoreOverrides?` (`RoutineDScoreOverrides`: optional `dv`, `eg`, `cv`, `bonus`, `elementGroups?: Partial<Record<1\|2\|3\|4, number>>`, `vault1`, `vault2`), `slots[]` (`slotId`, `skillId`, `order`, `selectedAlternativeIndex?`, `boundCopSkillIds?`, `colJFaultOrFall?`, `connectedToNext?`, `autoConnectionBonus?`, `manualConnectionOverride? { enabled, value }`), `notes`, `isArchived`, `updatedAt` |
| `RoutineAttempt` | `id`, `date`, `loggedAt`, `apparatus`, `routineId?`, `routineType (FULL\|HALF\|LONG)`, `nailed`, `landing?`, `execution? (1..5)`, `environmentTag?`, `notes?` |
| `VaultAttempt` | `id`, `date`, `loggedAt`, `vaultRoutineId?`, `vaultName?`, `vaultGroup?`, `dValue?` (snapshot of the saved vault at log time), `nailed`, `landing?`, `execution?`, `environmentTag?`, `notes?` |
| `SkillAttempt` | `id`, `date`, `loggedAt`, `apparatus`, `skillId`, `nailed`, `learningStatus?` (recorded at log time or backfilled on phase change), `landing?` / `execution?` (only when `skill.hasLanding`), `environmentTag?`, `notes?` |
| `PrepCategory` | `id`, `nameEn`, `nameIt?`, `icon (PrepIconId)`, `tone (PrepTone, 13 values)`, `isBuiltin?`, `order` (7 built-in + custom categories) |
| `PrepPlan` | `id`, `categoryId`, `name`, `mode ('SIMPLE'\|'TIMED'\|'SETS_REPS'\|'TABATA'\|'CIRCUIT'\|'DURATION_FOCUS')`, `items[]` (`PrepExerciseItem` with optional `restAfterExerciseSeconds`, `sets[]` of `PrepSet`), `tabata?`, `circuit?`, `durationMinutes?`, `notes?`, `groupIds?` (`string[]`, Coach group tags), `isArchived`, `updatedAt` |
| `PrepLog` | `id`, `date`, `loggedAt`, `categoryId`, `planId?`, `title`, `mode`, `items[]` (`PrepExerciseItem & { done? }` plus per-set `PrepSet` execution fields: `status`, `achievedReps`, `achievedHoldSeconds`, `actualWeightKg`, `note`), `tabata?`, `circuit?`, `durationMinutes?`, `notes?` |
| `TrainingDayMeta` (daily log) | `date`, `totalDurationMinutes?`, `apparatusDurations?`, `energyBefore?`, `satisfaction?`, `soreness?` (1..5), `sorenessAreas?[]`, `notes?: DailyNote[]` (`id`, `date`, `loggedAt`, `text`, `pinned?`, `updatedAt`), `dayNotes?` (legacy) |
| `Competition` | `id`, `name`, `date`, `location?`, `discipline`, `regionalProgram?`, `category`, `goldLevel?`, `gamGoldLevel?`, `gamSilverLevel?`, `competitionContext (INDIVIDUAL\|TEAM)`, `trackRoutines?`, `trackingStartedAt?`, `events[]`, `allAroundTotal`, `allAroundPlacement?` |
| `CompetitionEvent` | `apparatus`, `dScore?`, `eScore?`, `neutralDeduction?`, `finalScore?`, `fallCount`, `placement?`, `routineMode (NONE\|SAVED\|MODIFIED\|AD_HOC)`, `routineId?`, `skillOverrides[]` (`slotId`, `skillId`, `status`, `downgradedTo?`), `vaults?` (1 or 2 entries: `vaultRoutineId?`, `dScore?`, `eScore?`, `neutralDeduction?`, `score?`), `notes?` |
| `DayPlan` | `date` (`YYYY-MM-DD`), `isRest`, `sessions[]` (`id`, `name`, `durationMinutes`, `isDurationManual?`, `blocks[]` of `APPARATUS` with optional `done`, or unified `PREP` blocks with optional `done`, `loggedId`) |
| `WeekPlanMeta` | `weekStart` (`YYYY-MM-DD`), `targetSessions?`, `targetConditioningSessions?`, `selectedApparatus?`, `selectedPrepCategories?`, `weeklyPrepPlans?`, `extraTargetByRoutineKey?`, `extraTargetBySkillKey?`, `weeklyOnlyRoutines?`, `weeklyOnlySkills?` |
| `PlanTemplate` | `id`, `name`, `discipline`, `shape ('N_DAYS'\|'WEEKDAYS')`, `days[]` (`label`, `weekday?`, `sessions[]`), `updatedAt` |
| `FocusTabataPreset` | `id`, `name`, `workSeconds`, `restSeconds`, `rounds`, `prepSeconds`, `earlyStartSeconds?` (`0\|1\|3\|5`) |
| `FocusCounterLog` | `id`, `date`, `loggedAt`, `count`, `mode? ('TAP'\|'SUM')`, `entries? (number[])`, `note?` |
| `FocusChallengeLog` | `id`, `date`, `loggedAt`, `title`, `mode ('FIXED_ATTEMPTS'\|'TARGET_NUMBER'\|'TIMED')`, `rankingRule`, `results[]` (`participantId`, `name`, `attempts[]`, `rank`, `metricValue`), `note?` |

### Coach Mode Entities (`src/types/coach.ts`)

| Entity | Fields |
| --- | --- |
| `CoachPerson` | `id`, `name`, `initials`, `role`, `tone`, `isMe`, `hourOverrides?` (by `WeekdayKey` or `YYYY-MM-DD`, decimal or `HH:mm-HH:mm`), `updatedAt` |
| `CoachCategory` | `id`, `name`, `isBuiltin?` (`senior`, `junior`), `order`, `updatedAt?` |
| `CoachPlace` | `id`, `name`, `tone?`, `order`, `updatedAt?` |
| `CoachGroupDaySession` | `id`, `startTime`, `endTime`, `name?` |
| `CoachGroup` | `id`, `name`, `discipline ('MAG'\|'WAG'\|'BOTH')`, `categoryIds[]`, `tone`, `coachIds[]`, `defaultPlaceId?`, `trainingDays[]`, `startTime`, `endTime`, `daySchedules?` (`Partial<Record<WeekdayKey, CoachGroupDaySession[]>>`, optional per-weekday multi-session overrides), `athleteOrder?` (`string[]`, custom within-subgroup gymnast order), `archived?`, `archivedAt?` (`YYYY-MM-DD`, stops default/recurring sessions on or after this date while preserving prior history), `subgroups[]` (`id`, `name`, `short`, `defaultCoachId?`), `isTemporary?`, `updatedAt` |
| `CoachAthlete` | `id`, `name`, `discipline ('MAG'\|'WAG')`, `categoryId?`, `groupIds[]`, `subgroupByGroup` (`Record<groupId, subgroupId?>`), `skillsToLearn[]` (`id`, `apparatus`, `name`, `status`, `notes?`), `notes`, `updatedAt` |
| `CoachInjury` | `id`, `athleteId`, `title`, `bodyParts?[]`, `restrictedApparatus[]`, `fromDate`, `toDate?`, `notes?`, `archived`, `updatedAt` |
| `CoachAttendanceRecord` | `id` (`<date>:<groupId>:<athleteId>`), `date`, `groupId`, `athleteId`, `status ('PRESENT'\|'ABSENT'\|'LATE')`, `updatedAt` |
| `CoachNote` | `id`, `date`, `loggedAt`, `groupId`, `subgroupId?`, `athleteId?`, `text`, `pinned?` (`boolean`), `updatedAt` |
| `CoachRecurringPlan` | `id` (`<groupId>:<weekday>`), `groupId`, `weekday`, `isRest`, `sessions[]` (`CoachPlannedSession[]`), `updatedAt` |
| `CoachDayPlan` | `id` (`<date>:<groupId>`), `date`, `groupId`, `isRest`, `sessions[]` (`CoachPlannedSession[]`), `updatedAt` |
| `CoachAthleteRecurringPlan` | `id` (`<groupId>:<athleteId>:<weekday>`), `groupId`, `athleteId`, `weekday`, `isRest`, `sessions[]` (`CoachPlannedSession[]`), `updatedAt` |
| `CoachAthleteDayPlan` | `id` (`<date>:<groupId>:<athleteId>`), `date`, `groupId`, `athleteId`, `isRest`, `sessions[]` (`CoachPlannedSession[]`), `updatedAt` |
| `CoachPlanTemplate` | `id`, `name`, `groupId?`, `sourceWeekStart?`, `weeksCount`, `days[]` (`weekIndex`, `weekday`, `isRest`, `sessions[]`), `updatedAt` |
| `CoachCompetition` | `id`, `groupId`, `name`, `date` (`YYYY-MM-DD`), `competitionContext ('INDIVIDUAL'\|'TEAM')`, `location?`, `notes?`, `participants[]` of `{ athleteId, status ('COMPETING'\|'MAYBE'\|'RESERVE') }`, `cancelGroupTraining?`, `updatedAt` |
| `CoachAthleteDiary` (`src/types/groupMode.ts`) | `id` (`=== athleteId`), `athleteId`, `skills[]`, `learningSkills[]`, `routines[]`, `routineAttempts[]`, `vaultAttempts[]`, `skillAttempts[]`, `prepLogs[]`, `dayMeta[]`, `counter?` (`FocusCounterState`), `lastLogPreferences?`, `updatedAt` |

Schedule↔Plan resolution (`src/utils/coachScheduleCore.ts`, re-exported by `src/utils/coachSchedule.ts`): `resolveEffectiveGroupDay()` suppresses regular training (returning `NONE` / rest) when a group competition on `date` sets `cancelGroupTraining: true`, and otherwise checks `coachDayPlans` override -> `coachRecurringPlans` weekday base -> previous-week inheritance / `group.trainingDays` default skeleton (`hasUnderlyingGroupTraining()` evaluates regular training ignoring competition `cancelGroupTraining` suppression); `resolveEffectiveAthleteDay()` checks `coachAthleteDayPlans` override -> `coachAthleteRecurringPlans` weekday override -> `resolveEffectiveGroupDay()` fallback (flattening split blocks to the athlete's subgroup when `coachAthletes` is provided); `resolveScheduleDayForGroup()` merges a group's plan with non-overlapping individual athlete plans (resolving collisions alphabetically). `CoachPlannedSession` carries optional `isDurationManual?`, and `CoachPlannedBlock` supports `splitBySubgroup` (`bySubgroup` map of `CoachSubgroupBlockDetail` with optional `laneName?`, `coachIdOverride?`, and `inlinePrepPlan?`), optional block-level `inlinePrepPlan?` (unsaved `PrepPlan` snapshot attached when imported without saving to `prepPlans`), plus per-block `coachIdOverride?` and `placeIdOverride?`. (Core planning helpers similarly live in `src/utils/planningCore.ts`, diary synthesis/extraction in `src/utils/coachGroupModeDiary.ts`, and GAM Silver sub-engines in `src/engine/dscore/gamSilver{Free,Eccellenza}.ts`.) Coach hours (`src/utils/coachHours.ts`) merge overlapping intervals and respect date/weekday manual overrides. Coach stats (`src/utils/coachStats.ts`) derive Attendance %, Injury recovery, Planned Apparatus/Prep hours (athlete-scoped via `resolveEffectiveAthleteDay` when filtered by athlete), and Coached hours.

Portable Coach plan sharing (`src/types/planShare.ts`): `SharedPlanBundle` (`format: 'kohei-plan'`, `version: 1`, `kind: 'COACH_PLAN'`, `exportedAt`, `scope: 'DAY'|'MULTI_DAY'|'WEEK'`, `sourceWeekStart`, `group`, `days[]`, `places[]`, `coaches[]`, `prepCategories[]`, `prepPlans[]`) serializes a group's shared days and referenced entities for serverless link (`KP1:`/`KP1U:`) and `.kohei-plan.json` file exchange, alongside import defaults/options types (`SharedPlanGroupTarget`, `SharedPlanEntityMapping`, `SharedPlanImportDefaults`, `SharedPlanImportOptions`, `SharedPlanImportResult`).

Enumerations: `Landing = STUCK | SMALL_STEP | BIG_STEP | BIG_ERROR | FALL`; `EnvironmentTag = COMP_SURFACE | SOFT_MAT | FOAM_PIT | SPOTTED | IN_ROUTINE`; `ElementIconId = SALTO | TWIST | STRENGTH | SWING | CIRCLE | FLIGHT | DANCE | DISMOUNT`; `SorenessArea = WRISTS | SHOULDERS | ELBOWS | LOWER_BACK | UPPER_BACK | HIPS | KNEES | ANKLES` (plus `NECK | ARMS | FEET` built-in icons in `BodyPartIcon.tsx` and user-defined areas in `Settings.sorenessAreas`). Apparatus ids are the 10 FIG/FGI codes (`FX PH SR VT PB HB UB SB BB MT`); Italian codes and contextual aliases (`Fungo`/`Funghetto`, `Cavallo senza maniglie`, `Sbarra bassa`) are display only.

## Unified attempts and grouping (`src/utils/attempts.ts`)

`unifiedAttempts(state)` maps the three stores to `UAttempt { kind: 'routine'|'vault'|'skill', targetId, apparatus, scorable, ... }`, oldest first. `scorable` is true for routines, vaults and skills with `hasLanding`.

`groupAttempts()` groups same-day attempts using internal key formula:

- routine -> `routine:<routineId>:<routineType>` (lengths never merge),
- vault -> `vault:<vaultRoutineId>`,
- skill -> `skill:<skillId>`.

The environment is not part of the key, so environments merge and each attempt shows its own tag.

## Consistency ("nailed") evaluation

Every logged attempt stores a boolean `nailed` (`✓` vs `✗`), which `utils/stats.ts` and `utils/itemStats.ts` evaluate directly for hit rates (`rate()` / `bucketRates()`). Scorable attempts (routines, vaults, and skills with `hasLanding`) additionally accept optional `execution` (1–5) and `landing` details. `GymnastProfile.defaultNailedRule` is retained as a legacy schema field for backward compatibility with older backups and is not actively filtered in the UI.

## Scores

- Event final = `D + E − neutral deduction` as soon as D and E are entered; the field stays editable (a final can be entered alone).
- VT with two vaults: each vault's score the same way, event final = their average; with one vault the event mirrors that vault.
- All-Around total = sum of the event finals — except WAG Gold Avanzato `AVANZATO_L1` `INDIVIDUAL` meets (`computeCompetitionAllAround()` in `src/engine/dscore/goldAvanzato.ts`), which drop the lower of `UB` / `SB` when both have scores.
- `routineMode`: `NONE` without a routine, `SAVED` with one, `MODIFIED` when at least one per-meet skill override deviates from Credited. Only deviations are stored. `AD_HOC` is typed for the future and not produced by the UI.

## Coach Music (`src/types/coach.ts`)

- **`CoachMusicTrack`:** `id`, `title`, `mimeType`, `durationSeconds`, `sizeBytes`, optional `nativeFilePath` (Android `filesDir/audio/<id>.<ext>`), `createdAt`.
- **`CoachMusicFolder`:** `id`, `name`, `tone`, `createdAt`, `updatedAt`.
- **`CoachMusicMark`:** `id`, `timeSec`, `label`.
- **`CoachMusicAssignment`:** `id`, `trackId`, `targetType` (`'GYMNAST' | 'PREP_PLAN' | 'FOLDER'`), `targetId`, `trimStartSec`, `trimEndSec`, `leadInSilenceSec`, `startBeep?`, `marks?` (`CoachMusicMark[]`), `isPrimary?`, `archived` (per-assignment), `order`, `addedAt`. Raw audio binaries are never stored in `AppState` or JSON backups.

## Stats (`src/utils/stats.ts`)

Week = the last 7 days, Month = the last 30 days (both include today), Custom = the chosen dates; the comparison period is the same length immediately before. `buildTimeBuckets()` groups series daily (`<= 31d`), weekly (`32..120d`), or monthly (`> 120d`). Routine filters by length apply to `routine` attempts only (vaults have no length). Training time comes from the daily logs (`trainingTimeBars()` supports `total`, `avgDay`, and `avgWeek`): a day counts its whole-session value, or the sum of its per-apparatus minutes when no session value exists; the remainder not assigned to an apparatus is shown as *Other*.
