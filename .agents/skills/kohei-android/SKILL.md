---
name: kohei-android
description: >-
  Use when modifying Kohei Android native code (Java, XML layouts/drawables,
  Gradle), launcher icons, splash themes, or preparing/building the Android APK.
---

# Kohei Android Workflow

1. Read `docs/android-apk.md` and `docs/file-map/android-native.md` (and `android/BUILD_APK.md` if present).
2. Keep project constraints in mind: application id `app.kohei.diary`, `minSdk 24`, `compileSdk` / `targetSdk 36`, JDK 21, `allowBackup="false"`, `INTERNET` permission only.
3. After web or theme edits affecting Android:
   - If `public/favicon.svg` changed, re-render launcher icons with `python3 scripts/render-icons.py`.
   - Ensure `@capacitor/cli@^8` is installed (`npm install --no-save @capacitor/cli@^8`) and run `npm run android:prepare` (`scripts/prepare-android.mjs`).
4. When adding, renaming, or changing native files, update `docs/android-apk.md`, `android/BUILD_APK.md`, `docs/file-map/android-native.md`, and (for Java files) `scripts/export-agent-context.mjs`, then run `node scripts/export-agent-context.mjs --check`.
