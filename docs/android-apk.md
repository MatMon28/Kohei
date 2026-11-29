# Android APK overview

> **Scope:** the short path to an APK, the app identity and what is (not) shipped. The step-by-step guide is `android/BUILD_APK.md`.
>
> **Read when:** you want to build, sign or distribute the Android app, or you change anything under `android/`.
>
> **Related:** [../android/BUILD_APK.md](../android/BUILD_APK.md), [setup-build.md](setup-build.md), [file-map/android-native.md](file-map/android-native.md), [known-gaps.md](known-gaps.md)

**The APK is not compiled by this repository's tooling.** The Capacitor / Android scaffolding is generated and configured so you can build it locally.

- **Flow:** `npm install`, `npm install --no-save @capacitor/cli@^8`, `npm run android:prepare`, then open `android/` in Android Studio or run `./gradlew assembleDebug`.
- **What `scripts/prepare-android.mjs` does:** refuses a `capacitor.config.json` with a remote `server.url`; type-checks; builds with `VITE_ANDROID_RELEASE=true` and **no public dir** (no service worker, manifest or PWA icons in the APK); strips the PWA tags and the favicon link from `dist/index.html`; copies `public/data/cop-*-2025.json` into `dist/data/`; runs `cap sync android`; verifies that the synced `index.html`, every referenced asset, and the CoP catalogs are in `android/app/src/main/assets/public` and that `@capacitor/app` is registered.
- **Identity:** `app.kohei.diary`, `versionCode 1`, `versionName 1.0.0`, `minSdk 24`, `compileSdk` / `targetSdk 36` (`android/variables.gradle`, `android/app/build.gradle`).
- **Native code:** only `MainActivity` (a `BridgeActivity` that paints the WebView in the canvas colour). Launch screen = canvas colour, light or dark (`values/` and `values-night/`).
- **Permissions:** `INTERNET` only (required by the Capacitor WebView for its local `https` origin). `allowBackup="false"`.
- **Localisation:** `res/values/strings.xml` and `res/values-it/strings.xml`.
- **Launcher icon:** adaptive (`mipmap-anydpi-v26`, background `#C9EFD3`) plus legacy and round PNGs, rendered by `scripts/render-icons.py`.
- **Not included:** signing keys, widgets, notifications, native file export (see [roadmap.md](roadmap.md)).
