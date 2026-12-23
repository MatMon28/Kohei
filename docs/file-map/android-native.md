# File map: Android project

> **Scope:** everything under `android/`.
>
> **Read when:** you change the native shell, its resources or the Gradle setup.
>
> **Related:** [file map index](README.md), [../android-apk.md](../android-apk.md), [../known-gaps.md](../known-gaps.md)

## Build & configuration

| File | Role |
| --- | --- |
| `android/AGENTS.md` | Scoped rules for Android native Java, Gradle, Capacitor, and manifest changes. |
| `android/settings.gradle` | Root Gradle module includes (`:app`, `:capacitor-cordova-android-plugins`) and `capacitor.settings.gradle` include. |
| `android/capacitor.settings.gradle`, `app/capacitor.build.gradle` | Capacitor-generated files (replaced by `cap sync android`). |
| `android/build.gradle`, `variables.gradle`, `gradle.properties`, `gradlew*`, `gradle/` | Root build, SDK / library versions (`minSdk 24`, `compileSdk`/`targetSdk 36`), and Gradle wrapper. |
| `android/app/build.gradle` | Application id `app.kohei.diary`, `versionCode 1`, `versionName "1.0"`, debug/release build config (`minifyEnabled false`). |
| `android/app/proguard-rules.pro` | Default ProGuard template (currently all commented out). |
| `app/src/main/AndroidManifest.xml` | `MainActivity` (audio `SEND`/`SEND_MULTIPLE`, `kohei://plan` deep link, and `ACTION_SEND`/`ACTION_VIEW` filters for plan links and `.kohei-plan.json`), `WidgetBlockPopupActivity`, `MusicPlaybackService`, FileProvider, 4 widget `AppWidgetProvider`s (`CoachWidgetMusicProvider`, `CoachWidgetTimerProvider`, `CoachWidgetHalfProvider`, `CoachWidgetNowNextProvider`), 2 receivers (`CoachWidgetTimerController`, `CoachWidgetActionReceiver`), 6 permissions (`INTERNET`, `VIBRATE`, `ACCESS_NOTIFICATION_POLICY`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `POST_NOTIFICATIONS`), `android:allowBackup="true"`, notification small-icon metadata. |

## Native Java & tests

| File | Role |
| --- | --- |
| `app/src/main/java/app/kohei/diary/MainActivity.java` | `BridgeActivity`; registers `FocusModePlugin`, `HapticsPlugin`, `ExportPlugin`, `MusicImportPlugin`, `PlanImportPlugin`, `MusicPlayerPlugin`, and `CoachWidgetPlugin`, forwards incoming share/deep-link intents to `PlanImportPlugin` and `MusicImportPlugin`, owns `"kohei-export-picker"`, runs `ExportStore.recover()`, and paints the WebView in the canvas colour. |
| `app/src/main/java/app/kohei/diary/FocusModePlugin.java` | Local Capacitor plugin (`FocusMode`) implementing Screen Pinning (`startLockTask`/`stopLockTask`) and Priority Do Not Disturb with prior-filter restore. |
| `app/src/main/java/app/kohei/diary/HapticsPlugin.java` | Local Capacitor plugin (`KoheiHaptics`) triggering Android `View.performHapticFeedback` patterns (`light`, `medium`, `success`, `warning`). |
| `app/src/main/java/app/kohei/diary/ExportPlugin.java` | Local Capacitor plugin (`KoheiExport`) for SAF document export (`exportBackup`, `exportFile`, `takeLastExport`), `FileProvider` sharing (`shareFile`), and `ACTION_SEND` plain-text link sharing (`shareText`). |
| `app/src/main/java/app/kohei/diary/ExportStore.java` | Crash-safe export staging in `filesDir/exports`, 64 KB chunked SAF write + read-back verification (`.json`, `.xlsx`, `.txt`, `.zip`, `.pdf`), orphan cleanup, and boot recovery. |
| `app/src/main/java/app/kohei/diary/MusicImportPlugin.java` | Local Capacitor plugin (`KoheiMusicImport`) staging `ACTION_SEND`/`ACTION_SEND_MULTIPLE` audio shares into `filesDir/audio/`, managing audio files, and streaming `.zip` Music Bundles. |
| `app/src/main/java/app/kohei/diary/PlanImportPlugin.java` | Local Capacitor plugin (`KoheiPlanImport`) staging `kohei://plan` deep links and `ACTION_SEND`/`ACTION_VIEW` plan links/tokens and `.kohei-plan.json` files (<= 2 MB) in `SharedPreferences` (`kohei_plan_import`) with `peekPendingImports`/`ackPendingImports` and `planImportPending` events. |
| `app/src/main/java/app/kohei/diary/MusicPlaybackService.java` | AndroidX Media3 `MediaSessionService` hosting `ExoPlayer` for background gym-floor playback, lock-screen controls, and Bluetooth audio. |
| `app/src/main/java/app/kohei/diary/MusicPlayerPlugin.java` | Local Capacitor plugin (`KoheiMusicPlayer`) driving `MusicPlaybackService` with lead-in silence, trim start/end bounds, seek, and progress events. |
| `app/src/main/java/app/kohei/diary/CoachWidgetPlugin.java` | Local Capacitor plugin syncing Coach widget snapshots, theme palettes, music state, and widget-originated dirty timer updates with JS. |
| `app/src/main/java/app/kohei/diary/CoachWidgetStore.java` | `SharedPreferences` (`kohei_coach_widgets_native`) store for widget snapshots, active group cycling, queue indices, timer dirty-state handoff, theme tone lookup, and traversal-safe `filesDir/audio/` path resolution. |
| `app/src/main/java/app/kohei/diary/CoachWidgetRenderer.java` | `RemoteViews` builder applying theme palettes (Light/Dark/Minimal) across all 4 Coach home-screen widgets and scheduling rotation boundary updates. |
| `app/src/main/java/app/kohei/diary/CoachWidgetTimerController.java` | Broadcast receiver & pure timer engine for Stopwatch/Countdown/Tabata mode cycling, presets, skip-phase, `AlarmManager` alerts, and bell/vibration notifications (muted while Music plays). |
| `app/src/main/java/app/kohei/diary/CoachWidgetActionReceiver.java` | Broadcast receiver handling widget refresh, group cycling, boundary ticks, and cold/warm group-queue Music controls via `MusicPlaybackService`. |
| `app/src/main/java/app/kohei/diary/CoachWidgetMusicProvider.java`, `CoachWidgetTimerProvider.java`, `CoachWidgetHalfProvider.java`, `CoachWidgetNowNextProvider.java` | The 4 `AppWidgetProvider`s for Coach Music, Timer, Half (rotations + timer/music), and Now/Next home-screen widgets. |
| `app/src/main/java/app/kohei/diary/WidgetBlockPopupActivity.java` | Translucent floating activity (`excludeFromRecents`, `noHistory`) displaying tapped rotation block details and notes from widgets. |
| `app/src/test/java/app/kohei/diary/ExportStoreTest.java`, `StubDocumentsProvider.java` | Robolectric JVM unit tests for `ExportStore` (write, verification, cleanup, process-death recovery). |
| `app/src/test/java/app/kohei/diary/CoachWidgetStoreTest.java` | Robolectric JVM unit tests for `CoachWidgetStore` (snapshots, split A/B lanes, Light/Dark/Minimal themes, group cycling, audio path traversal rejection, dirty timer handoff) and `CoachWidgetTimerController` pure helpers. |

