# Architecture

> **Scope:** stack, folder layout, how state flows from a tap to IndexedDB, layer boundaries, and plug-in contracts.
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
  assets/sounds/                   bundled Focus Timer WAV audio cues
  styles/                          fonts, theme tokens, motion, chrome, cards, themed overrides
  types/                           data contracts (`index.ts` barrel + `core.ts`, `fgi.ts`, `gymnast.ts`, `prep.ts`, `planning.ts`, `focus.ts`, `settings.ts`, `coach.ts`, `groupMode.ts`, `planShare.ts`)
  i18n/                            `en.ts`, `it.ts`, `loader.ts`, `translations.ts`, `en/*.ts`, `it/*.ts`
  data/                            apparatus registry, CoP & FGI 2026 catalogs/levels, prep categories, sample diaries, Coach defaults & tour preview
  storage/                         IndexedDB wrapper, store registry, multi-profile repository, migrations, audio blobs, UI/Focus/boot caches, tab sync, emergency backup
  context/                         `AppContext` (state + UI), `FocusContext`, `CoachWidgetsContext`, `CoachMusicContext`, `CoachGroupModeContext`, `actions/`, `coachUndoActions.ts`, `appStorage.ts`
  engine/dscore/                   FIG 2025-2028 CoP + FGI 2026 WAG Silver/Gold & MAG GAM D-score engines
  utils/                           dates, ids, search, attempts, stats, planning (`planningCore`), prep, focus (`focusTimerHook`), coachSchedule (`coachScheduleCore`, `coachScheduleSplit`), coachPlanShare*, coachGroupMode (`coachGroupModeDiary`), coachPin, coachHours, coachStats, music, themes, backup (`backupMerge`), pdf/xlsx/zip
  components/common/               shell and shared controls
  components/onboarding/           PWA install guide and first-launch role setup
  components/focus/                Focus / Training Mode workspace and widgets
  components/coach/                Coach Mode pages, schedule grid, widgets, `groupMode/`, and Coach modals
  components/<tab>/                one folder per Gymnast page (`training`, `routines`, `plan`, `prep`, `competition`, `stats`)
  components/modals/               global dialogs and `settings/` sections
public/                            manifest, service worker, brand SVGs, icons, CoP JSON & `cop-media/`
scripts/                           `check.mjs`, `prepare-android.mjs`, `install-android.mjs`, `smoke.mjs`, `theme-canary.mjs`, CoP/media/icon/export/wave helpers
android/                           Capacitor Android project (Java plugins, XML resources, Gradle)
tests/                             Vitest unit/component/invariant/theme test suites + `fixtures/`
.agents/                           edit-guard hooks and Kohei skills
docs/                              this documentation
```

## State flow

1. `main.tsx` initializes motion tokens (`applyMotionTokens`) and PWA install capture (`initPwaInstall`), registers the service worker (production, non-Android), awaits `loadStateDetailed()` (IndexedDB, showing `StorageRecoveryScreen` on unrecoverable read failure) and `loadLocale(bootLang)` (in parallel with `loadCoachTabs()` for coach profiles, or firing parallel CoP + FGI catalog preloading for gymnast profiles), renders `<App initial>` inside root `<ErrorBoundary>`, and coordinates `#kh-splash` dismissal via `utils/splash.ts` (`completeAppBootSplash`) so a returning athlete never sees an onboarding or wrong-locale flash while the full intro animation plays (interrupted immediately to reveal the app if the user touches or clicks the screen, or dismissed immediately on `?preview=`, reduced motion, or boot errors). The inline script in `index.html` sets `data-theme`, `data-mode`, `data-motion`, `lang`, `--bg-canvas` / `backgroundColor`, `meta[name="theme-color"]`, `#kh-favicon`, a reduced-motion-aware `#kh-splash-img`, and early `window.__koheiSplash` load/touch-interrupt hooks.
2. `AppProvider` (`context/AppContext.tsx`) holds one immutable `AppState` alongside ephemeral UI state, split internally into `AppStateContext` (`useAppState()`) and `AppUiContext` (`useAppUi()`), with `useApp()` combining both. `AppStateContext` also exposes memoized O(1) lookup maps (`learningSkillById`, `dayPlanByDate`, `dayMetaByDate`) and persistence error/retry controls. Components change data state with `mutate(fn)`, where `fn` is a pure transition from `context/actions.ts` (barrel re-exporting `context/actions/{shared,training,routines,planning,prep,deleteData,coach,music}.ts`). Ids and timestamps are created by the caller, never inside the transition (React may run an updater twice).
3. After each render an effect calls `persistState(prev, next)`: it compares the two states **by reference** and writes only the changed records, in one transaction, then refreshes the bootstrap cache only when `profile` or boot-relevant settings (`theme`, `monoHue`, `colorMode`, `animationStyle`, `trainingDockButtons`) changed.
4. Derived views are computed on read: `utils/attempts.ts` exports `getAttemptIndex(state)` (memoized on `[routineAttempts, vaultAttempts, skillAttempts, skills, copCatalogRevision + fgiCatalogRevision]`) providing `all`, `byDate`, `byApparatus`, `byTargetId`, `lastLoggedByTarget`, and `loggedDates`, plus grouping helpers; `utils/stats.ts` builds ranges, rates, bucketed series, and trends.

