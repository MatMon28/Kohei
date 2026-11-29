# Product & Engineering Spec: kohei (Consolidated v1 + Deferred Roadmap)

## 1. Overview, Delivery Scope & Tech Stack

**kohei** is an offline-first, zero-backend gymnastics training and competition diary for Men's (MAG) and Women's (WAG) Artistic Gymnastics plus Conditioning. Its v1 focus is **ultra-fast, low-friction logging** of routine, vault, and skill consistency ("nailed" rate) over time, custom skill/routine/vault management, conditioning tracking, daily wellness & duration logging, and competition logging with routine traceability—while keeping the data model and architecture ready for the full FIG 2025–2028 Code of Points (CoP) catalog and rules engine to be plugged in later.

* **Architecture Reference (`matmon28/kakcal`):** Replicate the modular folder structure, React + TypeScript + Vite + Tailwind CSS stack, `lucide-react` icons, lightweight responsive SVG charts, horizontal swipe navigation (`PageSwiper`), and EN/IT localization.
* **Documentation Folder (`docs/`):** Maintain a dedicated `docs/` directory structured like the one in `matmon28/kakcal` that serves as the single source of truth for the project—tracking all implemented features, the file/module inventory, architecture and data schemas, theme/localization conventions, build/Android workflows, and the deferred roadmap (`docs/roadmap.md`). Every feature addition or structural change must update the corresponding `docs/` files to keep documentation continuously in sync with the codebase.
* **WebView & Android Build Files:** Deliver a fully functional offline-first PWA / WebView app (`manifest.webmanifest`, `offline-worker.js`). Do not compile the APK automatically; generate and configure the Capacitor/Android scaffolding (`capacitor.config.json`, `scripts/prepare-android.mjs`, `android/` project config, and `android/BUILD_APK.md`) so the user can build the APK locally.
* **Storage:** 100% client-side IndexedDB (with a lightweight `localStorage` bootstrap cache for instant Light/Dark mode, dock preferences, and profile hydration) and versioned schema migrations (`schemaVersion`). Namespace all state under `profile` for future multi-athlete support.
* **First-Time Launch (Onboarding):** When opened with no saved profile data, display a clean **1-screen initial setup** asking for Language (`EN` / `IT`), Athlete Name, Discipline (`MAG` / `WAG`), and Category (`Senior` / `Junior`) before entering the Training tab.
* **Universal CRUD:** Every log and entity across all tabs (individual routine/vault/skill attempts, conditioning logs, daily logs, routines, saved vaults, skills, and competition meets/events) must always support editing and deletion.

---

## 2. Visual System, Full-Width Expandable Layout & Navigation

Inherit `kakcal`'s tactile design: warm cream canvas (`#f3efe4` in Light mode; balanced dark palette in Dark mode), crisp inner cards, thick colored-border pastel cards (20–24px radius, 2.5–3px borders), rounded typography (`Nunito` / `Plus Jakarta Sans`) with `tabular-nums`, and bold lowercase `kohei` wordmark.

* **Extensible Theme Architecture (Classic Only in v1):**
  * Implement only the `classic` theme in `light`, `dark`, and `system` modes (WCAG AA contrast).
  * Route all surfaces, borders, text, shadows, and apparatus colors through semantic CSS custom properties (`--bg-canvas`, `--bg-card`, `--text-primary`, `--apparatus-fx-bg`, `--apparatus-fx-border`, etc.) scoped by `data-theme="classic"` and `data-mode="light" | "dark"`. Never hardcode palette colors inside components.
  * Keep `theme: 'classic'` in settings and a central theme registry so future themes can be added without refactoring components.

