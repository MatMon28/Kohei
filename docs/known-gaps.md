# Known gaps

> **Scope:** places where the code is simpler than one might expect, tools that are not wired in, and things nobody has verified.
>
> **Read when:** something documented does not seem to work, or before you rely on the Android project.
>
> **Related:** [verification.md](verification.md), [android-apk.md](android-apk.md)

## Tooling

- **`@capacitor/cli` is not a dependency.** It could not be installed in the authoring environment (its `xcode` dependency did not resolve from the registry mirror), so `package.json` lists only `@capacitor/core`, `android` and `app`. `scripts/prepare-android.mjs` stops with the install command when the CLI is missing.
- **The Android project has not been compiled locally.** The `android-check` job in `.github/workflows/android.yml` compiles the debug Java sources and runs `testDebugUnitTest` when Android, Capacitor, dependency, or workflow files change (plus manual `workflow_dispatch`; no APK assembly, no signing, no secrets), so `android/` should be treated as unverified until it is green. `android/` was assembled from kakcal's Capacitor scaffold (Gradle wrapper, root `build.gradle`, `variables.gradle`, `gradle.properties` are unchanged copies) with a new application id, manifest, activity and resources. `capacitor.settings.gradle` and `app/capacitor.build.gradle` were written by hand in the generated format and are overwritten by the first `cap sync`. Expect to adjust the Android Gradle Plugin / Gradle versions to your Android Studio.
- **Component-level unit coverage is partial.** Vitest covers pure utils (`attempts`, `stats`, `coachSchedule`, `coachHours`, `coachInjuries`, `coachBackup`, etc.), themes, and invariants; full interactive UI flows rely on the Playwright browser smoke scripts.

## Behaviour

- **`routineMode: 'AD_HOC'`** exists in the type but the v1 meet form never produces it.
- **`VaultAttempt.vaultName / vaultGroup / dValue`** are snapshots taken when the attempt is logged; editing the saved vault later does not rewrite them (the UI always shows the saved vault's current name).
- **The logging strip is ordered by timestamp.** An attempt whose time is edited to earlier moves in the strip.
- **Changing discipline** resets the Training dock to that discipline's default and hides the other discipline's skills, routines and meets (they are kept and return when you switch back).
- **Sample data** replaces the diary; it is not merged.
- **Android home-screen widgets** are not implemented yet (`kohei_boot` and `MainActivity` provide the hook points for a future native widget plugin).
