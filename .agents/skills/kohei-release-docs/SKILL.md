---
name: kohei-release-docs
description: >-
  Use after any feature round, refactor, script/storage change, or before
  finishing a task to ensure all Kohei docs, file maps, and export manifests are
  100% in sync and verified.
---

# Kohei Release & Docs Workflow

1. **Audit file maps (`docs/file-map/*.md`):** Compare changed files in `src/`, `scripts/`, `public/`, `.github/workflows/`, and `android/` against `docs/file-map/*.md`; add missing entries, remove deleted ones, and keep roles accurate.
2. **Sync topic docs (`docs/*.md`) & index (`docs/README.md`):** Follow `docs/README.md#keeping-the-docs-current` and update every affected document (`features.md`, `coach-mode.md`, `data-model.md`, `storage-and-privacy.md`, `architecture.md`, `navigation-gestures.md`, `ui-patterns.md`, `i18n.md`, `styles-guide.md`, `setup-build.md`, `pwa.md`, `android-apk.md`). Register any new doc in `docs/README.md`.
3. **Check `docs/known-gaps.md` & constants:** Remove resolved gaps and verify `DB_VERSION`, `SCHEMA_VERSION`, `npm` scripts, and workflow descriptions match the code.
4. **Verify context export manifest:** Run `node scripts/export-agent-context.mjs --check` (must exit `0` with zero uncategorized files; edit `MODULES` in `scripts/export-agent-context.mjs` only if it reports uncategorized/duplicate paths).
5. **Run verification & update `docs/verification.md`:**
   - `npm run check:quiet` (`typecheck` + `lint` + `test:quiet` + `vite build` — enforces `tests/invariants.test.ts` doc/export sync checks)
   - `npm run test:themes` / `npm run test:browser` when styles or interactive UI flows changed
   - Update `docs/verification.md` if verification scope or CI workflows changed.
