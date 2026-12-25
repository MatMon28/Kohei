# Progressive Web App

> **Scope:** how the browser build becomes an installable, offline-capable app: manifest, icons, service worker, hosting headers.
>
> **Read when:** you change `manifest.webmanifest`, the icons, `offline-worker.js` or the PWA tags in `index.html`.
>
> **Related:** [setup-build.md](setup-build.md), [storage-and-privacy.md](storage-and-privacy.md), [android-apk.md](android-apk.md)

| Piece | File | Notes |
| --- | --- | --- |
| Manifest | `public/manifest.webmanifest` | `display: standalone`, relative `start_url` (`./?source=pwa`) and `scope` (`./`), portrait, theme and background `#EFE9DD`. |
| Icons | `public/kohei-icon-light.svg` & `kohei-icon-dark.svg` (favicons, theme-aware notification icons), `public/kohei-logo-light.svg` & `kohei-logo-dark.svg` (wordmark), `public/kohei-animation-light.svg` & `kohei-animation-dark.svg` (intro splash), `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/icons/maskable-512.png` (artwork inside the safe zone), `public/icons/apple-touch-icon.png` (180 px), `public/icons/notification-badge.png` (96 px monochrome white) | Rendered by `python3 scripts/render-icons.py`. |
| Document tags | `index.html`, between `<!-- pwa:start -->` and `<!-- pwa:end -->` | Manifest link, Apple touch icon, web-app meta tags. `prepare-android.mjs` removes this block. |
| Service worker | `public/offline-worker.js`, registered in `src/main.tsx` (production, secure context, not inside the APK) | See below. |
| Host headers | `public/_headers` (Netlify / Cloudflare Pages), `vercel.json` (Vercel) | `/index.html`, the worker, manifest, and icons are always revalidated; `/assets/*` is immutable. |

## Service worker strategy

- **Install:** precaches the shell (`index.html`), hashed files under `assets/` (excluding non-Classic `.woff2` fonts — Space Grotesk, Chakra Petch, Roboto — which are cached on demand at runtime), and best-effort manifest + lightweight brand icons (`PWA_ASSETS`, excluding CoP JSON catalogs so onboarding/coach loads stay lean). A missing precached hashed asset fails the install on purpose.
- **Navigations** to the app root or `index.html`: the cached shell is served immediately and refreshed in the background for the next launch.
- **`/assets/*`:** cache first (content-hashed, immutable; includes runtime caching of non-Classic `.woff2` fonts).
- **CoP catalogs & media:** `data/cop-*.json` (`kohei-cop-data-v1`) and `/cop-media/` (`kohei-cop-media-v1`, FIFO-capped at 600 entries) are cached on demand outside the versioned shell cache so upgrades do not wipe or re-download them.
- **Versioning:** the shell cache is `kohei-shell-<build id>`. `vite.config.ts` (`stampOfflineWorker`) replaces `__BUILD_ID__` with a hash of the shell and assets and `__PRECACHE_ASSETS__` with the asset list. On activate, `new Set([CACHE, ...shells.slice(0, 2)])` retains the current shell cache plus the newest two shell caches (2 total when `CACHE` is already in the top two, or 3 otherwise).
- The worker never sees the diary: data lives in IndexedDB and there are no API requests.

## Behaviour

- Service workers and install need `https://` or `http://localhost`. Over plain HTTP the app still works as a normal page, without offline support.
- An update is picked up on the next launch after the worker has installed (`skipWaiting` + `clients.claim`).
- On the first browser visit (before onboarding is completed, outside standalone mode / the Capacitor APK — `?view=app` also bypasses it), `PwaInstallScreen.tsx` presents Kohei's Gymnast and Coach workflows in the Classic theme (Light/Dark toggle, EN/IT switcher, MAG/WAG & program switchers, scrollable spotlight sections with horizontal slide-left highlights and simple full-view free play) by embedding the real Kohei app inside ephemeral `390px` `?preview=` frames (`LandingAppFrame.tsx` + `PreviewSpotlightController.tsx`, completely isolated from `localStorage`/IndexedDB; `index.html` sets `data-preview="true"`, forces Classic theme, and hides `#kh-splash` when `?preview=` is present) and opens `InstallGuideModal.tsx` for device-specific Home Screen install instructions (iOS Safari, Android, Desktop) plus `beforeinstallprompt` via `src/utils/pwaInstall.ts` when available. Dismissing/continuing records `installGuideSeen` in `kohei_ui_state`.
- **Web Share Target & File Handlers (`public/manifest.webmanifest`, `public/offline-worker.js`, `src/utils/coachPlanShareIntake.ts`):**
  - `share_target` declares `POST ./share-audio` (`multipart/form-data`) accepting `audio/*` files as well as `text`, `url`, and `application/json`/`.json` files. The service worker intercepts `POST /share-audio`: audio files are staged into the `kohei-share-inbox` IndexedDB (`pendingAudioImports`) and redirect (`303`) to `./?import-audio=1` (or `./?import-audio=quota-error` on failure), which `CoachMusicContext` consumes via peek+ack to open `MusicImportModal`; shared `.json` files or `text`/`url` fields matching Kohei plan markers (`#plan=`, `?plan=`, `kohei://plan`, `KP1:`, `KP1U:`, `"kohei-plan"`) are staged into the isolated `kohei-plan-share-inbox` IndexedDB (`pendingPlanImports`) and redirect (`303`) to `./?import-plan=1` (or `./?import-plan=error`, consumed by `consumeSharedPlanErrorFlag()` in `coachPlanShareIntake.ts` to show an error dialog in `App.tsx`).
  - `file_handlers` registers `./?import-plan=file` for `.kohei-plan.json` and `.json` files (`window.launchQueue`), and `coachPlanShareIntake.ts` also consumes URL `#plan=` / `?plan=` payloads so incoming links and files open directly in `CoachImportPlanModal`.

## Verify

After `npm run build && npm run preview`: DevTools > Application shows a valid manifest and an activated `offline-worker.js`; reloading with *Offline* ticked still opens the app with its data. `scripts/smoke.mjs` checks the offline reload automatically.
