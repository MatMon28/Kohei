---
name: kohei-themes
description: >-
  Use when creating or editing Kohei theme styles, CSS tokens, apparatus tones,
  shared component classes, or launch/icon colours across the 9 styles and 3 modes.
---

# Kohei Themes Workflow

1. Read `docs/styles-guide.md` first (styles, requirements, CSS part ownership), then `docs/themes.md` for the token layer.
2. Never reorder `@import` lines in `src/index.css` (`fonts` -> `theme-tokens` -> `theme-angular|aurora|pop|playful|minimal-mono|glass|material` -> `motion` -> `chrome` -> `cards` -> `themed-cards` -> `themed-overrides` -> `themed-tones` -> `themed-glass` -> `themed-material`).
3. Follow the style requirements:
   - Define `light`, `lite-dark` and `dark` blocks (`html[data-theme="<id>"][data-mode="<mode>"]`) with an opaque `#rrggbb` `--bg-canvas`, the eight `--pal-*` families and the shape tokens. Hex literals live only in `theme-tokens.css` and `theme-<style>.css`; `chrome`, `cards`, `motion` and every `themed-*.css` use tokens.
   - Classic keeps pastel tiles with dark ink in all three modes; text on cards uses `text-ink`, `text-muted` or the `*-accent` tones, never `text-tone-ink`.
   - Respect Minimal's text / icon-only rule (`data-tone-ink`, `--tone-accent` on neutral `--bg-card`).
   - Maintain WCAG AA contrast (`>= 4.5:1` text, ink on field and soft, accent on `--bg-card` and `--bg-inset`; Mono across 10 hues x 3 modes with exact ratios).
   - Never use `999px` radii on tall containers, never pass gradients into `border-color` or `color-mix()`, and give Aurora / Glass opaque `prefers-reduced-transparency` fallbacks.
   - Keep `chrome.css`, `cards.css` and `themed-*.css` inside `@layer components`.
4. If `--bg-canvas` changes for any style or mode: update `THEMES[id].canvas` (`src/utils/themes.ts`) and `BG_MAP` in `index.html` (the tests compare them); for Classic also `android/app/src/main/res/values/colors.xml` and `values-night/colors.xml`.
5. Whenever you add, rename, or remove CSS files, styles, or tokens, update `docs/themes.md`, `docs/styles-guide.md`, `docs/file-map/app-shell.md`, and `scripts/export-agent-context.mjs`.
6. Verify with `npx vitest run tests/themes.test.ts tests/invariants.test.ts`, `node scripts/export-agent-context.mjs --check`, `npm run typecheck` and `npm run build`; inspect the canary matrix from the guide.
