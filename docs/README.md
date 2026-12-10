# kohei documentation index

**How to use this documentation (humans and LLMs):** read *only this file*, pick the single row that matches your task, open that one file, and stop. Every document starts with a *Scope / Read when / Related* box so you can tell in three lines whether it is the right one. To find the file that implements something, open [file-map/README.md](file-map/README.md) and then one area file.

## Task -> document

| I want to... | Open |
| --- | --- |
| See everything v1 does, tab by tab | [features.md](features.md) |
| See everything Coach Mode does (dual accounts, Schedule↔Plan, widgets, hours) | [coach-mode.md](coach-mode.md) |
| See what is deliberately **not** in v1 and how the code is kept ready for it | [roadmap.md](roadmap.md) |
| Read the detailed v2 spec for CoP 2025-2028 catalogs, D-score engine & CV | [cop-v2-spec.md](cop-v2-spec.md) |
| Read the FGI 2026 Eccellenza Junior–Senior GAF norms (`LE3`/`LE`) | [fgi-2026-eccellenza-gaf.md](fgi-2026-eccellenza-gaf.md) |
| Read the FGI 2026 Gold Base GAF norms (`L3`–`L5`) | [fgi-2026-gold-base-gaf.md](fgi-2026-gold-base-gaf.md) |
| Read the FGI 2026 Gold Avanzato GAF norms (`L1`–`L5`) | [fgi-2026-gold-avanzato-gaf.md](fgi-2026-gold-avanzato-gaf.md) |
| Understand the stack, folders, state flow and plug-in boundaries | [architecture.md](architecture.md) |
| Read or change an entity, the grouping rules or the nailed rule | [data-model.md](data-model.md) |
| Add or rename a stored field, write a migration, know what is stored where | [storage-and-privacy.md](storage-and-privacy.md) |
| Change colours, add an apparatus colour, add a theme, style a new component | [themes.md](themes.md) |
| Add or change a string, a short code, the Italian terminology | [i18n.md](i18n.md) |
| Change the header, tabs, swipe rules, the dock or dialogs | [navigation-gestures.md](navigation-gestures.md) |
| Install, build, run scripts | [setup-build.md](setup-build.md) |
| Host / install the PWA, offline mode, icons | [pwa.md](pwa.md) |
| Build / sign the APK | [android-apk.md](android-apk.md), then [../android/BUILD_APK.md](../android/BUILD_APK.md) |
| Run the smoke test / pre-release checks | [verification.md](verification.md) |
| See what docs and code disagree on, or what was not verified | [known-gaps.md](known-gaps.md) |
| Find which file does X | [file-map/README.md](file-map/README.md) |

## Keeping the docs current

After **every** new feature or new / renamed / deleted file, update the matching document in the same change:

| If you change... | Update |
| --- | --- |
| Any file (add / rename / delete) | the row in the matching `file-map/*.md` |
| A user-visible behaviour of a tab, tile, dialog or the dock | [features.md](features.md) |
| Coach Mode profiles, 7 tabs, widgets, Schedule↔Plan, Quick-Start, Spotlight Tour, hours or Coach stats | [coach-mode.md](coach-mode.md) |
| `src/types/index.ts`, grouping, nailed rule, stats maths | [data-model.md](data-model.md) |
| IndexedDB stores, the bootstrap cache, `SCHEMA_VERSION`, reset | [storage-and-privacy.md](storage-and-privacy.md) |
| `src/styles/*`, `src/utils/themes.ts`, a new tone or theme | [themes.md](themes.md) |
| `src/i18n/*`, `src/data/apparatus.ts` codes or names, Android `values-it/` | [i18n.md](i18n.md) |
| `Header`, `PageSwiper`, `ActionDock`, `Modal` | [navigation-gestures.md](navigation-gestures.md) |
| `package.json` scripts, requirements, build flow | [setup-build.md](setup-build.md), [known-gaps.md](known-gaps.md) |
| Manifest, icons, `offline-worker.js`, PWA tags in `index.html` | [pwa.md](pwa.md), `file-map/scripts-public.md` |
| Anything under `android/`, `capacitor.config.json`, `prepare-android.mjs` | [android-apk.md](android-apk.md), `../android/BUILD_APK.md`, `file-map/android-native.md` |
| A deferred feature gets implemented | move it from [roadmap.md](roadmap.md) to [features.md](features.md) and update the affected docs |
| `scripts/smoke.mjs` or what was verified | [verification.md](verification.md) |

## Last audit

Written together with the v1 code. Verified in that session: type check, production build, `scripts/smoke.mjs` (11 / 11) and the interaction checks listed in [verification.md](verification.md). Not verified: the Android Gradle build (see [known-gaps.md](known-gaps.md)).

| Task | Doc |
| --- | --- |
| Add or edit one of the nine styles, tokens, fonts or themed CSS | [styles-guide.md](styles-guide.md) |
| Apply or regenerate the style `changes.patch` | [changes-patch.md](changes-patch.md) |