* **Full-Width Expandable Tile System (App-Wide):**
  * Apparatus cards and log containers across Training, Routines, Skills, Conditioning, Competition, and Stats are **full-width horizontal rows** (100% of the viewport width), compressed by default and expanding inline on tap to reveal full details.
  * **No Progress Bars on Apparatus Tiles:** Keep compressed apparatus rows clean and minimal—no embedded progress bars.
  * **Localized Short Names Only:** Display only official short codes on apparatus tiles, localized to the active language:
    * **English (FIG):** MAG `FX`, `PH`, `SR`, `VT`, `PB`, `HB` · WAG `VT`, `UB`, `BB`, `FX` · Labels: `R` (Routine), `S` (Skill).
    * **Italian (FGI):** MAG `CL`, `CM`, `AN`, `VT`, `PP`, `SB` · WAG `VT`, `PA`, `TR`, `CL` · Labels: `Es` (Esercizio), `El` (Elemento).
  * **Inline Tile Controls:** Place the `+` quick-add button directly next to the expand/collapse icon (`▾`) on the right side of each compressed tile.

* **Apparatus Semantic Colors:**
  * **MAG:** `FX`/`CL` (Green), `PH`/`CM` (Rose/Crimson), `SR`/`AN` (Sky/Navy Blue), `VT` (Peach/Ochre), `PB`/`PP` (Warm Yellow/Gold), `HB`/`SB` (Lavender/Purple).
  * **WAG:** `VT` (Peach), `UB`/`PA` (Lavender), `BB`/`TR` (Rose), `FX`/`CL` (Green).

* **Top Shell & 6 Icon-Only Tabs (Synced with Horizontal Swipe `PageSwiper`):**
  * **Header:** Left circular Profile button (name, MAG/WAG, Junior/Senior, default nailed rule) | Center `kohei` wordmark | Right circular Settings button (language, Light/Dark/System mode, customizable Training ActionDock buttons, default whole-session & per-apparatus training durations, storage info/reset, plus placeholder hooks for deferred backup/export).
  * **6 Icon-Only Top Tabs (pill bar, swipeable left/right via `PageSwiper`):**
    1. **Training** (Daily Diary)
    2. **Routines** (Routines & Vaults)
    3. **Skills**
    4. **Conditioning** *(Dedicated Page)*
    5. **Competition**
    6. **Stats**

* **Context-Aware Floating Bottom ActionDock:**
  * **Training (Strict Maximum of 6 Buttons):**
    * **MAG Default:** 6 buttons—one for each apparatus (`FX`, `PH`, `SR`, `VT`, `PB`, `HB` / localized in IT).
    * **WAG Default:** 4 buttons—one for each apparatus (`VT`, `UB`, `BB`, `FX` / localized in IT).
    * **Customizable (Max 6):** In Settings, the user can choose which buttons to show and can replace event buttons with **Daily Log** and/or **Conditioning**, never exceeding **6 buttons** total.
  * **Competition:** A single **circular icon-only button** (`+` / trophy-add icon, no text label) to create a new meet.
  * **Routines / Skills / Conditioning / Stats:** Page-specific quick actions (`+ New Routine / Vault`, `+ New Skill`, `+ New Conditioning`, `Filter`).

* **Search-First Picker Pattern (App-Wide for Routines & Skills):**
  * Everywhere the user selects a skill or routine (Training modal, Routine Builder, Competition event attachment, etc.), present a **search bar** instead of dumping an unfiltered list.
  * **On Focus (Before Typing):** Suggest the **most recent skills/routines** added to a routine or added to the list.
  * **While Typing:** Display matching correlated items dynamically (matching both EN and IT names).
  * **Quick-Create Shortcut:** If the typed text does not match an existing item (or at the bottom of the dropdown), show a **`+ Create "[typed name]"`** action to create it inline.

---

## 3. Tab-by-Tab Functional Requirements (v1)

### A. Training Tab (Daily Diary)