`ModalHost` reads strictly from `useAppUi()` so data mutations do not re-render closed modal chrome (`ActionDock` subscribes selectively to `useAppState()` + `useAppUi()`, while `ConfirmHost` reads `useApp()`). `CoachWidgetsProvider`, `CoachMusicProvider`, and `CoachGroupModeProvider` mount only when `isCoach` is true. Gymnast tabs (plus shared `PrepView`) are statically imported for zero-delay first navigation, Coach Mode tabs live in the single `coachTabs` chunk (`src/components/coach/coachTabs.ts`, also exporting `CoachMusicStrip`, `CoachWidgetsPane`, `CoachInfoButton`, `triggerCoachTour`, `CoachTourOverlay`, `CoachGroupModeShell`, `CoachGroupModeButton`, and `GroupLaunchModal`) awaited during boot for coach profiles (and loaded on profile switch), and onboarding, `PreviewSpotlightController`, plus heavy modals in `ModalHost` are code-split via `React.lazy` with `<Suspense>` inside each screen/modal.

## Layer boundaries and crash recovery

`eslint.config.js` enforces import layers with `no-restricted-imports` (`npm run lint`): `src/types` is dependency-free; `src/engine` is pure domain logic; `src/utils` and `src/storage` never import components, React contexts or `actions` (`context/appStorage` normalizers are allowed for now); Gymnast-only views (`training`, `routines`, `plan`, `competition`, `stats`) never import `coach/` or `Coach*` contexts (`prep/` is shared); components never import `storage/idb` directly. Additionally, `tests/invariants.test.ts` enforces that `src/components/common/` never imports from `coach/`, `focus/`, or `modals/`.

`ErrorBoundary` (`components/common/ErrorBoundary.tsx`) wraps `<App/>` in `main.tsx` (outside `AppProvider`, so it uses no context or i18n) and each tab in `App.tsx` (keyed by tab, so switching tabs resets it). Both scopes offer an emergency JSON backup (`storage/emergencyBackup.ts`), so a render crash never traps the athlete's data.

## Dialogs

`openModal(spec)` pushes a typed `ModalSpec`; `ModalHost` renders the stack. Stacking is how "create inline" works: the picker opens the skill / routine / vault form with `stacked: true` (Back button) and an `onSaved(id)` callback that selects the new item in the dialog underneath. Page-local sheets (calendar, stats filters, `CoachSaveWeekModal`) render `<Modal>` directly.

## Plug-in boundaries

- **`<ShorthandSymbol/>`** is the only way a skill is drawn. Order: official shorthand SVG -> custom element icon -> "EG + letter" badge.
- **`src/engine/dscore/`** implements pure FIG 2025–2028 MAG/WAG CoP and FGI 2026 national D-score engines (`calculateDScore`, `effectiveDScore`, `computeMeetRoutineDScore`, `validateTwoVaults`, `getSkillMap`, `DSCORE_ENGINE_VERSION`, `calculateSilverDScore`, `calculateEccellenzaDScore`, `calculateGoldBaseDScore`, `calculateGoldAvanzatoDScore`, `computeCompetitionAllAround`, `calculateGamGoldDScore`, `calculateGamSilverDScore`); `effectiveDScore()` uses the engine result when elements are present and falls back to the manual value when empty or overridden.
- **Themes:** components use semantic utilities only; a theme is a token block plus a registry entry ([styles-guide.md](styles-guide.md)).
- **Profiles:** all stored records are namespaced by `profileId` ([storage-and-privacy.md](storage-and-privacy.md)).
- **Schema:** `SCHEMA_VERSION` + internal `MIGRATIONS` in `storage/migrations.ts`.
