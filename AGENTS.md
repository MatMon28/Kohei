# Kohei Agent Router

## Start here (never start by reading `README.md`)
- **Wave prompts override:** When executing a prompt from `prompts/` (or via `scripts/run_waves.py`), skip steps 1–3 below, read **only** the prompt's `Reference Files`, defer `docs/` and `scripts/export-agent-context.mjs` updates to the final wave, and do not run `git` or full `npm run check` unless explicitly instructed by the prompt.
1. **Clarify before acting:** If a request is vague, ambiguous, or missing key details (tab, mode, discipline, or expected behaviour), ask 1–3 concise clarifying questions **before** reading large files or making edits.
2. Open `docs/README.md` (task -> doc) and `docs/file-map/README.md` (feature -> file).
3. Read **only** the single matching doc and single matching area file for your task.

## Do not read unless explicitly asked
- `README.md` (overview / pointer only), `manifest.json`
- `MAG_documentation/`, `WAG_documentation/`, `FGI_documentation/`
- `package-lock.json`, `dist/`

## Large files (> 600 lines; grep symbol first, read only needed line range)
`gamSilver.ts`, `ElementSelectorModal.tsx`, `coachSchedule.ts`, `GamRoutineParts.tsx`, `excelExport.ts`, `RoutineBuilderModal.tsx`, `FocusContext.tsx`, `planning.ts`, `gamGold.ts`, `PrepView.tsx`, `CoachTrainingView.tsx`, `demoData.ts`, `cards.css`, `useCoachScheduleDrag.ts`, `RoutinesView.tsx`, `QuickStatsModal.tsx`, `PlanView.tsx`, `CoachScheduleView.tsx`, `backup.ts`, `CoachWidgetsContext.tsx`, `Controls.tsx`, `PrepLogModal.tsx`, `CoachMusicParts.tsx`, `StatsView.tsx`, `ApplyPlanModal.tsx`.

## Token efficiency
- **Grep before reading:** Locate symbols first, then read only the needed line range.
- **Shell search:** `rg` (ripgrep) is installed on `PATH` and honors `.gitignore` + `.rgignore`; prefer `rg` over PowerShell `Get-ChildItem | Select-String` (use `--no-ignore` only when explicitly searching CoP/FGI docs).
- **Batch tool calls:** Issue independent `read_file` and `edit_file` calls in parallel; finish all edits before running verification.
- **Offload broad discovery:** Use a `research` subagent for multi-file exploration.
- **Skip planning overhead:** Execute directly without Plan Mode for small or clearly scoped tasks.
- **Keep replies concise:** Do not re-summarize diffs or repeat file contents.

## Hard invariants
- **Verification integrity:** Never silence compiler, lint, or test errors (`: any`, `as any`, `@ts-ignore`, `@ts-expect-error`, `eslint-disable`, or weakened/skipped assertions in `tests/`).
- **Themes & CSS order:** Follow `src/styles/AGENTS.md` (9 styles × 3 modes, semantic tokens only); never reorder `@import`s in `src/index.css`.
- **Canonical UI & UX patterns:** Follow `docs/ui-patterns.md` (no native `<select>`/`date`/`time`, shared keypads/pickers/SwipeTabs/PeriodNavigator/Collapse, `.kh-mini-btn` + `aria-label`/`title`, `dates.ts` formatters, inverse-only 2s Undo; enforced by `tests/invariants.test.ts`).
- **i18n parity:** Edit matching slices under `src/i18n/en/` and `src/i18n/it/` together (`typeof en<Slice>` enforces parity); pure state transitions live in `src/context/actions/`.
- **Storage & migrations:** Keep schema changes additive (`SCHEMA_VERSION` + `MIGRATIONS` + `tests/fixtures/`), register every persisted `AppState` store in `STORE_REGISTRY`, validate imported JSON / local `.svg` paths, and keep `wipeStorage()` synced (`docs/storage-and-privacy.md`).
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
- **Vitest environments:** Vitest defaults to `node`, while `tests/**/*.test.tsx` (and registered DOM `.test.ts` files in `vite.config.ts`) run in `jsdom`. For any new `.test.ts` file that needs `window` or `document`, add `// @vitest-environment jsdom` on line 1 (or add it to the `jsdom` project in `vite.config.ts`).

## Multi-wave prompts (`prompts/`)
- **Usage:** Drop a single `.md` prompt or a `<feature>-prompts.zip` bundle (wave `.md` files + `waves.json`) into `prompts/` (`.gitignore`d except `.gitignore`).
- **Execution (`scripts/run_waves.py` via `/run-workflow`):** Step 0 extracts the archive into `prompts/` and checks out `feat/<feature>`. Sequential and parallel waves both run in `workspace="inherit"` (parallel waves execute concurrently on disjoint `Owned files`). `scripts/run_waves.py` runs each wave/stage's `verify` commands in Python with up to `max_retries` (default `2`) follow-up fix turns and creates checkpoint commits. Once final verification (`npm run check:android`, or `npm run check:quiet` with `skip_android=True`) passes, all `*.md`, `*.zip`, and `waves.json` files in `prompts/` are deleted automatically.
- **Wave-execution rule:** Always read only the prompt's `Reference Files`, strictly stay within `Owned files`, never modify `Out of Scope / Do Not Touch` files, and let `scripts/run_waves.py` handle verification, retries, and git commits (do not run `git` or full `npm run check` unless explicitly instructed by the prompt).
