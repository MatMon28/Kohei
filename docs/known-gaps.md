# Known gaps

> **Scope:** places where the code is simpler than one might expect, tools that are not wired in, and things nobody has verified.
>
> **Read when:** something documented does not seem to work, or before you rely on the Android project.
>
> **Related:** [roadmap.md](roadmap.md) (planned features), [verification.md](verification.md)

## Tooling

- **`@capacitor/cli` is not a dependency.** It could not be installed in the authoring environment (its `xcode` dependency did not resolve from the registry mirror), so `package.json` lists only `@capacitor/core`, `android` and `app`. `scripts/prepare-android.mjs` stops with the install command when the CLI is missing.
- **The Android project has never been compiled.** `android/` was assembled from kakcal's Capacitor scaffold (Gradle wrapper, root `build.gradle`, `variables.gradle`, `gradle.properties` are unchanged copies) with a new application id, manifest, activity and resources. `capacitor.settings.gradle` and `app/capacitor.build.gradle` were written by hand in the generated format and are overwritten by the first `cap sync`. Expect to adjust the Android Gradle Plugin / Gradle versions to your Android Studio.
- **Playwright is not a dependency**; `scripts/smoke.mjs` and `scripts/render-icons.py` need it installed separately ([setup-build.md](setup-build.md)).
- **Component-level unit coverage is partial.** Vitest covers pure utils (`attempts`, `stats`, `coachSchedule`, `coachHours`, `coachInjuries`, `coachBackup`, etc.), themes, and invariants; full interactive UI flows rely on the Playwright browser smoke scripts.
- `react-router-dom` and `framer-motion` come from the project template and are not imported.

## Behaviour

- **Reordering** routine elements and dock buttons uses arrow buttons, not drag and drop.
- **`routineMode: 'AD_HOC'`** exists in the type but the v1 meet form never produces it.
- **`VaultAttempt.vaultName / vaultGroup / dValue`** are snapshots taken when the attempt is logged; editing the saved vault later does not rewrite them (the UI always shows the saved vault's current name).
- **Stats selections** (timeframe, apparatus, filters) reset when you leave the Stats tab; tile expansion is kept.
- **The logging strip is ordered by timestamp.** An attempt whose time is edited to earlier moves in the strip.
- **Changing discipline** resets the Training dock to that discipline's default and hides the other discipline's skills, routines and meets (they are kept and return when you switch back).
- **No install button** for the PWA and no "update available" notice.
- **No undo** after a delete (every delete except the trash in the logging sheet asks for confirmation).
- **Sample data** replaces the diary; it is not merged.
