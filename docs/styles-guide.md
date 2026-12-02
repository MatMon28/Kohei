# Styles guide and requirements

> **Scope:** complete specification of all nine Kohei styles (`classic`, `angular`, `aurora`, `pop`, `playful`, `minimal`, `mono`, `glass`, `material`), how each renders across Light / Lite Dark / Dark, and the mandatory requirements any new or edited style must satisfy.
>
> **Read when:** you create a style, change tokens or component CSS, add a tile, card, field, modal, dock or tab control, change the launch colours, or check style parity against Classic.
>
> **Related:** [themes.md](themes.md) (token layer and shared classes), [file-map/app-shell.md](file-map/app-shell.md), [verification.md](verification.md), [changes-patch.md](changes-patch.md)

The styles are ported from the Kakcal app (`MatMon28/Kakcal`, `docs/styles-guide.md`). Kakcal themes the calorie journal (Intake / Burned / macro cards, meal slots); Kohei themes apparatus tiles, so the Kakcal tokens are mapped onto Kohei's semantic tokens (table below). The attribute scheme is Kohei's own: `data-theme="<style>"` and `data-mode="light|lite-dark|dark"` on `<html>` (Kakcal uses `data-style` + `data-theme`).

## The nine styles

| Style | Visual language & typography | Tiles, cards, borders & elevation | Tone handling |
| --- | --- | --- | --- |
| **Classic** (baseline) | Warm oat canvas, soft pastels (`Plus Jakarta Sans`). | 24 px borderless pastel tiles (`--tile-border-width: 0px`, subtle 1 px hairline in Light), flat cards (`--card-shadow: none`), bare outline glyphs (no icon plate), full-pill nav and dock. **Dark and Lite Dark keep pastel tiles with dark ink**; only the canvas and surfaces go dark. | Full-field pastel `--pal-*` families, identical fills in all three modes. |
| **Angular** | Tactical chamfered polygons (`Chakra Petch`). | `0px` radius + `--clip-lg/md/sm/xs/dock` chamfers, borderless (`--tile-border-width: 0`), no shadows. | Full-field tactical tones (orange / steel / amber). |
| **Aurora** | Frosted glass on a lavender-violet gradient, mint + coral heroes (`Plus Jakarta Sans`). | 22 px, translucent surfaces with `backdrop-filter: blur(16px)`, soft shadows, opaque `prefers-reduced-transparency` fallbacks. | Full-field translucent tones (`rgba`) with opaque fallbacks. |
| **Pop** | Neo-brutalist bold solids (`Space Grotesk`). | 20 px, `2px / 2.5px` outlines, hard offset shadows (`#000` Light, `#fde047` Lite Dark / Dark), 8 px controls. | Vibrant solids with near-black ink. |
| **Playful** | Soft bubbly indigo / pastel surfaces (`Space Grotesk`). | 24 px, subtle 1 px borders in all modes, soft shadows, rounded 32 / 40 px nav and dock. | Soft jewel tones (deep in dark modes, pastel in light). |
| **Minimal** | Hairline crisp slate (`Plus Jakarta Sans`). | 14 px, flat `1px solid` borders, no shadows, 11 px rounded-square dock buttons. | **Text and icons only:** fields stay neutral `--bg-card`; only elements marked `data-tone-ink` and glyphs take `--tone-accent` (`>= 4.5:1` AA on `--bg-card` **and** `--bg-inset`). |
| **Mono** | One hue, ten choices (`MONO_HUES`), computed at runtime by `getMonoVariables()` (`Space Grotesk`). | 18 px, `1.5px` hue-tinted borders, flat. | Single-hue stepped tonal washes per palette family. |
| **Glass** | iOS Liquid Glass: balanced frosted panels on pearl-white cool mist (`#eef2fa`) + specular sheen (`Plus Jakarta Sans`). | 26 px, multi-rim specular highlight (`--card-shadow` + `--glass-sheen`); live `blur(14px) saturate(160%)` only on floating chrome (header, tab pill, dock, dialogs, icon buttons) and a GPU-promoted `body::before` backdrop for zero scroll lag. | Balanced crystal washes with high-contrast inner cards. |
| **Material** | Material You / M3 flat tonal containers (`Roboto`, fallback `Plus Jakarta Sans`). | 24 px flat borderless containers, concentric squircles (`corner-shape: squircle` where supported), 8 px chips, state layers. | Full-field flat tonal containers. |

