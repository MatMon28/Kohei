# File map: utilities, data, storage and engine

> **Scope:** `src/utils/`, `src/data/`, `src/storage/`, `src/engine/`.
>
> **Read when:** you look for a helper, a registry or the persistence code.
>
> **Related:** [file map index](README.md), [../data-model.md](../data-model.md), [../storage-and-privacy.md](../storage-and-privacy.md)

| File | Role |
| --- | --- |
| `utils/attempts.ts` | `UAttempt`, `unifiedAttempts`, `findAttempt`, `groupKey`, `groupAttempts`, `NailedFilter`, `filterFromRule`, `countsAsNailed`, `hitRate`, `targetLabel`, `skillLabel`, `lastLoggedByTarget`. |
| `utils/stats.ts` | `resolveRange`, `previousRange`, `inRange`, `rate`, `dailyRates`, `splitAttempts`, `trainingTime`, `wellness`, `StatsFilters`. |
| `utils/dates.ts` | Day keys, `shiftDay`, `rangeDays`, `formatDay`, `formatMonth`, `weekdayLabels`, `timeOf`, `isoAt`, `nowOn`, `formatMinutes`. |
| `utils/search.ts` | `normalize`, `matches` (bilingual, accent-insensitive), `fmt`, `parseNum`, `round3`, `formatScore`. |
| `utils/themes.ts` | Theme registry (`THEMES`, `THEME_LIST`), `resolveMode`, `applyTheme`. |
| `utils/pagePosition.ts` | Tiny store of the fractional page position during a swipe. |
| `utils/ids.ts`, `utils/cn.ts`, `utils/android.ts` | UUIDs, class-name join, `isAndroidApp()`. |
| `data/apparatus.ts` | `APPARATUS` (codes and names per language), `DISCIPLINE_APPARATUS`, `VAULT_GROUPS`, `ROMAN`, the enumerations as arrays, `STATUS_TONE`, `TABS`, `TAB_TONE`. |
| `data/demoData.ts` | `buildDemoState()`: the sample diary (custom entries only, deterministic). |
| `storage/idb.ts` | IndexedDB wrapper and store names. |
| `storage/repository.ts` | `loadState`, `persistState` (reference diff), `wipeStorage`, `getStorageInfo`, localStorage fallback. |
| `storage/migrations.ts` | `SCHEMA_VERSION`, `MIGRATIONS`, `migrate`. |
| `storage/bootCache.ts` | `kohei_boot` read / write / clear. |
| `engine/dscore/index.ts` | D-score engine boundary (stub): `calculateDScore`, `effectiveDScore`, result types. |
