# changes.patch: how this style update is applied

> **Scope:** what the `changes.patch` file at the root of the delivery contains and how to apply it to the Kohei repository.
>
> **Read when:** you update your checkout with the nine-style change set or regenerate the patch after further edits.
>
> **Related:** [styles-guide.md](styles-guide.md), [themes.md](themes.md), [verification.md](verification.md)

## Apply

```bash
git checkout main && git pull
git apply --check changes.patch    # dry run, must print nothing
git apply changes.patch
npm install                        # new font packages: space-grotesk, chakra-petch, roboto
npm run check                      # typecheck + lint + tests + build
```

## What it contains

1. **Classic dark mode:** Lite Dark and Dark keep pastel tiles with dark ink (same fills as Light) on the dark canvas; tile outlines use the tile ink; accents stay readable on cards (`--pal-peach-accent` darkened for AA).
2. **New apparatus icons** (`ApparatusIcon.tsx`): outline glyphs drawn directly on the tile, no icon plate.
3. **Eight more styles** ported from Kakcal: Angular, Aurora, Pop, Playful, Minimal, Mono (10 hues), Glass, Material, each in Light / Lite Dark / Dark (`theme-*.css`, `themed-*.css`, `src/utils/themes.ts`), the Settings > Style picker (+ Mono hue picker), `monoHue` setting, boot-cache and pre-paint support, bundled fonts.
4. **Guidelines, docs and tests:** `docs/styles-guide.md` (new), `docs/themes.md`, `AGENTS.md`, `.agents/skills/kohei-themes` and `kohei-new-feature`, `.agents/hooks/guard-edits.mjs`, `tests/themes.test.ts`, `tests/invariants.test.ts`.

## Regenerate

```bash
git add -A && git diff --cached --binary > changes.patch
```
