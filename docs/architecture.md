# Architecture

> **Scope:** stack, folder layout, how state flows from a tap to IndexedDB, and the boundaries kept for deferred features.
>
> **Read when:** you add a page, a dialog, a store or a new module and want it to fit.
>
> **Related:** [data-model.md](data-model.md), [storage-and-privacy.md](storage-and-privacy.md), [ui-patterns.md](ui-patterns.md), [file-map/README.md](file-map/README.md), [known-gaps.md](known-gaps.md)

## Stack

React 19 + TypeScript (strict) + Vite 7 + Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react` icons, hand-written responsive SVG charts, no router and no state library. Fonts are bundled (`@fontsource/nunito`, `@fontsource-variable/space-grotesk`, `@fontsource/chakra-petch`, `@fontsource/roboto`, Latin subset). Capacitor 8 (`@capacitor/core`, `android`, `app`) wraps the same build for Android. There is no backend and no network request at run time.

## Folders (mirrors kakcal)

```
src/
  main.tsx, App.tsx, index.css     entry, shell, @import list
  styles/                          fonts, theme tokens, motion, chrome, cards
  types/                           data contracts (`index.ts` barrel + `core.ts`, `fgi.ts`, `gymnast.ts`, `prep.ts`, `planning.ts`, `focus.ts`, `settings.ts`, `coach.ts`)
  i18n/                            en.ts, it.ts, translations.ts, en/*.ts, it/*.ts
  data/                            apparatus registry, sample diaries (`demoData.ts`, `coachDemoData.ts`), Coach defaults
  storage/                         IndexedDB wrapper, multi-profile repository, migrations, bootstrap cache
  context/                         AppContext (state + UI), FocusContext, CoachWidgetsContext, actions/, defaults
  engine/dscore/                   D-score engine (FIG 2025-2028)
  utils/                           dates, ids, search, attempts, stats, coachSchedule, coachHours, coachStats, themes, backup
  components/common/               shell and shared controls
  components/coach/                Coach Mode pages, schedule grid, widgets, and Coach modals
  components/<tab>/                one folder per Gymnast page
  components/modals/               global dialogs
public/                            manifest, service worker, icons
scripts/                           Android preparation, icon rendering, smoke test
android/                           Capacitor Android project (not compiled here)
docs/                              this documentation
```

## State flow

1. `main.tsx` awaits `loadStateDetailed()` (IndexedDB, showing `StorageRecoveryScreen` on unrecoverable read failure) and `loadLocale(bootLang)` (plus idle/parallel CoP + FGI catalog preloading for gymnast profiles) before rendering `<App initial>`, so a returning athlete never sees an onboarding or wrong-locale flash. The inline script in `index.html` sets `data-theme`, `data-mode`, and a single reduced-motion-aware `#kh-splash-img`.
2. `AppProvider` (`context/AppContext.tsx`) holds one immutable `AppState` alongside ephemeral UI state, split internally into `AppStateContext` (`useAppState()`) and `AppUiContext` (`useAppUi()`), with `useApp()` combining both. `AppStateContext` also exposes memoized O(1) lookup maps (`learningSkillById`, `dayPlanByDate`, `dayMetaByDate`) and persistence error/retry controls. Components change data state with `mutate(fn)`, where `fn` is a pure transition from `context/actions.ts`. Ids and timestamps are created by the caller, never inside the transition (React may run an updater twice).
3. After each render an effect calls `persistState(prev, next)`: it compares the two states **by reference** and writes only the changed records, in one transaction, then refreshes the bootstrap cache only when `profile` or boot-relevant settings (`theme`, `monoHue`, `colorMode`, `trainingDockButtons`) changed.
4. Derived views are computed on read: `utils/attempts.ts` exports `getAttemptIndex(state)` (memoized on `[routineAttempts, vaultAttempts, skillAttempts, skills, copCatalogRevision]`) providing `all`, `byDate`, `byApparatus`, `byTargetId`, `lastLoggedByTarget`, and `loggedDates`, plus grouping and nailed-rule helpers; `utils/stats.ts` builds ranges, rates and trends.

UI-only chrome (`ModalHost`, `ConfirmHost`, `PageFirstVisitTip`, `ActionDock`) reads from `useAppUi()` so data mutations do not re-render inactive or closed chrome. `CoachWidgetsProvider` and `CoachMusicProvider` mount only when `isCoach` is true, and secondary role tabs plus heavy modals in `ModalHost` are code-split via `React.lazy` with `<Suspense>` inside each tab/modal (never outside `PageSwiper`) and idle preloading of the active role's tabs.

## Layer boundaries and crash recovery

`eslint.config.js` enforces the import layers with `no-restricted-imports` (`npm run lint`): `src/types` is dependency-free; `src/engine` is pure domain logic; `src/utils` and `src/storage` never import components, React contexts or `actions` (`context/appStorage` normalizers are allowed for now); Gymnast-only views (`training`, `routines`, `plan`, `competition`, `stats`) never import `coach/` or `Coach*` contexts (`prep/` is shared); `src/components/common/` never imports from `coach/`, `focus/`, or `modals/` (also enforced by `tests/invariants.test.ts`); components never import `storage/idb` directly.

`ErrorBoundary` (`components/common/ErrorBoundary.tsx`) wraps `<App/>` in `main.tsx` (outside `AppProvider`, so it uses no context or i18n) and each tab in `App.tsx` (keyed by tab, so switching tabs resets it). Both scopes offer an emergency JSON backup (`storage/emergencyBackup.ts`), so a render crash never traps the athlete's data.

## Dialogs

`openModal(spec)` pushes a typed `ModalSpec`; `ModalHost` renders the stack. Stacking is how "create inline" works: the picker opens the skill / routine / vault form with `stacked: true` (Back button) and an `onSaved(id)` callback that selects the new item in the dialog underneath. Page-local sheets (calendar, stats filters) render `<Modal>` directly.

## Plug-in boundaries

- **`<ShorthandSymbol/>`** is the only way a skill is drawn. Order: official shorthand SVG -> custom element icon -> "EG + letter" badge.
- **`src/engine/dscore/`** implements the pure FIG 2025-2028 MAG/WAG D-score engine (`calculateDScore`, `effectiveDScore`, `validateTwoVaults`); `effectiveDScore()` uses the engine result when elements are present and falls back to the manual value when empty or overridden.
- **Themes:** components use semantic utilities only; a theme is a token block plus a registry entry ([styles-guide.md](styles-guide.md)).
- **Profiles:** all stored records are namespaced by `profileId` ([storage-and-privacy.md](storage-and-privacy.md)).
- **Schema:** `SCHEMA_VERSION` + `MIGRATIONS` in `storage/migrations.ts`.
