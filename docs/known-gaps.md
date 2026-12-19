# Known gaps

> **Scope:** places where the code is simpler than one might expect, tools that are not wired in, and things nobody has verified.
>
> **Read when:** something documented does not seem to work, or before you rely on the Android project.
>
> **Related:** [verification.md](verification.md), [android-apk.md](android-apk.md)

## Tooling

- **`@capacitor/cli` is not a dependency.** It could not be installed in the initial authoring environment (its `xcode` dependency did not resolve from the registry mirror), so `package.json` lists only `@capacitor/core`, `android`, and `app`. `scripts/prepare-android.mjs` stops with the `npm install --no-save @capacitor/cli@^8` command when the CLI is missing.
- **Android release signing & AGP maintenance are local.** Debug builds compile and install locally via `npm run android:prepare` + `npm run android:install` (or `./gradlew assembleDebug` once JDK 21 and the Android SDK are installed), and `.github/workflows/android.yml` (`android-check`) compiles debug Java sources and runs `testDebugUnitTest` in CI. Release signing keys, Play Store packaging, and Android Gradle Plugin / Gradle version bumps for newer Android Studio releases are not stored in the repository (`capacitor.settings.gradle` and `app/capacitor.build.gradle` are overwritten on `cap sync`).
- **End-to-end visual & gesture coverage relies on Playwright / manual checks.** Vitest covers 66 suites (45 `.test.ts` domain/storage/engine/invariant/theme suites + 21 `.test.tsx` React Testing Library component suites), while full cross-theme layout, touch-drag physics, and multi-tab flows are verified via `npm run test:browser`, `npm run test:themes`, and device checks.

## Behaviour

- **`routineMode: 'AD_HOC'`** exists in the type (`src/types/gymnast.ts`) but the Meet form never produces it.
- **`VaultAttempt.vaultName / vaultGroup / dValue`** are snapshots taken when the attempt is logged; editing the saved vault later does not rewrite them (the UI always shows the saved vault's current name).
- **The logging strip is ordered by timestamp.** An attempt whose time is edited to earlier moves in the strip.
- **Changing discipline** resets the Training dock to that discipline's default and hides the other discipline's skills, routines and meets (they are kept and return when you switch back).
- **Sample data** replaces the diary; it is not merged.
- **Android home-screen widgets** are not implemented yet (`kohei_boot` and `MainActivity` provide the hook points for a future native widget plugin).
