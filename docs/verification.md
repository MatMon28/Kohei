# Verification

> **Scope:** automated verification (`npm run check`, CI workflows, Playwright smoke test, theme canary matrix), manual checks, and unverified surfaces.
>
> **Read when:** you run or change `scripts/smoke.mjs`, `scripts/theme-canary.mjs`, CI workflows, or need a pre-release checklist.
>
> **Related:** [setup-build.md](setup-build.md), [known-gaps.md](known-gaps.md), [android-apk.md](android-apk.md)

## Automated: `npm run check` (CI) and `scripts/smoke.mjs`

```sh
npm run check         # human / CI output
npm run check:quiet   # compact output for agent runs (test:quiet + vite --logLevel=warn)
```

`scripts/check.mjs` runs `typecheck`, `lint`, `test`, and `vite build` **concurrently** via direct Node execution with buffered output and per-step timings (`--android` runs `prepare-android.mjs` instead of the web build; `--no-build` omits the build). TypeScript checks `src/` and `tests/` (`tsconfig.app.json` + `tsconfig.test.json`) with `noUnusedLocals`, `noUnusedParameters`, and `verbatimModuleSyntax`; ESLint covers `src/`, `tests/`, `scripts/**/*.mjs`, `eslint.config.js`, and `public/offline-worker.js` and enforces layer boundaries (see [architecture.md](architecture.md)); the Vitest suite (66 test files: 45 `.test.ts` + 21 `.test.tsx` React Testing Library component suites) covers CSS `@import` order, `index.html` pre-paint `BG_MAP` canvas colours, EN/IT key parity, persisted store alignment, ratchet invariants (anti-cheating suppressions and skipped-test bans, undo inverse operations, Android native path containment, unused dependencies, 650-line soft target / 1000-line hard file-size ceilings, canonical UI controls, dynamic `wipeStorage()` key coverage), repository/IDB fallback/emergency recovery/tab sync/audioStore, Focus session persistence, ErrorBoundary & core logging/meet/restore/delete/routine-builder modals, theme token completeness, WCAG AA contrast across card/canvas/inset surfaces, CoP & FGI 2026 catalogs, D-score engines, planning, prep, focus timers/challenges, selective backup, and Coach Mode + Music.

**GitHub Actions CI:**
- `.github/workflows/ci.yml` (`verify`): runs on push to `main` and on pull requests to any branch; executes `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, and a `"Service worker was stamped"` assertion verifying `dist/offline-worker.js` has no remaining `__BUILD_ID__` placeholder and references `assets/`.
- `.github/workflows/android.yml` (`android-check`, JDK 21, Node 22): runs on push to `main` and pull requests when `android/**`, `capacitor.config.*`, `package.json`, `package-lock.json`, `scripts/prepare-android.mjs`, or `.github/workflows/android.yml` change (plus manual `workflow_dispatch`); executes `npm run android:prepare` and `./gradlew compileDebugJavaWithJavac testDebugUnitTest --no-daemon` in `android/` (compiling the Android Java layer and running JVM Robolectric unit tests such as `ExportStoreTest`).

### Browser smoke test (`npm run test:browser`)

```sh
npm run build
npx playwright install chromium   # once per machine (playwright is in devDependencies)
npm run test:browser              # node scripts/smoke.mjs
```

Serves `dist/` with `vite preview` on port `4318` on a `390 × 844` touch viewport and runs 32 end-to-end checks (exit code 1 on failure):

1. first-time browser PWA install guide renders and dismisses cleanly into onboarding;
2. one-screen onboarding shows Language, Athlete name, Discipline, and Category;
3. six tabs with the active tab displaying its label inside the viewport, first-visit tip dismissal (`Got it`), a MAG dock of six apparatus buttons, and full localised event names (`Floor`);
4. search-first quick-create (`Create "Smoke routine"` -> builder -> Save), immediate-save logging (two taps = two attempts in the strip, newest selected), and compressed row summary `1/2`;
5. Focus / Training Mode activation (Grip button -> locked header -> Timer / Counter / Challenge widgets -> non-blocking logging coexistence -> exit confirmation) and web Settings check (Android-only toggles hidden);
6. diary reload persistence (IndexedDB) and switching to Italian (`Corpo Libero`, `Es`/`El`) + `Lite Dark` mode;
7. Apparatus (`Routines`) tab, CoP natural-language element search, Routine Builder unsaved-changes guard + saving a CoP routine (`CoP Smoke`);
8. Plan tab rendering;
9. offline shell reload via the service worker, verifying persisted `1/2` attempts and visiting all 6 lazy-loaded tabs offline;
10. Coach Mode & Music pass: switching/creating Coach profile across all 7 tabs, Spotlight Tour walkthroughs, Attendance & Schedule rotation reload persistence, and Music search/filters;
11. zero console or page errors.

### Theme canary matrix (`npm run test:themes`)

```sh
npm run build
npm run test:themes
```

Runs `node scripts/theme-canary.mjs` against `dist/` on port `4319` (`390 × 844` touch viewport). Loads sample data, expands an apparatus tile, switches through all 27 theme×mode pairs (9 styles × `light`/`lite-dark`/`dark`, including Mono Cobalt hue), and verifies `data-theme`/`data-mode`, zero console/page errors, zero horizontal overflow, computed tokens, live browser WCAG contrast on `.kh-card` and `.kh-tile`, style-specific DOM signatures (Minimal neutral field + tinted `[data-tone-ink]`, Angular polygon `clip-path`, Glass gradient + `backdrop-filter`, Aurora `backdrop-filter`, Pop & Playful shadow + border, Material flat borderless tonal container, Mono inline `--bg-canvas` set and cleared), and `prefers-reduced-motion: reduce`.

## Checked by hand in authoring sessions (Chromium, phone and desktop viewports)

- Swipe left / right changes the tab, the pill indicator rests on the right tab, visited pages stay mounted inside `<Activity>`.
- Routine Builder: `+ Create` opens the skill form on top with Back; Back adds nothing; saving adds the skill; recent suggestions appear on focus; a D-score typed with a comma is saved.
- Meet: final = D + E − ND, two-vault average, All-Around total, Team badge.
- Conditioning / Prep: set runner outcomes, duplicate last set, summary counts.
- Inline ✓ on a group logs immediately; the new attempt has the inherited environment and no score.
- WAG in Italian: dock `VT PA TR CL`.
- Classic Light, Lite Dark, and Dark on every page.
- Coach Mode (Playwright desktop & mobile flows, 12/12 checks, zero console/page errors): dual-role onboarding & header quick-switch, wide container on `Training`/`Schedule` across the 7-tab Coach bar (`Training`, `Schedule`, `Plan`, `Prep`, `Groups`, `Music`, `Stats`), persistent widgets (`CoachWidgetsContext` timers kept across tab switches), weekly-plan → today attendance/session auto-generation, athlete injuries/skills/notes, Stats overview & weekly coached hours, and selective dual-account JSON backup/restore.

## Not verified

- Release APK signing / Play Store packaging.
- Safari / iOS and Firefox.
- Full screen-reader passes beyond accessible names, roles, and focus handling.

## Pre-release checklist

`npm run check:quiet` passes; `npm run test:themes` and `npm run test:browser` are green; colour modes and both languages were opened on a phone-sized viewport; `docs/` rows for every changed file are up to date.
