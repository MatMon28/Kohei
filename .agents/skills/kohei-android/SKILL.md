---
name: kohei-android
description: >-
  Use when modifying Kohei Android native code (Java, XML layouts/drawables,
  Gradle), launcher icons, splash themes, or preparing/building the Android APK.
---

# Kohei Android Workflow

1. Read `android/AGENTS.md`, `docs/android-apk.md`, and `docs/file-map/android-native.md`.
2. Keep project constraints in mind: application id `app.kohei.diary`, `minSdk 24`, `compileSdk` / `targetSdk 36`, JDK 21, `android:allowBackup="true"` (25 MB Auto Backup cap), and the 6 manifest permissions (`INTERNET`, `VIBRATE`, `ACCESS_NOTIFICATION_POLICY`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `POST_NOTIFICATIONS`).
3. After web or theme edits affecting Android:
   - If `public/kohei-icon-light.svg` changed, re-render launcher and notification icons with `python3 scripts/render-icons.py`.
   - Ensure `@capacitor/cli@^8` is installed (`npm install --no-save @capacitor/cli@^8`) and run `npm run android:prepare` (`scripts/prepare-android.mjs`).
   - To build, install, and launch the debug APK on a connected device, run `npm run android:install` (`scripts/install-android.mjs` — automatically uses Android Studio's JBR as `JAVA_HOME` and finds `adb.exe` on Windows; run outside the sandbox so `adb` and `~/.gradle` are accessible).
4. When adding, renaming, or changing native files, update `docs/android-apk.md` and `docs/file-map/android-native.md`, then run `node scripts/export-agent-context.mjs --check` (`android/app/src/main/java/**` is auto-included by glob).
