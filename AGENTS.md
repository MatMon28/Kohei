# Kohei Agent Router

## Start here (never start by reading `README.md`)
- **Wave prompts override:** When executing a prompt from `prompts/` (or via `scripts/run_waves.py`), skip steps 1–2 below, read **only** the prompt's `Reference Files`, defer `docs/` and `scripts/export-agent-context.mjs` updates to the final wave, and do **not** run `git`, builds, or verification commands (`npm run check`, `npm run typecheck`, `tsc`, `npm run lint`, `eslint`, `vitest`, `npm test`) unless a sequential audit wave prompt explicitly asks you to inspect a targeted test's output.
1. **Clarify before acting:** If a request is vague, ambiguous, or missing key details (tab, mode, discipline, or expected behaviour), ask 1–3 concise clarifying questions **before** reading large files or making edits.
2. **Route directly** (no need to read `docs/README.md` or `docs/file-map/README.md` first unless unsure) — read **only** the single matching topic doc and single matching file-map area file:
   - **Topic docs (`docs/`):** `features.md` (Gymnast tabs), `coach-mode.md` (Coach tabs/widgets/music/hours), `architecture.md` (stack/boundaries), `data-model.md` (entities/grouping/scores/stats), `storage-and-privacy.md` (IDB/migrations/reset), `styles-guide.md` (themes/tokens/CSS), `i18n.md` (EN/IT copy), `navigation-gestures.md` (Header/PageSwiper/Dock/Modal), `ui-patterns.md` (canonical controls/Delete+Undo), `setup-build.md` (scripts/build), `pwa.md`, `android-apk.md`, `verification.md`, `known-gaps.md`.
   - **File maps (`docs/file-map/`):** `app-shell.md` (shell/context/types/i18n/styles/configs), `components-common.md` (`components/common/`), `components-pages.md` (Gymnast/Coach tabs & onboarding), `components-modals.md` (`components/modals/`), `utils-data.md` (`utils/data/storage/engine/`), `scripts-public.md` (`scripts/` & `public/`), `android-native.md` (`android/`).

## Do not read unless explicitly asked
- `README.md` (overview / pointer only), `manifest.json`
- `MAG_documentation/`, `WAG_documentation/`, `FGI_documentation/`
- `package-lock.json`, `dist/`

## Large files (> 600 lines; grep symbol first, read only needed line range)
`cards.css`, `useCoachScheduleDrag.ts`, `PrepView.tsx`, `CoachScheduleView.tsx`, `gamGold.ts`, `PreviewSpotlightController.tsx`, `coachDemoData.ts`, `CoachMusicStrip.tsx`, `ElementSelectorParts.tsx`, `demoData.ts`, `CoachMusicParts.tsx`, `CoachWidgetsContext.tsx`, `RoutinesView.tsx`, `gamSilverCatalog.ts`, `CoachGroupModeContext.tsx`, `AppContext.tsx`, `QuickStatsModal.tsx`, `PlanDayEditor.tsx`, `GymnastSpotlightOverlay.tsx`, `TrimSilenceModal.tsx`, `CoachMusicContext.tsx`, `CoachSharePlanModal.tsx`, `PrepLogModal.tsx`, `StatsView.tsx`, `gamGoldCatalog.ts`, `Controls.tsx`, `PlanWeeklyView.tsx`, `RoutineBuilderModal.tsx`, `CoachPlanView.tsx`, `GroupPinRecoveryModal.tsx`, `ApplyPlanModal.tsx`.

## Token efficiency
- **Grep before reading:** Locate symbols first, then read only the needed line range.
- **Shell search:** `rg` (ripgrep) is installed on `PATH` and honors `.gitignore` + `.rgignore`; prefer `rg` over PowerShell `Get-ChildItem | Select-String` (use `--no-ignore` only when explicitly searching CoP/FGI docs). On Windows/pwsh, avoid `wc` and unquoted globs in `rg` path args (pass directories or `-g`), and use `node -e` for quick line counts.
- **Batch tool calls:** Issue independent `read_file` and `edit_file` calls in parallel; finish all edits before running verification.
- **Offload broad discovery:** Use a `research` subagent for multi-file exploration.
- **Skip planning overhead:** Execute directly without Plan Mode for small or clearly scoped tasks.
- **Keep replies concise:** Do not re-summarize diffs or repeat file contents.

