# Deferred features roadmap

> **Scope:** everything that is deliberately **not** implemented in v1, and the hook each item already has in the code.
>
> **Read when:** you are about to build one of these, or want to know why something is missing.
>
> **Related:** [cop-v2-spec.md](cop-v2-spec.md), [features.md](features.md), [architecture.md](architecture.md#plug-in-boundaries), [data-model.md](data-model.md)

**Strict no-fabrication rule:** never guess or invent Code of Points skills, code numbers, difficulty values, element groups or vault values. Until the official catalogue is imported, the app contains only what the athlete typed (`source: 'CUSTOM'`). The sample diary follows the same rule (no letters, values or vault D-values).

| # | Feature | What it is | Ready in v1 |
| --- | --- | --- | --- |
| 1 | **Official FIG 2025-2028 CoP skill catalogues (MAG & WAG)** | Complete official skill lists (code number, element group, EN / IT names, difficulty letter / value, locked `hasLanding`) in `public/data/cop-mag-2025.json` and `public/data/cop-wag-2025.json`, built locally by `scripts/build-cop-catalog.mjs`. | `Skill.source` (`CUSTOM` / `COP_2025_2028`), `codeNumber`, `elementGroup`, `difficultyLetter`, `difficultyValue`, `nameIt`. The skill form already locks names, apparatus and `hasLanding` when `source !== 'CUSTOM'`. Attempts reference skills by id, so no migration of logs is needed. |
| 2 | **D-score & connection value rules engine** | Unit-tested Senior and Junior calculator: counting-element caps, repetition rules, EG I-IV and dismount credit, Junior modifications, automatic CV with manual override, structured breakdown and warnings. | `src/engine/dscore/index.ts` is the stub with the final interface (`calculateDScore`, `effectiveDScore`, `DScoreResult`). The UI already calls it. `RoutineSlot.autoConnectionBonus` and `manualConnectionOverride` exist. |
| 3 | **CoP shorthand SVG icons** | Official MAG (Italian FGI CoP appendix) and WAG shorthand symbols. | `Skill.shorthandSvgPath` and `<ShorthandSymbol/>`, which renders the SVG when the path is set and otherwise falls back to the custom icon or an "EG + letter" badge. |
| 4 | **Weekly targets & goal bars** | Optional weekly routine / skill / conditioning targets and a progress banner in Training. | `Settings.weekStartsOnMonday`; the Training page starts with `DayNavigator`, so a banner slots in above the rows. |
| 5 | **Additional themes** | Minimal, Material, Glass / Aurora presets. | Semantic token layer and the registry in `src/utils/themes.ts`; components use no palette colour. See [themes.md](themes.md#adding-a-theme). |
| 6 | **Manual JSON backup & restore** | Full state export / import with schema validation and native Capacitor file share. | `AppState.schemaVersion`, `migrate()`, `replaceState()` in the provider, and a disabled placeholder row in Settings. |
| 7 | **Excel (`.xlsx`) export** | Custom date-range workbook (`Summary`, `Training_Routines`, `Training_Vaults`, `Training_Skills`, `Conditioning`, `Competitions`), localised headers, auto-fit columns. | Atomic attempt stores map one-to-one to the sheets; placeholder row in Settings. |
| 8 | **Android home-screen widgets** | Native quick-view / quick-log widgets. | The localStorage bootstrap cache already mirrors profile, language and dock; `MainActivity` is a plain `BridgeActivity` ready for a plugin. |
| 9 | **Multi-athlete / coach mode** | Several gymnast profiles and a coach overview. | Every IndexedDB record carries `profileId` and is keyed `<profileId>:<id>`; `meta.activeProfileId` selects the athlete. See [storage-and-privacy.md](storage-and-privacy.md). |
| 10 | **Android native shell customisations** | Restore/apply Kohei's custom `android/` files on top of a `cap add android` scaffold: `MainActivity.java` WebView canvas-colour setup, localised `strings.xml` (`values/` & `values-it/`), launch-screen `styles.xml`/`colors.xml` (`values/` & `values-night/`), adaptive/legacy/round launcher icons, and Gradle/manifest settings (`allowBackup="false"`, R8 release, `BUILD_APK.md`). | `capacitor.config.json`, `scripts/prepare-android.mjs`, `scripts/render-icons.py`, [android-apk.md](android-apk.md), and [file-map/android-native.md](file-map/android-native.md) already define the full spec and asset pipeline. |

Smaller items noted while building v1 are in [known-gaps.md](known-gaps.md).
