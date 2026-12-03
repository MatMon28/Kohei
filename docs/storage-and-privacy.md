# Storage, schema versions and privacy

> **Scope:** the IndexedDB stores, the localStorage bootstrap cache, schema migrations, reset, and what goes over the network (nothing).
>
> **Read when:** you add or rename a persisted field or store, write a migration, or change reset.
>
> **Related:** [data-model.md](data-model.md), [architecture.md](architecture.md#state-flow), [pwa.md](pwa.md)

## IndexedDB (`kohei`, version 4) — the source of truth

| Store | Key | Contents |
| --- | --- | --- |
| `meta` | out-of-line | `schemaVersion`, `activeProfileId` |
| `profiles` | `id` | `GymnastProfile` |
| `settings` | `profileId` | `Settings` of that profile |
| `skills`, `learningSkills`, `routines`, `routineAttempts`, `vaultAttempts`, `skillAttempts`, `prepCategories`, `prepPlans`, `prepLogs`, `competitions`, `planTemplates`, `focusCounterLogs`, `focusChallengeLogs` | `key = <profileId>:<id>` | `{ key, profileId, value }`, index `profileId` |
| `dayMeta`, `dayPlans` | `key = <profileId>:<YYYY-MM-DD>` | same shape, one daily log / plan per day |
| `weekPlans` | `key = <profileId>:<YYYY-MM-DD>` | same shape, one weekly plan meta per `weekStart` |

Everything is **namespaced by profile** (`profileId` on every record and in every key), which is what the future multi-athlete mode needs. v1 has one profile.

- `src/storage/idb.ts`: promise wrapper, creates the stores, `withStores()` resolves on transaction commit.
- `src/storage/repository.ts`: `loadState()` reads the active profile's records; `persistState(prev, next)` writes only records whose reference changed and deletes the ones that disappeared; calls are chained so writes keep their order. Nothing is written before onboarding is completed.
- **Fallback:** when IndexedDB is unavailable (private mode, very old WebViews) the whole state is kept as JSON under the localStorage key `kohei_state_fallback`. Settings > Storage shows which engine is in use.

## localStorage caches (`kohei_boot`, `kohei_ui_state`, `kohei_focus_session`)

`kohei_boot` is a small copy for the first paint only: `theme`, `monoHue`, `colorMode`, `canvas` (exact `--bg-canvas` hex including custom Mono hues), `language`, `trainingDockButtons` and `profile { id, name, discipline, onboardingCompleted }`. The inline script in `index.html` reads it to set `data-theme`, `data-mode`, `lang`, `--bg-canvas` / canvas colour, and `#kh-favicon` before any script runs. `kohei_ui_state` (`src/storage/uiState.ts`) persists active tab (normalizing any legacy `'skills'` tab value to `'routines'`), expanded tiles, `logDetailsExpanded` (LogAttemptModal expandable details state), `seenPageTips` (dismissed first-visit tab tips), and Stats selections (`timeframe`, `custom`, `apparatus`, `filters`) across reloads (Training's `selectedDate` always defaults to Today on reload). `kohei_focus_session` (`src/storage/focusSession.ts`) persists an active Focus Mode session (locked date, widget open/size state, timestamp-anchored Timer/Tabata state, live Counter, and active Challenge state) across sleep or page reloads and reconciles elapsed/remaining time from `Date.now()`. All caches are cleared on `resetAll`.

## Schema versions

`AppState.schemaVersion` is stored in `meta`. `src/storage/migrations.ts` holds `SCHEMA_VERSION` (8) and `MIGRATIONS[n]` (upgrades a state stored with version `n`). `migrate()` runs right after the read and also normalises settings (`normalizeSettings`: fills missing keys, validates the dock for the discipline, caps it at 6).

To change a stored shape: bump `SCHEMA_VERSION`, add the step, update [data-model.md](data-model.md). A new object store additionally needs `DB_VERSION + 1` and a branch in `onupgradeneeded`. Never write a destructive step for attempt records.

## Deleting & Backups

- Deleting a **skill** removes its learning record and attempts and takes it out of every routine.
- Deleting a **routine or saved vault** removes its training attempts; meets keep their scores and lose the link.
- **Selective deletion** (`Settings > Profile & data > Delete data…`, `deleteDataSubsections`): deletes chosen macro categories with optional date-range filtering (detaching links or reassigning custom Prep categories to `'other'` when needed).
- **Delete all data** (`resetAll`): waits for pending writes, clears the bootstrap cache and the fallback key, deletes the database and returns to onboarding.
- **JSON Backup & Restore** (`src/utils/backup.ts`): exports a versioned `kohei-backup` (`v1.0`) JSON envelope containing `AppState` and whitelisted `kohei_ui_state` preferences; validates major version (`<= 1`) and runs `migrate()` before restoring in `REPLACE` or `MERGE` (`device` vs `backup` conflict priority) mode.

## Privacy and network

No account, no backend, no analytics, no remote fonts. The app makes no network request at run time; the service worker only caches the app shell ([pwa.md](pwa.md)). Data is unencrypted on the device and is lost if the browser storage is cleared or the app is uninstalled unless backed up manually via JSON or Excel export. The Android manifest sets `allowBackup="false"`.
