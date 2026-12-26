# File map: storage, data, engine and utilities

> **Scope:** `src/storage/`, `src/data/`, `src/engine/`, and `src/utils/`.
>
> **Read when:** you look for persistence code, catalogs/registries, D-score math, or a pure helper/hook.
>
> **Related:** [file map index](README.md), [../data-model.md](../data-model.md), [../storage-and-privacy.md](../storage-and-privacy.md)

## Storage (`src/storage/`)

| File | Role |
| --- | --- |
| `storage/storeRegistry.ts` | `STORE_REGISTRY` (every persisted `AppState` entity store: `keyField` + `domain`), `ENTITY_STORES`, `recordKey()`, `createEmptyEntityArrays()`. Dependency-free; consumed by `idb.ts`, `repository.ts`, `migrations.ts`, `appStorage.ts`, and `utils/backup.ts`. |
| `storage/idb.ts`, `storage/tabSync.ts` | IndexedDB wrapper (`DB_VERSION = 8`, `closeDb()`), Gymnast + Coach (`coachAthleteDiaries`, `coachAthleteDayPlans`, `coachAthleteRecurringPlans`) + `audioBlobs` binary stores, and `BroadcastChannel` cross-tab sync (`tabSync.ts`). |
| `storage/repository.ts` | `loadStateDetailed`, `loadState`, `persistState` (reference diff), `flushPersistence`, `subscribePersistenceError`, `getPersistenceError`, `hasPendingWrites`, `retryPersistence`, `requestPersistentStorage`, `listProfiles`, `loadStateForProfile`, `saveProfileState`, `updateProfileSettings`, `deleteProfileData`, `switchActiveProfile`, `wipeStorage` (also clearing `PIN_LOCKOUT_KEY`, audio binaries, and share inbox), `getStorageInfo`, re-exports `clearAllAudioBinaries` & `clearShareInboxDb`, localStorage fallback. |
| `storage/migrations.ts` | Exports `SCHEMA_VERSION` and `migrate()` backed by internal `MIGRATIONS` upgrade steps. |
| `storage/bootCache.ts` | `kohei_boot` read / write / clear. |
| `storage/uiState.ts` | `kohei_ui_state` persistence (`readUiState`, `writeUiState`, `patchUiState`, `patchCoachFilters`, `clearUiState`, `sanitizeStatsUi`, `collectUiPreferences`, `applyUiPreferences`) for active tab, expanded tiles, `logDetailsExpanded`, `installGuideSeen`, legacy `seenPageTips`, `gymnastTour`, `seenGymnastPageTours`, `coachTour`, `coachQuickStartDismissed`, `seenCoachTours`, `stats`, and `coachFilters` (the last two + prefs also flow into JSON backups). |
| `storage/focusSession.ts` | `kohei_focus_session` persistence for active Focus Mode session, `kohei_coach_widgets` (`readPersistedCoachWidgets`, `writePersistedCoachWidgets`, `clearPersistedCoachWidgets`, `normalizeTabataConfig`), `kohei_group_mode_session` (`ALL_GROUP_WIDGET_IDS`, `createDefaultGroupModeSession`, `readGroupModeSession`, `writeGroupModeSession`, `clearGroupModeSession`) for PIN-locked Multi-Gymnast Group Mode, and `kohei_coach_pin_lockout` (`PIN_LOCKOUT_KEY`, `readPinLockoutRaw`, `writePinLockoutRaw`, `clearPinLockout`). |
| `storage/audioStore.ts` | Platform-abstracted audio binary storage (`audioBlobs` IDB on Web/PWA, `KoheiMusicImport` filesDir on Android APK, PWA share inbox consumer). |
| `storage/emergencyBackup.ts` | `buildEmergencyBackup()`: context-free backup for `ErrorBoundary` (`loadState()` -> backup envelope, else raw IndexedDB dump, else raw `kohei_state_fallback`). |

## Data & catalogs (`src/data/`)

