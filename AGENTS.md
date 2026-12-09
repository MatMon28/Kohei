# Kohei Agent Router

## Start here (never start by reading `README.md`)
1. **Clarify before acting:** If a fix or change request is vague, ambiguous, or missing key details (e.g., which tab, mode, discipline, or expected behaviour), ask 1–3 concise clarifying questions **before** reading large files or making edits.
2. Open `docs/README.md` (task -> doc) and `docs/file-map/README.md` (feature -> file).
3. Read **only** the single matching doc and single matching area file for your task.

## Do not read unless explicitly asked
- `README.md` (overview / pointer only)
- `kohei_consolidated_product_engineering_spec_v1_roadmap.md`, `manifest.json`
- `MAG_documentation/`, `WAG_documentation/`
- `package-lock.json`, `dist/`

## Large files (> 600 lines; grep symbol first, read only needed line range)
`FocusContext.tsx`, `excelExport.ts`, `PrepLogModal.tsx`, `FocusTimerWidget.tsx`, `CoachTrainingView.tsx`, `CoachMusicView.tsx`, `PrepPlanModal.tsx`, `PlanDayEditor.tsx`, `CoachWidgetsContext.tsx`, `CoachBlockModal.tsx`, `planning.ts`, `PrepView.tsx`, `FocusChallengeWidget.tsx`, `PlanView.tsx`, `demoData.ts`, `CoachPlanView.tsx`, `ElementSelectorModal.tsx`, `RoutinesView.tsx`, `CoachMusicStrip.tsx`.

## Token efficiency
- **Grep before reading:** Locate symbols first, then read only the needed line range.
- **Batch tool calls:** Issue independent `read_file` and `edit_file` calls in parallel; finish all edits before running verification.
- **Offload broad discovery:** Use a `research` subagent for multi-file exploration.
- **Skip planning overhead:** Execute directly without Plan Mode for small or clearly scoped tasks.
- **Keep replies concise:** Do not re-summarize diffs or repeat file contents.

## Hard invariants
- **Verification integrity:** Never silence compiler, lint, or test errors (`: any`, `as any`, `@ts-ignore`, `@ts-expect-error`, `eslint-disable`, or weakened/skipped assertions in `tests/`).
- **Themes & CSS order:** Follow `src/styles/AGENTS.md` (9 styles × 3 modes, semantic tokens only); never reorder `@import`s in `src/index.css`.
- **i18n parity:** Edit matching slices under `src/i18n/en/` and `src/i18n/it/` together (`typeof en<Slice>` enforces key parity); pure state transitions live in `src/context/actions/`.
- **Storage & migrations:** Keep schema changes additive (`SCHEMA_VERSION` + `MIGRATIONS` + `tests/fixtures/`), register every persisted `AppState` store in `STORE_REGISTRY`, validate imported JSON and local `.svg` media paths, and keep `wipeStorage()` synced.
- **Layer boundaries (`no-restricted-imports`):** `types` pure; `engine` pure; `utils`/`storage` never import components, contexts, or `actions`; Gymnast views never import `coach/`; components never import `storage/idb`. Fix the import, never weaken the rule.
- **Inverse-only Undo:** `offerRemovalUndo` must capture only the removed record/inverse transition — never snapshot whole `AppState` or call `replaceState(snap)`.
- **Modularity & reuse:** Search `src/utils/` and `android/` before creating utilities; keep domain logic out of React components; aim to keep `src/` files ≤ 650 lines when possible (extract cohesive helpers when a file grows beyond ~650 lines; CI hard-fails unlisted files over 1000 lines and `src/types/` over 350); never add/upgrade `package.json` deps without approval.
- **Scope containment:** Do not refactor unrelated files, rename exports, or alter configs outside the requested task.
- **Swipeable sub-tabs:** Any new tile, card, or modal with local sub-tabs must use `SwipeTabs` (`src/components/common/SwipeTabs.tsx`) so body swiping, sliding pill tracking, auto-height panes, and `PageSwiper` edge handoff stay consistent.
- **Docs sync:** Update matching `docs/*.md`, `docs/file-map/*.md`, and `docs/README.md` in the same change (`scripts/export-agent-context.mjs` uses glob-based module rules, so only new top-level areas need a new rule; verify with `node scripts/export-agent-context.mjs --check`).

## Scoped rules (read when working in that area)
- `android/AGENTS.md` — Android Java, Gradle, Capacitor, or manifest files
- `src/components/coach/AGENTS.md` — Coach Mode pages, controls, tours, or music
- `src/styles/AGENTS.md` — themes, CSS tokens, or visual styles

## Verification ladder
1. Iterate with targeted checks: `npm run typecheck`, `npm run lint`, and `npx vitest run --reporter=dot --silent=true <file>`.
2. Run `npx vitest run --reporter=dot --silent=true tests/themes.test.ts tests/invariants.test.ts tests/deadCode.test.ts` after style/doc/file changes, then `node scripts/export-agent-context.mjs --check` and `npm run check:quiet` before finishing.
3. Run `npm run test:themes` (after `npm run build`) for CSS/theme/shared-component changes, and `npm run test:browser` for UI/browser flows.
