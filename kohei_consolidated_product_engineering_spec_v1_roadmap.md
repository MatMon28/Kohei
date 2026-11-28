# Product & Engineering Spec: kohei (Consolidated v1 + Deferred Roadmap)

## 1. Overview, Delivery Scope & Tech Stack
**kohei** is an offline-first, zero-backend gymnastics training and competition diary for Men's (MAG) and Women's (WAG) Artistic Gymnastics plus Conditioning. Its v1 focus is **ultra-fast, low-friction logging** of routine, vault, and skill consistency ("nailed" rate) over time, custom skill/routine/vault management, conditioning tracking, and competition logging with routine traceability—while keeping the data model and architecture ready for the full FIG 2025–2028 Code of Points (CoP) catalog and rules engine to be plugged in later.

- **Architecture Reference (`matmon28/kakcal`):** Replicate the modular folder structure, React + TypeScript + Vite + Tailwind CSS stack, `lucide-react` icons, lightweight responsive SVG charts, `PageSwiper`, and EN/IT localization.
- **WebView & Android Build Files:** Deliver a fully functional offline-first PWA / WebView app (`manifest.webmanifest`, `offline-worker.js`). Do not compile the APK automatically; generate and configure the Capacitor/Android scaffolding (`capacitor.config.json`, `scripts/prepare-android.mjs`, `android/` project config, and `android/BUILD_APK.md`) so the user can build the APK locally.
- **Storage:** 100% client-side IndexedDB (with a lightweight `localStorage` bootstrap cache for instant Light/Dark mode, dock preferences, and profile hydration) and versioned schema migrations (`schemaVersion`). Namespace all state under `profile` for future multi-athlete support.
- **Universal CRUD:** Every log and entity across all tabs (individual routine/vault/skill attempts, conditioning logs, daily notes, routines, saved vaults, skills, and competition meets/events) must always support editing and deletion.

---

## 2. Visual System, Full-Width Expandable Layout & Navigation
Inherit `kakcal`'s tactile design: warm cream canvas (`#f3efe4` in Light mode; balanced dark palette in Dark mode), crisp inner cards, thick colored-border pastel cards (20–24px radius, 2.5–3px borders), rounded typography (`Nunito` / `Plus Jakarta Sans`) with `tabular-nums`, and bold lowercase `kohei` wordmark.

- **Extensible Theme Architecture (Classic Only in v1):**
  - Implement only the `classic` theme in `light`, `dark`, and `system` modes (WCAG AA contrast).
  - Route all surfaces, borders, text, shadows, and apparatus colors through semantic CSS custom properties (`--bg-canvas`, `--bg-card`, `--text-primary`, `--apparatus-fx-bg`, `--apparatus-fx-border`, etc.) scoped by `data-theme="classic"` and `data-mode="light" | "dark"`. Never hardcode palette colors inside components.
  - Keep `theme: 'classic'` in settings and a central theme registry so future themes can be added without refactoring components.
- **Full-Width Expandable Tile System (App-Wide):**
  - Apparatus cards and log containers across Training, Routines, Skills, Conditioning, Competition, and Stats are **full-width horizontal rows** (100% of the viewport width), compressed by default and expanding inline on tap to reveal full details.
  - **Short Names Only:** Display only official short codes (`FX`, `PH`, `SR`, `VT`, `PB`, `HB` for MAG; `VT`, `UB`, `BB`, `FX` for WAG) on apparatus tiles.
  - **Inline Tile Controls:** Place the `+` quick-add button directly next to the expand/collapse icon (`▾`) on the right side of each compressed tile.
- **Apparatus Semantic Colors:**
  - **MAG:** `FX` (Green), `PH` (Rose/Crimson), `SR` (Sky/Navy Blue), `VT` (Peach/Ochre), `PB` (Warm Yellow/Gold), `HB` (Lavender/Purple).
  - **WAG:** `VT` (Peach), `UB` (Lavender), `BB` (Rose), `FX` (Green).
- **Top Shell & 6 Icon-Only Tabs (synced with `PageSwiper`):**
  - **Header:** Left circular Profile button (name, MAG/WAG, Junior/Senior, default nailed rule) | Center `kohei` wordmark | Right circular Settings button (language, Light/Dark/System mode, weekly targets, customizable Training ActionDock buttons, storage info/reset, plus placeholder hooks for deferred backup/export).
  - **6 Icon-Only Top Tabs (pill bar):**
    1. **Training** (Daily Diary)
    2. **Routines** (Routines & Vaults)
    3. **Skills**
    4. **Conditioning** *(Dedicated Page)*
    5. **Competition**
    6. **Stats**
