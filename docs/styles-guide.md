# Styles, themes and requirements

> **Scope:** the semantic token layer, apparatus colours, all nine styles (`classic`, `angular`, `aurora`, `pop`, `playful`, `minimal`, `mono`, `glass`, `material`) across Light / Lite Dark / Dark, and the mandatory requirements for any new or edited UI surface or theme.
>
> **Read when:** you style a component, change tokens or CSS, add a theme or tone, or check style parity against Classic.
>
> **Related:** [architecture.md](architecture.md), [ui-patterns.md](ui-patterns.md), [file-map/app-shell.md](file-map/app-shell.md), [verification.md](verification.md)

The attribute scheme is `data-theme="<style>"`, `data-mode="light|lite-dark|dark"` (with `'system'` resolved via `prefers-color-scheme`), and `data-motion="normal|fast"` on `<html>`.

## Core rules

1. **Never put a palette colour or raw hex in a component.** No raw Tailwind palette classes (`bg-green-200`), no arbitrary hex colour classes (`bg-[#...]`), and no hardcoded `font-family` in components or `App.tsx` (enforced by `tests/invariants.test.ts` and `.agents/hooks/guard-edits.mjs`; `guard-edits.mjs` also blocks raw `#hex` literals in non-token `src/styles/*.css` files and `font-[...]`). Use the semantic utilities: `bg-canvas`, `bg-card`, `bg-inset`, `bg-hover`, `border-line`, `text-ink`, `text-muted`, `text-on-ink`, `bg-tone`, `border-tone-border`, `text-tone-ink`, `bg-tone-soft`, `text-tone-accent`, `ok-*`, `fail-*`.
2. **Colour a subtree with `data-tone`.** `data-tone="FX"` (any apparatus id), `COND`, `DAILY`, `OK`, `FAIL`, `NEUTRAL`, plus the standalone chromatic tones `CORAL`, `INDIGO`, `LIME`, `MAGENTA`, switch the five `--tone-*` variables for everything inside.
3. **Tinted elements:** a glyph or title inside a tone field gets `data-tone-ink` so Minimal tints only that text (see `Tile.tsx`). Never put `border-line` on a pastel tile, never put `text-tone-ink` on a plain card, and never use `--pill-radius` (`999px`) on tall/multi-line containers.
4. **Use the shared classes** for cards and controls so every surface changes with the theme: `.kh-tile` (`data-size="sm|xs"` for nested/compact tiles, `.kh-tile-neutral-body` for two-tone inner wells), `.kh-card`, `.kh-inner`, `.kh-btn` (`data-variant="solid|tone|danger"`, `data-size`), `.kh-chip`, `.kh-tag`, `.kh-seg`, `.kh-input`, `.kh-rate`, `.kh-switch`, `.kh-verdict`, `.kh-mark`, `.kh-icon-btn`, `.kh-mini-btn`, `.kh-swipe-tabs-*`, `.kh-hold-tooltip`.
5. **Verify** with `npx vitest run --reporter=dot --silent=true tests/themes.test.ts tests/invariants.test.ts` and `npm run test:themes` (`scripts/theme-canary.mjs`, testing all 27 theme×mode pairs across all 9 themes × `Light`/`Lite Dark`/`Dark`, live computed contrast, style-specific DOM signatures, and `prefers-reduced-motion: reduce`).

## Files (import order in `src/index.css` is the cascade order; do not reorder)

