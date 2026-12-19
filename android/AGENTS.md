# Android Native Rules

- **Path containment & size caps:** Enforce canonical-path containment (`getCanonicalPath()`) and explicit size limits on every `filesDir`, `cacheDir`, and ZIP operation (`tests/invariants.test.ts` enforces `getCanonicalPath()`).
- **Activity guards:** Guard any bridge or activity cast with `instanceof MainActivity` before calling `MainActivity` methods.
- **MediaController lifecycle:** Cleanly unregister callbacks and release `MediaController` / player resources on teardown (`MusicPlayerPlugin.java`, `MusicPlaybackService.java`).
- **Asset sync & device install (`android:prepare` / `android:install`):** Run `npm run android:prepare` (`scripts/prepare-android.mjs`) to build with `VITE_ANDROID_RELEASE=true`, run `cap sync android`, and verify bundled assets. To compile, install, and launch the debug APK on a connected device, run `npm run android:install` (`scripts/install-android.mjs` — auto-sets Android Studio's JBR `JAVA_HOME` and locates `adb.exe` on Windows; must run outside the sandbox to access `adb` and `~/.gradle`).
- **Docs sync:** Keep `docs/android-apk.md` and `docs/file-map/android-native.md` synced with any native, Gradle, or build-flow change.
