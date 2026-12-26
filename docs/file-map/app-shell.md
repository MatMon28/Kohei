# File map: app shell, state, contracts and styles

> **Scope:** entry HTML / TSX, `App.tsx`, context, types, i18n, styles, root config files.
>
> **Read when:** you need to know which file implements something in this area (open only this file).
>
> **Related:** [file map index](README.md), [../architecture.md](../architecture.md)

## Shell, state & contracts

| File | Role |
| --- | --- |
| `index.html` | Document shell. Inline pre-paint script reads `kohei_boot` and sets `data-theme`, `data-mode`, `data-motion`, `lang`, `--bg-canvas` / canvas colour, `meta[name="theme-color"]`, `#kh-favicon`, a reduced-motion-aware `#kh-splash-img`, and early `window.__koheiSplash` animation-start + tap-to-interrupt listeners. The `<!-- pwa:start/end -->` block holds the manifest and iOS tags (removed by `prepare-android.mjs`). |
| `src/main.tsx` | Initializes motion tokens & PWA install capture, registers the service worker (production, not inside the APK), awaits `loadStateDetailed()` and `loadLocale()` (in parallel with `loadCoachTabs()` for coach profiles, or preloading CoP/FGI catalogs for gymnast profiles), renders `StorageRecoveryScreen` on unrecoverable read failure or `<ErrorBoundary scope="root"><App initial /></ErrorBoundary>`, and hands `#kh-splash` off to `utils/splash.ts` (`completeAppBootSplash` / `dismissSplash`). |
| `src/App.tsx` | `AppProvider` + `FocusProvider` + conditional `CoachWidgetsProvider`/`CoachMusicProvider`/`CoachGroupModeProvider` + `Shell`: `PwaInstallScreen` / `Onboarding` when needed, otherwise `CoachGroupModeShell` when Group Mode is active or standard `Header` (with Coach Group Mode launcher & tour trigger), `CoachMusicStrip`, `CoachWidgetsPane`, `PageSwiper`, `FocusWorkspace`, `CoachTourOverlay` / `GymnastTourOverlay`, `PageUndoRemoval`, `ToggleIconTooltip`, persistence error banner, `ModalHost`, `ConfirmHost`. Inside the APK also handles Android Back via `@capacitor/app`. |
| `src/index.css` | Entry stylesheet: `@import`s only, in strict cascade order. |
| `src/types/index.ts` + domain slices (`core.ts`, `fgi.ts`, `gymnast.ts`, `prep.ts`, `planning.ts`, `focus.ts`, `settings.ts`, `coach.ts`, `groupMode.ts`, `planShare.ts`) | Every data contract ([../data-model.md](../data-model.md)): `index.ts` barrel re-exports core/discipline types, FGI Gold Base/Avanzato & GAM Gold/Silver contracts (`fgi.ts`), gymnast training/routines/meets, prep, planning, focus, settings, Coach Mode + Music contracts (`coach.ts`), Multi-Gymnast Group Mode settings/PIN-recovery contracts, diaries & view overrides (`groupMode.ts`), and Coach plan sharing (`planShare.ts`). |
| `src/context/AppContext.tsx` | `AppProvider` / `AppStateContext` / `AppUiContext` / `useAppState()` / `useAppUi()` / `useApp()`: splits domain state (`state`, `isCoach`, `profiles`, `switchProfile`, `createSecondProfile`, `deleteAccount`, `refreshProfiles`, `mutate`, `replaceState`, `resetAll`, `persistenceError`, `retrySave`, O(1) lookup maps `learningSkillById`/`dayPlanByDate`/`dayMetaByDate`, language & CoP/FGI skill resolution) from UI state (active tab, diary day, `openPlanForDate`, `trainingPlanSummaryOpen`, expanded tiles, dialog stack, `confirm()`, and optional `groupSessionView` overrides for Group Mode). |
| `src/context/CoachGroupModeContext.tsx` | `CoachGroupModeProvider` / `useCoachGroupMode()` / `useCoachGroupModeOptional()`: Multi-Gymnast (Group) Mode session state persisted in `kohei_group_mode_session`, salted SHA-256 4-digit Coach PIN & recovery question/answer hash gating (with automatic legacy PIN hash upgrade, `clearPinLockout` resets, and `emergencyResetAll`), Wake Lock & Android Screen Pinning lifecycle, group/athlete/tab/widget layout state, and individual per-athlete Counter mutations persisted on `coachAthleteDiaries`. |
| `src/context/CoachWidgetsContext.tsx` | `CoachWidgetsProvider` / `useCoachWidgets()` / `useCoachWidgetsClock()`: persistent Coach Training widgets (`timer1`, `timer2`, `counter`, `challenge`) that stay alive across tab switches and widget hide/show. |
| `src/context/CoachMusicContext.tsx` | `CoachMusicProvider` / `useCoachMusic()` / `useCoachMusicClock()`: Coach Mode background music queue, playback state, playhead clock, delayed start, timer auto-mute mutual exclusion, and PWA/Android share-target import ingestion. |
| `src/context/FocusContext.tsx` | `FocusProvider` / `useFocus()` / `useFocusClock()`: Focus Mode session state, Wake Lock, audio cues, Option A tool sizing, Timer/Tabata/Counter/Challenge transitions, and Auto-rest trigger (timer/Tabata/auto-rest loop delegated to `utils/focusTimerHook.ts`). |
| `src/context/actions.ts`, `src/context/actions/` (`shared.ts`, `training.ts`, `routines.ts`, `planning.ts`, `prep.ts`, `deleteData.ts`, `coach.ts`, `music.ts`) | Pure state transitions barrel + domain modules. |
| `src/context/coachUndoActions.ts` | Targeted record-level snapshots and pure inverse Undo bundles for Coach deletions (injuries via `restoreCoachInjury`, athletes, groups, people, music assignments/folders, schedule blocks, places via `snapshotCoachPlaceDelete`/`restoreCoachPlaceBundle`, and categories via `snapshotCoachCategoryDelete`/`restoreCoachCategoryBundle`). |
| `src/context/appStorage.ts` | Defaults and normalisers: `defaultSettings`, `defaultDock`, `defaultPrepDock`, `normalizeDock` (max 6, valid for discipline), `normalizeSettings`, `normalizeFocusModeSettings`, `normalizeCoachSettings`, `normalizeCoachGroupModeSettings`, FGI profile helpers (`isGoldAllieveProfile`, `isGamGoldAllieviProfile`, `isGamSilverProfile`, `shouldShowMiniTrampoline`), `apparatusMinutes`, `weekdayDefaultMinutes`, `isWeekdayDefaultRest`, `emptyState`. |
| `src/i18n/en.ts`, `it.ts`, `en/` & `it/` (`core.ts`, `gymnast.ts`, `planPrepFocus.ts`, `settingsData.ts`, `coach.ts`, `music.ts`), `loader.ts`, `translations.ts` | Lazy EN/IT string catalogue loader (`seedLocale`, `hasCachedLocale`, `loadLocale`, `getCachedLocale`) and translation slices split by namespace ([../i18n.md](../i18n.md)). |

