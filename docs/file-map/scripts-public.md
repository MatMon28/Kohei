# File map: scripts, public assets and CI

> **Scope:** `scripts/`, `public/`, `src/assets/sounds/`, and `.github/workflows/`.
>
> **Read when:** you change build/test helpers, the service worker, the manifest, brand/CoP assets, or CI workflows.
>
> **Related:** [file map index](README.md), [../pwa.md](../pwa.md), [../setup-build.md](../setup-build.md), [../verification.md](../verification.md)

## Scripts (`scripts/`)

| File | Role |
| --- | --- |
| `scripts/check.mjs` | Runs `typecheck`, `lint`, `test` (`test:quiet` with `--quiet`), and `vite build` (or `prepare-android.mjs --build-only --skip-typecheck` with `--android`; omitted with `--no-build`) concurrently via direct Node execution with buffered output and per-step timings. |
| `scripts/prepare-android.mjs` | Clean Android web build + `cap sync android` + incremental `cop-media` sync + asset checks (`--skip-typecheck`, `--quiet`, `--build-only`, `--sync-only`) ([../android-apk.md](../android-apk.md)). Does not compile the APK. |
| `scripts/install-android.mjs` | Installs the prepared debug APK onto a connected `adb` device via `installDebug` and launches `app.kohei.diary/.MainActivity` (`--if-connected` skips cleanly when disconnected). |
| `scripts/smoke.mjs` | Playwright 32-check end-to-end smoke test of `dist/` on port 4318 ([../verification.md](../verification.md)). |
| `scripts/theme-canary.mjs` | Playwright 9-theme live DOM canary matrix (all 27 theme×mode pairs + computed contrast + reduced-motion) on `dist/` on port 4319 ([../verification.md](../verification.md)). |
| `scripts/build-cop-catalog.mjs` | Generates and verifies (`--check`) `public/data/cop-{mag,wag}-2025.json` from FIG MAG/WAG documentation. |
| `scripts/prepare-cop-media.mjs` | Publishes cleaned transparent CoP skill diagrams (`.svg`, `.webp`, `.png`) and shorthands into `public/cop-media/`. |
| `scripts/render-icons.py` | Renders `public/icons/*.png`, `android/app/src/main/res/mipmap-*/ic_launcher*.png`, and `android/app/src/main/res/drawable-*/ic_stat_kohei.png` from `public/kohei-icon-light.svg`. |
| `scripts/export-agent-context.mjs` | Exports size-capped `.txt` context chunks, a single concatenated `.txt`/`.md` bundle (`--files`, `--bundle[=<name>]`, `--line-numbers`), multiple named bundles in one run via repeatable `--block=<name>:<path1,glob2>` (with glob expansion), or Gemini Chat / AI Studio presets (`--preset=skill-redesign` / `--preset=skill-redesign-full` with optional `--apparatus=<codes>`, `--skills=<ids>`, `--discipline=MAG\|WAG`, `--group=<n>`, `--limit=<n>`, `--include-done`, `--max-kb=<n>` chunk splitting, and `--refs[=pdf\|sheets\|png]` to also bundle crisp CoP reference images into 1 single PDF, 2×2 PNG sheets, or individual PNGs) into `exports/agent-context/` using glob-based module rules (`--catalog` writes `CATALOG.md` with per-file exported symbols and always keeps `CATALOG_STATUS.md` synced from `skill-redesign/CATALOG_STATUS.md`, `--only=<ids>` exports selected modules, removes stale exports while preserving `README.md`/`CATALOG.md`/`CATALOG_STATUS.md`, and `--check` verifies every tracked file in `src/`, `docs/`, and `android/app/src/main/java/` matches a single module). |
| `scripts/run_waves.py` | Reusable Antigravity `run_workflow` Python runner for multi-wave prompt bundles (`prompts/<feature>-prompts.zip` + `waves.json`), checkpoint commits, optional `merge_to_main`, and trailing `install-android.mjs --if-connected`. |

## Public & bundled assets (`public/`, `src/assets/`)

| File | Role |
| --- | --- |
| `public/manifest.webmanifest` | Web app manifest (standalone PWA + `share_target` audio import). |
| `public/offline-worker.js` | Service worker; `__BUILD_ID__` and `__PRECACHE_ASSETS__` are stamped by `vite.config.ts`. |
| `public/_headers` | Cache headers for Netlify / Cloudflare Pages (including `/index.html`, worker, manifest, icons, and `/assets/*`). |
| `public/kohei-{icon,logo,animation}-{light,dark}.svg` | Transparent light/dark brand SVGs for favicons, notifications, in-app `Wordmark`, and `#kh-splash` intro animation. |
| `public/icons/` | `icon-192.png`, `icon-512.png`, `maskable-512.png`, `apple-touch-icon.png`, `notification-badge.png` (generated). |
| `public/data/` | Generated FIG 2025–2028 CoP skill catalogs (`cop-mag-2025.json`, `cop-wag-2025.json`), runtime-cached in `kohei-cop-data-v1`. |
| `public/cop-media/` | Published transparent CoP skill illustrations (`.svg` and `.webp` under `skills/{mag,wag}/`) and shorthands (`.svg` under `shorthands/{mag,wag}/`), runtime-cached by `offline-worker.js`. |
| `src/assets/sounds/work-start.wav`, `work-end.wav` | Bundled WAV audio cues played by Focus Timer/Tabata (`focusAudio.ts`). |

## CI workflows (`.github/workflows/`)

| File | Role |
| --- | --- |
| `.github/workflows/ci.yml` | Runs `typecheck`, `lint`, `test`, `build`, and the service-worker stamp verification on pushes to `main` and all pull requests. |
| `.github/workflows/pages.yml` | Builds and deploys the PWA to GitHub Pages. |
