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

## Large files (grep symbol first; read only needed line range)
`StatsView.tsx`, `src/i18n/en.ts`, `src/i18n/it.ts`, `src/styles/theme-*.css`.

## Token efficiency
- **Grep before reading:** Use `rg -n` to locate symbols first, then read only the needed line range (never whole files unless small).
- **Batch tool calls:** Issue independent `read_file` and `edit_file` calls in parallel; finish all related edits before running verification commands.
- **Offload broad discovery:** Use a `research` subagent for multi-file exploration so raw file reads stay out of the main session context.
- **Skip planning overhead:** Execute directly without Plan Mode for small or clearly scoped tasks.
- **Keep replies concise:** Do not re-summarize diffs or repeat file contents.

## Hard invariants
- **Themes & styles parity:** Follow [docs/styles-guide.md](docs/styles-guide.md) (all 9 styles x 3 modes) and [docs/themes.md](docs/themes.md) (token layer). Never put a palette colour, hex value, raw Tailwind palette class (`bg-green-200`), or arbitrary colour class (`bg-[#...]`, `text-[#...]`, `border-[#...]`) in a component — use semantic utilities (`bg-canvas`, `bg-card`, `bg-inset`, `bg-hover`, `border-line`, `text-ink`, `text-muted`, `text-on-ink`, `bg-tone`, `border-tone-border`, `text-tone-ink`, `bg-tone-soft`, `text-tone-accent`, `ok-*`, `fail-*`), `data-tone` (`FX` / apparatus id, `COND`, `DAILY`, `OK`, `FAIL`, `NEUTRAL`), and shared classes (`.kh-tile`, `.kh-card`, `.kh-inner`, `.kh-btn`, `.kh-chip`, `.kh-tag`, `.kh-seg`, `.kh-input`, `.kh-rate`, `.kh-switch`, `.kh-verdict`, `.kh-mark`). Mark tinted glyphs / titles with `data-tone-ink` (Minimal tints only those). Always verify **Classic · Light**, **Classic · Lite Dark** and **Classic · Dark**, plus the canary styles (`Glass · Light`, `Pop · Dark`, `Angular · Lite Dark`, `Minimal · Dark`).
- **CSS order:** Never reorder `@import`s in `src/index.css` (`docs/styles-guide.md#css-parts-and-ownership`); `tests/invariants.test.ts` enforces it.
- **i18n parity:** Edit `src/i18n/en.ts` and `src/i18n/it.ts` together (`it` is typed as `typeof en`, so missing/extra keys fail `typecheck`); follow `docs/i18n.md`.
- **Docs sync (mandatory in the same change):** Never leave documentation for later. Whenever you add, rename, delete, or change any feature, script, storage field, or file, update the matching `docs/*.md`, `docs/file-map/*.md`, `docs/README.md`, and `scripts/export-agent-context.mjs` in the same task (`docs/README.md#keeping-the-docs-current`, `.agents/skills/kohei-release-docs/SKILL.md`).
- **Coach Quick-Start & Spotlight Tour sync:** Whenever any Coach Mode page, control, or workflow changes, update the Quick-Start steps, per-page Spotlight Tour targets/copy (`CoachSpotlightTour` + `en.ts`/`it.ts`), and temporary preview data (`coachTourPreview.ts`) in the same task.

## Verification ladder
1. Iterate with targeted checks: `npm run typecheck` and `npm run lint`.
2. Run `npx vitest run tests/themes.test.ts tests/invariants.test.ts` after any style, doc, or file addition, then `node scripts/export-agent-context.mjs --check` and `npm run check` before finishing.
3. Run `npm run test:browser` (`node scripts/smoke.mjs`, requires Playwright and a fresh `npm run build`) for UI/browser flows.