| File | Role |
| --- | --- |
| `data/apparatus.ts` | `APPARATUS` (codes and names per language), `ALL_APPARATUS`, `DISCIPLINE_APPARATUS`, `apparatusForCoachDiscipline`, `getContextualApparatusAlias`, `VAULT_GROUPS`, `ROMAN`, enumerations as arrays, `STATUS_TONE`, `GYMNAST_TABS`, `COACH_TABS`, `getOrderedGymnastTabs`, `getVisibleGymnastTabs`, `getOrderedCoachTabs`, `getVisibleCoachTabs`, `TAB_TONE`. |
| `data/copCatalog.ts` | Lazy in-memory cached loader for `public/data/cop-mag-2025.json` / `cop-wag-2025.json` (`loadCopCatalog`, `getCachedCopSkill`, `toSkill`). |
| `data/fgiLevels.ts`, `data/fgiCatalogLoader.ts` | Pure FGI 2026 level helpers (`fgiLevels.ts`) and lazy async catalog loader (`fgiCatalogLoader.ts`). |
| `data/silverCatalog.ts` | Complete FGI Silver GAF 2026 element catalog (`LA–LE` × `VT/UB/BB/FX`) and level/age/vault spec helpers (`SILVER_GAF_2026_SKILLS`, `parseSilverLevel`, `buildSilverLevelId`, `formatSilverLevelLabel`, `isSilverLevelAllowedForAge`, `getSilverVaultSpec`, `getSilverSkillsForApparatus`, `getSilverSkillById`). |
| `data/goldBaseCatalog.ts`, `goldAvanzatoCatalog.ts`, `goldAvanzatoDataL12.ts`, `goldAvanzatoDataL35.ts`, `gamGoldCatalog.ts`, `gamSilverCatalog.ts` | FGI 2026 Gold Base (`L3`–`L5`), Gold Avanzato (`L1`–`L5`), GAM Gold (`A1`–`A6`), and GAM Silver (`LA`–`LC`, Eccellenza) element catalogs. |
| `data/prepCategories.ts` | `BUILTIN_PREP_CATEGORIES`, `PREP_ICONS`, `PREP_TONES`, `prepCategoryName`, `sortPrepCategories`. |
| `data/demoData.ts` | `buildDemoState()`: deterministic Gymnast sample diary (custom entries only). |
| `data/coachDefaults.ts`, `data/coachDemoData.ts`, `data/coachTourPreview.ts` | Built-in Coach categories, default places, Coach settings defaults, deterministic `buildCoachDemoState()`, and pure read-only `getCoachTourPreview()`. |
| `data/previewState.ts` | Ephemeral in-memory `AppState` builder (`buildPreviewState`, `PREVIEW_COP_ROUTINE_ID`) powering `?preview=` embedded live-app frames using real `buildDemoState()`, `buildCoachDemoState()`, real CoP/FGI catalogs, and in-memory Coach demo audio. |

## D-Score engine (`src/engine/dscore/`)

| File | Role |
| --- | --- |
| `engine/dscore/index.ts` | Pure FIG 2025-2028 CoP + FGI 2026 D-score dispatcher & exports (`calculateDScore`, `effectiveDScore`, `computeMeetRoutineDScore`, `validateTwoVaults`, `getSkillMap`, `DSCORE_ENGINE_VERSION`, plus re-exports of all FGI Silver, Eccellenza, Gold Base/Avanzato, GAM Gold/Silver calculators and `computeCompetitionAllAround`). |
| `engine/dscore/constants.ts`, `selection.ts`, `elementGroups.ts`, `connections.ts`, `vault.ts`, `silver.ts`, `eccellenza.ts`, `goldBase.ts`, `goldAvanzato.ts`, `gamGold.ts`, `gamSilver.ts`, `gamSilverFree.ts`, `gamSilverEccellenza.ts` | Letter values, Top-8/strength/dance-acro selection, MAG/WAG EG/CR & dismount bonus, CV/SB chains, VT rules, pure FGI Silver GAF 2026, Eccellenza (`LE3`/`LE` Base & Avanzato), Gold Base (`L3`–`L5`), Gold Avanzato (`L1`–`L5`), and GAM Gold (`A1`–`A6`) / Silver (`LA`–`LC`, Free, Eccellenza) D-score & deduction engines + L1 Individual AA drop rule (`computeCompetitionAllAround`). |