## Kakcal -> Kohei token mapping

| Kohei token | Kakcal source |
| --- | --- |
| `--bg-canvas` / `--bg-card` / `--bg-inset` / `--bg-hover` / `--border-default` | `--bg` / `--surface` / `--inset` / `--hover` / `--border` |
| `--bg-card-solid` | `--surface-solid` (opaque flattening of `--bg-card`; dialogs use it) |
| `--text-primary` / `--text-muted` / `--text-on-ink` | `--text` / `--muted` / `--on-text` (the canvas colour) |
| `--pal-green-*` / `rose` / `sky` / `peach` / `lavender` / `gold` | `--intake-*` / `--burned-*` / `--carbs-*` / `--protein-*` / `--fat-*` / `--fiber-*` (tone families where a style keeps those neutral, e.g. Aurora) |
| `--pal-teal-*` / `--pal-sand-*` | `--tone-teal` / `--tone-meals` (or `--tone-diary`) |
| `--pal-<n>-accent` | the on-surface tone (`--intake-on-surface` ...): readable as text and bar fill on `--bg-card` and `--bg-inset` |
| `--card-border` / `--card-shadow` / `--dock-border` / `--dock-shadow` / `--pill-border` / `--clip-*` | same names |
| `--icon-btn-radius`, `--nav-radius`, `--nav-pill-radius`, `--dock-radius`, `--dock-btn-radius`, `--badge-radius`, `--bar-radius`, `--pill-radius`, `--card-radius` | same names (`--inner-radius` and `--tile-border-width` are Kohei additions) |
| `--font-ui` | `--font-family` |

Apparatus and sections point at the families: FX -> green, PH / BB -> rose, SR -> sky, VT -> peach, PB -> gold, HB / UB -> lavender, COND -> teal, DAILY -> sand (`html[data-theme]` block in `theme-tokens.css`, identical for every style).

## Classic baseline specification

1. **Surfaces and inks (`src/styles/theme-tokens.css`):**
   - **Light:** `--bg-canvas #EFE9DD`, `--bg-card #FBF8F2`, `--bg-inset #EFE9DD`, `--bg-hover #E6DECF`, `--border-default #E2D9C8`, `--text-primary #24201C`.
   - **Lite Dark:** `#272A33`, `#323642`, `#292D37`, `#414655`, `#484D5C`, `#F3F0EA`.
   - **Dark:** `#13151A`, `#1B1E26`, `#232733`, `#2C3140`, `#2A2F3D`, `#EDEBE6`.
2. **Pastel families (all three modes):** green `#C9EFD3` / ink `#17432A`, rose `#F6D0D0` / `#702D32`, sky `#CFE7FE` / `#183F66`, peach `#FAE0B4` / `#6F4410`, gold `#F7E9AA` / `#5D4911`, lavender `#E2D6FF` / `#49346F`, teal `#CDEEEA` / `#0F4A47`, sand `#EADFCB` / `#4E3E22`. Border = the ink, so every tile has a dark outline of its own colour.
3. **Dark rules:** a tile keeps dark ink on its pastel fill in every mode, so never use `--tone-ink` / `text-tone-ink` directly on `--bg-card` or `--bg-canvas`. Text that sits on a card uses `text-ink`, `text-muted`, or the bright on-surface tone `text-tone-accent` / `text-fail-accent` / `text-ok-accent` (the accent is the dark-mode-safe colour; `--pal-*-accent` is `>= 4.5:1` on `--bg-card` in all modes).
4. **Geometry:** top-level tile `--card-radius` (24 px), nested `--inner-radius` (16 px), borderless (`--tile-border-width: 0px`, with a subtle 1 px hairline in Classic Light). Apparatus glyphs are the outline icons in `ApparatusIcon.tsx` (2 px round strokes on a 24 px grid), drawn directly on the tile in the tone ink with no plate behind them in any style. Floor is a nested concentric square mat, pommel horse a chamfered saddle on splayed legs, rings hang from a top frame, vault is a cushioned tongue on a pedestal column, parallel bars are open 3/4 rails, high bar is a minimal arch, uneven bars are staggered offset rails, and beam is a level bar on splayed legs.
5. **Typography:** minimum `11px` labels, weights `500-800`, `tabular-nums` on every figure.

