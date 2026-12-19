---
name: kohei-themes
description: >-
  Use when creating or editing Kohei theme styles, CSS tokens, apparatus tones,
  shared component classes, or launch/icon colours across the 9 styles and 3 modes.
---

# Kohei Themes Workflow

1. Read `src/styles/AGENTS.md` and `docs/styles-guide.md` first (9 styles, token contract, CSS part ownership).
2. Never reorder `@import` lines in `src/index.css` (`fonts` -> `theme-tokens` -> `theme-angular|aurora|pop|playful|minimal-mono|glass|material` -> `motion` -> `chrome` -> `cards` -> `themed-cards` -> `themed-overrides` -> `themed-tones` -> `themed-glass` -> `themed-material`).
3. Theme-authoring invariants:
   - Define `light`, `lite-dark`, and `dark` blocks (`html[data-theme="<id>"][data-mode="<mode>"]`) with an opaque `#rrggbb` `--bg-canvas`, all `--pal-*` families, and shape tokens. Hex literals belong only in `theme-tokens.css` and `theme-<style>.css`.
   - Maintain WCAG AA contrast (`>= 4.5:1` text, ink on `--pal-*-bg` and `--pal-*-soft`, accent on `--bg-card` and `--bg-inset`; Mono across 10 hues × 3 modes).
   - Never use `999px` radii on tall containers, never pass gradients into `border-color` or `color-mix()`, give Aurora / Glass opaque `prefers-reduced-transparency` fallbacks, and keep `chrome.css`, `cards.css`, and `themed-*.css` inside `@layer components`.
4. If `--bg-canvas` changes for any style/mode: update `THEMES[id].canvas` (`src/utils/themes.ts`) and `BG_MAP` in `index.html`; for Classic also update `android/app/src/main/res/values/colors.xml`, `values-night/colors.xml`, `values/ic_launcher_background.xml`, `scripts/render-icons.py`, `public/manifest.webmanifest`, and `capacitor.config.json`.
5. Update `docs/styles-guide.md` and `docs/file-map/app-shell.md` for any CSS/token changes (and `scripts/export-agent-context.mjs` only if outside `src/styles/**`).
6. Verify with `npx vitest run --reporter=dot --silent=true tests/themes.test.ts tests/invariants.test.ts`, `node scripts/export-agent-context.mjs --check`, `npm run build`, and `npm run test:themes`.