- **Context-Aware Floating Bottom ActionDock:**
  - **Training:** Displays a quick-log button for **each active apparatus** (MAG: `FX`, `PH`, `SR`, `VT`, `PB`, `HB`; WAG: `VT`, `UB`, `BB`, `FX`) **+ the Daily Note button**. Users can **customize which buttons appear** in the Training dock via Settings (including showing/hiding specific events and optionally adding a quick **Conditioning** button).
  - **Competition:** Direct quick-log buttons for each apparatus of the active discipline + `+ New Meet`.
  - **Routines / Skills / Conditioning / Stats:** Page-specific actions (`+ New Routine / Vault`, `+ New Skill`, `+ New Conditioning`, `Filter`).

---

## 3. Tab-by-Tab Functional Requirements (v1)

### A. Training Tab (Daily Diary)
- **Date Navigator & Weekly Target Banner:** `< Date >` switcher with calendar highlights, plus a top yellow Weekly Target Banner (hidden if all targets are disabled; tapping opens target breakdown).
- **Full-Width Apparatus Tiles (No Separate Hard Skills Section):**
  - There is no standalone Hard Skills field; every skill lives directly inside its corresponding apparatus tile.
  - **Compressed State:** Full-width horizontal bar showing short apparatus code, icon, and compact `nailed / total` counts for both routines (or vaults on `VT`) and skills in a smaller font, plus inline `+` and expand (`▾`) icons. Do not display execution scores in the compressed view.
  - **Expanded State:** Displays a **segmented toggle** (`Routines | Skills`, or `Vaults | Skills` on `VT`).
    - **Automatic Grouping:** All attempts logged on the same day for the **exact same routine, vault, or skill** are automatically grouped into **one expandable row**—even if logged across separate sets (e.g., logging 2 attempts earlier and 3 later merges into one `ok / 5` group).
    - **Direct 1-Tap Logging on Logged Rows:** Inside an expanded apparatus tile, every already-logged routine/vault/skill row includes inline **`✓`** and **`✗`** quick-action buttons so the user can immediately log a new success or fail with a single tap (saving the current timestamp automatically).
    - **Individual Attempt Breakdown:** Tapping a grouped row expands it to show every individual attempt (`#1..#N`) with its `✓`/`✗` status, **logged time** (`HH:mm`), 1–5 execution score, landing, environment tag, note, and edit/delete controls.
- **Daily Notes Field:** Full-width compact/expandable field positioned below the apparatus list to log, edit, or delete daily diary notes and optional total/per-apparatus session duration.
- **Speed-First Logging Modal (Triggered from Event Dock Button or Tile `+`):**
  - **Remembers Last Used State:** Opens automatically on the **last-used mode (`Routine` vs. `Skill`) and last-used routine/vault/skill** for that apparatus so repeat logging requires zero navigation.
  - **Step 1 — Target Selection:** Toggle between `Routine` (or `Vault` on `VT`) and `Skill`, and pick the target item (with inline `+ New` quick-create).
  - **Step 2 — Rapid `✓` / `✗` Logging & Live Strip:** Prominent **Success (`✓`)** and **Fail (`✗`)** buttons let the user rapidly tap to record attempts one by one. Directly beneath the buttons is a **live horizontal row of `✓` and `✗` icons in sequence** representing the attempts in the current log session (each storing its exact timestamp).
  - **Step 3 — Progressive Disclosure for Extra Details (Least Urgent Last):**
    - **Set-Level Defaults (Collapsible):** Fields set here apply to all attempts in the current log by default: **Routine Type** (`Full | Half | Long` for non-VT routines), **Execution Score (1–5)**, **Landing** (`Stuck`, `Small step`, `Big step`, `Big error`, `Fall`), **Environment tag**, and **Notes**. *(Note: `Team / Individual` context is NOT in daily training logs; it lives exclusively in Competition.)*
    - **Per-Attempt Overrides (Individual Details):** Tapping any `✓`/`✗` icon in the live row (or expanding the individual attempts list) lets the user set or override the **1–5 score, landing, environment tag, or note** for that specific attempt independently of the set defaults.