* **Clean Top Entry:** `< Date >` switcher with calendar highlights, leading **straight into the full-width apparatus rows** (no Weekly Target / goal bar in v1).
* **Full-Width Apparatus Tiles (No Separate Hard Skills Section):**
  * Every skill lives directly inside its corresponding apparatus tile.
  * **Compressed State:** Full-width horizontal bar showing localized short apparatus code, icon, and compact `nailed / total` counts for both routines/vaults (`R` / `Es`) and skills (`S` / `El`) in a smaller font, plus inline `+` and expand (`▾`) icons. No execution scores or progress bars in the compressed view.
  * **Expanded State:** Displays a **segmented toggle** (`Routines | Skills`, or `Vaults | Skills` on `VT`).
    * **Automatic Grouping Rules:**
      * Attempts logged on the same day for the **exact same routine, vault, or skill** are automatically grouped into **one expandable row**—even if logged in separate sessions/sets.
      * **Routine Length Separation:** Routines with different lengths (`Full` vs. `Half` vs. `Long`) are **not** grouped together; each length forms its own group.
      * **Environment Grouping:** Attempts of the same skill or same routine+length performed in different environments (e.g., `Foam Pit` and `Soft Mat`) **are** grouped together, displaying each attempt's respective environment tag inside the expanded group.
    * **Direct 1-Tap Inline Logging (`✓` / `✗`):** Inside an expanded apparatus tile on the Training tab, every already-logged group row includes inline **`✓`** and **`✗`** buttons to log an attempt immediately. This saves the current timestamp and automatically inherits the **last-used environment tag** for that item (it does **not** inherit the 1–5 score or landing/fall).
    * **Timestamps & Individual Breakdown:** Timestamps are hidden on the collapsed grouped row. Tapping a grouped row expands it to show every individual attempt (`#1..#N`) with its `✓`/`✗` status, **saved timestamp (`HH:mm`)**, optional 1–5 score, landing, environment tag, note, and edit/delete controls.

* **Conditioning Tile:** Full-width compact expandable summary tile positioned below the apparatus list (in addition to the dedicated Conditioning tab) for quick daily visibility and logging.