## Root configuration

| File | Role |
| --- | --- |
| `capacitor.config.json` | `appId app.kohei.diary`, `webDir dist`, no `server.url`, Android canvas background. |
| `vite.config.ts` | React, Tailwind v4, `base: './'`, `stampOfflineWorker` and `incrementalPublicDir` plugins, optional source-tag plugin, and Vitest multi-project test partition config (`node`, `node-isolated`, `jsdom`, `jsdom-isolated`). |
| `vercel.json`, `public/_headers` | Cache headers for `/index.html`, the service worker, manifest, icons, and immutable `/assets/*`. |
| `package.json`, `tsconfig*.json`, `eslint.config.js` | Scripts ([../setup-build.md](../setup-build.md)), strict TypeScript across `src/`, `tests/`, and Node/Vite config (`tsconfig.json` references, `tsconfig.app.json`, `tsconfig.test.json`, `tsconfig.node.json`, `noUnusedLocals`, `noUnusedParameters`, `verbatimModuleSyntax`), ESLint (covering `src/`, `tests/`, `scripts/**/*.mjs`, `eslint.config.js`, and `public/offline-worker.js`, enforcing architectural layer `no-restricted-imports` and React rules). |

## Styles (nine styles x three modes)

| File | Role |
| --- | --- |
| `src/styles/AGENTS.md` | Scoped CSS & theme invariants for edits under `src/styles/`. |
| `src/utils/themes.ts` | `THEMES` registry, `THEME_LIST`, `MONO_HUES`, colour maths, `getMonoVariables()`, `resolveMode()`, `applyTheme()`. |
| `src/styles/fonts.css`, `theme-tokens.css`, `motion.css`, `chrome.css`, `cards.css` | Core fonts, Classic/shared tokens, motion rules, shell chrome, and shared component classes ([../styles-guide.md](../styles-guide.md#files-import-order-in-srcindexcss-is-the-cascade-order-do-not-reorder)). |
| `src/styles/theme-angular.css`, `theme-aurora.css`, `theme-pop.css`, `theme-playful.css`, `theme-minimal-mono.css`, `theme-glass.css`, `theme-material.css` | Style tokens (Minimal + Mono share `theme-minimal-mono.css`). |
| `src/styles/themed-cards.css`, `themed-overrides.css`, `themed-tones.css`, `themed-glass.css`, `themed-material.css` | Style-specific component rules. |
| `tests/themes.test.ts` | Token completeness, WCAG AA contrast across card/canvas/inset surfaces, reduced-transparency fallbacks, and Mono runtime hue checks. |

See [../styles-guide.md](../styles-guide.md).
