# Android APK overview

> **Scope:** the short path to an APK, the app identity and what is (not) shipped.
>
> **Read when:** you want to build, sign or distribute the Android app, or you change anything under `android/`.
>
> **Related:** [setup-build.md](setup-build.md), [file-map/android-native.md](file-map/android-native.md), [known-gaps.md](known-gaps.md)

The Capacitor / Android project is ready to prepare, sync, and compile locally once JDK 21 and the Android SDK are installed (`npm run android:prepare` prepares web assets only; `npm run android:install` or `./gradlew assembleDebug` compiles the debug APK).

- **Flow:** `npm install`, `npm install --no-save @capacitor/cli@^8`, `npm run android:prepare`, then `npm run android:install` (`scripts/install-android.mjs`: checks for a connected `adb` device, auto-sets Android Studio's JBR on Windows, runs `installDebug`, and launches `app.kohei.diary/.MainActivity`; requires access to `adb` and `~/.gradle` outside a sandbox) — or open `android/` in Android Studio / run `./gradlew assembleDebug`.
- **What `scripts/prepare-android.mjs` does:** validates `capacitor.config.json` (`webDir === 'dist'`, no remote `server.url` or `allowNavigation`); type-checks (unless `--skip-typecheck`); builds with `VITE_ANDROID_RELEASE=true` and **no public dir** (no service worker, manifest or PWA icons in the APK); strips the PWA tags and all `<link rel="icon">` tags from `dist/index.html` and injects `<meta name="kohei-runtime" content="android-local" />`; copies the 6 transparent SVG brand assets (`kohei-{icon,logo,animation}-{light,dark}.svg`) and `public/data/cop-*-2025.json` into `dist/`; runs `cap sync android` (preserving and incrementally syncing `public/cop-media` by path, size, and mtime); verifies that the synced `index.html`, every referenced asset, the 6 brand SVGs, the CoP catalogs, and all `cop-media` files are in `android/app/src/main/assets/public` and that `@capacitor/app` is registered. Supports `--skip-typecheck`, `--quiet`, `--build-only`, and `--sync-only`.
- **Identity:** `app.kohei.diary`, `versionCode 1`, `versionName "1.0"`, `minSdk 24`, `compileSdk` / `targetSdk 36` (`android/variables.gradle`, `android/app/build.gradle`).
- **Native code:**
  - `MainActivity`: `BridgeActivity` painting the window and WebView in `@color/canvas_color`, registering all 5 local plugins (`FocusModePlugin`, `HapticsPlugin`, `ExportPlugin`, `MusicImportPlugin`, `MusicPlayerPlugin`), owning the persistent `ActivityResultRegistry` launcher `"kohei-export-picker"`, and running `ExportStore.recover()` on startup. Launch screen = `@color/canvas_color` (`#EFE9DD` light in `values/colors.xml`, `#13151A` dark in `values-night/colors.xml`) + `@drawable/splash_blank`, transitioning seamlessly into `#kh-splash`.
  - `FocusModePlugin` (`FocusMode`): Android Screen Pinning (`startLockTask`/`stopLockTask`) and Priority Do Not Disturb (`INTERRUPTION_FILTER_PRIORITY`), restoring the user's prior filter on exit.
  - `HapticsPlugin` (`KoheiHaptics`): native Android `View.performHapticFeedback` patterns.
  - `ExportPlugin` + `ExportStore` (`KoheiExport`): crash-safe SAF `.json`/`.xlsx`/`.txt`/`.zip` saving with byte-by-byte read-back verification and `FileProvider` sharing in per-UUID subdirectories under `cacheDir/shared`.
  - `MusicImportPlugin` (`KoheiMusicImport`), `MusicPlayerPlugin` (`KoheiMusicPlayer`), and `MusicPlaybackService`: `ACTION_SEND`/`ACTION_SEND_MULTIPLE` audio share staging into `filesDir/audio/`, streaming `.zip` Music Bundles with size caps, and AndroidX Media3 `MediaSessionService` + `ExoPlayer` background playback with lead-in silence, trim bounds, and lock-screen/Bluetooth controls.
- **Permissions & backup:** 5 manifest permissions — `INTERNET`, `VIBRATE`, `ACCESS_NOTIFICATION_POLICY` (opt-in Do Not Disturb during Focus Mode), `FOREGROUND_SERVICE`, and `FOREGROUND_SERVICE_MEDIA_PLAYBACK` (Coach Music background playback). `android:allowBackup="true"` with `res/xml/backup_rules.xml` & `res/xml/data_extraction_rules.xml` excluding `audio/` and `exports/` to keep OS backups within the 25 MB limit; use JSON / Music `.zip` export for full audio+diary backups.
- **Localisation:** `res/values/strings.xml`.
- **Launcher & notification icons:** adaptive (`mipmap-anydpi-v26`, background `#EFE9DD`) plus legacy, round, and monochrome status-bar notification PNGs (`drawable-*/ic_stat_kohei.png`, referenced via `AndroidManifest.xml`), rendered by `scripts/render-icons.py`.
- **Not included:** release signing keys, Android home-screen widgets (see [known-gaps.md](known-gaps.md)).
