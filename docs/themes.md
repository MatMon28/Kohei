# Visual system and themes

> **Scope:** the semantic token layer, apparatus colours, the shared component classes and how to add a theme.
>
> **Read when:** you style a new component, change a colour, or add a theme or tone.
>
> **Related:** [styles-guide.md](styles-guide.md) (the nine styles and the mandatory requirements), [architecture.md](architecture.md), [file-map/app-shell.md](file-map/app-shell.md), [roadmap.md](roadmap.md) (item 5)

## Rules

1. **Never put a palette colour in a component.** No hex values, no Tailwind palette classes (`bg-green-200`), no arbitrary colour classes. Use the semantic utilities: `bg-canvas`, `bg-card`, `bg-inset`, `bg-hover`, `border-line`, `text-ink`, `text-muted`, `text-on-ink`, and the tone set `bg-tone`, `border-tone-border`, `text-tone-ink`, `bg-tone-soft`, `text-tone-accent`, plus `ok-*` / `fail-*`.
2. **Colour a subtree with `data-tone`.** `data-tone="FX"` (any apparatus id), `COND`, `DAILY`, `OK`, `FAIL`, `NEUTRAL` switch the five `--tone-*` variables for everything inside.
3. **Use the shared classes** for cards and controls so every surface changes with the theme: `.kh-tile`, `.kh-card`, `.kh-inner`, `.kh-btn` (`data-variant="solid|tone|danger"`, `data-size`), `.kh-chip`, `.kh-tag`, `.kh-seg`, `.kh-input`, `.kh-rate`, `.kh-switch`, `.kh-verdict`, `.kh-mark`.
4. Verify **Classic · Light**, **Classic · Lite Dark**, and **Classic · Dark** for every new surface (WCAG AA contrast).

## Files (import order in `src/index.css` is the cascade order; do not reorder)

| File | Holds |
| --- | --- |
| `styles/fonts.css` | Bundled `@font-face` rules: Nunito (400–900), Plus Jakarta Sans, Space Grotesk, Chakra Petch, Roboto. |
| `styles/theme-tokens.css` | `@theme inline` mapping, shape defaults, the Classic Light / Lite Dark / Dark blocks, apparatus and section tokens, `data-tone` switches, base rules. |
| `styles/theme-angular.css`, `theme-aurora.css`, `theme-pop.css`, `theme-playful.css`, `theme-minimal-mono.css`, `theme-glass.css`, `theme-material.css` | Tokens of the other eight styles (see [styles-guide.md](styles-guide.md)). |
| `styles/motion.css` | Easing variables, entrance animations, `.pressable`, `.kh-collapse`, swipe and dock classes, reduced-motion overrides. |
| `styles/chrome.css` | Header surface, wordmark, tab pill, dock, dialogs. |
| `styles/cards.css` | Tiles, cards, buttons, chips, fields, stats bars and chart strokes. |
| `styles/themed-cards.css`, `themed-overrides.css`, `themed-tones.css`, `themed-glass.css`, `themed-material.css` | Style-specific component rules (outlines, chamfers, Minimal ink, blur and sheen, Material state layers). |

Everything after `motion.css` is wrapped in `@layer components`, so a Tailwind utility on the same element (`pl-10`, `w-full`, `!h-7`) still wins.

## Tokens

- **Surfaces and text** (`html[data-theme="<style>"][data-mode="light|lite-dark|dark"]`; Classic shown): `--bg-canvas` (`#EFE9DD` light, `#272A33` lite-dark, `#13151A` dark), `--bg-card`, `--bg-inset`, `--bg-hover`, `--border-default`, `--text-primary`, `--text-muted`, `--text-on-ink`, `--shadow-float`, `--scrim`, and the shape tokens `--card-radius` (24 px), `--inner-radius` (16 px), `--tile-border-width` (0 px in Classic), `--pill-radius`, `--icon-btn-radius`, `--nav-radius`, `--dock-radius`, `--card-border`, `--card-shadow`, `--clip-*`.
- **Palette** (`--pal-<name>-bg|border|ink|soft|accent`): green, rose, sky, peach, gold, lavender, teal, sand, coral, indigo, lime, magenta (12 chromatic families + `NEUTRAL`, picked visually via `ColorSwatchPicker.tsx`). Classic keeps the pastel fill with dark ink in **all three modes** (Dark and Lite Dark only darken the canvas and surfaces); `accent` is the on-surface tone used as text or bar fill on cards.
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

`--font-ui` (Nunito in Classic, Aurora, Minimal and Glass; each style names its face) for the UI with `tabular-nums` on every figure; the `kohei` wordmark (`components/common/Brand.tsx`) renders the transparent light/dark SVG logos (`public/kohei-logo-light.svg` for `light`, `public/kohei-logo-dark.svg` for `lite-dark` and `dark`). The app icon (`public/kohei-icon-light.svg` / `public/kohei-icon-dark.svg`) and `#kh-favicon` follow the same mode mapping.

## Adding a theme

Follow [styles-guide.md](styles-guide.md#mandatory-requirements-for-every-style): add the id to `ThemeId` (`src/types/index.ts`) and an entry to `THEMES` (`src/utils/themes.ts`: names, tag, swatches, canvas per mode); add `theme-<id>.css` with the shape block and three mode blocks (opaque `--bg-canvas`) and import it before `motion.css`; mirror the canvas colours in `BG_MAP` of `index.html`; add component rules to the matching `themed-*.css` only if the style needs geometry the tokens cannot express; extend `tests/themes.test.ts`. Settings > Style lists every registry entry automatically.