### B. Routines Tab (Routines & Vaults)
- **Full-Width Apparatus-Tile Layout:** Uses the same full-width compact expandable tiles as Training—**including a dedicated tile for Vault (`VT`)**.
- **Vault (`VT`) on Routines Page:** Although Vault does not have a multi-element routine, `VT` has a first-class tile on the Routines tab where the user can create, edit, archive, and delete **saved Vaults** (vault name, manual D-Value, notes) and inspect the chronological history of all past training attempts logged for each vault.
- **Non-VT Apparatus Tiles:**
  - **Compressed View:** Shows basic summary info (active routine name and D-Score).
  - **Expanded View:** Reveals the ordered element list, manual D-Score / connection bonus notes, and a chronological log of all past training attempts logged for each specific routine (with `✓` / `✗` indicators, timestamps, and edit/delete actions).
- **Routine Builder (v1):** Build ordered routines per apparatus from user-created skills, reorder elements, enter a manual D-Score (or optional simple sum of element values + manual CV notes until the CoP rules engine is added), and Save / Duplicate / Archive / Delete.

### C. Skills Tab
- **Full-Width Apparatus-Tile Layout:** Mirrors Training and Routines with full-width compact expandable tiles per apparatus.
- **Compressed vs. Expanded:**
  - **Apparatus Compressed View:** Short code, icon, skill count, and overall hit-rate.
  - **Apparatus Expanded View:** Lists all custom skills for that apparatus with learning status (`Wishlist`, `Learning`, `Competition Ready`, `Archived`), difficulty letter/value, customizable environment tags (`Foam Pit`, `Soft Mat`, `Spotted`, `Competition Surface`, `In Routine`), and a quick-log trigger.
  - **Clickable Skill Field -> Logged History:** Tapping directly on any skill's card/field expands it inline to display the **chronological history of all logged attempts for that specific skill** (grouped by day or individual attempts with `✓`/`✗`, timestamp, 1–5 score, landing, environment, notes, and edit/delete).
- **Custom Skills (v1 Primary Source):** User-created skills (name, apparatus, optional difficulty letter/value and element group, plus a predefined SVG icon inspired by Element Groups: `Salto`, `Twist`, `Strength/Hold`, `Swing`, `Circle/Flair`, `Flight/Release`, `Dance/Leap`, `Dismount`).

### D. Conditioning Tab *(Dedicated Page)*
- **Dedicated Top-Level View:** Full page dedicated to physical preparation and artistry, with date/chronological navigation and universal edit/delete.
- **MAG Strength Mode:** Exercise name, multi-set rows with reps or hold seconds, `+/- kg` weight (added/assisted), rest time, "duplicate last set", and notes.
- **WAG Artistic / Choreography Mode:** Activity/focus name, duration (minutes), and notes.
- **Quick-Access Option:** Users can optionally enable a Conditioning quick-log button inside the customizable Training ActionDock.

### E. Competition Tab
- **Immediate Multi-Event Creation:** When logging a new competition, the user can immediately select all events competed in that meet, set the **`Team | Individual`** competition toggle, attach an existing saved routine/vault or create a new one inline, and enter all scores right away.
- **Team / Individual Toggle:** Lives exclusively in Competition (at the meet and/or event level) rather than in daily training logs.
- **Compressed vs. Expanded:** Full-width meet cards and event rows are compressed by default (date, meet name, Team/Individual badge, All-Around total, placement, event final scores) and expand to reveal full scorecards and breakdowns.
- **Event Scoring & Routine Traceability:** Logs D-Score, E-Score, Neutral Deduction, Final Score, fall count, placement, and notes. Supports 1-vault (AA/Quals) or 2-vault (Vault Finals, auto-averaging) scoring on `VT`. Supports per-meet routine skill status overrides (`Credited`, `Not Recognized`, `Not Executed`, `Downgraded`) without altering the saved master routine, plus full edit/delete on any meet or event.

### F. Stats Tab
- **Timeframes & Filters:** `Day`, `Week`, `Month`, and `Custom Range`. Default nailed rule is no fall (`nailed === true` / `landing !== 'FALL'`), with combinable filters (`Score >= 4`, `Stuck only`, apparatus, `Full / Half / Long`, specific skills; plus `Team / Individual` filter for Competition trends).
- **Visualizations (Compressed-First Cards):** KPI summary (Nailed %, Attempts, Avg 1–5 Score), Daily Nailed % Progression Line Chart (with comparison overlay), per-apparatus hit-rate bars, skill consistency breakdown, and competition score trends.

