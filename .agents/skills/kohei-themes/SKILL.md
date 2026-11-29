---
name: kohei-themes
description: >-
  Use when creating or editing Kohei theme styles, CSS tokens, apparatus tones,
  shared component classes, or launch/icon colours across Light and Dark modes.
---

# Kohei Themes Workflow

1. Read `docs/themes.md` first.
2. Never reorder `@import` lines in `src/index.css` (`fonts.css` -> `theme-tokens.css` -> `motion.css` -> `chrome.css` -> `cards.css`).
3. Follow the token and component rules:
   - Never use raw hex values, Tailwind palette classes (`bg-green-200`), or arbitrary colour classes in TSX/CSS components. Use the semantic utilities mapped in `src/styles/theme-tokens.css`.
   - Define both `[data-mode="light"]` and `[data-mode="dark"]` token blocks with WCAG AA contrast.
   - Colour apparatus and section subtrees with `data-tone` (`FX` / apparatus id, `COND`, `DAILY`, `OK`, `FAIL`, `NEUTRAL`).
   - Keep `chrome.css` and `cards.css` inside `@layer components` so Tailwind utilities on the same element still win.
4. If adding a new theme or changing `--bg-canvas`:
   - Register the theme in `ThemeId` (`src/types/index.ts`), `THEMES` (`src/utils/themes.ts`), and `normalizeSettings` if needed.
   - Sync the canvas colours in the pre-paint script in `index.html` and, for Android, in `android/app/src/main/res/values*/colors.xml`.
5. Verify with `npm run typecheck` and `npm run build`, and check both **Classic · Light** and **Classic · Dark**.
