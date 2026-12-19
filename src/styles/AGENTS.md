# Styles & Themes Rules

- **Semantic utilities only:** Never put raw palette classes (`bg-green-200`), hex values, arbitrary colour classes (`bg-[#...]`, `text-[#...]`, `border-[#...]`), or hardcoded `font-family` in components. Use `bg-canvas`, `bg-card`, `bg-inset`, `bg-hover`, `border-line`, `text-ink`, `text-muted`, `text-on-ink`, `bg-tone`, `border-tone-border`, `text-tone-ink`, `bg-tone-soft`, `text-tone-accent`, `ok-*`, `fail-*`.
- **`data-tone` & shared classes:** Set `data-tone` (`FX` / apparatus id, `COND`, `DAILY`, `OK`, `FAIL`, `NEUTRAL`, `CORAL`, `INDIGO`, `LIME`, `MAGENTA`) and reuse `.kh-tile`, `.kh-card`, `.kh-inner`, `.kh-btn`, `.kh-chip`, `.kh-tag`, `.kh-seg`, `.kh-input`, `.kh-rate`, `.kh-switch`, `.kh-verdict`, `.kh-mark`, `.kh-icon-btn`, `.kh-mini-btn`.
- **Minimal `data-tone-ink` rule:** Mark tinted glyphs and titles with `data-tone-ink` (Minimal tints only those).
- **CSS `@import` cascade order:** Never reorder `@import`s in `src/index.css` (`tests/invariants.test.ts` enforces exact order; see `docs/styles-guide.md`).
- **Verification:** Check **Classic · Light**, **Classic · Lite Dark**, **Classic · Dark**, plus the full 27-pair canary matrix across all 9 styles; run `npm run build && npm run test:themes` (all 27 theme×mode pairs incl. Mono, live computed contrast, and reduced-motion).
