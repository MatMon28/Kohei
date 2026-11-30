# File map: scripts and public files

> **Scope:** `scripts/` and `public/`.
>
> **Read when:** you change the build helpers, the service worker, the manifest or the icons.
>
> **Related:** [file map index](README.md), [../pwa.md](../pwa.md), [../setup-build.md](../setup-build.md)

| File | Role |
| --- | --- |
| `scripts/prepare-android.mjs` | Clean Android web build + `cap sync android` + checks ([../android-apk.md](../android-apk.md)). Does not compile the APK. |
| `scripts/prepare-cop-media.mjs` | Publishes cleaned transparent CoP skill diagrams and shorthands into `public/cop-media/`. |
| `scripts/smoke.mjs` | Playwright smoke test of `dist/` ([../verification.md](../verification.md)). |
| `scripts/export-agent-context.mjs` | Exports size-capped `.txt` context bundles into `exports/agent-context/` (`--check` verifies all files are categorized). |
| `scripts/render-icons.py` | Renders `public/icons/*.png` and `android/app/src/main/res/mipmap-*/ic_launcher*.png` from `public/favicon.svg`. |
| `public/favicon.svg` | The app icon and the source of every raster icon (the `g.kh-art` group is the artwork). |
| `public/icons/` | `icon-192.png`, `icon-512.png`, `maskable-512.png`, `apple-touch-icon.png` (generated). |
| `public/manifest.webmanifest` | Web app manifest. |
| `public/offline-worker.js` | Service worker; `__BUILD_ID__` and `__PRECACHE_ASSETS__` are stamped by `vite.config.ts`. |
| `public/cop-media/` | Published transparent SVGs for CoP skill illustrations (`skills/{mag,wag}/`) and shorthands (`shorthands/{mag,wag}/`), runtime-cached by `offline-worker.js`. |
| `public/_headers` | Cache headers for Netlify / Cloudflare Pages. |
