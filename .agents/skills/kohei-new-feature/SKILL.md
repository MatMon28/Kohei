---
name: kohei-new-feature
description: >-
  Use when implementing a new Kohei feature, tab, tile, dialog, or dock control
  in source code to ensure storage, themes, i18n, and docs stay consistent.
---

# Kohei New Feature Checklist

Route first via `docs/README.md` and `docs/file-map/README.md` (open only the matching doc and area file), then verify each item below:

1. **Storage & data model:** If adding or renaming a stored field or entity, update `src/types/index.ts`, the IndexedDB / bootstrap cache layer in `src/storage/`, and `SCHEMA_VERSION` / migrations if needed (see `docs/storage-and-privacy.md` and `docs/data-model.md`).
2. **Themes & styles (follow `docs/themes.md` across `Classic · Light` and `Classic · Dark`):**
   - Never put a palette colour, hex value, raw Tailwind palette class (`bg-green-200`), or arbitrary colour class (`bg-[#...]`, `text-[#...]`) in a component.
   - Use semantic utilities (`bg-canvas`, `bg-card`, `bg-inset`, `bg-hover`, `border-line`, `text-ink`, `text-muted`, `text-on-ink`, `bg-tone`, `border-tone-border`, `text-tone-ink`, `bg-tone-soft`, `text-tone-accent`, `ok-*`, `fail-*`).
   - Colour subtrees with `data-tone` (`FX` / apparatus id, `COND`, `DAILY`, `OK`, `FAIL`, `NEUTRAL`).
   - Reuse shared classes (`.kh-tile`, `.kh-card`, `.kh-inner`, `.kh-btn`, `.kh-chip`, `.kh-tag`, `.kh-seg`, `.kh-input`, `.kh-rate`, `.kh-switch`, `.kh-verdict`, `.kh-mark`, `.pressable`) and shared components (`components/common/`). Add `tabular-nums` on dynamic numbers, and never reorder `@import` lines in `src/index.css`.
3. **i18n:** Add both EN and IT strings in `src/i18n/en.ts` and `src/i18n/it.ts` (`it: typeof en` enforces parity), read them via `useApp()`, and follow `docs/i18n.md` (FIG/FGI codes, decimal comma in Italian).
4. **Docs & verification:** Update the matching `docs/*.md` and `docs/file-map/*.md` rows (`docs/README.md#keeping-the-docs-current`), iterate with `npm run typecheck` and `npm run lint`, run `npm run build`, and verify UI flows with `npm run test:browser` (`scripts/smoke.mjs`) across Light/Dark modes and EN/IT.

## Styles parity (all 9 styles x 3 modes)

Every new tile, card, field, modal or control must follow `docs/styles-guide.md#when-adding-a-new-feature-page-tile-card-field-modal-or-control`: shared `.kh-*` classes and `data-tone`, semantic utilities only, `data-tone-ink` on tinted glyphs and titles (Minimal), radius tokens instead of `rounded-full` on tall containers, and a check of the canary matrix (Classic Light / Lite Dark / Dark, Glass Light, Pop Dark, Angular Lite Dark, Minimal Dark).
