# Setup and build

> **Scope:** requirements, the npm scripts that really exist, scripts you run directly, and the APK flow in short.
>
> **Read when:** you set up a fresh clone, build the web app or prepare the Android project.
>
> **Related:** [android-apk.md](android-apk.md), [pwa.md](pwa.md), [verification.md](verification.md), [known-gaps.md](known-gaps.md)

**Requirements:** Node.js 22 or newer. For Android additionally JDK 21 and the Android SDK (see [android-apk.md](android-apk.md)).

## npm scripts (`package.json`)

| Script | What it runs |
| --- | --- |
| `npm run dev` | Vite dev server. |
| `npm run build` | `tsc -b` then `vite build` -> `dist/index.html`, hashed `dist/assets/*` (JS, CSS, fonts), everything from `public/` and a stamped `offline-worker.js`. Fails on a type error. |
| `npm run preview` | Serves `dist/`. |
| `npm run typecheck` | `tsc -b`. |
| `npm run lint` | ESLint (`src/`, `tests/`, `scripts/**/*.mjs`, `eslint.config.js`, and `public/offline-worker.js`) with cache at `node_modules/.tmp/.eslintcache`. |
| `npm run test` | `vitest run` (unit, React Testing Library component, theme, invariant ratchet, dead-code/i18n, and Coach Mode tests). |
| `npm run test:quiet` | `vitest run --reporter=dot --silent=true` (compact dot reporter for agent runs; still prints full assertion diffs on failure). |
| `npm run check` | `node scripts/check.mjs` (runs `typecheck`, `lint`, `test`, and `vite build` concurrently via direct Node binaries with buffered output; `--no-build` omits `vite build`; `--android` runs `prepare-android.mjs` instead of the web build). |
| `npm run check:quiet` | `node scripts/check.mjs --quiet` (concurrent `typecheck`, `lint`, `test:quiet`, and `vite build --logLevel=warn`; compact summary + full output on failure). |
| `npm run check:android` | `node scripts/check.mjs --quiet --android` (runs typecheck, lint, tests, and the quiet Android Vite build concurrently, then runs `cap sync android` + incremental `cop-media` sync only if all checks pass). |
| `npm run android:prepare` | `node scripts/prepare-android.mjs`: type check, clean Android web build, `cap sync android`, asset checks. Needs the Capacitor CLI (below). |
| `npm run android:install` | `node scripts/install-android.mjs`: checks for a connected `adb` device, runs `installDebug` (using Android Studio's JBR on Windows if present), and launches `app.kohei.diary/.MainActivity` (`--if-connected` skips cleanly when no device is attached). |
| `npm run cop:build` | `node scripts/build-cop-catalog.mjs`: regenerates `public/data/cop-{mag,wag}-2025.json` from `MAG_documentation/` & `WAG_documentation/`. |
| `npm run cop:check` | `node scripts/build-cop-catalog.mjs --check`: verifies the generated CoP catalog JSON files are in sync. |
| `npm run test:browser` | `node scripts/smoke.mjs`. Needs Chromium (`npx playwright install chromium`) and a fresh `npm run build`. |
| `npm run test:themes` | `node scripts/theme-canary.mjs`. Playwright 9-theme canary matrix (all 27 theme×mode pairs + computed contrast + reduced-motion) on `dist/` (port 4319). |

## Tools that are not in `package.json`

| Tool | Install | Used by |
| --- | --- | --- |
| Capacitor CLI | `npm install --no-save @capacitor/cli@^8` | `scripts/prepare-android.mjs` |
| Playwright Chromium binary | `npx playwright install chromium` (`playwright` npm package is in `devDependencies`) | `scripts/smoke.mjs`, `scripts/theme-canary.mjs` |
| Playwright (Python) | `pip install playwright && python3 -m playwright install chromium` | `scripts/render-icons.py` |

Why they are not dependencies: see [known-gaps.md](known-gaps.md).

## Scripts you run directly

| Script | Purpose |
| --- | --- |
| `node scripts/install-android.mjs` | Installs the prepared debug APK onto a connected device via `adb` + `installDebug` and launches `MainActivity` (`--if-connected` skips with exit 0 if disconnected). |
| `node scripts/prepare-android.mjs` | See [android-apk.md](android-apk.md). |
| `node scripts/prepare-cop-media.mjs` | Publishes cleaned transparent CoP skill illustrations (`.svg`, `.webp`, `.png`) and shorthands into `public/cop-media/`. |
| `node scripts/smoke.mjs` | Browser smoke test of `dist/` ([verification.md](verification.md)). |
| `node scripts/theme-canary.mjs` | Playwright 9-theme live DOM canary matrix (all 27 theme×mode pairs + computed contrast + reduced-motion) on `dist/` ([verification.md](verification.md)). |
| `node scripts/export-agent-context.mjs --catalog` / `--only=<modules>` / `--files=<paths>` / `--block=<name.md>:<paths>` / `--preset=skill-redesign` | Exports size-capped `.txt` context chunks, a single concatenated `.txt`/`.md` bundle, multiple named bundles in one run (glob-enabled `--block`), or a Skill Redesign bundle for Gemini Chat / AI Studio (`--preset=skill-redesign` or `skill-redesign-full`, optionally scoped with `--apparatus=<codes>`, `--skills=<ids>`, `--discipline=MAG\|WAG`, `--group=<n>`, `--limit=<n>`, `--max-kb=<n>` to split into small parts, and `--refs[=pdf\|sheets\|png]` to also export crisp CoP reference images as 1 single PDF, 2×2 PNG sheets, or individual PNGs) into `exports/agent-context/` (`--catalog` writes `CATALOG.md` and syncs `CATALOG_STATUS.md`, `--line-numbers` adds line numbers, `--check` verifies glob coverage). |
| `python3 scripts/render-icons.py` | Renders the PWA icons and the Android launcher/notification artwork from `public/kohei-icon-light.svg`. |
| `scripts/run_waves.py` | Reusable `/run-workflow` Python runner for multi-wave `prompts/<feature>-prompts.zip` bundles (`waves.json` stages, `workspace="inherit"` execution, Python-driven verification/retries, checkpoint commits, optional `merge_to_main`, final `npm run check:android` cleanup, and trailing `install-android.mjs --if-connected` when `skip_android` is false). |

## Build notes

- `vite.config.ts` uses `base: './'`: the same build works at a domain root, under a sub-path and from Capacitor's local origin. Keep URLs in `index.html` relative.
- The `stampOfflineWorker` plugin writes the build id and the list of hashed assets into `dist/offline-worker.js` ([pwa.md](pwa.md)).
- `VITE_ANDROID_RELEASE=true` (set by `prepare-android.mjs`) turns the service-worker registration off.

## APK in short

```sh
npm install
npm install --no-save @capacitor/cli@^8
npm run android:prepare
npm run android:install                    # installs debug APK on a connected device & launches it
cd android && ./gradlew assembleDebug      # or open android/ in Android Studio
```
