---
name: kohei-new-feature
description: >-
  Use when implementing a new Kohei feature, tab, tile, dialog, or dock control
  in source code to ensure storage, themes, i18n, and docs stay consistent.
---

# Kohei New Feature Checklist

Route first via `docs/README.md` and `docs/file-map/README.md` (open only the matching doc and area file), then verify each item below:

1. **Reuse before building (features, components, hooks, utilities):**
   - Always check whether the requested feature, flow, UI pattern, or logic already exists elsewhere in the app.
   - If an existing feature or component covers part or all of the need, **reuse it**—and generalize/modify it (e.g. via props, options, or shared helpers) so it serves both the original and new use cases cleanly.
   - Whenever a new feature can reuse existing building blocks, do so by default—skip reuse only if there is a clearly better way to implement it or if the user prompt specifically requests a distinct/new implementation.
2. **Storage & data model:** If adding or renaming a stored field or entity, update `src/types/index.ts`, the IndexedDB / bootstrap cache layer in `src/storage/`, and `SCHEMA_VERSION` / migrations if needed (see `docs/storage-and-privacy.md` and `docs/data-model.md`).
3. **Themes & styles (follow `docs/themes.md` across `Classic · Light` and `Classic · Dark`):**
   - Never put a palette colour, hex value, raw Tailwind palette class (`bg-green-200`), or arbitrary colour class (`bg-[#...]`, `text-[#...]`) in a component.
   - Use semantic utilities (`bg-canvas`, `bg-card`, `bg-inset`, `bg-hover`, `border-line`, `text-ink`, `text-muted`, `text-on-ink`, `bg-tone`, `border-tone-border`, `text-tone-ink`, `bg-tone-soft`, `text-tone-accent`, `ok-*`, `fail-*`).
   - Colour subtrees with `data-tone` (`FX` / apparatus id, `COND`, `DAILY`, `OK`, `FAIL`, `NEUTRAL`).
   - Reuse shared classes (`.kh-tile`, `.kh-card`, `.kh-inner`, `.kh-btn`, `.kh-chip`, `.kh-tag`, `.kh-seg`, `.kh-input`, `.kh-rate`, `.kh-switch`, `.kh-verdict`, `.kh-mark`, `.pressable`) and shared components (`components/common/`). Add `tabular-nums` on dynamic numbers, and never reorder `@import` lines in `src/index.css`.
4. **i18n:** Add both EN and IT strings in `src/i18n/en.ts` and `src/i18n/it.ts` (`it: typeof en` enforces parity), read them via `useApp()`, and follow `docs/i18n.md` (FIG/FGI codes, decimal comma in Italian).
5. **Documentation & file-map sync (mandatory in the same change — never defer):**
   - For **every** added, renamed, moved, or deleted file under `src/`, `scripts/`, `public/`, `docs/`, or `android/`, update the matching table in `docs/file-map/*.md` (and its directory `Scope` header if a folder changed) **and** update `scripts/export-agent-context.mjs` (`EXPORT_GROUPS` or `EXCLUDED_FILES`).
   - Update every affected doc per `docs/README.md#keeping-the-docs-current` (e.g., `features.md`, `coach-mode.md`, `data-model.md`, `storage-and-privacy.md`, `architecture.md`, `navigation-gestures.md`, `i18n.md`, `roadmap.md`, `known-gaps.md`, `setup-build.md`, `verification.md`). If you introduce a major new surface or mode, create a dedicated `docs/<topic>.md` and link it in `docs/README.md`.
6. **Verification before finishing:** Iterate with `npm run typecheck` and `npm run lint`, run `node scripts/export-agent-context.mjs --check`, run `npm run check` (`typecheck` + `lint` + `vitest run` + `vite build`, which also enforces `tests/invariants.test.ts` doc/export sync), and verify UI flows with `npm run test:browser` (`scripts/smoke.mjs`) across Light/Dark modes and EN/IT.

## Styles parity (all 9 styles x 3 modes)

Every new tile, card, field, modal or control must follow `docs/styles-guide.md#when-adding-a-new-feature-page-tile-card-field-modal-or-control`: shared `.kh-*` classes and `data-tone`, semantic utilities only, `data-tone-ink` on tinted glyphs and titles (Minimal), radius tokens instead of `rounded-full` on tall containers, and a check of the canary matrix (Classic Light / Lite Dark / Dark, Glass Light, Pop Dark, Angular Lite Dark, Minimal Dark).