## Mandatory requirements for every style

1. **Three modes + opaque `--bg-canvas` hex:** define `light`, `lite-dark` and `dark` blocks in `html[data-theme="<id>"][data-mode="<mode>"]` with an opaque `#rrggbb` `--bg-canvas`, mirrored in `THEMES[id].canvas` (`src/utils/themes.ts`) and the `BG_MAP` of the pre-paint script in `index.html` (zero flash at launch). Mono's blocks are the slate default; the live values come from `getMonoVariables()`.
2. **Token contract:** surfaces (`--bg-*`, `--bg-card-solid`), inks (`--text-*`), `--border-default`, `--shadow-float`, `--scrim`, the eight `--pal-<name>-bg|border|ink|soft|accent` families, and the shape tokens (`--font-ui`, radii, `--tile-border-width`, `--card-border`, `--card-shadow`, `--dock-border`, `--dock-shadow`, `--pill-border`, `--clip-*`). Never use a `999px` radius on a tall or multi-line container (use `--card-radius` / `--inner-radius`).
3. **Minimal is text and icons only:** `--pal-*-bg` equals `--bg-card`, `--pal-*-soft` equals `--bg-inset`, and only `[data-tone-ink]` elements (tile glyph and code), tab glyphs and dock glyphs take `--tone-accent`.
4. **Controls coherence:** the tab indicator (`.kh-tab-indicator`), dock (`.kh-dock`, `.kh-dock-btn`), header buttons (`.kh-icon-btn`), tiles, cards, chips, segmented controls, switches, inputs and dialogs must all follow the active style through tokens, never through per-style component code.
5. **Accessibility:** `>= 4.5:1` for `--text-primary` and `--text-muted` on `--bg-canvas` / `--bg-card`, for `--pal-*-ink` on `--pal-*-bg` **and** `--pal-*-soft`, and for `--pal-*-accent` on `--bg-card` and `--bg-inset` (translucent tokens are flattened over the canvas for the check). Mono is verified for all 10 hues x 3 modes with `getBestContrastText` / `ensureContrast` (exact WCAG ratios; never a `0.42` luminance guess). Use `--text-on-ink` (never `--bg-card`) for text on `var(--text-primary)`. Translucent styles (Aurora, Glass) provide opaque `#rrggbb` `@media (prefers-reduced-transparency: reduce)` fallbacks for every translucent token and drop the blur.
6. **Wiring:** register in `ThemeId` (`src/types/index.ts`), `THEMES` (`src/utils/themes.ts`), `index.html` `BG_MAP`, `src/index.css` (token file before `motion.css`), and cover it in `tests/themes.test.ts`.

## When adding a new feature (page, tile, card, field, modal or control)

Every new UI surface must work across all **9 styles** and **3 modes** from day one:

1. **No raw colours or hardcoded fonts:** never use palette classes (`bg-green-200`), arbitrary colour classes (`bg-[#...]`), raw hex in TSX or hardcoded `font-family` (blocked by `.agents/hooks/guard-edits.mjs` and `tests/invariants.test.ts`). Use `bg-canvas`, `bg-card`, `bg-inset`, `bg-hover`, `border-line`, `text-ink`, `text-muted`, `text-on-ink`, `bg-tone`, `border-tone-border`, `text-tone-ink`, `bg-tone-soft`, `text-tone-accent`, `ok-*`, `fail-*`.
2. **Use the shared classes** (`.kh-tile`, `.kh-card`, `.kh-inner`, `.kh-btn`, `.kh-chip`, `.kh-tag`, `.kh-seg`, `.kh-input`, `.kh-rate`, `.kh-switch`, `.kh-verdict`, `.kh-mark`, `.kh-icon-btn`) and `data-tone`. If you add a new card or control class, give it the radius token of its family (`--card-radius`, `--inner-radius`, `--pill-radius`, `--icon-btn-radius`, `--badge-radius`), add its Angular chamfer to `themed-overrides.css`, its Glass sheen to `themed-glass.css` and its Material no-outline / squircle rule to `themed-material.css`.
3. **Tinted elements:** a glyph or title inside a tone field gets `data-tone-ink` so Minimal tints only that text (see `Tile.tsx`).
4. **Never** put `border-line` on a pastel tile (use the tile's own outline), never put `text-tone-ink` on a plain card, and never use `--pill-radius` on multi-line containers.
5. **Verify** with `npx vitest run tests/themes.test.ts tests/invariants.test.ts`, then inspect the **canary matrix**: `Classic · Light`, `Classic · Lite Dark`, `Classic · Dark`, `Glass · Light`, `Pop · Dark`, `Angular · Lite Dark`, `Minimal · Dark`, plus `Mono` and `Material` when adding tinted surfaces.

## CSS parts and ownership

| Part (`src/styles/`) | Contents |
| --- | --- |
| `theme-tokens.css` | `@theme inline` mapping, shape defaults on `html`, Classic Light / Lite Dark / Dark, apparatus / section / verdict mapping for every style, `data-tone` switches, base rules. |
| `theme-angular.css` ... `theme-material.css` (7 files; Minimal and Mono share `theme-minimal-mono.css`) | **Tokens only.** One shape block + three mode blocks per style (hex literals live here and in `theme-tokens.css`). Aurora and Glass add the reduced-transparency fallbacks. |
| `motion.css`, `chrome.css`, `cards.css` | Classic structure of the app: animations, header / tabs / dock / dialogs, tiles / cards / controls. All read tokens. |
| `themed-cards.css` | Shared non-Classic rules: elevation, nested-card outlines, control outlines, Pop shadows and verdict outlines. |
| `themed-overrides.css` | Angular chamfers, Pop nav shadow, tab-indicator radius. |
| `themed-tones.css` | Minimal's text-and-icon-only tone handling. |
| `themed-glass.css` | Glass and Aurora backdrop, sheen, blur on floating chrome, reduced-transparency rules. |
| `themed-material.css` | Material no-outline controls, state layers, squircles. |

All `themed-*.css`, `chrome.css` and `cards.css` live in `@layer components`, so a Tailwind utility on the same element still wins. `src/index.css` is a list of `@import`s: never reorder them (`tests/invariants.test.ts` and `guard-edits.mjs` enforce the exact order).

## Fonts

One latin woff2 per face, bundled (offline-first): Plus Jakarta Sans Variable (Classic, Aurora, Minimal, Glass), Space Grotesk Variable (Pop, Playful, Mono), Chakra Petch 500 / 600 / 700 (Angular), Roboto 400 / 500 / 700 (Material), Nunito 800 / 900 (wordmark). `--font-ui` selects the face; components never name a font.

## Android

The native launch screen (`res/values/colors.xml`, `res/values-night/colors.xml`) mirrors the Classic canvas only (light and dark). The web layer repaints with the chosen style as soon as the app mounts; the pre-paint script already shows the saved style's canvas in the WebView.
