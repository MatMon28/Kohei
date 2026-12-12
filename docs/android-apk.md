# Android APK overview

> **Scope:** the short path to an APK, the app identity and what is (not) shipped.
>
> **Read when:** you want to build, sign or distribute the Android app, or you change anything under `android/`.
>
> **Related:** [setup-build.md](setup-build.md), [file-map/android-native.md](file-map/android-native.md), [known-gaps.md](known-gaps.md)

**The APK is not compiled by this repository's tooling.** The Capacitor / Android scaffolding is generated and configured so you can build it locally.

- **Flow:** `npm install`, `npm install --no-save @capacitor/cli@^8`, `npm run android:prepare`, then open `android/` in Android Studio or run `./gradlew assembleDebug`.
- **What `scripts/prepare-android.mjs` does:** refuses a `capacitor.config.json` with a remote `server.url`; type-checks; builds with `VITE_ANDROID_RELEASE=true` and **no public dir** (no service worker, manifest or PWA icons in the APK); strips the PWA tags and all `<link rel="icon">` tags from `dist/index.html`; copies the 6 transparent SVG brand assets (`kohei-{icon,logo,animation}-{light,dark}.svg`) and `public/data/cop-*-2025.json` into `dist/`; runs `cap sync android`; verifies that the synced `index.html`, every referenced asset, the 6 brand SVGs, and the CoP catalogs are in `android/app/src/main/assets/public` and that `@capacitor/app` is registered.
- **Identity:** `app.kohei.diary`, `versionCode 1`, `versionName 1.0.0`, `minSdk 24`, `compileSdk` / `targetSdk 36` (`android/variables.gradle`, `android/app/build.gradle`).
- **Native code:** `MainActivity` (a `BridgeActivity` that paints the window and WebView in `@color/canvas_color`, registers `FocusModePlugin`, `HapticsPlugin`, `ExportPlugin`, `MusicImportPlugin`, and `MusicPlayerPlugin`, owns the persistent `ActivityResultRegistry` launcher `"kohei-export-picker"`, and runs `ExportStore.recover()` on startup), `FocusModePlugin` (local Capacitor plugin for Android Screen Pinning via `startLockTask`/`stopLockTask` and Do Not Disturb via `INTERRUPTION_FILTER_PRIORITY`, restoring the user's prior filter on exit), `HapticsPlugin` (local Capacitor plugin `KoheiHaptics` triggering native Android `View.performHapticFeedback`), and `ExportPlugin` + `ExportStore` (local Capacitor plugin `KoheiExport` for crash-safe SAF `.json`/`.xlsx` saving with byte-by-byte read-back verification and `FileProvider` sharing via `cacheDir/shared`). Launch screen = `@color/canvas_color` (`#EFE9DD` light in `values/colors.xml`, `#13151A` dark in `values-night/colors.xml`) + `@drawable/splash_blank`, transitioning seamlessly into `#kh-splash`.
- **Permissions & backup:** `INTERNET`, `VIBRATE`, `ACCESS_NOTIFICATION_POLICY` (used when opting into Do Not Disturb during Focus Mode), `FOREGROUND_SERVICE`, and `FOREGROUND_SERVICE_MEDIA_PLAYBACK` (Coach Music background playback via `MusicPlaybackService`, `MusicPlayerPlugin`, and `MusicImportPlugin`). `android:allowBackup="true"` (Android Auto Backup; subject to Android's 25 MB limit, so use JSON/Music `.zip` export for full audio+diary backups).
- **Localisation:** `res/values/strings.xml`.
- **Launcher & notification icons:** adaptive (`mipmap-anydpi-v26`, background `#EFE9DD`) plus legacy, round, and monochrome status-bar notification PNGs (`drawable-*/ic_stat_kohei.png`, referenced via `AndroidManifest.xml`), rendered by `scripts/render-icons.py`.
- **Not included:** signing keys, Android home-screen widgets (see [known-gaps.md](known-gaps.md)).