| File (`src/styles/`) | Contents |
| --- | --- |
| `fonts.css` | Bundled `@font-face` rules: Nunito (400–900), Space Grotesk Variable, Chakra Petch (500/600/700), Roboto (400/500/700). |
| `theme-tokens.css` | `@theme inline` mapping, shape defaults, Classic Light / Lite Dark / Dark blocks, apparatus/section/verdict mappings, `data-tone` switches, base rules. |
| `theme-angular.css`, `theme-aurora.css`, `theme-pop.css`, `theme-playful.css`, `theme-minimal-mono.css`, `theme-glass.css`, `theme-material.css` | **Tokens only** for the other 8 styles (Minimal + Mono share `theme-minimal-mono.css`). One shape block + three mode blocks each (Aurora and Glass include `@media (prefers-reduced-transparency: reduce)` fallbacks). |
| `motion.css` | Easing variables (`--ease-soft`, `--ease-bounce`, `--ease-exit`) and duration tokens (`--dur-press` through `--dur-bar` for `normal` and `data-motion="fast"`), entrance animations, `.pressable`, `.kh-collapse`, swipe and dock classes, and `@media (prefers-reduced-motion: reduce)` overrides (sole allowed home across `src/styles/`, enforced by `tests/invariants.test.ts`; also disables `.kh-preview-ring::after`, `.kh-landing-{iframe,track,dot}`, `.kh-preview-spotlight-layer`, `.kh-music-progress-fill`, `.kh-schedule-tile-shift`). |
| `chrome.css` | Header surface, wordmark, tab pill, dock, dialogs. |
| `cards.css` | Tiles (incl. `.kh-tile-neutral-body`), cards, buttons, chips, fields, `.kh-swipe-tabs-*`, `.kh-chip-scroll-fade`, `.kh-hold-tooltip`, music trimmer/workbench (`.kh-music-progress*`, `.kh-music-zone-{beep,silence,cut}`, `.kh-music-range`, `.kh-music-scrub-tooltip`, `.kh-music-title-input`), schedule grid/drag classes (`.kh-schedule-*`), timer stage (`.kh-timer-stage*`), soreness cells (`.kh-sore-cell`), `.kh-mono-mask`, landing/preview classes (`.kh-landing-*`, `.kh-preview-*`), stats bars, chart strokes, dynamic `will-change` only during active drags, and `.kh-cv-card`/`.kh-cv-row` off-screen `content-visibility: auto` classes. |
| `themed-cards.css` | Shared non-Classic rules: elevation, nested-card outlines (incl. `.kh-tile-neutral-body`), control outlines, Pop shadows (incl. `.kh-hold-tooltip`, `.kh-tile-pill`, `.kh-swipe-tabs-*`) and verdict outlines. |
| `themed-overrides.css` | Angular chamfers (incl. `.kh-tile-neutral-body`, `.kh-swipe-tabs-{pill,indicator}`, `.kh-tile-pill`, `.kh-hold-tooltip`), Pop nav shadow, tab-indicator radius. |
| `themed-tones.css` | Minimal's text-and-icon-only tone handling (incl. `.kh-tile-neutral-body`, `.kh-music-zone-{beep,silence}`, `.kh-hold-tooltip`, `.kh-swipe-tabs-pill[data-on-tile="true"]`, `.kh-bar-fill`, `.kh-time-bar`). |
| `themed-glass.css` | Glass and Aurora backdrop, sheen, blur on floating chrome, reduced-transparency rules. |
| `themed-material.css` | Material no-outline controls (incl. `.kh-swipe-tabs-pill`, `.kh-hold-tooltip`), state layers, squircles (incl. `.kh-tile-neutral-body`, `.kh-swipe-tabs-indicator`). |

Everything after `motion.css` is wrapped in `@layer components`, so a Tailwind utility on the same element (`pl-10`, `w-full`, `!h-7`) still wins. `tests/invariants.test.ts` and `.agents/hooks/guard-edits.mjs` enforce the exact `@import` order in `src/index.css`.

## Tokens & apparatus mapping

- **Surfaces and text** (`html[data-theme="<style>"][data-mode="light|lite-dark|dark"]`): `--bg-canvas`, `--bg-card`, `--bg-card-solid`, `--bg-inset`, `--bg-hover`, `--border-default`, `--text-primary`, `--text-muted`, `--text-on-ink`, `--shadow-float`, `--scrim`, and shape tokens (`--font-ui`, `--card-radius`, `--inner-radius`, `--tile-border-width`, `--pill-radius`, `--icon-btn-radius`, `--nav-radius`, `--nav-pill-radius`, `--dock-radius`, `--dock-btn-radius`, `--badge-radius`, `--bar-radius`, `--card-border`, `--card-shadow`, `--dock-border`, `--dock-shadow`, `--pill-border`, `--clip-*`).
- **Palette** (`--pal-<name>-bg|border|ink|soft|accent`): 12 chromatic families (`green`, `rose`, `sky`, `peach`, `gold`, `lavender`, `teal`, `sand`, `coral`, `indigo`, `lime`, `magenta`) + `NEUTRAL`, picked visually via `ColorSwatchPicker.tsx`. `accent` is the on-surface tone readable on `--bg-card` and `--bg-inset` in all modes.
- **Apparatus & sections** (defined once on `html[data-theme]` in `theme-tokens.css`):

