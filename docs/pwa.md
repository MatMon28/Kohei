# Progressive Web App

> **Scope:** how the browser build becomes an installable, offline-capable app: manifest, icons, service worker, hosting headers.
>
> **Read when:** you change `manifest.webmanifest`, the icons, `offline-worker.js` or the PWA tags in `index.html`.
>
> **Related:** [setup-build.md](setup-build.md), [storage-and-privacy.md](storage-and-privacy.md), [android-apk.md](android-apk.md)

| Piece | File | Notes |
| --- | --- | --- |
| Manifest | `public/manifest.webmanifest` | `display: standalone`, relative `start_url` (`./?source=pwa`) and `scope` (`./`), portrait, theme and background `#EFE9DD`. |
| Icons | `public/kohei-icon-light.svg` & `kohei-icon-dark.svg` (favicons, theme-aware notification icons), `public/kohei-logo-light.svg` & `kohei-logo-dark.svg` (wordmark), `public/kohei-animation-light.svg` & `kohei-animation-dark.svg` (intro splash), `public/icons/icon-192.png`, `icon-512.png`, `maskable-512.png` (artwork inside the safe zone), `apple-touch-icon.png` (180 px), `notification-badge.png` (96 px monochrome white) | Rendered by `python3 scripts/render-icons.py`. |
| Document tags | `index.html`, between `<!-- pwa:start -->` and `<!-- pwa:end -->` | Manifest link, Apple touch icon, web-app meta tags. `prepare-android.mjs` removes this block. |
| Service worker | `public/offline-worker.js`, registered in `src/main.tsx` (production, secure context, not inside the APK) | See below. |
| Host headers | `public/_headers` (Netlify / Cloudflare Pages), `vercel.json` (Vercel) | `/index.html`, the worker, manifest, and icons are always revalidated; `/assets/*` is immutable. |

## Service worker strategy

- **Install:** precaches the shell (`index.html`), hashed files under `assets/` (excluding non-Classic `.woff2` fonts — Space Grotesk, Chakra Petch, Roboto — which are cached on demand at runtime), and best-effort manifest + lightweight brand icons (`PWA_ASSETS`, excluding CoP JSON catalogs so onboarding/coach loads stay lean). A missing precached hashed asset fails the install on purpose.
- **Navigations** to the app root or `index.html`: the cached shell is served immediately and refreshed in the background for the next launch.
- **`/assets/*`:** cache first (content-hashed, immutable; includes runtime caching of non-Classic `.woff2` fonts).
- **CoP catalogs & media:** `data/cop-*.json` (`kohei-cop-data-v1`) and `/cop-media/` (`kohei-cop-media-v1`, FIFO-capped at 600 entries) are cached on demand outside the versioned shell cache so upgrades do not wipe or re-download them.
- **Versioning:** the shell cache is `kohei-shell-<build id>`. `vite.config.ts` (`stampOfflineWorker`) replaces `__BUILD_ID__` with a hash of the shell and assets and `__PRECACHE_ASSETS__` with the asset list. The current shell cache and the newest two are kept on activate.
- The worker never sees the diary: data lives in IndexedDB and there are no API requests.

## Behaviour

- Service workers and install need `https://` or `http://localhost`. Over plain HTTP the app still works as a normal page, without offline support.
- An update is picked up on the next launch after the worker has installed (`skipWaiting` + `clients.claim`).
- On the first browser visit (before onboarding is completed, outside standalone mode / the Capacitor APK), `PwaInstallScreen.tsx` shows device-specific Home Screen install instructions (iOS Safari, Android, Desktop) and captures `beforeinstallprompt` via `src/utils/pwaInstall.ts` when available. Dismissing it records `installGuideSeen` in `kohei_ui_state`.
- **Web Share Target (`public/manifest.webmanifest`, `public/offline-worker.js`):** Declares `share_target` (`POST ./share-audio`, `multipart/form-data` for `audio/*`). The service worker intercepts `POST /share-audio`, stages shared files into the `kohei-share-inbox` IndexedDB (`pendingAudioImports`), and redirects (`303`) to `./?import-audio=1` (or `./?import-audio=quota-error` if staging fails), which `CoachMusicContext` consumes via peek+ack to open `MusicImportModal`.

## Verify

After `npm run build && npm run preview`: DevTools > Application shows a valid manifest and an activated `offline-worker.js`; reloading with *Offline* ticked still opens the app with its data. `scripts/smoke.mjs` checks the offline reload automatically.