* **Daily Log (Notes, Wellness & Training Duration):** Full-width compact expandable field positioned below Conditioning. **All fields are optional** so athletes can use the daily log however they prefer:
  * **Wellness Ratings (1–5 scale, all optional):**
    * **Energy before training** (`1–5`)
    * **Satisfaction for the training** (`1–5`)
    * **Soreness** (`1–5`) with optional **body-area selector** (e.g., Wrists, Shoulders, Elbows, Lower Back, Upper Back, Hips, Knees, Ankles).
  * **Training Duration (optional):**
    * Total session duration (defaults to the user's standard whole-session duration from Settings).
    * Ability to select which **events/apparatus** were trained and for how long (**30 min by default**, customizable per apparatus in Settings).
  * **Free-text Daily Notes** with full edit and delete support.

* **Speed-First Immediate-Save Logging Modal (Triggered from Dock Button or Tile `+`):**
  * **Remembers Last Used State:** Opens automatically on the **last-used mode (`Routine` vs. `Skill`) and last-used target** for that apparatus, and remembers the **last-used settings** (e.g., routine length, environment tag) whenever a routine or skill is selected.
  * **Step 1 — Target Selection:** Toggle between `Routine` (or `Vault` on `VT`) and `Skill`, and pick the target via the **search-first picker** (recent suggestions + live filter + `+ Create "[name]"`).
  * **Step 2 — Instant `✓` / `✗` Buttons & Live Strip (Immediate Save):**
    * Prominent **Success (`✓`)** and **Fail (`✗`)** buttons save each attempt **immediately** on tap (recording its exact timestamp and inheriting the item's last-used environment/routine length).
    * Directly below the buttons is a **horizontal row of `✓` and `✗` icons** in sequence.
    * Each newly tapped `✓`/`✗` is **automatically selected** in the strip (and the user can tap any icon in the strip to select a different attempt).
  * **Step 3 — Selected Attempt Extra Details (Below the Strip):**
    * Displays the editable extra fields for the currently selected attempt in the strip, with a **trash icon in the top-right corner** to delete that attempt.
    * **Conditional Score & Landing:** The **1–5 Execution Score** and **Landing** selector (`Stuck`, `Small step`, `Big step`, `Big error`, `Fall`) are **only shown if the target is a Routine/Vault or a Skill that requires a landing (`hasLanding === true`)**.
    * **Other Details:** Routine Length (`Full | Half | Long` for non-VT routines), Environment tag (`Comp Surface`, `Soft Mat`, `Foam Pit`, `Spotted`, `In Routine`), and individual Note. *(Note: `Team / Individual` does NOT exist in daily training logs.)*

### B. Routines Tab (Routines & Vaults)

* **Full-Width Apparatus-Tile Layout (Including `VT`):** Uses the same full-width compact expandable tiles as Training—**including a dedicated tile for Vault (`VT`)**.
* **Vault (`VT`) on Routines Page:** Even though Vault is not a multi-element routine, `VT` has a first-class tile on the Routines tab to create, edit, archive, and delete **saved Vaults** (name, **Vault Group**, manual D-Value, notes) and inspect chronological training history.
  * **Vault Group Display:** Displays the **group number only** (e.g., `I`, `II`, `III`, `IV`) in tight/compact spaces, and shows **both the group number and group name** (e.g., `II · Handspring`) whenever horizontal space permits.
* **Non-VT Apparatus Tiles:**
  * **Compressed View:** Active routine name and D-Score.
  * **Expanded View:** Ordered element list, manual D-Score / connection bonus notes, and chronological history of all past training attempts logged for that routine (no inline `✓`/`✗` quick-log buttons on this tab).
* **Routine Builder (v1):**
  * Build ordered routines per apparatus, reorder elements, enter manual D-Score + CV notes, and Save / Duplicate / Archive / Delete.
  * **Adding Skills:** Uses the **search-first picker** (recent suggestions on focus, live filter while typing, `+ Create "[name]"` shortcut).
  * **Inline New Skill Creation:** Creating a new skill from inside the Routine Builder opens an interface mirroring the Skills tab's New Skill form, with a **Back button** so the user can return to the Routine Builder if they change their mind.

### C. Skills Tab

* **Full-Width Apparatus-Tile Layout:** Mirrors Training and Routines with full-width compact expandable tiles per apparatus.
* **Compressed vs. Expanded:**
  * **Apparatus Compressed View:** Localized short code, icon, skill count, and overall hit-rate.
  * **Apparatus Expanded View:** Lists all skills for that apparatus with Element Group, difficulty letter/value, learning status (`Wishlist`, `Learning`, `Competition Ready`, `Archived`), and environment tags.
  * **Clickable Skill Field -> Logged History:** Tapping directly on any skill's field expands it inline to display all **logged training attempts** for that specific skill (grouped by day, expanding to individual attempts with `✓`/`✗`, timestamps, details, and edit/delete; no inline `✓`/`✗` quick-log buttons on this tab).
* **Custom Skills & Landing Flag (`hasLanding`):**
  * User-created skills include: name, apparatus, optional difficulty letter/value and element group, predefined Element Group SVG icon (`Salto`, `Twist`, `Strength/Hold`, `Swing`, `Circle/Flair`, `Flight/Release`, `Dance/Leap`, `Dismount`), and a **`Has Landing` toggle**.
  * **Standard CoP Skills Rule:** Once official CoP skills are imported, `hasLanding` is locked by the skill definition—users cannot mark a standard skill as having a landing if it does not actually have one.

### D. Conditioning Tab *(Dedicated Page)*

* **Chronological Workout List:** Dedicated top-level page displaying logged conditioning sessions in a **chronological list (most recent at top)**, with universal edit/delete.
* **MAG Strength Mode:** Exercise name, multi-set rows with reps or hold seconds, `+/- kg` weight (added/assisted), rest time, "duplicate last set", and notes.
* **WAG Artistic / Choreography Mode:** Activity/focus name, duration (minutes), and notes.
* **Dual Access:** Also accessible via the Conditioning summary tile in Training and optionally via the customizable Training ActionDock.

### E. Competition Tab

* **Floating ActionDock:** Clean single **circular icon-only `+ New Meet` button** (no text label).
* **Immediate Multi-Event Creation:** Select all competed events right away, set the **per-meet `Team | Individual` toggle**, attach an existing saved routine/vault (via the search-first picker) or create one inline, and enter all scores immediately.
* **Team / Individual Context:** Scoped **per Meet** (not per event, and not in daily training logs).
* **Compressed vs. Expanded:** Full-width meet cards and event rows are compressed by default (date, meet name, Team/Individual badge, All-Around total, placement, event final scores) and expand to reveal full scorecards and breakdowns.
* **Event Scoring & Routine Traceability:** Logs D-Score, E-Score, Neutral Deduction, Final Score, fall count, placement, and notes. Supports 1-vault (AA/Quals) or 2-vault (Vault Finals, auto-averaging) scoring on `VT`. Supports per-meet routine skill status overrides (`Credited`, `Not Recognized`, `Not Executed`, `Downgraded`) without altering the saved master routine, plus universal edit/delete.

### F. Stats Tab

* **Top Controls:** Right at the top of the Stats tab, provide selectors for **Timeframe (`Week` | `Month` | `Custom Range`)** and **Apparatus (`All` or specific event)**.
* **Combinable Filters:** Default nailed rule is no fall (`nailed === true`), with combinable filters (`Score >= 4`, `Stuck only`, `Full / Half / Long`, specific skills, `Team / Individual` for Competition).
* **Card Order & Visualizations (Compressed-First Cards):**
  1. **Per-Apparatus Routines %** *(Primary top section)* — hit-rate bars & KPI summary for routines/vaults per apparatus.
  2. **Skills %** *(Directly below Routines)* — per-apparatus and individual skill consistency breakdown.
  3. **Training Time per Event** — total & per-apparatus training duration breakdown sourced from Daily Logs.
  4. **Wellness Trends** — compact collapsible card showing **Energy before training**, **Satisfaction**, and **Soreness** (1–5 averages/trends + frequent soreness areas).
  5. **Additional Analytics** — Daily Nailed % Progression Line Chart (with comparison overlay) and Competition Score Trends.

---

## 4. Core Data Entities (UUIDs, `YYYY-MM-DD` Day Keys, ISO Timestamps)

Keep schemas CoP-ready and **atomic** (one record per logged attempt, auto-grouped in the UI) so future rules and official skill catalogs plug in cleanly without destructive migrations:

* **`GymnastProfile`:** `id`, `name`, `discipline (MAG|WAG)`, `category (SENIOR|JUNIOR)`, `language (en|it)`, `defaultNailedRule`, `onboardingCompleted (boolean)`.
* **`Settings`:**
  * `theme ('classic')`, `colorMode ('system'|'light'|'dark')`, `weekStartsOnMonday`
  * `trainingDockButtons[]` (ordered array, **max length 6**; MAG default: 6 events, WAG default: 4 events; optional `'DAILY_LOG'`, `'CONDITIONING'`)
  * `defaultSessionDurationMinutes` (number, e.g. `120`)
  * `defaultApparatusDurationMinutes` (map `apparatus -> number`, default `30` min each)
  * `lastLogPreferences` (map `apparatus -> { kind, targetId }` and `targetId -> { routineType?, environmentTag? }`)
* **`Skill`:** `id`, `source (CUSTOM|COP_2025_2028)`, `discipline`, `apparatus`, `codeNumber?`, `elementGroup? (1..4)`, `nameEn`, `nameIt?`, `difficultyLetter? (A..J)`, `difficultyValue?`, `isDismount?`, `hasLanding (boolean)` *(user-editable only when `source === 'CUSTOM'`)`, `shorthandSvgPath (string | null)`, `customIconId?`, `tags[]`, `createdAt`.
* **`LearningSkill`:** `id`, `skillId`, `status (WISHLIST|LEARNING|COMPETITION_READY|ARCHIVED)`, `environmentTags[]`, `notes`.
* **`Routine` (includes Saved Vaults for `VT`):** `id`, `name`, `discipline`, `category`, `apparatus`, `isVault (boolean)`, `vaultGroup? (1..5)`, `vaultGroupName?`, `manualDScore?`, `slots[]` (`slotId`, `skillId`, `order`, `autoConnectionBonus?`, `manualConnectionOverride?: { enabled, value }`), `notes`, `isArchived`, `updatedAt`.
* **`RoutineAttempt` (non-VT, atomic):** `id`, `date (YYYY-MM-DD)`, `loggedAt (ISO timestamp)`, `apparatus`, `routineId?`, `routineType (FULL|HALF|LONG)`, `nailed (boolean)`, `landing? (STUCK|SMALL_STEP|BIG_STEP|BIG_ERROR|FALL)`, `execution? (1..5)`, `environmentTag?`, `notes?`.
* **`VaultAttempt` (VT, atomic):** `id`, `date (YYYY-MM-DD)`, `loggedAt (ISO timestamp)`, `vaultRoutineId?`, `vaultName?`, `vaultGroup?`, `dValue?`, `nailed (boolean)`, `landing?`, `execution? (1..5)`, `environmentTag?`, `notes?`.
* **`SkillAttempt` (atomic):** `id`, `date (YYYY-MM-DD)`, `loggedAt (ISO timestamp)`, `apparatus`, `skillId`, `nailed (boolean)`, `landing?` *(only if `skill.hasLanding`)*, `execution? (1..5)` *(only if `skill.hasLanding`)*, `environmentTag?`, `notes?`.
* **`ConditioningLog`:** `id`, `date (YYYY-MM-DD)`, `loggedAt (ISO timestamp)`, `mode (STRENGTH|ARTISTIC_CHOREO)`, `exerciseName`, `sets[]` (`reps?`, `holdSeconds?`, `weightKg?` where `+` added / `-` assisted, `restSeconds?`), `durationMinutes?`, `notes?`.
* **`TrainingDayMeta` (Daily Log — all fields optional):** `date (YYYY-MM-DD)`, `totalDurationMinutes?`, `apparatusDurations?` (map `apparatus -> minutes`), `energyBefore? (1..5)`, `satisfaction? (1..5)`, `soreness? (1..5)`, `sorenessAreas?[]`, `dayNotes?`.
* **`Competition`:** `id`, `name`, `date`, `location?`, `discipline`, `category`, `competitionContext (INDIVIDUAL|TEAM)` *(per meet)*, `events[]` (`apparatus`, `dScore`, `eScore`, `neutralDeduction`, `finalScore`, `fallCount`, `placement?`, `routineMode [NONE|SAVED|MODIFIED|AD_HOC]`, `routineId?`, `skillOverrides[]`, `vaults?` \[1 or 2 entries\], `notes?`), `allAroundTotal`, `allAroundPlacement?`.

---

## 5. Localization & Architecture Readiness

* **Bilingual EN/IT:** Complete UI translations (`en.ts`, `it.ts`, Android `values-it/`) using official FIG/FGI terminology (*Nota D/E*, *Penalità Neutre*, *Abbuoni di Collegamento*, *Corpo Libero*, *Cavallo con Maniglie*, *Anelli*, *Volteggio*, *Parallele Pari/Asimmetriche*, *Sbarra*, *Trave*).
* **Localized Abbreviations:**
  * **EN:** MAG `FX`, `PH`, `SR`, `VT`, `PB`, `HB` · WAG `VT`, `UB`, `BB`, `FX` · `R` / `S`.
  * **IT:** MAG `CL`, `CM`, `AN`, `VT`, `PP`, `SB` · WAG `VT`, `PA`, `TR`, `CL` · `Es` / `El`.
* **Bilingual Search:** Search bars match both English and Italian skill/routine names seamlessly.
* **Plug-in Boundaries:** Keep `<ShorthandSymbol/>` (falling back to custom icon or EG + Letter badge) and a stubbed `src/engine/dscore/` interface in place so the official CoP catalog and rules engine can be added later without refactoring UI screens.

---

## 6. Deferred Features Roadmap (Save in `docs/roadmap.md` — Do Not Implement in v1)

Record all of the following in `docs/roadmap.md` and keep data models/architecture ready for them:

1. **Official FIG 2025–2028 CoP Skill Catalogs (MAG & WAG):** Import complete official skill lists (code number, Element Group, EN/IT names, difficulty letter/value, locked `hasLanding` flag) into `public/data/cop-mag-2025.json` and `public/data/cop-wag-2025.json` (plus `scripts/build-cop-catalog.mjs` for local ingestion). Strict no-fabrication rule: never guess or invent CoP skills or values.
2. **FIG 2025–2028 D-Score & Connection Value Rules Engine (`src/engine/dscore/`):** Unit-tested Senior & Junior rules calculator (counting element caps, repetition rules, EG I–IV & dismount credit rules, Junior modifications, auto-calculated + manually overridable CV, and structured breakdown/warnings).
3. **CoP Shorthand SVG Icons:** Official MAG (Italian FGI CoP appendix) and WAG shorthand SVGs mapped via `shorthandSvgPath` and rendered inside `<ShorthandSymbol/>`.
4. **Weekly Targets & Goal Bars:** Optional weekly routine/skill/conditioning targets and progress banner in Training.
5. **Additional Themes:** Extra visual presets (Minimal, Material, Glass/Aurora) built on the existing semantic CSS token layer.
6. **Manual JSON Backup & Restore:** Full state export/import with schema validation and native Capacitor file share.
7. **Excel (`.xlsx`) Export:** Custom date-range multi-sheet workbook (`Summary`, `Training_Routines`, `Training_Vaults`, `Training_Skills`, `Conditioning`, `Competitions`) with localized headers and auto-fit columns.
8. **Android Home-Screen Widgets:** Native quick-view/quick-log widgets.
9. **Multi-Athlete / Coach Mode:** Multiple gymnast profiles and coach overview built atop the namespaced profile state.

---

## 7. Updated Phased v1 Build Plan

*(Across all phases below, keep the `docs/` folder continuously updated to document every new feature, component, data model change, and file added to the repository.)*

1. **Shell, Onboarding, Docs & Foundation:** Vite + React + TS + Tailwind, Classic Light/Dark CSS token system, 1-screen first-launch setup, 6-tab icon-only pill bar + horizontal swipe (`PageSwiper`), max-6 customizable Training ActionDock (6 MAG / 4 WAG defaults), EN/IT i18n with localized short codes (`CL/CM/AN/VT/PP/SB`, `Es/El`), IndexedDB, and the `docs/` documentation folder (structured like `matmon28/kakcal`, tracking features, files, architecture, and `docs/roadmap.md`).
2. **Custom Skills & Skills Tab:** Full-width short-name apparatus tiles (no progress bars), custom skill CRUD with `hasLanding` toggle (locked for future standard CoP skills) and EG-inspired icons, learning status & environment tags, `<ShorthandSymbol/>` fallback badge, and clickable skill fields expanding inline to show logged attempts (`✓`/`✗` + timestamps on expand).
3. **Routine Builder, Vaults & Routines Tab:** Full-width apparatus-tile layout including `VT` (saved Vaults with responsive Group number / Group name display), search-first skill picker (recent suggestions + live filter + `+ Create "[name]"`), inline skill creation with Back button, manual D-Score / stubbed `dscore` interface, Duplicate/Archive/Delete, and per-routine/vault training history.
4. **Training Diary, Immediate-Save Logging & Daily Log:** `TrainingView`, `DayNavigator` straight into full-width apparatus rows (no goal bar), segmented `Routines | Skills` toggle, auto-grouping (split by routine length, merged across environments with tags), direct inline `✓`/`✗` buttons inheriting last-used environment only, timestamps visible on expand, immediate-save `✓`/`✗` logging modal with auto-selected live strip + top-right delete + conditional 1–5 score/landing + memory of last-used values, Conditioning summary tile, and optional Daily Log (1–5 Energy/Satisfaction/Soreness + body areas, whole & per-apparatus duration with Settings defaults).
5. **Conditioning Tab:** Dedicated Conditioning page with a chronological workout list (most recent at top) supporting MAG Strength (multi-set + duplicate last set) and WAG Artistic/Choreography.
6. **Competition Tracker:** Circular icon-only `+ New Meet` dock button, immediate multi-event creation with per-meet `Team | Individual` toggle, search-first routine/vault attachment, 1-/2-vault scoring, per-meet routine overrides, and universal edit/delete.
7. **Stats, PWA & Android Build Files:** `StatsView` with top Timeframe + Apparatus selectors, ordered cards (Per-Apparatus Routines % → Skills % → Training Time per Event → Wellness Trends → Progression & Competition Trends), PWA offline verification, smoke tests, Capacitor/Android build config files ready for local APK compilation, and final `docs/` synchronization.