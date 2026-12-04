---
name: kohei-release-docs
description: >-
  Use after any feature round, refactor, script/storage change, or before
  finishing a task to ensure all Kohei docs, file maps, and export manifests are
  100% in sync and verified.
---

# Kohei Release & Docs Workflow

1. **Audit file maps (`docs/file-map/*.md`):** Compare every file in `src/`, `scripts/`, `public/`, and `android/` against the tables (and directory `Scope` lines) in `docs/file-map/*.md`. Add missing entries, remove deleted ones, and keep descriptions aligned with current behaviour.
2. **Sync topic docs (`docs/*.md`) & index (`docs/README.md`):** Follow `docs/README.md#keeping-the-docs-current` and update every affected document (`features.md`, `coach-mode.md`, `data-model.md`, `storage-and-privacy.md`, `architecture.md`, `navigation-gestures.md`, `i18n.md`, `themes.md`, `setup-build.md`, `pwa.md`, `android-apk.md`). If adding a new doc file, register it in both `docs/README.md` tables.
3. **Check `docs/known-gaps.md` & `docs/roadmap.md`:** Mark newly shipped items as implemented in `roadmap.md` and remove/update any gap in `known-gaps.md` that no longer applies. Verify constants (`DB_VERSION`, `SCHEMA_VERSION`, script lists, test counts) match the code.
4. **Update & verify context export manifest:** Update `scripts/export-agent-context.mjs` for any created, renamed, or deleted files and run `node scripts/export-agent-context.mjs --check` (must exit `0` with zero uncategorized files).
5. **Run verification & update `docs/verification.md`:**
   - `npm run check` (`typecheck` + `lint` + `vitest run` + `vite build` — enforces `tests/invariants.test.ts` doc/export sync checks)
   - `npm run test:browser` (`node scripts/smoke.mjs`, requires Playwright and a fresh `npm run build`) when UI/browser flows changed
   - Update `docs/verification.md` with the current verification scope and results.
