# File map: scripts and public files

> **Scope:** `scripts/` and `public/`.
>
> **Read when:** you change the build helpers, the service worker, the manifest or the icons.
>
> **Related:** [file map index](README.md), [../pwa.md](../pwa.md), [../setup-build.md](../setup-build.md)

| File | Role |
| --- | --- |
| `scripts/build-cop-catalog.mjs` | Generates and verifies (`--check`) `public/data/cop-{mag,wag}-2025.json` from FIG MAG/WAG documentation. |
| `scripts/check.mjs` | Runs `typecheck`, `lint`, `test` (`test:quiet` with `--quiet`), and `vite build` (or `prepare-android.mjs` with `--android`; omitted with `--no-build`) concurrently via direct Node execution with buffered output and per-step timings. |
| `scripts/install-android.mjs` | Installs the prepared debug APK onto a connected `adb` device via `installDebug` and launches `app.kohei.diary/.MainActivity` (`--if-connected` skips cleanly when disconnected). |
| `scripts/prepare-android.mjs` | Clean Android web build + `cap sync android` + incremental `cop-media` sync + asset checks (`--skip-typecheck`, `--quiet`, `--build-only`, `--sync-only`) ([../android-apk.md](../android-apk.md)). Does not compile the APK. |
| `scripts/prepare-cop-media.mjs` | Publishes cleaned transparent CoP skill diagrams and shorthands into `public/cop-media/`. |
| `scripts/run_waves.py` | Reusable Antigravity `run_workflow` Python runner for multi-wave prompt bundles (`prompts/<feature>-prompts.zip` + `waves.json`). |
| `scripts/smoke.mjs` | Playwright smoke test of `dist/` ([../verification.md](../verification.md)). |
| `scripts/theme-canary.mjs` | Playwright 7-theme (+ Mono) live DOM canary matrix of `dist/` on port 4319 ([../verification.md](../verification.md)). |
| `scripts/export-agent-context.mjs` | Exports size-capped `.txt` context chunks or a single concatenated `.txt`/`.md` bundle (`--files`, `--bundle[=<name>]`, `--line-numbers`) into `exports/agent-context/` using glob-based module rules (`--catalog` writes `CATALOG.md` with per-file exported symbols, `--only=<ids>` exports selected modules, removes stale exports, and `--check` verifies every tracked file matches a single module). |
| `scripts/render-icons.py` | Renders `public/icons/*.png`, `android/app/src/main/res/mipmap-*/ic_launcher*.png`, and `android/app/src/main/res/drawable-*/ic_stat_kohei.png` from `public/kohei-icon-light.svg`. |
| `public/kohei-{icon,logo,animation}-{light,dark}.svg` | Transparent light/dark brand SVGs for favicons, notifications, in-app `Wordmark`, and `#kh-splash` intro animation. |
| `public/icons/` | `icon-192.png`, `icon-512.png`, `maskable-512.png`, `apple-touch-icon.png`, `notification-badge.png` (generated). |
| `public/manifest.webmanifest` | Web app manifest. |
| `public/offline-worker.js` | Service worker; `__BUILD_ID__` and `__PRECACHE_ASSETS__` are stamped by `vite.config.ts`. |
| `public/cop-media/` | Published transparent SVGs for CoP skill illustrations (`skills/{mag,wag}/`) and shorthands (`shorthands/{mag,wag}/`), runtime-cached by `offline-worker.js`. |
| `public/_headers` | Cache headers for Netlify / Cloudflare Pages. |
| `src/assets/sounds/work-start.wav`, `work-end.wav` | Bundled WAV audio cues played by Focus Timer/Tabata (`focusAudio.ts`). |
| `.github/workflows/ci.yml`, `android.yml`, `pages.yml` | CI workflows: web `check` verification, Android `compileDebugJavaWithJavac` + `testDebugUnitTest`, and GitHub Pages deployment. |
