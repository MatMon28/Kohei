# File map: app shell, state, contracts and styles

> **Scope:** entry HTML / TSX, `App.tsx`, context, types, i18n, styles, root config files.
>
> **Read when:** you need to know which file implements something in this area (open only this file).
>
> **Related:** [file map index](README.md), [../architecture.md](../architecture.md)

| File | Role |
| --- | --- |
| `index.html` | Document shell. Inline pre-paint script reads `kohei_boot` and sets `data-theme`, `data-mode`, `lang` and the canvas colour. The `<!-- pwa:start/end -->` block holds the manifest and iOS tags (removed by `prepare-android.mjs`). |
| `src/main.tsx` | Registers the service worker (production, not inside the APK), awaits `loadState()` and renders `<App initial>`. |
| `src/App.tsx` | `AppProvider` + `Shell`: onboarding when no profile, otherwise `Header`, `PageSwiper` (Gymnast or Coach tabs), `ModalHost`, `ConfirmHost`. Inside the APK it also handles the system Back button through `@capacitor/app`. |
| `src/index.css` | Entry stylesheet: `@import`s only, in cascade order. |
| `src/styles/AGENTS.md` | Scoped CSS & theme invariants for edits under `src/styles/`. |
| `src/styles/fonts.css`, `theme-tokens.css`, `motion.css`, `chrome.css`, `cards.css` | See [../styles-guide.md](../styles-guide.md#files-import-order-in-srcindexcss-is-the-cascade-order-do-not-reorder). |
| `src/types/index.ts` + domain slices (`core.ts`, `fgi.ts`, `gymnast.ts`, `prep.ts`, `planning.ts`, `focus.ts`, `settings.ts`, `coach.ts`) | Every data contract ([../data-model.md](../data-model.md)): `index.ts` barrel re-exports core/discipline types, FGI Gold Base/Avanzato contracts, gymnast training/routines/meets, prep, planning, focus, settings, and Coach Mode contracts (`CoachGroup`, `CoachAthlete`, `CoachInjury`, `CoachRecurringPlan`, `CoachDayPlan`, etc.). |
| `src/context/AppContext.tsx` | `AppProvider` / `useAppState()` / `useAppUi()` / `useApp()`: splits domain state (`state`, `isCoach`, `profiles`, `switchProfile`, `createSecondProfile`, `mutate`, `replaceState`, `resetAll`, language helpers, CoP/skill resolution) from UI state (active tab, diary day, `openPlanForDate`, expanded tiles, dialog stack, `confirm()`). |
| `src/context/CoachWidgetsContext.tsx` | `CoachWidgetsProvider` / `useCoachWidgets()` / `useCoachWidgetsClock()`: persistent Coach Training widgets (`timer1`, `timer2`, `counter`, `challenge`) that stay alive across tab switches and widget hide/show. |
| `src/context/CoachMusicContext.tsx` | `CoachMusicProvider` / `useCoachMusic()`: Coach Mode background music queue, playback state, delayed start, timer auto-mute mutual exclusion, and PWA/Android share-target import ingestion. |
| `src/context/FocusContext.tsx` | `FocusProvider` / `useFocus()` / `useFocusClock()`: Focus Mode session state, Wake Lock, audio cues, Option A tool sizing, Timer/Tabata/Counter/Challenge transitions, and Auto-rest trigger. |
| `src/context/actions.ts`, `src/context/actions/` (`shared.ts`, `training.ts`, `routines.ts`, `planning.ts`, `prep.ts`, `deleteData.ts`, `coach.ts`, `music.ts`) | Pure state transitions barrel + domain modules. |
| `src/context/coachUndoActions.ts` | Targeted record-level snapshots and pure inverse Undo transitions for coach deletions (`restoreCoachInjury`, athletes, groups, people, music assignments/folders, and schedule blocks). |
| `src/context/appStorage.ts` | Defaults and normalisers: `defaultSettings`, `defaultDock`, `normalizeDock` (max 6, valid for the discipline), `normalizeSettings`, `apparatusMinutes`, `weekdayDefaultMinutes`, `isWeekdayDefaultRest`, `emptyState`. |
| `src/i18n/en.ts`, `it.ts`, `en/` & `it/` (`core.ts`, `gymnast.ts`, `planPrepFocus.ts`, `settingsData.ts`, `coach.ts`, `music.ts`), `loader.ts`, `translations.ts` | Lazy EN/IT string catalogue loader (`loadLocale`, `getCachedLocale`, `seedLocale`) and translation slices split by namespace ([../i18n.md](../i18n.md)). |
| `capacitor.config.json` | `appId app.kohei.diary`, `webDir dist`, no `server.url`, canvas background. |
| `vite.config.ts` | React, Tailwind v4, `base: './'`, the `stampOfflineWorker` plugin, the hosted editor's optional source-tag plugin. |
| `vercel.json`, `public/_headers` | Cache headers for the worker, manifest, icons and hashed assets. |
| `package.json`, `tsconfig*.json`, `eslint.config.js` | Scripts ([../setup-build.md](../setup-build.md)), strict TypeScript (`noUnusedLocals`, `noUnusedParameters`, `verbatimModuleSyntax`), ESLint (TS/TSX, `scripts/**/*.mjs`, `public/offline-worker.js` with service-worker globals; underscore-prefixed unused values allowed). |

## Styles (nine styles x three modes)

| File | Role |
| --- | --- |
| `src/utils/themes.ts` | `THEMES` registry, `MONO_HUES`, colour maths, `getMonoVariables()`, `applyTheme()` |
| `src/styles/theme-angular.css`, `theme-aurora.css`, `theme-pop.css`, `theme-playful.css`, `theme-minimal-mono.css`, `theme-glass.css`, `theme-material.css` | Style tokens (Minimal + Mono share `theme-minimal-mono.css`). |
| `src/styles/themed-cards.css`, `themed-overrides.css`, `themed-tones.css`, `themed-glass.css`, `themed-material.css` | Style-specific component rules |
| `tests/themes.test.ts` | Token completeness, WCAG contrast, import order, registry |

See [../styles-guide.md](../styles-guide.md).
