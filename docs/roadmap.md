# Deferred features roadmap

> **Scope:** everything that is deliberately **not** implemented in v1, and the hook each item already has in the code.
>
> **Read when:** you are about to build one of these, or want to know why something is missing.
>
> **Related:** [cop-v2-spec.md](cop-v2-spec.md), [features.md](features.md), [architecture.md](architecture.md#plug-in-boundaries), [data-model.md](data-model.md)

**Strict no-fabrication rule:** never guess or invent Code of Points skills, code numbers, difficulty values, element groups or vault values. Until the official catalogue is imported, the app contains only what the athlete typed (`source: 'CUSTOM'`). The sample diary follows the same rule (no letters, values or vault D-values).

| # | Feature | What it is | Status |
| --- | --- | --- | --- |
| 1 | **Official FIG 2025-2028 CoP skill catalogues (MAG & WAG)** | Complete official skill lists (286 MAG + 131 WAG elements) in `public/data/cop-mag-2025.json` and `public/data/cop-wag-2025.json`, built by `scripts/build-cop-catalog.mjs`. | **Implemented in Round 2** (`copCatalog.ts`, `CopBrowserModal`, `AddSkillPickerModal`, `SkillFormModal` locking). |
| 2 | **D-score & connection value rules engine** | Pure Senior and Junior FIG 2025-2028 calculator: 8-element selection, repetition & strength/dance-acro caps, EG/CR & dismount bonus, `connectedToNext` CV/SB, VT 2-vault check, Competition `skillOverrides`. | **Implemented in Round 2** (`src/engine/dscore/`, `RoutineBuilderModal`, `MeetModal`). |
| 3 | **CoP shorthand SVG icons** | Official MAG (Italian FGI CoP appendix) and WAG shorthand symbols. | `Skill.shorthandSvgPath` and `<ShorthandSymbol/>`, which renders the SVG when the path is set and otherwise falls back to the custom icon or an "EG + letter" badge. |
| 4 | **Weekly targets & goal bars** | Optional weekly routine / skill / conditioning targets and a progress banner in Training. | `Settings.weekStartsOnMonday`; the Training page starts with `DayNavigator`, so a banner slots in above the rows. |
| 5 | **Additional themes** | Minimal, Material, Glass / Aurora presets. | Semantic token layer and the registry in `src/utils/themes.ts`; components use no palette colour. See [themes.md](themes.md#adding-a-theme). |
| 6 | **Manual JSON backup & restore** | Full state export / import (`kohei-backup` v1.0) with schema migration, `Replace`/`Merge` + conflict resolution, 7-day reminder, and native Android `KoheiExport` SAF save/share. | **Implemented** (`src/utils/backup.ts`, `src/utils/fileExport.ts`, `RestorePreviewModal`, `SaveOrShareModal`, `BackupReminderBanner`, `ExportPlugin.java`, `ExportStore.java`). |
| 7 | **Excel (`.xlsx`) export** | Zero-dependency OOXML workbook (`Summary`, `Routines & Vaults`, `Skills`, `Daily logs`, `Prep`, `Plan`, `Challenges`, `Competitions`), localised headers, live formulas, auto-fit columns, period & sheet picker. | **Implemented** (`src/utils/excelExport.ts`, `ExcelExportModal`). |
| 8 | **Android home-screen widgets** | Native quick-view / quick-log widgets. | The localStorage bootstrap cache already mirrors profile, language and dock; `MainActivity` is a plain `BridgeActivity` ready for a plugin. |
| 9 | **Multi-athlete / coach mode** | Dual Gymnast/Coach profiles with quick Header switching, Coach Training/Schedule/Plan/Prep/Groups/Stats tabs, persistent timers, attendance/injuries, coached hours, and selective dual-account JSON backup. | **Implemented** ([coach-mode.md](coach-mode.md), `src/types/coach.ts`, `src/components/coach/`, `CoachWidgetsContext.tsx`). |
| 10 | **Android native shell customisations** | Restore/apply Kohei's custom `android/` files on top of a `cap add android` scaffold: `MainActivity.java` WebView canvas-colour setup, localised `strings.xml` (`values/` & `values-it/`), launch-screen `styles.xml`/`colors.xml` (`values/` & `values-night/`), adaptive/legacy/round launcher icons, and Gradle/manifest settings (`allowBackup="false"`, R8 release, `BUILD_APK.md`). | `capacitor.config.json`, `scripts/prepare-android.mjs`, `scripts/render-icons.py`, [android-apk.md](android-apk.md), and [file-map/android-native.md](file-map/android-native.md) already define the full spec and asset pipeline. |

Smaller items noted while building v1 are in [known-gaps.md](known-gaps.md).
