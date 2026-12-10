# Android Native Rules

- **Path containment & size caps:** Enforce canonical-path containment (`getCanonicalPath()`) and explicit size limits on every `filesDir`, `cacheDir`, and ZIP operation (`tests/invariants.test.ts` enforces `getCanonicalPath()`).
- **Activity guards:** Guard any bridge or activity cast with `instanceof MainActivity` before calling `MainActivity` methods.
- **MediaController lifecycle:** Cleanly unregister callbacks and release `MediaController` / player resources on teardown (`MusicPlayerPlugin.java`, `MusicPlaybackService.java`).
- **Asset sync (`android:prepare`):** Run `npm run android:prepare` (`scripts/prepare-android.mjs`) to build with `VITE_ANDROID_RELEASE=true`, run `cap sync android`, and verify bundled assets.
- **Docs sync:** Keep `docs/android-apk.md` and `docs/file-map/android-native.md` synced with any native, Gradle, or build-flow change.