## Utilities (`src/utils/`)

| File | Role |
| --- | --- |
| `utils/attempts.ts` | `UAttempt`, `AttemptIndex`, `getAttemptIndex`, `unifiedAttempts`, `findAttempt`, `groupAttempts`, `targetLabel`, `skillLabel`, `lastLoggedByTarget`, `yesterdaySuggestions`. |
| `utils/stats.ts` | `resolveRange`, `previousRange`, `shiftedRange`, `buildTimeBuckets`, `rate`, `bucketRates`, `bucketPrepCompletion`, `prepBucketSeries`, `splitAttempts`, `trainingTime`, `trainingTimeBars`, `sorenessAreaLabel`, `wellness`, `wellnessBucketed`, `prepStats`, `StatsFilters`. |
| `utils/itemStats.ts` | Item-level Quick Stats aggregations (`filterItemAttempts`, `computeAttemptQuickStats`, `computePrepPlanQuickStats`). |
| `utils/dates.ts` | Day keys, `DateRange`, `normalizeDateRange`, `isDateInRange`, `shiftDay`, `rangeDays`, `formatDay`, `formatMonth`, `formatPlanDayCardDate`, `weekdayKeyOf`, `weekdayLabels`, `timeOf`, `formatDateTime`, `isoAt`, `nowOn`, `formatMinutes`. |
| `utils/search.ts` | `normalize`, `matches` (variadic, bounded Damerau-Levenshtein typo tolerance & prefix matching), `canonicalizeSkillTokens`, `computeAthleteDifficultyProfile`, `rankSkillCandidates`, `fmt`, `initialsOf`, `parseNum`, `round3`, `formatScore`. |
| `utils/planning.ts`, `utils/planningCore.ts` | Pure planning helpers: core date/weekday math, target keys, attempt matching, sequential session progress allocation, training tile ordering, and `summarizeDayPlan` (`planningCore.ts`), plus `aggregateWeekPlan`, cloning, generic slot collection & template application (`planning.ts`, re-exporting core helpers). |
| `utils/planItems.ts` | Pure unified plan-item helpers (`sortPlanItems`, `resolveCoachBlockItems`, `normalizeCoachBlockItems`, `extractCoachNoteLinesOnly`, `athleteBlockToPlanItems`, `applyPlanItemsToAthleteBlock`, `collectAthleteRecentPlanSuggestions`). |
| `utils/coachPlanSuggestions.ts` | Pure group-scoped recent `Routine`/`Skill`/`Note` suggestion collector (`getCoachGroupPlanSuggestions`) across `coachDayPlans`, `coachRecurringPlans`, `coachAthleteDayPlans`, and `coachAthleteRecurringPlans` (strictly isolated by `groupId`, deduped case-insensitively, most recent first). |
| `utils/planResolvers.ts` | Shared plan routine/skill name resolver builder (`createPlanNameResolvers`, `PlanNameResolvers`). |
| `utils/prep.ts` | `PREP_PLAN_MODES`, `computePrepDurationMinutes`, per-set execution helpers, `extractNextFlexibleTabataRun`, `getPrepTimerLaunchInfo`, `isPrepPlanCompleted`, and `buildUnifiedPrepDayEntries`. |
| `utils/coachSchedule.ts`, `utils/coachScheduleCore.ts` | Pure Coach Schedule↔Plan single-source-of-truth resolvers (`resolveEffectiveGroupDay`, `resolveEffectiveAthleteDay`, `resolveScheduleDayForGroup`), time parsing/formatting, group & individual athlete day/recurring/block CRUD, live rotation lookup, and place/coach/now filters (`coachScheduleCore.ts`), plus weekly templates, copy past week / copy athlete week (`copyAthleteWeekPlan`), `shiftCoachSessionTimes`, and `moveCoachBlockBetweenGroups` (`coachSchedule.ts`, re-exporting core symbols). |
| `utils/coachScheduleSplit.ts` | Unlimited-lane Coach split helpers (`getBlockSubgroupLanes`, `createSplitBlock`, `addSplitLane`, `updateSplitLane`, `removeSplitLane`). |
| `utils/coachPlanShare.ts` | Serverless Coach plan sharing bundle builder (`buildCoachSharedPlanBundle`), `deflate-raw` + base64url link/token codec (`encodeSharedPlanToken`, `decodeSharedPlanToken`, `buildSharePlanLink`, `isShareLinkTooLarge`), JSON file helpers, and messenger/link/file parser (`parseSharedPlanInput`); contracts in `src/types/planShare.ts`. |
| `utils/coachPlanShareImport.ts` | Coach shared plan import defaults matcher (`computeSharedPlanImportDefaults`) and pure import engine (`applySharedPlanImport`) supporting temporary groups, inline unsaved Prep plans, place/coach mapping, day reordering, and optional templates. |
| `utils/coachPlanShareIntake.ts` | OS/PWA/Android share intake for Coach plan links and `.kohei-plan.json` files (`consumeInitialSharedPlan`, `consumeSharedPlanErrorFlag`, `subscribeSharedPlanIntake`, `IncomingSharedPlanPayload`) reading URL `#plan=`/`?plan=`, `?import-plan=error`, isolated `kohei-plan-share-inbox` IDB, `launchQueue`, and `KoheiPlanImport` Capacitor plugin. |
| `utils/useCoachScheduleDrag.ts` | Grip-handle pointer drag-and-drop hook for moving Coach Schedule blocks within and across groups (with subgroup split adaptation, defaulting to `DAY` override synced with Plan). |
| `utils/coachClock.ts` | Live time-of-day minutes hook (`useNowMinutes`) polling every 30s while active. |
| `utils/coachWidgetSnapshot.ts` | Pure builder serializing Coach groups, today's Schedule/Plan rotations (with split A/B lanes), single timer state, active group gymnast music queues, and resolved Light/Dark/Minimal theme palette for Android widgets. |
| `utils/coachWidgetNative.ts` | Capacitor JS bridge (`KoheiCoachWidget`) pushing snapshots/music state and consuming dirty widget-originated timer updates on Android. |
| `utils/coachHours.ts` | Auto-calculated Coach gym hours (`computeCoachDayHours`, `computeCoachRangeHours`, `mergeMinuteIntervals`, `parseHourOverride`). |
| `utils/coachStats.ts` | Coach Stats aggregations (`computeAttendanceStats`, `computeInjuryStats`, `computePlannedHoursStats`, `computeCoachedHoursStats`). |
| `utils/coachGroupMode.ts`, `utils/coachGroupModeDiary.ts` | Pure Multi-Gymnast (Group) Mode helpers: fixed subgroup + bottom-Absent roster sorting (`sortGroupAthletesForRoster`), live NOW/NEXT & paired-subgroup icon resolution (`resolveGroupLiveBlocks`), active injury filter, and Coach Stats Group Recap Matrix aggregation (`coachGroupMode.ts`), plus Coach→Gymnast `DayPlan` adapter (`buildAthleteDayPlanFromCoach`), isolated athlete diary synthesis/extraction, skill sync, and counter state helper (`coachGroupModeDiary.ts`). |
| `utils/coachPin.ts` | Synchronous salted SHA-256 Coach PIN & recovery-answer hashing (`hashCoachPin`, `verifyCoachPin`, `hashRecoveryAnswer`, `verifyRecoveryAnswer`, `normalizeRecoveryAnswer`, `hasCoachPin`, `hasCoachRecovery`), backup secret stripping (`stripCoachPinSecrets`), and persistent progressive retry cooldown tracking (`readPinLockout`, `recordFailedPinAttempt`, `recordFailedRecoveryAttempt`, `getRemainingCooldownMs`, `formatCooldownDuration`, `clearPinLockout` backed by `kohei_coach_pin_lockout`). |
| `utils/musicQueue.ts` | Pure Coach Music queue builders (`buildGymnastGroupQueue`, `buildPrepPlanQueue`, `buildFolderQueue`), auto-advance vs. gymnast cue-next, song swap, and audio time/duration formatters (`formatAudioPlayhead`, `formatAudioDuration`, `formatAudioTenths`). |
| `utils/musicWaveform.ts` | Memory-cached Web Audio peak sampler (`extractWaveformPeaksFromChannel`, `loadTrackWaveformPeaks`, `FALLBACK_WAVEFORM_PEAKS`) for `TrimSilenceModal`'s sampled waveform timeline. |
| `utils/musicImportLogic.ts` | Draft import state helpers, batch folder naming, and sticky group memory for multi-track imports. |
| `utils/musicPlayer.ts` | Unified Web `HTMLAudioElement` + `MediaSession` and Android `KoheiMusicPlayer` engine with lead-in silence, trim bounds, and delayed start. |
| `utils/musicBundle.ts` | Dedicated `.zip` Music Bundle export/import planner with track deduplication, ID/name matching, and unmatched fallback folder. |
| `utils/focusTimers.ts`, `focusTimerRunner.ts`, `focusFlexRunner.ts`, `focusChallenge.ts`, `focusChallengeRunner.ts`, `focusAudio.ts`, `focusWakeLock.ts`, `focusNative.ts` | Pure Focus Timer/Tabata math, shared timer & Flexible Tabata cue/reconciliation runners (`stepTimerCuesAndReconcile`, `stepFlexTabataCuesAndReconcile`, `applyToggle*`), Challenge ranking/navigation + pure Challenge/Counter reducers (`applyStartChallenge`, `applyToggleChallengeTimed`, `applyLogChallengeValue`), Web Audio cues, Screen Wake Lock controller, and Capacitor Android `FocusMode` native bridge. |
| `utils/focusClock.ts` | Shared live clock `useSyncExternalStore` factory (`createLiveClockStore`) for Focus timers and Challenge clocks. |
| `utils/focusPresetActions.ts` | Pure Countdown/Tabata preset mutators and 2s Undo removal helpers (`addCountdownPresetState`, `removeCountdownPresetWithUndo`, `saveTabataPresetState`, `deleteTabataPresetWithUndo`). |
| `utils/focusTimerHook.ts` | Extracted Focus Mode timer/Tabata/auto-rest actions and throttled clock + `visibilitychange` reconciliation hook for `FocusContext.tsx`. |
| `utils/focusFlexHook.ts` | Extracted Flexible Tabata React hook (`useFocusFlexTabata`, `FlexRunnerCallbacks`, `FlexStopEarlySignal`). |
| `utils/focusCounterChallengeHook.ts` | Extracted Focus Counter & Challenge React hook (`useFocusCounterChallenge`) with 2s Undo for SUM entries. |
| `utils/themes.ts` | Theme registry (`THEMES`, `THEME_LIST`, `MONO_HUES`), `getMonoVariables`, `resolveMode` (`light`/`lite-dark`/`dark`), `applyTheme` (also in [app-shell.md](app-shell.md)). |
| `utils/spring.ts` | Damped spring CSS `linear()` curve generator (`SPRING`, `applyMotionTokens`, `getMotionConfig`, `prefersReducedMotion`) plus shared swipe gesture constants and scroll-conflict helpers (`SWIPE_LOCK_DISTANCE`, `SWIPE_LOCK_RATIO`, `SWIPE_FOLLOW`, `SWIPE_COMMIT_MIN`, `SWIPE_FLICK_SPEED`, `SWIPE_FLICK_MIN`, `swipeCommitDistance`, `hasScrollableHorizontalAncestor`). |
| `utils/splash.ts` | Intro splash animation lifecycle (`SPLASH_ANIMATION_DURATION_MS`, `SPLASH_IMAGE_LOAD_FALLBACK_MS`, `completeAppBootSplash`, `dismissSplash`): plays the full `#kh-splash` SVG animation on load, interrupts immediately on touch/pointer input (capturing gesture release to avoid ghost clicks), and dismisses immediately for reduced motion, `?preview=`, or boot errors. |
| `utils/haptics.ts` | Optional tactile haptic feedback helper (`haptic`, `setHapticsEnabled`) gated by user setting. |
| `utils/undoRemoval.ts` | 2-second external-store Undo queue (`offerRemovalUndo`, `undoRemoval`, `dismissRemoval`, `subscribeToRemovals`, `getRemovals`, `setActiveUndoProfileId`, `clearRemovalScope`, `clearAllRemovals`). |
| `utils/expandedStore.ts` | Granular `useSyncExternalStore` tile/card expansion store (`setTileExpanded`, `setTilesExpandedMany`, `clearTrainingTilesExpanded`, `toggleTileExpanded`, `resetExpandedTiles`, `subscribeExpandedKeys`, `getExpandedKeysSnapshot`, `useTileExpanded`), persisted via `uiState.ts`. |
| `utils/tileGrid.ts` | Pure 2-column dynamic tile grid span calculator (`computeTileGridSpans`, `TileGridSpan`) and reactive hooks (`useExpandedTileSet`, `useTileGridSpans`) auto-spanning expanded and lone/orphan collapsed tiles to full width (`col-span-2`). |
| `utils/tileCollapseResize.ts` | Uniform corner-to-middle FLIP box-resize animation hook (`useTileCollapseResize`) used by `Tile` and `PlanDayCard` when returning from full-width (`col-span-2`) to a half-row compressed grid card (`col-span-1`). |
| `utils/pagePosition.ts` | Tiny store of the fractional page position during a swipe. |
| `utils/scrollToTile.ts` | Tile/day scroll helper (`scrollToTileTop`) and synchronized rAF expand-to-focus scrolling (`scheduleScrollToBlockFocus`, `scheduleExpandScroll`, `ScrollFocusAlign`) for pages and `[data-dialog-scroll]` modals. |
| `utils/useHideOnScroll.ts` | Shared `useHideOnScroll()` hook used by `ActionDock` and `Header` floating tab pill. |
| `utils/toggleIconHold.ts` | Global pointer hold-to-peek (~350 ms) controller for `[data-toggle-hold-label]` icon toggles. |
| `utils/usePointerReorder.ts` | Touch-friendly Pointer Events drag-and-drop reordering hook for grip handles (multi-step, edge auto-scroll, two-finger scroll). |
| `utils/widgetResizeSnap.ts` | Half-mode widget resize drag tracking and STRIP/HALF/FULL snap velocity resolution (`createWidgetResizeDrag`, `stepWidgetResizeDrag`, `resolveWidgetResizeSnap`). |
| `utils/useWidgetPaneResize.ts` | Shared pointer drag-resize controller (`useWidgetPaneResize`) for Half-mode floating widget panes (`FocusWorkspace` and `CoachWidgetsPane`), handling snap hints, GPU `<main>` shift, and spring settle animations. |
| `utils/useLocale.ts`, `utils/useInView.ts` | Reactive lazy locale hook (`useLocale`) and `IntersectionObserver` artwork deferral (`useInView`). |
| `utils/useUnsavedGuard.ts` | Draft dirty-state hook used with `Modal`'s 3-action unsaved-changes confirmation. |
| `utils/useInfiniteSlice.ts` | Shared `IntersectionObserver` infinite-slice pagination hook (`useInfiniteSlice`) with render-time reset key. |
| `utils/pwaInstall.ts` | `beforeinstallprompt` capture, `isStandaloneApp()`, `isIosDevice()`, `detectInstallTarget()`, `promptInstall()`, `usePwaInstallState()`. |
| `utils/previewMode.ts` | Ephemeral `?preview=` iframe protocol (`isPreviewMode`, `parsePreviewConfig`, `buildPreviewUrl`, `isCoachPreviewSection`, `PreviewSyncMessage`, `PreviewChildMessage`) used by `PwaInstallScreen`, `LandingAppFrame`, `PreviewSpotlightController`, and storage guards. |
| `utils/backup.ts`, `utils/backupMerge.ts` | Versioned `kohei-backup` envelope (with `accounts?: { gymnast?, coach? }`), `parseBackupJson` + migration (also accepts emergency raw dumps), `buildScopedBackupPayload`, and UI pref whitelist (`backup.ts`), plus `BACKUP_REMINDER_INTERVAL_MS`, summary builders, profile label formatting, `detectBackupConflicts`, `mergeConflictSummaries`, `mergeAppStates`, stable JSON stringify, and `shouldShowBackupReminder` (`backupMerge.ts`). |
| `utils/fileExport.ts` | Cross-platform `saveLocalFile`, `shareLocalFile`, `shareLinkText` (Android `KoheiExport.shareText`, Web Share API, or clipboard fallback), `canShareFile` (supporting `.json`, `.xlsx`, `.zip`, and `.pdf` exports), `formatBytes`, `formatStorageBytes`, `withSize`, `arrayBufferToBase64`, `blobToBase64`, and Android `KoheiExport` recovery helpers. |
| `utils/zipStore.ts` | Zero-dependency PKZIP STORE writer and bounded STORE/DEFLATE reader for Music Bundles and `.xlsx` with Zip Slip and size-cap enforcement. |
| `utils/xlsxWriter.ts` | Zero-dependency OOXML `.xlsx` workbook writer (uses `buildZip` from `utils/zipStore.ts`): `Cell`, `Row`, `Sheet`, `quoteSheet`, `sanitizeSheetName`, `buildWorkbook`. |
| `utils/excelExport.ts`, `utils/excelExportSheets.ts` | Kohei dataset `.xlsx` exporter (`buildExcelExport`, `countExcelRecords`, using `utils/xlsxWriter.ts`) plus day-grouping aggregators and per-sheet row/footer builders (`excelExportSheets.ts`). |
| `utils/pdfWriter.ts`, `utils/pdfWriterText.ts`, `utils/pdfWriterSvg.ts` | Zero-dependency PDF 1.4 writer (A4 Landscape, top-down coords, internal `/Link` annotations: `PdfDocument`, `PdfPage`), WinAnsi Helvetica/Bold AFM width metrics, text wrapping & RGB helpers (`pdfWriterText.ts`), and SVG path tokenizer & arc-to-cubic PDF path builder (`pdfWriterSvg.ts`). |
| `utils/coachPdfModel.ts`, `utils/coachPdfModelHelpers.ts` | Pure Coach Schedule PDF data model & adaptive multi-group/weekly layout planner (`buildCoachPdfModel`, Day 6-group chunking, Week adaptive packing, and connected plan cards), with activity/coach/prep resolution, overlap lane packing, and tile/card builders in `coachPdfModelHelpers.ts`. |
| `utils/coachPdfVectors.ts` | Classic Light PDF palette, tone map, vector apparatus/prep/back-arrow icons, and `kohei-logo-light.svg` footer logo renderer (`CLASSIC_LIGHT_PALETTE`, `getClassicTone`, `drawApparatusIcon`, `drawPrepIcon`, `drawBackArrowIcon`, `drawKoheiFooterLogo`). |
| `utils/coachPdfLayout.ts` | Shared Coach PDF layout constants, pill wrapping/drawing helpers, canvas/header/footer Chrome, and glyph dispatcher used by `coachPdfTimetable.ts`, `coachPdfPlanCards.ts`, and `coachPdfExport.ts`. |
| `utils/coachPdfTimetable.ts` | Timetable page renderer for Coach Schedule PDF (`renderTimetablePage`): left time divider, rest-day shading, column/subgroup headers, dynamic icon/time scaling, and split-lane tile layout. |
| `utils/coachPdfPlanCards.ts`, `utils/coachPdfPlanCardsMeasure.ts` | 2-column rotation plan-card renderer for Coach Schedule PDF (`renderPlanPages`): group section strips, pagination, and `Back` internal links (`coachPdfPlanCards.ts`), plus header metrics, prep config pill layout, and body block measurement helpers (`coachPdfPlanCardsMeasure.ts`). |
| `utils/coachPdfExport.ts` | Classic Light A4 Landscape Coach Schedule PDF orchestrator (`coachSchedulePdfFilename`, `buildCoachSchedulePdf`) wiring `coachPdfModel.ts`, `coachPdfTimetable.ts`, `coachPdfPlanCards.ts`, bidirectional internal `/Link` annotations, and footer-only `kohei` logo. |
| `utils/mediaPath.ts` | `sanitizeLocalMediaPath()` restricts dynamic skill media paths to local relative `./cop-media/*.{svg,webp,png}` paths. |
| `utils/ids.ts`, `utils/cn.ts`, `utils/android.ts` | UUIDs, class-name join, `isAndroidApp()`. |