---

## 4. Core Data Entities (UUIDs, `YYYY-MM-DD` Day Keys, ISO Timestamps)
Keep schemas CoP-ready and **atomic** (one record per logged attempt, auto-grouped in the UI) so future rules and official skill catalogs plug in cleanly without destructive migrations:

- **`GymnastProfile`:** `id`, `name`, `discipline (MAG|WAG)`, `category (SENIOR|JUNIOR)`, `language (en|it)`, `defaultNailedRule`.
- **`Settings`:** `theme ('classic')`, `colorMode ('system'|'light'|'dark')`, `weekStartsOnMonday`, `trainingDockButtons[]` (ordered array of visible dock items: event codes, `'DAILY_NOTE'`, optional `'CONDITIONING'`), `lastLogPreferences` (map of `apparatus -> { kind, targetId }`).
- **`Skill`:** `id`, `source (CUSTOM|COP_2025_2028)`, `discipline`, `apparatus`, `codeNumber?`, `elementGroup? (1..4)`, `nameEn`, `nameIt?`, `difficultyLetter? (A..J)`, `difficultyValue?`, `isDismount?`, `shorthandSvgPath (string | null)`, `customIconId?`, `tags[]`.
- **`LearningSkill`:** `id`, `skillId`, `status (WISHLIST|LEARNING|COMPETITION_READY|ARCHIVED)`, `environmentTags[]`, `notes`.
- **`Routine` (includes Saved Vaults for `VT`):** `id`, `name`, `discipline`, `category`, `apparatus`, `isVault (boolean)`, `manualDScore?`, `slots[]` (`slotId`, `skillId`, `order`, `autoConnectionBonus?`, `manualConnectionOverride?: { enabled, value }`), `notes`, `isArchived`.
- **`RoutineAttempt` (non-VT, atomic):** `id`, `date (YYYY-MM-DD)`, `loggedAt (ISO timestamp)`, `apparatus`, `routineId?`, `routineType? (FULL|HALF|LONG)`, `nailed (boolean)`, `landing? (STUCK|SMALL_STEP|BIG_STEP|BIG_ERROR|FALL)`, `execution? (1..5)`, `environmentTag?`, `notes?`.
- **`VaultAttempt` (VT, atomic):** `id`, `date (YYYY-MM-DD)`, `loggedAt (ISO timestamp)`, `vaultRoutineId?`, `vaultName?`, `dValue?`, `nailed (boolean)`, `landing?`, `execution? (1..5)`, `environmentTag?`, `notes?`.
- **`SkillAttempt` (atomic):** `id`, `date (YYYY-MM-DD)`, `loggedAt (ISO timestamp)`, `apparatus`, `skillId`, `nailed (boolean)`, `landing?`, `execution? (1..5)`, `environmentTag?`, `notes?`.
- **`ConditioningLog`:** `id`, `date (YYYY-MM-DD)`, `loggedAt (ISO timestamp)`, `mode (STRENGTH|ARTISTIC_CHOREO)`, `exerciseName`, `sets[]` (`reps?`, `holdSeconds?`, `weightKg?` where `+` added / `-` assisted, `restSeconds?`), `durationMinutes?`, `notes?`.
- **`TrainingDayMeta`:** `date (YYYY-MM-DD)`, `totalDurationMinutes?`, `apparatusDurationMinutes?`, `dayNotes?`.
- **`Competition`:** `id`, `name`, `date`, `location?`, `discipline`, `category`, `competitionContext (INDIVIDUAL|TEAM)`, `events[]` (`apparatus`, `eventContext? (INDIVIDUAL|TEAM)`, `dScore`, `eScore`, `neutralDeduction`, `finalScore`, `fallCount`, `placement?`, `routineMode [NONE|SAVED|MODIFIED|AD_HOC]`, `routineId?`, `skillOverrides[]`, `vaults?` [1 or 2 entries], `notes?`), `allAroundTotal`, `allAroundPlacement?`.
- **`WeeklyTarget`:** `id`, `enabled`, `scope (ALL_ROUTINES|APPARATUS_ROUTINE|SKILL|CONDITIONING)`, `apparatus?`, `skillId?`, `targetCount`, `routineTypes?`.

---

