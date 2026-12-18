# File map: utilities, data, storage and engine

> **Scope:** `src/utils/`, `src/data/`, `src/storage/`, `src/engine/`.
>
> **Read when:** you look for a helper, a registry or the persistence code.
>
> **Related:** [file map index](README.md), [../data-model.md](../data-model.md), [../storage-and-privacy.md](../storage-and-privacy.md)

| File | Role |
| --- | --- |
| `utils/attempts.ts` | `UAttempt`, `AttemptIndex`, `getAttemptIndex`, `unifiedAttempts`, `findAttempt`, `groupKey`, `groupAttempts`, `NailedFilter`, `filterFromRule`, `countsAsNailed`, `hitRate`, `targetLabel`, `skillLabel`, `lastLoggedByTarget`, `yesterdaySuggestions`. |
| `utils/stats.ts` | `resolveRange`, `previousRange`, `inRange`, `rate`, `dailyRates`, `splitAttempts`, `trainingTime`, `wellness`, `StatsFilters`. |
| `utils/itemStats.ts` | Item-level Quick Stats aggregations (`filterItemAttempts`, `computeAttemptQuickStats`, `computePrepPlanQuickStats`). |
| `utils/dates.ts` | Day keys, `DateRange`, `normalizeDateRange`, `isDateInRange`, `shiftDay`, `rangeDays`, `formatDay`, `formatMonth`, `weekdayKeyOf`, `weekdayLabels`, `timeOf`, `formatDateTime`, `isoAt`, `nowOn`, `formatMinutes`. |
| `utils/search.ts` | `normalize`, `matches` (with bounded Damerau-Levenshtein typo/transposition tolerance and prefix matching), `canonicalizeSkillTokens`, `computeAthleteDifficultyProfile`, `rankSkillCandidates` (Damerau-Levenshtein typo/transposition tolerance, fuzzy prefix/subsequence matching, and relaxed multi-token partial fallback), `fmt`, `initialsOf`, `parseNum`, `round3`, `formatScore`. |
| `data/copCatalog.ts` | Lazy in-memory cached loader for `cop-mag-2025.json` / `cop-wag-2025.json` (`loadCopCatalog`, `getCachedCopSkill`, `toSkill`). |
| `data/silverCatalog.ts` | Complete FGI Silver GAF 2026 element catalog (LA–LD × VT/UB/BB/FX) and level/age/vault spec helpers (`SILVER_GAF_2026_SKILLS`, `parseSilverLevel`, `buildSilverLevelId`, `formatSilverLevelLabel`, `isSilverLevelAllowedForAge`, `getSilverVaultSpec`, `getSilverSkillsForApparatus`, `getSilverSkillById`). |
| `utils/themes.ts` | Theme registry (`THEMES`, `THEME_LIST`), `resolveMode` (`light`/`lite-dark`/`dark`), `applyTheme`. |
| `utils/spring.ts` | Damped spring CSS `linear()` curve generator (`SPRING`, `applyMotionTokens`, `getMotionConfig`, `prefersReducedMotion`) plus shared swipe gesture constants and scroll-conflict helpers (`SWIPE_LOCK_DISTANCE`, `SWIPE_LOCK_RATIO`, `SWIPE_FOLLOW`, `SWIPE_COMMIT_MIN`, `SWIPE_FLICK_SPEED`, `SWIPE_FLICK_MIN`, `swipeCommitDistance`, `hasScrollableHorizontalAncestor`). |
| `utils/haptics.ts` | Optional tactile haptic feedback helper (`haptic`, `setHapticsEnabled`) gated by user setting. |
| `utils/undoRemoval.ts` | 2-second `useSyncExternalStore` Undo queue (`offerRemovalUndo`, `undoRemoval`, `dismissRemoval`). |
| `utils/useHideOnScroll.ts` | Shared `useHideOnScroll()` hook used by `ActionDock` and `Header` floating tab pill. |
| `utils/toggleIconHold.ts` | Global pointer hold-to-peek (~350 ms) controller for `[data-toggle-hold-label]` icon toggles. |
| `utils/usePointerReorder.ts` | Touch-friendly Pointer Events drag-and-drop reordering hook for grip handles (multi-step, edge auto-scroll, two-finger scroll). |
| `utils/widgetResizeSnap.ts` | Half-mode widget resize drag tracking and STRIP/HALF/FULL snap velocity resolution (`createWidgetResizeDrag`, `stepWidgetResizeDrag`, `resolveWidgetResizeSnap`). |
| `utils/useWidgetPaneResize.ts` | Shared pointer drag-resize controller (`useWidgetPaneResize`) for Half-mode floating widget panes (`FocusWorkspace` and `CoachWidgetsPane`), handling snap hints, GPU `<main>` shift, and spring settle animations. |
| `utils/scrollToTile.ts` | Tile/day scroll helper (`scrollToTileTop`) and synchronized rAF expand-to-focus scrolling (`scheduleScrollToBlockFocus`, `scheduleExpandScroll`, `ScrollFocusAlign`) for pages and `[data-dialog-scroll]` modals. |
| `utils/useLocale.ts`, `utils/useInView.ts` | Reactive lazy locale hook (`useLocale`) and `IntersectionObserver` artwork deferral (`useInView`). |
| `utils/useUnsavedGuard.ts` | Draft dirty-state hook used with `Modal`'s 3-action unsaved-changes confirmation. |
| `utils/useInfiniteSlice.ts` | Shared `IntersectionObserver` infinite-slice pagination hook (`useInfiniteSlice`) with render-time reset key. |
| `utils/planResolvers.ts` | Shared plan routine/skill name resolver builder (`createPlanNameResolvers`, `PlanNameResolvers`). |
| `utils/planning.ts` | Pure planning helpers: week math, target keys, attempt matching, `summarizeDayPlan`, `aggregateWeekPlan`, cloning, generic slot collection & template application. |
| `utils/coachSchedule.ts` | Pure Coach Schedule↔Plan single-source-of-truth resolver (`resolveEffectiveGroupDay`), recurring propagation, block upserts/deletes, session time-shifting (`shiftCoachSessionTimes`), cross-group block moving (`moveCoachBlockBetweenGroups`), multi-select filter/live-now helpers, templates, copy past week, and live rotation matching. |
| `utils/coachScheduleSplit.ts` | Unlimited-lane Coach split helpers (`getBlockSubgroupLanes`, `createSplitBlock`, `addSplitLane`, `updateSplitLane`, `removeSplitLane`). |
| `utils/coachClock.ts` | Live time-of-day minutes hook (`useNowMinutes`) polling every 30s while active. |
| `../context/coachUndoActions.ts` | Targeted record-level snapshots & pure inverse Undo bundles for Coach deletions (Injury, Athlete, Group, Person, Music Assignment/Folder, Schedule Block, Place via `snapshotCoachPlaceDelete`/`restoreCoachPlaceBundle`, and Category via `snapshotCoachCategoryDelete`/`restoreCoachCategoryBundle`; also in [app-shell.md](app-shell.md)). |
| `utils/useCoachScheduleDrag.ts` | Grip-handle pointer drag-and-drop hook for moving Coach Schedule blocks within and across groups (with subgroup split adaptation, defaulting to `DAY` override synced with Plan). |
| `utils/coachHours.ts` | Auto-calculated Coach gym hours (`computeCoachDayHours`, `computeCoachRangeHours`, `mergeMinuteIntervals`, `parseHourOverride`). |
| `utils/coachStats.ts` | Coach Stats aggregations (`computeAttendanceStats`, `computeInjuryStats`, `computePlannedHoursStats`, `computeCoachedHoursStats`). |
| `data/coachDefaults.ts`, `data/coachDemoData.ts`, `data/coachTourPreview.ts` | Built-in Coach categories, default places, Coach settings defaults, deterministic `buildCoachDemoState()`, and pure read-only `getCoachTourPreview()`. |
| `data/prepCategories.ts` | `BUILTIN_PREP_CATEGORIES`, `PREP_ICONS`, `PREP_TONES`, `prepCategoryName`, `sortPrepCategories`. |
| `utils/expandedStore.ts` | Granular `useSyncExternalStore` tile/card expansion store (`isTileExpanded`, `setTileExpanded`, `toggleTileExpanded`, `useTileExpanded`), persisted via `uiState.ts`. |
| `utils/pagePosition.ts` | Tiny store of the fractional page position during a swipe. |
| `utils/ids.ts`, `utils/cn.ts`, `utils/android.ts` | UUIDs, class-name join, `isAndroidApp()`. |
| `utils/fileExport.ts` | Cross-platform `saveLocalFile`, `shareLocalFile`, `canShareFile`, `formatBytes`, `formatStorageBytes`, `withSize`, `arrayBufferToBase64`, `blobToBase64`, and Android `KoheiExport` recovery helpers. |
| `utils/backup.ts` | Versioned `kohei-backup` envelope (with `accounts?: { gymnast?, coach? }`), `parseBackupJson` + migration, `detectBackupConflicts`, `mergeAppStates`, `formatProfileSummary`, `mergeConflictSummaries`, `buildScopedBackupPayload`, UI pref whitelist, `shouldShowBackupReminder`. |
| `utils/mediaPath.ts` | `sanitizeLocalMediaPath()` restricts dynamic skill SVG paths to local relative `./cop-media/*.svg` paths. |
| `utils/xlsxWriter.ts` | Zero-dependency OOXML `.xlsx` workbook writer (uses `buildZip` from `utils/zipStore.ts`): `Cell`, `Row`, `Sheet`, `quoteSheet`, `sanitizeSheetName`, `buildWorkbook`. |
| `utils/excelExport.ts` | Kohei dataset `.xlsx` exporter (uses `utils/xlsxWriter.ts`), `buildExcelExport`, `countExcelRecords`. |
| `utils/prep.ts` | `PREP_PLAN_MODES`, `computePrepDurationMinutes`, per-set execution helpers, `extractNextFlexibleTabataRun(items, startExerciseIndex?)`, `isPrepPlanCompleted`, and `buildUnifiedPrepDayEntries`. |
| `utils/pwaInstall.ts` | `beforeinstallprompt` capture, `isStandaloneApp()`, `isIosDevice()`, `detectInstallTarget()`, `promptInstall()`, `usePwaInstallState()`. |
| `data/apparatus.ts` | `APPARATUS` (codes and names per language), `DISCIPLINE_APPARATUS`, `apparatusForCoachDiscipline`, `getContextualApparatusAlias`, `VAULT_GROUPS`, `ROMAN`, the enumerations as arrays, `STATUS_TONE`, `GYMNAST_TABS`, `COACH_TABS`, `TABS`, `TAB_TONE`. |
| `data/demoData.ts` | `buildDemoState()`: the sample diary (custom entries only, deterministic). |
| `storage/idb.ts`, `storage/tabSync.ts` | IndexedDB wrapper (`DB_VERSION = 6`, `closeDb()`), Gymnast + Coach + `audioBlobs` binary stores, and `BroadcastChannel` cross-tab sync (`tabSync.ts`). |
| `storage/audioStore.ts` | Platform-abstracted audio binary storage (`audioBlobs` IDB on Web/PWA, `KoheiMusicImport` filesDir on Android APK, PWA share inbox consumer). |
| `utils/musicQueue.ts` | Pure Coach Music queue builders (`buildGymnastGroupQueue`, `buildPrepPlanQueue`, `buildFolderQueue`), auto-advance vs. gymnast cue-next, song swap, and audio time/duration formatters (`formatAudioPlayhead`, `formatAudioDuration`, `formatAudioTenths`). |
| `utils/musicImportLogic.ts` | Draft import state helpers, batch folder naming, and sticky group memory for multi-track imports. |
| `utils/musicPlayer.ts` | Unified Web `HTMLAudioElement` + `MediaSession` and Android `KoheiMusicPlayer` engine with lead-in silence, trim bounds, and delayed start. |
| `utils/zipStore.ts` | Zero-dependency PKZIP STORE writer and bounded STORE/DEFLATE reader for Music Bundles with Zip Slip and size-cap enforcement. |
| `utils/musicBundle.ts` | Dedicated `.zip` Music Bundle export/import planner with track deduplication, ID/name matching, and unmatched fallback folder. |
| `storage/repository.ts` | `loadState`, `persistState` (reference diff), `flushPersistence`, `listProfiles`, `loadStateForProfile`, `saveProfileState`, `switchActiveProfile`, `wipeStorage`, `getStorageInfo`, localStorage fallback. |
| `storage/migrations.ts` | `SCHEMA_VERSION`, `MIGRATIONS`, `migrate`. |
| `storage/bootCache.ts` | `kohei_boot` read / write / clear. |
| `storage/storeRegistry.ts` | `STORE_REGISTRY` (every persisted `AppState` entity store: `keyField` + `domain`), `ENTITY_STORES`, `recordKey()`, `createEmptyEntityArrays()`. Dependency-free; consumed by `idb.ts`, `repository.ts`, `migrations.ts`, `appStorage.ts` and `utils/backup.ts`. |
| `storage/emergencyBackup.ts` | `buildEmergencyBackup()`: context-free backup for the ErrorBoundary (`loadState()` -> backup envelope, else raw IndexedDB dump, else raw `kohei_state_fallback`). |
| `storage/uiState.ts` | `kohei_ui_state` persistence for active tab, expanded tiles, `stats` (Stats filters/timeframe/apparatus), and `coachFilters` (Coach Schedule multi-select & layout filters); both `stats` and `coachFilters` persist in `kohei_ui_state` and JSON backups. |
| `storage/focusSession.ts` | `kohei_focus_session` persistence for active Focus Mode session across sleep/reloads, plus `kohei_coach_widgets` (`readPersistedCoachWidgets`, `writePersistedCoachWidgets`, `clearPersistedCoachWidgets`, `normalizeTabataConfig`). |
| `utils/focusTimers.ts`, `focusTimerRunner.ts`, `focusFlexRunner.ts`, `focusChallenge.ts`, `focusChallengeRunner.ts`, `focusAudio.ts`, `focusWakeLock.ts`, `focusNative.ts` | Pure Focus Timer/Tabata math, shared timer & Flexible Tabata cue/reconciliation runners (`stepTimerCuesAndReconcile`, `stepFlexTabataCuesAndReconcile`, `applyToggle*`), Challenge ranking/navigation + pure Challenge/Counter reducers (`applyStartChallenge`, `applyToggleChallengeTimed`, `applyLogChallengeValue`), Web Audio cues, Screen Wake Lock controller, and Capacitor Android `FocusMode` native bridge. |
| `utils/focusClock.ts` | Shared live clock `useSyncExternalStore` factory (`createLiveClockStore`) for Focus timers and Challenge clocks. |
| `utils/focusPresetActions.ts` | Pure Countdown/Tabata preset mutators and 2s Undo removal helpers (`addCountdownPresetState`, `removeCountdownPresetWithUndo`, `saveTabataPresetState`, `deleteTabataPresetWithUndo`). |
| `utils/focusFlexHook.ts` | Extracted Flexible Tabata React hook (`useFocusFlexTabata`, `FlexRunnerCallbacks`, `FlexStopEarlySignal`). |
| `utils/focusCounterChallengeHook.ts` | Extracted Focus Counter & Challenge React hook (`useFocusCounterChallenge`) with 2s Undo for SUM entries. |
| `engine/dscore/index.ts` | Pure FIG 2025-2028 D-score engine (`calculateDScore`, `effectiveDScore`, `validateTwoVaults`, `DSCORE_ENGINE_VERSION`). |
| `engine/dscore/constants.ts`, `selection.ts`, `elementGroups.ts`, `connections.ts`, `vault.ts`, `silver.ts`, `eccellenza.ts`, `goldBase.ts`, `goldAvanzato.ts`, `gamGold.ts`, `gamSilver.ts` | Letter values, Top-8/strength/dance-acro selection, MAG/WAG EG/CR & dismount bonus, CV/SB chains, VT rules, pure FGI Silver GAF 2026, Eccellenza (`LE3`/`LE` Base & Avanzato), Gold Base (`L3`–`L5`), Gold Avanzato (`L1`–`L5`), and GAM Gold (`A1`–`A6`) / Silver (`LA`–`LC`, Eccellenza) D-score & deduction engines + L1 Individual AA drop rule (`computeCompetitionAllAround`). |
| `data/fgiLevels.ts`, `data/fgiCatalogLoader.ts`, `data/goldBaseCatalog.ts`, `goldAvanzatoCatalog.ts`, `goldAvanzatoDataL12.ts`, `goldAvanzatoDataL35.ts`, `gamGoldCatalog.ts`, `gamSilverCatalog.ts` | Pure FGI level helpers (`fgiLevels.ts`), lazy async loader (`fgiCatalogLoader.ts`), and FGI 2026 Gold Base (`L3`–`L5`), Gold Avanzato (`L1`–`L5`), GAM Gold (`A1`–`A6`), and GAM Silver (`LA`–`LC`, Eccellenza) element catalogs. |
