# Storage, schema versions and privacy

> **Scope:** the IndexedDB stores, the localStorage bootstrap cache, schema migrations, reset, and what goes over the network (nothing).
>
> **Read when:** you add or rename a persisted field or store, write a migration, or change reset.
>
> **Related:** [data-model.md](data-model.md), [architecture.md](architecture.md#state-flow), [pwa.md](pwa.md)

## IndexedDB (`kohei`, version 6) — the source of truth

| Store | Key | Contents |
| --- | --- | --- |
| `meta` | out-of-line | `schemaVersion`, `activeProfileId` |
| `profiles` | `id` | `GymnastProfile` (`role?: 'GYMNAST' \| 'COACH'`) |
| `settings` | `profileId` | `Settings` of that profile |
| `skills`, `learningSkills`, `routines`, `routineAttempts`, `vaultAttempts`, `skillAttempts`, `prepCategories`, `prepPlans`, `prepLogs`, `competitions`, `planTemplates`, `focusCounterLogs`, `focusChallengeLogs` | `key = <profileId>:<id>` | `{ key, profileId, value }`, index `profileId` |
| `coachPeople`, `coachCategories`, `coachPlaces`, `coachGroups`, `coachAthletes`, `coachInjuries`, `coachAttendance`, `coachNotes`, `coachRecurringPlans`, `coachDayPlans`, `coachPlanTemplates`, `coachMusicTracks`, `coachMusicFolders`, `coachMusicAssignments` | `key = <profileId>:<id>` | `{ key, profileId, value }`, index `profileId` (Coach Mode entities) |
| `dayMeta`, `dayPlans` | `key = <profileId>:<YYYY-MM-DD>` | same shape, one daily log / plan per day |
| `weekPlans` | `key = <profileId>:<YYYY-MM-DD>` | same shape, one weekly plan meta per `weekStart` |
| `audioBlobs` | `trackId` | Raw audio `Blob` binaries for Coach Music (Web/PWA) |

Everything is **namespaced by profile** (`profileId` on every record and in every key). Both a Gymnast profile and a Coach profile can coexist in the same database and switch instantaneously (`listProfiles`, `loadStateForProfile`, `saveProfileState`, `switchActiveProfile` in `src/storage/repository.ts`).

- `src/storage/idb.ts`: promise wrapper, creates the stores, `withStores()` resolves on transaction commit.
- `src/storage/repository.ts`: `loadStateDetailed()` / `loadState()` reads the active profile's records (surfacing `StorageRecoveryScreen` on unrecoverable read failure instead of dropping to onboarding); `persistState(prev, next)` writes only records whose reference changed (carrying forward uncommitted baseline diffs across transient errors and exposing `subscribePersistenceError` / `retryPersistence` / `hasPendingWrites`); `BroadcastChannel('kohei-tab-sync')` (`tabSync.ts`) notifies sibling tabs on state commits, profile switches, and storage wipes. Nothing is written before onboarding is completed; onboarding requests `navigator.storage.persist()` best-effort.
- **Fallback:** when IndexedDB is unavailable (private mode, very old WebViews) multi-profile state is kept as JSON under the localStorage key `kohei_state_fallback`. `Settings > Data & backup > Storage` shows used bytes and record count (`getStorageInfo()` also returns the active engine).

## localStorage caches (`kohei_boot`, `kohei_ui_state`, `kohei_focus_session`, `kohei_coach_widgets`)

`kohei_boot` is a small copy for the first paint only: `theme`, `monoHue`, `colorMode`, `animationStyle`, `canvas` (exact `--bg-canvas` hex including custom Mono hues), `language`, `trainingDockButtons` and `profile { id, role?, name, discipline, onboardingCompleted }`. The inline script in `index.html` reads it to set `data-theme`, `data-mode` (resolving `'system'` from `prefers-color-scheme`), `data-motion`, `lang` (auto-detected from `navigator.language` when unset), `--bg-canvas` / canvas colour, `meta[name="theme-color"]`, `#kh-favicon`, and `#kh-splash-img` before any script runs. `kohei_ui_state` (`src/storage/uiState.ts`) persists `logDetailsExpanded`, `installGuideSeen`, legacy `seenPageTips` / `activeTab` / `expandedTiles` (kept optional for backup JSON compatibility; on reopen the app always opens on the first visible home tab and resets tile expand/collapse states to their defaults), `gymnastTour`, `seenGymnastPageTours`, `coachTour`, `coachFilters`, `coachQuickStartDismissed`, `seenCoachTours`, and Stats selections across reloads (Training's `selectedDate` always defaults to Today on reload). `kohei_focus_session` and `kohei_coach_widgets` (both persisted via `src/storage/focusSession.ts`, with `kohei_coach_widgets` consumed by `CoachWidgetsContext.tsx`) persist an active Gymnast Focus Mode session and Coach Mode's open widget state, per-widget `sizes` (`STRIP`/`HALF`/`FULL`), dual timers (`timer1`, `timer2`), counter, and challenge state across reloads and tab switches. All caches are cleared on `resetAll`.

## Schema versions

`AppState.schemaVersion` is stored in `meta`. `src/storage/migrations.ts` exports `SCHEMA_VERSION` (15) and `migrate()` backed by internal `MIGRATIONS[n]` steps (upgrades a state stored with version `n`: v10 → v11 migrates `coachMusicPageEnabled === false` into `settings.hiddenPages`, v11 → v12 upgrades default `focusTimerPresets` `[30, 60, 120]` to `[30, 60, 120, 300]`, v12 → v13 adds additive FGI Silver GAF 2026 fields, v13 → v14 adds `SB` Cinghietti hidden by default for non-Gold-Allieve profiles, and v14 → v15 adds `MT` Mini Trampolino hidden by default for MAG profiles unless Silver LA–LC). `migrate()` runs right after the read and also normalises settings (`normalizeSettings`, `normalizeCoachSettings`: fills missing keys, validates the dock for the discipline, caps it at 6).

To change a stored shape: bump `SCHEMA_VERSION`, add the step, update [data-model.md](data-model.md), and add or extend a frozen backup fixture in `tests/fixtures/` (`tests/migrations.fixtures.test.ts` runs every fixture through `parseBackupJson()` and an IndexedDB round-trip; `tests/invariants.test.ts` fails when the newest fixture lags `SCHEMA_VERSION` by more than one step). A new `AppState` entity store is registered once in `src/storage/storeRegistry.ts` (`STORE_REGISTRY`: key field + Gymnast/Coach/Shared domain); IndexedDB stores, `migrate()` defaults, `emptyState()`, and backup validation / conflict detection / merge all derive from it, and typecheck fails until it is registered. A new object store additionally needs `DB_VERSION + 1` and a branch in `onupgradeneeded`. Never write a destructive step for attempt records.

## Deleting & Backups

- Deleting a **skill** removes its learning record and attempts and takes it out of every routine.
- Deleting a **routine or saved vault** removes its training attempts; meets keep their scores and lose the link.
- **Selective deletion** (`Settings > Data & backup > Storage > Delete data…`, `deleteDataSubsections`): deletes chosen macro categories with optional date-range filtering (detaching links or reassigning custom Prep categories to `'other'` when needed).
- **Delete all data** (`resetAll`): waits for pending writes, clears the bootstrap cache and the fallback key, deletes the database and returns to onboarding.
- **JSON Backup & Restore** (`src/utils/backup.ts`): exports a canonical CRC-32 checksummed versioned `kohei-backup` (`v1.0`) JSON envelope containing `AppState` and whitelisted `kohei_ui_state` preferences (including Coach filters, quick-start dismissal, and seen tour tabs), plus optional `accounts?: { gymnast?, coach? }` for dual-profile snapshots (`createMultiAccountBackupJson`); rejects corrupt checksums (`CORRUPT_CHECKSUM`) and backups from newer `schemaVersion`s (`UNSUPPORTED_VERSION`), supports selective account export and restore (`Both / Gymnast / Coach`), validates major version (`<= 1`), validates per-store record primary keys, nested arrays (surfacing `droppedRecords`), and local `./cop-media/*.{svg,webp,png}` paths for both `shorthandSvgPath` and `skillImagePath` (`src/utils/mediaPath.ts`), warns on MAG/WAG merge mismatches, removes replaced profile records when `REPLACE` changes `profile.id`, and runs `migrate()` before restoring in `REPLACE` or `MERGE` (`device` vs `backup` conflict priority) mode. Standard JSON backups exclude raw audio binaries (the restore preview displays a metadata-only notice; `hasAudioBlob()` skips already-present binaries during `.zip` Music Bundle import). `parseBackupJson()` also accepts emergency raw IndexedDB dumps (`kohei-emergency-raw-dump`).
- **Full Storage Wipe** (`wipeStorage()` in `src/storage/repository.ts`): closes open IDB connections, broadcasts `wipe-requested` to sibling tabs, retries `onblocked` DB deletion, clears `kohei` IndexedDB, `kohei-share-inbox` IndexedDB, all `localStorage` keys (`kohei_boot`, `kohei_state_fallback`, `kohei_ui_state`, `kohei_focus_session`, `kohei_coach_widgets`), and native/web audio binaries (`clearAllAudioBinaries()`).
- **Coach Music Binaries & `.zip` Music Bundle (`src/storage/audioStore.ts`, `src/utils/musicBundle.ts`, `src/utils/zipStore.ts`):** Web/PWA stores raw audio `Blob`s in the dedicated `audioBlobs` IndexedDB store (`DB_VERSION = 6`), while Android APK stores files in `filesDir/audio/<trackId>.<ext>`. `parseZip()` enforces Zip Slip protection, max size/entry caps, uncompressed-size checks, and CRC-32 verification. Orphaned binaries are garbage-collected across all profiles at idle boot and on confirmed deletes. `MusicBundleModal.tsx` exports/imports dedicated `.zip` bundles containing unique audio files + `manifest.json` with rollback on failed imports.

## Privacy and network

No account, no backend, no analytics, no remote fonts. On Android, [AndroidManifest.xml](../android/app/src/main/AndroidManifest.xml) sets `android:allowBackup="true"` with `fullBackupContent="@xml/backup_rules"` and `dataExtractionRules="@xml/data_extraction_rules"` excluding `audio/` and `exports/` directories so OS backups remain under the 25 MB limit while JSON / `.zip` exports remain the authoritative full backup.