## Resources (`android/app/src/main/res/`)

| File | Role |
| --- | --- |
| `res/values/strings.xml` | App name and activity title (`kohei`). |
| `res/values/colors.xml`, `res/values-night/colors.xml` | Canvas and accent colours for light and dark, mirroring the Classic tokens. |
| `res/values/styles.xml` | App theme and launch-screen theme (canvas colour, transparent icon). |
| `res/values/ic_launcher_background.xml`, `res/drawable/ic_launcher_background.xml`, `res/drawable-v24/ic_launcher_foreground.xml`, `res/mipmap-anydpi-v26/*.xml`, `res/mipmap-*/ic_launcher*.png` | Adaptive, legacy, and round launcher icons (PNG files generated by `scripts/render-icons.py`). |
| `res/drawable-*/ic_stat_kohei.png` | Monochrome white status-bar notification icons across densities (generated by `scripts/render-icons.py`). |
| `res/drawable/splash_blank.xml`, `res/drawable*/splash.png`, `res/layout/activity_main.xml`, `res/xml/file_paths.xml`, `res/xml/backup_rules.xml`, `res/xml/data_extraction_rules.xml` | Transparent launch icon, Capacitor splash PNGs/layout, FileProvider paths, and Android Auto Backup / device-transfer exclusion rules for local audio & staged export artifacts. |
| `res/layout/widget_coach_music.xml`, `widget_coach_timer.xml`, `widget_coach_half.xml`, `widget_coach_now_next.xml`, `activity_widget_block_popup.xml` | `RemoteViews` layouts for the 4 Coach home-screen widgets and the floating rotation block detail popup. |
| `res/xml/widget_coach_music_info.xml`, `widget_coach_timer_info.xml`, `widget_coach_half_info.xml`, `widget_coach_now_next_info.xml` | `appwidget-provider` metadata (dimensions, resize modes, preview layouts, update periods). |
| `res/values/strings_widgets.xml`, `res/values/styles_widgets.xml` | Widget labels, accessibility strings, and `Theme.Kohei.WidgetPopup` dialog styling. |
| `res/drawable/widget_bg_rounded.xml`, `res/drawable/ic_widget_*.xml` | Rounded widget surface drawable and 21 vector icons (`bb`, `calendar`, `close`, `fx`, `hb`, `mt`, `music`, `pause`, `pb`, `ph`, `play`, `prep`, `reset`, `sb`, `skip_next`, `skip_prev`, `sr`, `timer`, `ub`, `volume_off`, `vt`). |

Git-ignored and generated by `npm run android:prepare` (`cap sync android`): `android/app/src/main/assets/public/`, `android/app/src/main/assets/capacitor.config.json`, `android/app/src/main/assets/capacitor.plugins.json`, `android/app/src/main/res/xml/config.xml`, and `android/capacitor-cordova-android-plugins/`.
