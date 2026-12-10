# Verification

> **Scope:** the automated browser smoke test, the manual checks made while writing v1, and what was not verified.
>
> **Read when:** you run or change `scripts/smoke.mjs`, or need a pre-release checklist.
>
> **Related:** [setup-build.md](setup-build.md), [known-gaps.md](known-gaps.md), [android-apk.md](android-apk.md)

## Automated: `npm run check` (CI) and `scripts/smoke.mjs`

```sh
npm run check         # human / CI output
npm run check:quiet   # compact output for agent runs (test:quiet + vite --logLevel=warn)
```

Runs `npm run typecheck && npm run lint && npm run test && vite build`. TypeScript checks `src/` with `noUnusedLocals`, `noUnusedParameters`, and `verbatimModuleSyntax`; ESLint covers TS/TSX, `scripts/**/*.mjs`, `eslint.config.js`, and `public/offline-worker.js`; the Vitest suite covers CSS `@import` order, `index.html` pre-paint canvas colours, EN/IT key parity, persisted store alignment, ratchet invariants (anti-cheating suppressions, undo inverse operations, Android native path containment, unused dependencies, 650-line soft target / 1000-line hard file-size ceilings, and `wipeStorage()` parity), theme token completeness, WCAG AA contrast, CoP catalogs, D-score engine, planning, selective backup, and Coach Mode (`coachSchedule.test.ts`, `coachHours.test.ts`, `coachInjuries.test.ts`, `coachBackup.test.ts`). `.github/workflows/ci.yml` runs these checks on push/PR to `main` (job `verify`). Separately, `.github/workflows/android.yml` (`android-check`, JDK 21, Node 22) runs `npm run android:prepare` and `./gradlew compileDebugJavaWithJavac testDebugUnitTest --no-daemon` in `android/` when `android/**`, `capacitor.config.*`, `package.json`, `package-lock.json`, `scripts/prepare-android.mjs`, or `.github/workflows/android.yml` change (or via `workflow_dispatch`), so the Android Java layer and its JVM unit tests (e.g. `ExportStoreTest`) are compiled and run without slowing down web-only pushes. Lint also enforces the architectural layer boundaries (see [architecture.md](architecture.md)); `tests/errorBoundary.test.tsx` covers the React Error Boundary and emergency backup.

```sh
npm run build
npx playwright install chromium   # once per machine (playwright is in devDependencies)
node scripts/smoke.mjs
```

It serves `dist/` with `vite preview` on port 4318 and checks, on a 390 x 844 touch viewport:

1. the one-screen setup shows Language, Athlete name, Discipline and Category;
2. six icon-only tabs, a MAG dock of six apparatus buttons, rows starting with the FIG code;
3. search-first quick-create (`Create "Smoke routine"` -> builder -> Save) and immediate-save logging (two taps = two attempts in the strip, the newest selected);
4. the compressed row shows `1/2`;
5. the diary survives a reload (IndexedDB);
6. switching to Italian shows `CL`, `Es`, `El`;
7. the shell loads offline (service worker);
8. no console or page error.

Exit code 1 when a check fails.

### Theme canary matrix (`npm run test:themes`)

```sh
npm run build
npm run test:themes
```

Runs `node scripts/theme-canary.mjs` against `dist/` on port 4319 (390 × 844 touch viewport). It loads sample data, expands an apparatus tile, switches through `classic` (`light`, `lite-dark`, `dark`), `glass` (`light`), `pop` (`dark`), `angular` (`lite-dark`), `minimal` (`dark`), and `mono` (`dark`, Cobalt hue), and verifies `data-theme`/`data-mode`, zero console/page errors, zero horizontal overflow, computed tokens, and style-specific DOM signatures (Minimal neutral field + tinted `[data-tone-ink]`, Angular polygon `clip-path`, Glass gradient + `backdrop-filter`, Pop shadow + border, Mono inline `--bg-canvas` set and cleared).

## Checked by hand in the authoring session (Chromium, phone and desktop viewports)

- Swipe left / right changes the tab, the pill indicator rests on the right tab, one page stays mounted.
- Routine Builder: `+ Create` opens the skill form on top with Back; Back adds nothing; saving adds the skill; recent suggestions appear on focus; a D-score typed with a comma is saved.
- Meet: final = D + E − ND, two-vault average, All-Around total, Team badge.
- Conditioning: duplicate last set, summary `2 × 12`.
- Inline ✓ on a group logs immediately; the new attempt has the inherited environment and no score.
- WAG in Italian: dock `VT PA TR CL`.
- Classic Light and Dark on every page.
- Coach Mode (Playwright desktop & mobile flows, 12/12 checks, zero console/page errors): dual-role onboarding & header quick-switch, wide container on `Training`/`Schedule` across the 7-tab Coach bar (`Training`, `Schedule`, `Plan`, `Prep`, `Groups`, `Music`, `Stats`), persistent widget drawer (`CoachWidgetsContext` timers kept across tab switches), weekly-plan → today attendance/session auto-generation, athlete injuries/skills/notes, Stats overview & weekly coached hours, and selective dual-account JSON backup/restore.

## Not verified

- The Android APK assembly/signing and anything on a physical device (CI only compiles the Java layer and runs JVM unit tests; it has not yet been observed green).
- Safari / iOS and Firefox.
- Screen-reader passes beyond accessible names, roles and focus handling.

## Pre-release checklist

`npm run build` passes; `node scripts/smoke.mjs` is green; both colour modes and both languages were opened on a phone-sized viewport; `docs/` rows for every changed file are up to date.
