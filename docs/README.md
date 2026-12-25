# kohei documentation index

**How to use this documentation (humans and LLMs):** read *only this file*, pick the single row that matches your task, open that one file, and stop. Every document starts with a *Scope / Read when / Related* box so you can tell in three lines whether it is the right one. To find the file that implements something, open [file-map/README.md](file-map/README.md) and then one area file.

## Task -> document

| Area | I want to... | Open |
| --- | --- | --- |
| **Product** | See everything Gymnast Mode does, tab by tab | [features.md](features.md) |
| **Product** | See everything Coach Mode does (dual accounts, Group Mode, Schedule↔Plan, sharing/PDF, widgets, music, hours, onboarding) | [coach-mode.md](coach-mode.md) |
| **Architecture & data** | Understand the stack, folders, state flow, and plug-in boundaries | [architecture.md](architecture.md) |
| **Architecture & data** | Read or change an entity, grouping rules, scoring, or stats math | [data-model.md](data-model.md) |
| **Architecture & data** | Add or rename a stored field, write a migration, or know what is stored where | [storage-and-privacy.md](storage-and-privacy.md) |
| **Design, UI & i18n** | Change colours, add an apparatus tone, add a theme, or style a component | [styles-guide.md](styles-guide.md) |
| **Design, UI & i18n** | Change the header, tabs, swipe rules, the dock, or dialogs | [navigation-gestures.md](navigation-gestures.md) |
| **Design, UI & i18n** | Check canonical UI controls, disclosures, modals, formatting, or Delete/Undo rules | [ui-patterns.md](ui-patterns.md) |
| **Design, UI & i18n** | Add or change a string, a short code, or Italian terminology | [i18n.md](i18n.md) |
| **Build & platforms** | Install, build, or run npm/repo scripts | [setup-build.md](setup-build.md) |
| **Build & platforms** | Host / install the PWA, offline mode, or icons | [pwa.md](pwa.md) |
| **Build & platforms** | Prepare, install, build, or sign the Android APK | [android-apk.md](android-apk.md) |
| **Quality** | Run tests, smoke checks, theme canary, or pre-release checks | [verification.md](verification.md) |
| **Quality** | See known gaps, deferred items, or unverified surfaces | [known-gaps.md](known-gaps.md) |
| **Lookup** | Find which file implements X | [file-map/README.md](file-map/README.md) |
| **Normative** | Read FGI 2026 GAF normative rulebooks (only when explicitly needed) | `../FGI_documentation/` (`fgi-2026-eccellenza-gaf.md`, `fgi-2026-gold-base-gaf.md`, `fgi-2026-gold-avanzato-gaf.md`) |

## Keeping the docs current

After **every** new feature or new / renamed / deleted file, update the matching document in the same change:

| If you change... | Update |
| --- | --- |
| Any file (add / rename / delete) | the row in the matching `file-map/*.md` |
| A user-visible behaviour of a Gymnast tab, tile, dialog, or dock | [features.md](features.md) |
| Coach Mode profiles, 7 tabs, Group Mode, widgets, Schedule↔Plan, sharing/PDF, interactive onboarding, Quick-Start, Spotlight Tour, Music, hours, or Coach stats | [coach-mode.md](coach-mode.md) |
| `src/types/*`, grouping, scoring, or stats maths | [data-model.md](data-model.md) |
| IndexedDB stores, bootstrap caches, `SCHEMA_VERSION`, migrations, or reset | [storage-and-privacy.md](storage-and-privacy.md) |
| `src/styles/*`, `src/utils/themes.ts`, a new tone, or a theme | [styles-guide.md](styles-guide.md) |
| `src/i18n/*`, `src/data/apparatus.ts` codes or names | [i18n.md](i18n.md) |
| `Header`, `PageSwiper`, `ActionDock`, or `Modal` | [navigation-gestures.md](navigation-gestures.md) |
| Canonical shared UI patterns or Delete/Undo policy | [ui-patterns.md](ui-patterns.md) |
| `package.json` scripts, requirements, or build flow | [setup-build.md](setup-build.md), [known-gaps.md](known-gaps.md) |
| Manifest, icons, `offline-worker.js`, or PWA tags in `index.html` | [pwa.md](pwa.md), [file-map/scripts-public.md](file-map/scripts-public.md) |
| Anything under `android/`, `capacitor.config.json`, `prepare-android.mjs`, or `install-android.mjs` | [android-apk.md](android-apk.md), [file-map/android-native.md](file-map/android-native.md) |
| Verification scripts, CI checks, or what was verified | [verification.md](verification.md), [known-gaps.md](known-gaps.md) |
