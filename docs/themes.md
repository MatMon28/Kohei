# Visual system and themes

> **Scope:** the semantic token layer, apparatus colours, the shared component classes and how to add a theme.
>
> **Read when:** you style a new component, change a colour, or add a theme or tone.
>
> **Related:** [architecture.md](architecture.md), [file-map/app-shell.md](file-map/app-shell.md), [roadmap.md](roadmap.md) (item 5)

## Rules

1. **Never put a palette colour in a component.** No hex values, no Tailwind palette classes (`bg-green-200`), no arbitrary colour classes. Use the semantic utilities: `bg-canvas`, `bg-card`, `bg-inset`, `bg-hover`, `border-line`, `text-ink`, `text-muted`, `text-on-ink`, and the tone set `bg-tone`, `border-tone-border`, `text-tone-ink`, `bg-tone-soft`, `text-tone-accent`, plus `ok-*` / `fail-*`.
2. **Colour a subtree with `data-tone`.** `data-tone="FX"` (any apparatus id), `COND`, `DAILY`, `OK`, `FAIL`, `NEUTRAL` switch the five `--tone-*` variables for everything inside.
3. **Use the shared classes** for cards and controls so every surface changes with the theme: `.kh-tile`, `.kh-card`, `.kh-inner`, `.kh-btn` (`data-variant="solid|tone|danger"`, `data-size`), `.kh-chip`, `.kh-tag`, `.kh-seg`, `.kh-input`, `.kh-rate`, `.kh-switch`, `.kh-verdict`, `.kh-mark`.
4. Verify **Classic · Light**, **Classic · Lite Dark**, and **Classic · Dark** for every new surface (WCAG AA contrast).

## Files (import order in `src/index.css` is the cascade order; do not reorder)

| File | Holds |
| --- | --- |
| `styles/fonts.css` | Bundled `@font-face` rules: Plus Jakarta Sans Variable (UI) and Nunito 800 / 900 (wordmark). |
| `styles/theme-tokens.css` | `@theme inline` mapping of utilities to custom properties; the Classic light and dark token blocks; apparatus and section tokens; the `data-tone` switches; base element rules. |
| `styles/motion.css` | Easing variables, entrance animations, `.pressable`, `.kh-collapse`, swipe and dock classes, reduced-motion overrides. |
| `styles/chrome.css` | Header surface, wordmark, tab pill, dock, dialogs. |
| `styles/cards.css` | Tiles, cards, buttons, chips, fields, stats bars and chart strokes. |

`chrome.css` and `cards.css` are wrapped in `@layer components`, so a Tailwind utility on the same element (`pl-10`, `w-full`, `!h-7`) still wins.

## Tokens

- **Surfaces and text** (`html[data-theme="classic"][data-mode="light|lite-dark|dark"]`): `--bg-canvas` (`#EFE9DD` light, `#272A33` lite-dark, `#13151A` dark), `--bg-card`, `--bg-inset`, `--bg-hover`, `--border-default`, `--text-primary`, `--text-muted`, `--text-on-ink`, `--shadow-float`, `--scrim`, and the shape tokens `--card-radius` (24 px), `--inner-radius` (16 px), `--tile-border-width` (3 px).
- **Palette** (`--pal-<name>-bg|border|ink|soft|accent`): green, rose, sky, peach, gold, lavender, teal, sand. Light mode is pastel fill with dark ink; dark mode is a deep tint with pastel ink.
- **Apparatus** (`--apparatus-<id>-bg|border|ink|soft|accent`):

| Apparatus | Colour |
| --- | --- |
| FX / CL | green |
| PH / CM, BB / TR | rose |
| SR / AN | sky |
| VT | peach |
| PB / PP | gold |
| HB / SB, UB / PA | lavender |

- **Sections:** `--section-conditioning-*` (teal), `--section-daily-*` (sand). **Verdicts:** `--ok-*` (green), `--fail-*` (rose).

## Typography and brand

Plus Jakarta Sans for the UI with `tabular-nums` on every figure; the lowercase `kohei` wordmark is Nunito Black with the "o" drawn as a still ring on its straps (`components/common/Brand.tsx`), inked with `--text-primary`. The app icon (`public/favicon.svg`) is the same ring on a green pastel tile with a thick border.

## Adding a theme

1. Add the id to `ThemeId` (`src/types/index.ts`) and an entry to `THEMES` in `src/utils/themes.ts` (label, canvas colours per mode).
2. Add `html[data-theme="<id>"][data-mode="light"]` and `[data-mode="dark"]` blocks in `styles/theme-tokens.css` that redefine the surface, palette, apparatus, section and verdict tokens (copy the Classic blocks). Shape tokens can change too.
3. Mirror the canvas colours in the pre-paint script of `index.html` and, for Android, in `res/values*/colors.xml`.
4. `normalizeSettings` currently forces `theme: 'classic'`; allow the new id there. Settings > Theme lists every registry entry automatically.