## 5. Localization & Architecture Readiness
- **Bilingual EN/IT:** Complete UI translations (`en.ts`, `it.ts`, Android `values-it/`) using official FIG/FGI terminology (*Nota D/E*, *Penalità Neutre*, *Abbuoni di Collegamento*, *Corpo Libero*, *Cavallo con Maniglie*, *Anelli*, *Volteggio*, *Parallele Pari/Asimmetriche*, *Sbarra*, *Trave*). Search matches both languages.
- **Plug-in Boundaries:** Keep `<ShorthandSymbol/>` (falling back to custom icon or EG + Letter badge) and a stubbed `src/engine/dscore/` interface in place so the official CoP catalog and rules engine can be added later without refactoring UI screens.

---

## 6. Deferred Features Roadmap (Save in `docs/roadmap.md` — Do Not Implement in v1)
Record all of the following in `docs/roadmap.md` and keep data models/architecture ready for them:
1. **Official FIG 2025–2028 CoP Skill Catalogs (MAG & WAG):** Import complete official skill lists (code number, Element Group, EN/IT names, difficulty letter/value) into `public/data/cop-mag-2025.json` and `public/data/cop-wag-2025.json` (plus `scripts/build-cop-catalog.mjs` for local ingestion). Strict no-fabrication rule: never guess or invent CoP skills or values.
2. **FIG 2025–2028 D-Score & Connection Value Rules Engine (`src/engine/dscore/`):** Unit-tested Senior & Junior rules calculator (counting element caps, repetition rules, EG I–IV & dismount credit rules, Junior modifications, auto-calculated + manually overridable CV, and structured breakdown/warnings).
3. **CoP Shorthand SVG Icons:** Official MAG (Italian FGI CoP appendix) and WAG shorthand SVGs mapped via `shorthandSvgPath` and rendered inside `<ShorthandSymbol/>`.
4. **Additional Themes:** Extra visual presets (Minimal, Material, Glass/Aurora) built on the existing semantic CSS token layer.
5. **Manual JSON Backup & Restore:** Full state export/import with schema validation and native Capacitor file share.
6. **Excel (`.xlsx`) Export:** Custom date-range multi-sheet workbook (`Summary`, `Training_Routines`, `Training_Vaults`, `Training_Skills`, `Conditioning`, `Competitions`) with localized headers and auto-fit columns.
7. **Android Home-Screen Widgets:** Native quick-view/quick-log widgets.
8. **Multi-Athlete / Coach Mode:** Multiple gymnast profiles and coach overview built atop the namespaced profile state.

---

## 7. Updated Phased v1 Build Plan
1. **Shell & Foundation:** Vite + React + TS + Tailwind, Classic Light/Dark CSS token system, 6-tab icon-only pill bar + `PageSwiper`, customizable per-event Training ActionDock, i18n (EN/IT), IndexedDB, and `docs/roadmap.md`.
2. **Custom Skills & Skills Tab:** Full-width short-name apparatus tiles, custom skill CRUD with predefined EG-inspired icons, learning status & environment tags, `<ShorthandSymbol/>` fallback badge, and clickable skill cards expanding inline to show chronological attempt history (`✓`/`✗` + timestamps).
3. **Routine Builder & Routines Tab (with Vaults):** Full-width apparatus-tile layout including a dedicated `VT` tile for saved Vaults, custom routine builder (ordering, manual D-Score / stubbed `dscore` interface), Duplicate/Archive/Delete, and per-routine/vault training attempt history.
4. **Training Diary & Speed-First Logging:** `TrainingView`, `DayNavigator`, `WeeklyTargetBanner`, full-width apparatus tiles (segmented `Routines | Skills` toggle, automatic per-item grouping across sets, direct inline `✓`/`✗` 1-tap logging buttons on logged rows, saved timestamps), Daily Notes field, and the memory-enabled rapid `✓`/`✗` logging modal with live sequence strip, set-level defaults, and per-attempt overrides (1–5 score, landing, environment, note).
5. **Conditioning Tab:** Dedicated Conditioning page with MAG Strength (multi-set rows + duplicate last set) and WAG Artistic/Choreography logging, plus optional Training dock shortcut.
6. **Competition Tracker:** Immediate multi-event Meet creation with `Team | Individual` toggle, inline routine/vault attachment, 1-/2-vault scoring, per-meet routine skill overrides, and universal edit/delete.
7. **Stats, PWA & Android Build Files:** `StatsView` charts/filters, PWA offline verification, smoke tests, and Capacitor/Android build config files ready for local APK compilation.