| `data-tone` ID (EN / IT short code) | Palette family |
| --- | --- |
| `FX` (`FX` / `CL` — Floor) | `green` |
| `PH` (`PH` / `CM` — Pommel Horse), `BB` (`BB` / `TR` — Balance Beam) | `rose` |
| `SR` (`SR` / `AN` — Still Rings) | `sky` |
| `VT` (`VT` / `VT` — Vault) | `peach` |
| `PB` (`PB` / `PP` — Parallel Bars) | `gold` |
| `HB` (`HB` / `SB` — Horizontal Bar / Sbarra), `UB` (`UB` / `PA` — Uneven Bars) | `lavender` |
| `SB` (`SB` / `CI` — Strap Bar / Cinghietti) | `magenta` |
| `MT` (`MT` / `MT` — Mini-Trampoline / Mini Trampolino) | `indigo` |
| `COND` (`--section-conditioning-*`) | `teal` |
| `DAILY` (`--section-daily-*`) | `sand` |
| `OK` / `FAIL` (`--ok-*` / `--fail-*`) | `green` / `rose` |
| `CORAL`, `INDIGO`, `LIME`, `MAGENTA` (standalone tones) | matching palette family |

## The nine styles

| Style | Visual language & typography | Tiles, cards, borders & elevation | Tone handling |
| --- | --- | --- | --- |
| **Classic** (baseline) | Warm oat canvas (`#EFE9DD` / `#272A33` / `#13151A`), soft pastels (`Nunito`). | 24 px borderless pastel tiles (`--tile-border-width: 0px`, 1 px hairline in Light), flat cards (`--card-shadow: none`), bare outline glyphs, full-pill nav and dock. **Dark and Lite Dark keep pastel tiles with dark ink**; only the canvas and surfaces go dark. | Full-field pastel `--pal-*` families, identical fills in all three modes. |
| **Angular** | Tactical chamfered polygons (`Chakra Petch`). | `0px` radius + `--clip-lg/md/sm/xs/dock` chamfers, borderless, no shadows. | Full-field tactical tones (orange / steel / amber). |
| **Aurora** | Frosted glass on a lavender-violet gradient, mint + coral heroes (`Nunito`). | 22 px, translucent surfaces with `backdrop-filter: blur(16px)` on floating chrome (`blur(18px)` on dialogs), soft shadows, opaque `prefers-reduced-transparency` fallbacks. | Full-field translucent tones (`rgba`) with opaque fallbacks. |
| **Pop** | Neo-brutalist bold solids (`Space Grotesk`). | 20 px, `2px / 2.5px` outlines, hard offset shadows (`#000` Light, `#fde047` Lite Dark / Dark), 8 px controls. | Vibrant solids with near-black ink. |
| **Playful** | Soft bubbly indigo / pastel surfaces (`Space Grotesk`). | 24 px, subtle 1 px borders in all modes, soft shadows, rounded 32 / 40 px nav and dock. | Soft jewel tones (deep in dark modes, pastel in light). |
| **Minimal** | Hairline crisp slate (`Nunito`). | 14 px, flat `1px solid` borders, no shadows, 11 px rounded-square dock buttons. | **Text and icons only:** fields stay neutral `--bg-card`; only elements marked `data-tone-ink` and glyphs take `--tone-accent` (`>= 4.5:1` AA on `--bg-card` and `--bg-inset`). |
| **Mono** | One hue, ten choices (`MONO_HUES`), computed at runtime by `getMonoVariables()` (`Space Grotesk`). | 18 px, `1.5px` hue-tinted borders, flat. | Single-hue stepped tonal washes per palette family. |
| **Glass** | iOS Liquid Glass: balanced frosted panels on pearl-white cool mist (`#eef2fa`) + specular sheen (`Nunito`). | 26 px, multi-rim specular highlight (`--card-shadow` + `--glass-sheen`); live `blur(14px) saturate(160%)` on floating chrome only + GPU-promoted `body::before` backdrop. | Balanced crystal washes with high-contrast inner cards. |
| **Material** | Material You / M3 flat tonal containers (`Roboto`). | 24 px flat borderless containers, concentric squircles (`corner-shape: squircle` where supported), 8 px chips, state layers. | Full-field flat tonal containers. |