## Hard invariants
- **Verification integrity:** Never silence compiler, lint, or test errors (`: any`, `as any`, `@ts-ignore`, `@ts-expect-error`, `eslint-disable`, or weakened/skipped assertions in `tests/`).
- **Themes & CSS order:** Follow `src/styles/AGENTS.md` (9 styles × 3 modes, semantic tokens only); never reorder `@import`s in `src/index.css`.
- **Canonical UI & UX patterns:** Follow `docs/ui-patterns.md` (no native `<select>`/`date`/`time`, shared keypads/pickers/SwipeTabs/PeriodNavigator/Collapse, `.kh-mini-btn` + `aria-label`/`title`, `<ApparatusIcon />` drawings — never text abbreviations — for apparatus icons/chips/badges, `dates.ts` formatters, inverse-only 2s Undo; enforced by `tests/invariants.test.ts`).
- **i18n parity:** Edit matching slices under `src/i18n/en/` and `src/i18n/it/` together (`typeof en<Slice>` enforces parity); pure state transitions live in `src/context/actions/`.
- **Storage & migrations:** Keep schema changes additive (`SCHEMA_VERSION` + `MIGRATIONS` + `tests/fixtures/`), register every persisted `AppState` store in `STORE_REGISTRY`, validate imported JSON / local `cop-media` (`.svg`/`.webp`/`.png`) paths, and keep `wipeStorage()` synced (`docs/storage-and-privacy.md`).
- **Layer boundaries & Inverse-only Undo:** Respect ESLint `no-restricted-imports` (`docs/architecture.md`); `offerRemovalUndo` must capture only the removed record/inverse transition — never snapshot whole `AppState`.
- **Modularity & scope:** Reuse `src/utils/`, `components/common/` (e.g., `SwipeTabs` for local sub-tabs), and `android/` before adding helpers; aim for `<= 650` lines per `src/` file (`tests/invariants.test.ts` caps unlisted files at 1000 and `src/types/` at 350); never add `package.json` deps or refactor unrelated files unasked.
- **Docs & export sync:** Update matching `docs/*.md`, `docs/file-map/*.md`, and `docs/README.md` in the same change (`scripts/export-agent-context.mjs` uses glob `MODULES`; verify with `--check`).

## Scoped rules (read when working in that area)
- `android/AGENTS.md` — Android Java, Gradle, Capacitor, or manifest files
- `src/components/coach/AGENTS.md` — Coach Mode pages, controls, tours, or music
- `src/styles/AGENTS.md` — themes, CSS tokens, or visual styles

## Verification ladder
1. Iterate with targeted checks: `npm run typecheck`, `npm run lint`, and `npx vitest run --reporter=dot --silent=true <file>` (e.g., `tests/themes.test.ts`, `tests/invariants.test.ts`, `tests/deadCode.test.ts` when iterating on styles, docs, or file changes).
2. Before finishing, run `npm run check:quiet` once (do not re-run `themes.test.ts`, `invariants.test.ts`, and `deadCode.test.ts` beforehand, as `check:quiet` runs the full Vitest suite and `tests/invariants.test.ts` already checks `classifyFile` coverage for `src/`, `docs/`, and `android/app/src/main/java/`). Only run `node scripts/export-agent-context.mjs --check` when touching `scripts/export-agent-context.mjs` or adding/renaming/moving files outside those three directories.
3. Run `npm run test:themes` (after `npm run build`) for CSS/theme/shared-component changes, and `npm run test:browser` for UI/browser flows.
- **Vitest environments:** Vitest defaults to `node`, while `tests/**/*.test.tsx` (and registered DOM `.test.ts` files in `KNOWN_JSDOM_TS_TESTS` inside `vite.config.ts`) run in `jsdom`. For any new `.test.ts` file that needs `window` or `document`, add `// @vitest-environment jsdom` on line 1 (or add it to `KNOWN_JSDOM_TS_TESTS` in `vite.config.ts`).

## Multi-wave prompts (`prompts/`)
- **Usage:** Drop a single `.md` prompt or a `<feature>-prompts.zip` bundle (wave `.md` files + `waves.json`) into `prompts/` (`.gitignore`d except `.gitignore`).
- **Execution (`scripts/run_waves.py` via `/run-workflow`):** Step 0 extracts the archive into `prompts/` and checks out `feat/<feature>`. Sequential and parallel waves both run in `workspace="inherit"` (parallel waves execute concurrently on disjoint `Owned files`). `scripts/run_waves.py` runs each wave/stage's `verify` commands in Python (automatically appending `-t "^(?!.*documents every src TS)"` to unfiltered `vitest related` commands in waves that do not own `docs/` or `scripts/export-agent-context.mjs` or explicitly run unfiltered `tests/invariants.test.ts`) with up to `max_retries` (default `2`) follow-up fix turns and creates checkpoint commits. Once final verification (`npm run check:android`, or `npm run check:quiet` with `skip_android=True`) passes, all `*.md`, `*.zip`, and `waves.json` files in `prompts/` are deleted automatically, with optional `merge_to_main` and trailing `node scripts/install-android.mjs --if-connected` when `skip_android` is false.
- **Wave-manifest rule:** When authoring `waves.json`, include `-t "^(?!.*documents every src TS)"` on `vitest related` in pre-docs stages and include `scripts/export-agent-context.mjs` in the docs wave's `Owned files` whenever the feature adds files outside directory globs (e.g., `src/components/modals/*.tsx`).
- **Wave-execution rule:** Always read only the prompt's `Reference Files`, strictly stay within `Owned files`, never modify `Out of Scope / Do Not Touch` files, and let `scripts/run_waves.py` handle verification, retries, and git commits (do not run `git`, builds, `npm run check`, `typecheck`/`tsc`, `lint`/`eslint`, or `vitest` inside waves unless a sequential audit wave prompt explicitly requires inspecting a targeted test's output).
