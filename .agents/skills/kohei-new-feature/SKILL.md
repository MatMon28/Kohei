---
name: kohei-new-feature
description: >-
  Use when implementing a new Kohei feature, tab, tile, dialog, or dock control
  in source code to ensure storage, themes, i18n, and docs stay consistent.
---

# Kohei New Feature Checklist

> When running an intermediate wave from `prompts/`, follow the `AGENTS.md` Wave Prompt Override (defer `docs/file-map/*.md`, `export-agent-context.mjs`, and full `check:quiet` to the final wave).

Route directly via `AGENTS.md` (or `docs/README.md` and `docs/file-map/README.md` if unsure), then verify each item:

1. **Reuse before building:** Search `src/components/common/`, `src/utils/`, and domain folders first; generalize existing components/hooks (e.g., `SwipeTabs`, `Tile`, `Modal`) instead of duplicating patterns.
2. **Storage & data model:** Update the matching slice under `src/types/`, register any new persisted `AppState` store in `src/storage/storeRegistry.ts` (`STORE_REGISTRY`), update `wipeStorage()` if new keys/stores are added, and bump `SCHEMA_VERSION` + `MIGRATIONS` + `tests/fixtures/` when stored shapes change (`docs/storage-and-privacy.md`, `docs/data-model.md`).
3. **Themes & styles (9 styles × 3 modes):** Follow `src/styles/AGENTS.md` and `docs/styles-guide.md#core-rules` / `#mandatory-requirements-for-every-style` (semantic utilities only, `data-tone` + `data-tone-ink`, `.kh-*` shared classes, `tabular-nums` on numbers, radius tokens instead of `rounded-full` on tall cards, preserve `src/index.css` `@import` order).
4. **i18n parity:** Add EN and IT keys in the matching slices under `src/i18n/en/*.ts` and `src/i18n/it/*.ts` (`typeof en<Slice>` enforces parity), read via `useApp()`, and follow `docs/i18n.md`.
5. **Docs & file-map sync (same change):** Update the matching `docs/file-map/*.md` table and affected `docs/*.md` + `docs/README.md`. Run `node scripts/export-agent-context.mjs --check` and update `MODULES` in `scripts/export-agent-context.mjs` only if an added file is reported uncategorized.
6. **Verification:** Run `npm run check:quiet` (`typecheck` + `lint` + `test:quiet` + `vite build`, enforcing `tests/invariants.test.ts`), `npm run test:themes` (plus `npm run test:browser` when interactive UI flows changed), and `node scripts/export-agent-context.mjs --check` only when adding/renaming/moving files outside `src/`, `docs/`, or `android/app/src/main/java/`.