## Classic baseline specification

1. **Surfaces (`src/styles/theme-tokens.css`):**
   - **Light:** `--bg-canvas #EFE9DD`, `--bg-card #FBF8F2`, `--bg-inset #EFE9DD`, `--bg-hover #E6DECF`, `--border-default #E2D9C8`, `--text-primary #24201C`.
   - **Lite Dark:** `#272A33`, `#323642`, `#292D37`, `#414655`, `#484D5C`, `#F3F0EA`.
   - **Dark:** `#13151A`, `#1B1E26`, `#232733`, `#2C3140`, `#2A2F3D`, `#EDEBE6`.
2. **Dark rules:** Classic tiles keep dark ink on pastel fills in all modes; never use `--tone-ink` / `text-tone-ink` directly on `--bg-card` or `--bg-canvas`. Card text uses `text-ink`, `text-muted`, or `text-tone-accent` / `text-fail-accent` / `text-ok-accent` (`>= 4.5:1` on `--bg-card`).
3. **Geometry & typography:** top-level tile `--card-radius` (24 px), nested `--inner-radius` (16 px), bare 2 px outline glyphs in `ApparatusIcon.tsx`, minimum `11px` labels, weights `500-800`, `tabular-nums` on every figure.

## Mandatory requirements for every style

1. **Three modes + opaque `--bg-canvas` hex:** define `light`, `lite-dark`, and `dark` blocks in `html[data-theme="<id>"][data-mode="<mode>"]` with an opaque `#rrggbb` `--bg-canvas`, mirrored in `THEMES[id].canvas` (`src/utils/themes.ts`) and `BG_MAP` in `index.html`.
2. **Token contract:** surfaces (`--bg-*`, `--bg-card-solid`), inks (`--text-*`), `--border-default`, `--shadow-float`, `--scrim`, all `--pal-<name>-bg|border|ink|soft|accent` families, and all shape tokens.
3. **Minimal text/icon-only rule:** `--pal-*-bg` equals `--bg-card`, `--pal-*-soft` equals `--bg-inset`, and only `[data-tone-ink]`, tab glyphs, and dock glyphs take `--tone-accent`.
4. **Controls coherence:** `.kh-tab-indicator`, `.kh-dock`, `.kh-dock-btn`, `.kh-icon-btn`, tiles, cards, chips, switches, inputs, and dialogs follow tokens only.
5. **Accessibility:** `>= 4.5:1` contrast for `--text-primary` / `--text-muted` on `--bg-canvas` / `--bg-card`, `--pal-*-ink` on `--pal-*-bg` and `--pal-*-soft`, and `--pal-*-accent` on `--bg-card` and `--bg-inset`. Mono checks all 10 hues × 3 modes via `getBestContrastText` / `ensureContrast`. Aurora and Glass provide opaque `#rrggbb` `@media (prefers-reduced-transparency: reduce)` fallbacks.
6. **Wiring:** add to `ThemeId` (`src/types/core.ts`), `THEMES` (`src/utils/themes.ts`), `index.html` `BG_MAP`, `src/index.css` (token file before `motion.css`), component rules in `themed-*.css` only if tokens cannot express the geometry, and `tests/themes.test.ts`.

## Wordmark, brand icons & Android launch screen

- `--font-ui` selects the bundled font face (`@fontsource*`).
- `Wordmark` (`Brand.tsx`) uses `public/kohei-logo-light.svg` (`light`) and `public/kohei-logo-dark.svg` (`lite-dark` / `dark`); app icon & `#kh-favicon` use `public/kohei-icon-{light,dark}.svg`.
- Android native launch screen (`res/values/colors.xml`, `res/values-night/colors.xml`) mirrors the Classic canvas only; the web pre-paint script repaints to the saved style on mount.
