# Round 2 spec: CoP 2025–2028 integration & UI/UX parity

> **Scope:** detailed product and engineering specification for Round 2: integrating the official FIG 2025–2028 Code of Points (MAG & WAG) skill catalogs, the D-Score & Connection Value (CV) rules engine, Vault (`VT`) catalog selection, Competition live override recalculation, and Round 2 UI/UX fixes & Kakcal parity (Classic `light`/`lite-dark`/`dark` tokens, Settings layout, modal swipe-down + dock-suck exit, drag-and-drop reordering, 2s swipeable Undo toast, and persistent UI/Stats selections).
>
> **Read when:** implementing roadmap items 1–3, building `scripts/build-cop-catalog.mjs`, implementing `src/engine/dscore/`, or updating the Routine Builder, Skills picker, and Competition scorecard for CoP support.
>
> **Related:** [roadmap.md](roadmap.md), [data-model.md](data-model.md), [features.md](features.md), [architecture.md](architecture.md)

---

## 1. Design Decisions Summary

1. **Source of truth:** All CoP rules and element tables come strictly from `MAG_documentation/*.md` and `WAG_documentation/*.md` (zero fabrication). Shorthand SVGs (`MAG_shorthands/`, `WAG_shorthands/`) are deferred to a later pass (`shorthandSvgPath: null`, `<ShorthandSymbol/>` falls back to EG + difficulty badge).
2. **Read-only static catalog + active personal skills:** Official CoP catalogs live in static JSON (`public/data/cop-mag-2025.json`, `public/data/cop-wag-2025.json`). The **Skills tab** continues to display only the athlete's active/logged/bookmarked skills (`LearningSkill` + `CUSTOM` skills), while the **search-first picker** and an optional **CoP Browser** search across both personal skills and the full CoP catalog.
3. **Auto D-Score + Manual Override:** `src/engine/dscore/` calculates the FIG 2025–2028 D-Score from routine slots (both CoP skills and `CUSTOM` skills that have a `difficultyValue`), displays a structured breakdown + warnings, and preserves an explicit **Manual D-Score override** toggle for national/non-FIG competitions (e.g. FGI Silver/Gold).
4. **Explicit slot connection links:** `RoutineSlot` gains `connectedToNext?: boolean` (a link toggle between adjacent slots in the Routine Builder) so automatic Connection Value (CV) and Series Bonus (SB) fire only on explicitly linked elements, while `manualConnectionOverride` remains available.
5. **Senior & Junior support:** `calculateDScore` implements FIG 2025–2028 Senior rules as the baseline and applies official FIG 2025–2028 Junior modifications when `context.category === 'JUNIOR'`.
6. **Vault (`VT`) included:** Official Vaults from `mag-cop-vault.md` and `wag-cop-vault.md` are part of the CoP catalog and selectable via the search-first picker in Saved Vaults (`VT` on Routines tab) and Training.
7. **Competition live recalculation:** Selecting an existing routine auto-populates `dScore` from the engine; toggling per-meet `skillOverrides` (`CREDITED`, `NOT_RECOGNIZED`, `NOT_EXECUTED`, `DOWNGRADED`) dynamically recalculates `dScore`, while `dScore` remains directly editable for official judge scores.

---

## 2. CoP Skill Catalogs & Ingestion (`scripts/build-cop-catalog.mjs`)

### 2.1 Output files
* `public/data/cop-mag-2025.json`
* `public/data/cop-wag-2025.json`

### 2.2 Ingestion pipeline
`scripts/build-cop-catalog.mjs` parses the Markdown element tables in:
* **MAG:** `mag-cop-floor.md`, `mag-cop-pommel-horse.md`, `mag-cop-rings.md`, `mag-cop-vault.md`, `mag-cop-parallel-bars.md`, `mag-cop-horizontal-bar.md`
* **WAG:** `wag-cop-vault.md`, `wag-cop-uneven-bars.md`, `wag-cop-balance-beam.md`, `wag-cop-floor.md`

The script must be deterministic, validate every parsed row (unique `id`, valid `apparatus`, valid `difficultyLetter` / `difficultyValue`, non-empty `nameEn` and `nameIt`), and fail loudly on malformed rows instead of guessing values.

### 2.3 Catalog entry schema
Catalog entries map cleanly onto `Skill` (`src/types/index.ts`) with optional engine metadata needed for D-Score & CV rules:

```ts
export interface CopCatalogSkill {
  id: string; // e.g. "cop-mag-FX-I.3", "cop-wag-BB-5.401", "cop-mag-VT-3.01"
  source: 'COP_2025_2028';
  discipline: 'MAG' | 'WAG';
  apparatus: Apparatus; // 'FX' | 'PH' | 'SR' | 'VT' | 'PB' | 'HB' | 'UB' | 'BB'
  codeNumber: string; // e.g. "I.3", "5.401"
  elementGroup: 1 | 2 | 3 | 4 | 5 | 6; // MAG uses 1..4 (VT 1..5); WAG uses 1..6 depending on apparatus
  nameEn: string;
  nameIt: string;
  eponym?: string;
  difficultyLetter?: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J'; // omitted on VT
  difficultyValue: number; // 0.1..1.0 for non-VT; 1.60..6.00+ for VT
  isDismount: boolean;
  hasLanding: boolean; // locked to true for VT, FX acro, dismounts, etc.
  shorthandSvgPath: string | null; // null until shorthand mapping pass
  /** Engine classification metadata (derived from CoP table/group) */
  copMeta?: {
    category?: 'ACRO' | 'DANCE' | 'NON_ACRO' | 'STRENGTH' | 'SWING' | 'FLIGHT' | 'DISMOUNT';
    direction?: 'FWD' | 'BWD' | 'SIDE' | 'NONE';
    isFlight?: boolean;
    flightDirection?: 'HB_TO_LB' | 'LB_TO_HB' | 'SAME_BAR'; // WAG UB
    isSalto?: boolean;
    hasFullTwistOrMore?: boolean; // >= 360° LA twist
    isMultipleSalto?: boolean;
    isSplit180?: boolean; // WAG Dance CR1
    isTurn360?: boolean; // WAG BB CR2
    isGripOrCloseCircle360?: boolean; // WAG UB CR3
    isStrengthHold?: boolean; // MAG SR / PB 3-strength-element cap
    vaultGroup?: 1 | 2 | 3 | 4 | 5;
  };
}
```

### 2.4 Locking rules for CoP skills
When `skill.source === 'COP_2025_2028'`:
* `nameEn`, `nameIt`, `apparatus`, `codeNumber`, `elementGroup`, `difficultyLetter`, `difficultyValue`, `isDismount`, and `hasLanding` are **read-only** in the UI.
* The athlete can still attach personal `LearningSkill` status (`WISHLIST`, `LEARNING`, `COMPETITION_READY`, `ARCHIVED`), `environmentTags`, and `notes`.

---

## 3. Coexistence with Personal Skills & Search-First Picker

1. **Lazy catalog loading:** A lightweight loader (`src/data/copCatalog.ts`) fetches and caches `cop-mag-2025.json` or `cop-wag-2025.json` for the active `discipline` in memory (and caches via the Service Worker for offline use).
2. **Skills Tab (`SkillsView`) — Add to Working List:**
   * Continues to render only the athlete's personal working skills (all `CUSTOM` skills + any `COP_2025_2028` skills that have a `LearningSkill` record or logged attempts).
   * Tapping the `+` dock button on the Skills page **opens the search-first picker to add a skill to the athlete's working skills list** (`LearningSkill`), rather than opening a "Create New Skill" form directly.
   * Keep `+ Create "[query]"` only as a secondary fallback inside the picker for skills not in the CoP; also keep a compact **"Browse CoP"** button inside each expanded apparatus tile with a quick `+ Add to My Skills` action.
3. **Single-Name Custom Skill Creation (`SkillFormModal`):**
   * When creating or editing a `CUSTOM` skill, ask for a **single `name` field** only — remove the separate Italian name input (store in `nameEn` / unified display `name` without requiring `nameIt`).
4. **Search-First Picker & Smart Natural-Language Skill Search (`src/utils/search.ts`):**
   * **On focus (empty query):** Shows recent/personal skills first.
   * **While typing:** Searches both personal skills and the loaded CoP catalog simultaneously across `nameEn`, `nameIt`, `codeNumber`, and `eponym`.
   * **Natural-language & synonym matching:** Queries phrased informally (e.g. `"salto avanti con 1 avvitamento e mezzo"`, `"salto avanti 3/2"`, or `"uno e mezzo"`) must immediately rank the matching CoP entry at the top even when worded differently in the official table (e.g. `"Salto avanti raccolto con 1½ avvitamento"` or `"3/2 avvitamento"`):
     * **Stop-word stripping:** Ignore connectors/prepositions (`con`, `di`, `a`, `in`, `e`, `with`, `and`, `to`, `of`, etc.).
     * **Number, fraction, twist & degree canonicalization:** Map Italian/English number words (`uno`/`one` → `1`, `due`/`two` → `2`, `tre`/`three` → `3`, `mezzo`/`mezza`/`half` → `1/2`, `doppio`/`double` → `2`, `triplo`/`triple` → `3`) and normalize all twist/turn quantities to canonical equivalents:
       * `1/2` ↔ `½`, `0.5`, `mezzo`, `180`, `180°`
       * `3/2` ↔ `1½`, `1 1/2`, `1.5`, `1 e mezzo`, `uno e mezzo`, `1 e 1/2`, `1 avvitamento e mezzo`, `540`, `540°`
       * `2` ↔ `2/1`, `doppio`, `720`, `720°`
       * `5/2` ↔ `2½`, `2 1/2`, `2.5`, `2 e mezzo`, `due e mezzo`, `900`, `900°`
       * `avvitamento` / `avvitamenti` ↔ `twist` / `twists`
     * **Order-independent token & fuzzy matching:** Match all normalized query tokens across name/code/eponym regardless of word order or intervening posture words (`raccolto`, `carpiato`, `teso`, `tucked`, `piked`, `straight`), with typo tolerance and exact/prefix boosts.
   * **Difficulty-aware personalized ranking:** Rank matching results using the difficulty profile (`difficultyLetter` / `difficultyValue`) of the athlete's already-used skills (prioritizing same-apparatus / similar skills, falling back to overall profile):
     * Compute the athlete's typical difficulty band (e.g. median/modal `difficultyValue` or letter distribution across their `LearningSkill`s, routines, and logged attempts).
     * Apply a relevance boost inversely proportional to difficulty distance (`|candidate.difficultyValue - athleteTypicalDV|`) — for example, if the athlete has only used `A`-rated skills so far, other `A`-rated skills rank higher than `E`/`F` skills among text matches (while personal/already-logged skills still stay prioritized).
   * Selecting a CoP skill from the picker automatically creates/links its `LearningSkill` entry if not already in the athlete's list, without duplicating the catalog definition into IndexedDB `skills` unless needed as a lightweight reference.

---

## 4. Routine Slot Connections & UI (`RoutineBuilder`)

### 4.1 Data model additions (`src/types/index.ts`)
Add two optional fields to `RoutineSlot` and `Routine` (no destructive migration needed; `SCHEMA_VERSION` bump optional or backwards-compatible defaults):

```ts
// On RoutineSlot:
connectedToNext?: boolean; // true when slot[i] is directly connected to slot[i+1]

// On Routine:
useManualDScore?: boolean; // when true, effectiveDScore returns routine.manualDScore instead of calculated total
```

### 4.2 Routine Builder UX
* Between slot `i` and slot `i + 1` (for non-`VT` routines), render a compact **link toggle** (`connectedToNext`).
* When linked, display the auto-calculated `autoConnectionBonus` pill (e.g. `+0.10 CV` or `+0.20 CV`) next to the link, plus an optional tap-to-override popover (`manualConnectionOverride`).
* Display a **live D-Score Breakdown bar** at the top/bottom of the Routine Builder showing:
  * **DV** (counted elements, e.g. `8/8`)
  * **EG / CR** (e.g. `4/4 · 2.00` with check/missing indicators per requirement)
  * **CV / SB** (connection + series bonuses)
  * **Total D-Score** (or `Manual override: X.XX` badge when `useManualDScore` is enabled)
  * **Warnings** (e.g., missing dismount, >3 consecutive strength elements on `SR`, duplicate element code ignored, custom skill missing `difficultyValue`).

---

## 5. D-Score & Connection Value Rules Engine (`src/engine/dscore/`)

All functions in `src/engine/dscore/` remain **100% pure** (no React, no IndexedDB) and unit-tested with Vitest.

### 5.1 Core input/output contract
Extend `DScoreResult` (`src/engine/dscore/index.ts`) while keeping backwards compatibility:

```ts
export interface DScoreComponentSummary {
  difficultyValueTotal: number; // sum of top counted elements (DV)
  countedCount: number; // e.g. 8 (or fewer if routine is shorter)
  maxCounted: number; // 8 for non-VT, 1 for VT
  elementGroupTotal: number; // EG / CR total (max 2.00)
  elementGroups: Array<{
    group: number; // 1..4
    satisfied: boolean;
    awarded: number; // 0.00, 0.10, 0.30, or 0.50
    reason?: string;
  }>;
  connectionTotal: number; // auto CV + SB (respecting manualConnectionOverride)
  seriesBonusTotal: number; // WAG BB acrobatic series bonus
}

export interface DScoreResult {
  status: 'NOT_IMPLEMENTED' | 'OK';
  total: number | null;
  components?: DScoreComponentSummary;
  manualConnectionTotal: number;
  breakdown: DScoreBreakdownLine[];
  warnings: string[]; // i18n keys or structured warning codes
}
```

### 5.2 General non-VT counting rules (MAG & WAG)
1. **Deduplication:** Elements with the same `codeNumber` (for CoP skills) or same `skillId` (for custom skills) are counted **at most once** for DV and EG/CR. Duplicates emit a `DUPLICATE_ELEMENT` warning.
2. **Dismount selection:** Identify the dismount (last slot marked `isDismount`, or explicit dismount slot). In FIG rules, up to **7 apparatus elements + 1 dismount = 8 counting elements** are selected by highest `difficultyValue` (equal-DV ties on MAG break to the benefit of the gymnast). If no dismount is present on `BB` or only 1 acro line on WAG `FX`, at most **7 elements** count.
3. **Apparatus-specific counting constraints:**
   * **MAG `SR` (Still Rings):** Max **3 consecutive EG II/III strength/hold elements** (only a recognised `B+` non-kip EG I swing element resets the run; `NOT_RECOGNIZED` strength elements still count toward the run).
   * **MAG `PB` & `FX`:** Special repetition limits (`SPECIAL_REPETITION_CAP`: max 2 Giants/Felges/Front Uprises to handstand on `PB`; max 1 strength element and max 1 circle/flair/Russian on `FX`).
   * **MAG `HB`:** Max 4 elements per EG, extended to **5 EG II flights** when at least 2 EG II flights are connected.
   * **WAG `BB` & `FX`:** The 8 counting elements must include **at least 3 Dance** and **at least 3 Acro** elements (max 5 of one type).
4. **Letter values:** `A=0.10`, `B=0.20`, `C=0.30`, `D=0.40`, `E=0.50`, `F=0.60`, `G=0.70`, `H=0.80`, `I=0.90`, `J=1.00`. In **WAG Junior**, individual elements are capped at `E (0.50)`.

### 5.3 Element Group (EG) / Composition Requirements (CR)
Each apparatus evaluates its 4 requirements (`0.50` each, max `2.00`):

* **MAG (EG I–IV):**
  * `EG I–III`: `0.50` when satisfied by a counted element of that group (Senior: `FX` EG I any value, `FX` EG II–IV `>= D` = `0.50` / `A–C` = `0.30`; other apparatus `>= D` = `0.50` in Senior, `>= C` = `0.50` in Junior).
  * `EG IV` (Dismount, or single saltos with turns on `FX`):
    * Senior (PH/SR/PB/HB): full DV of the dismount (e.g. `G = 0.70`).
    * Junior: `A = 0.10`, `B = 0.30`, `C+ = 0.50`.
  * **Stick Bonus:** `+0.10` on `FX`, `SR`, `VT` (salto), `PB`, `HB` when `stuckLanding: true` (no fall) and dismount/last acro `>= C (0.30)`.
* **WAG (CR 1–4, evaluated over all eligible elements):**
  * **UB:** CR1 (Flight HB→LB), CR2 (Flight same bar), CR3 (Different grip, non-cast/MT/DMT), CR4 (Non-flight element with min 360° turn, non-MT). Senior DMT `>= D` = `+0.20`.
  * **BB:** CR1 (Dance connection of 2+ different dance elements incl. 180° split/straddle), CR2 (Turn Gr. 3 or allowed roll/flair), CR3 (Acro series of 2+ flight elements on beam incl. 1 salto), CR4 (On-beam acro in fwd/side + bwd directions). Senior DMT `>= D` = `+0.20`.
  * **FX:** CR1 (Dance passage of 2+ different leaps/hops incl. 180° split/straddle), CR2 (Salto with >= 360° LA twist), CR3 (Salto with double BA), CR4 (Saltos in fwd + bwd directions). Senior DMT `>= D` in last acro line when >2 acro lines = `+0.20`.

### 5.4 Connection Value (CV) & Series Bonus (SB)
Evaluated only across consecutive slots where `slot[i].connectedToNext === true` (and neither slot is excluded by `NOT_RECOGNIZED` / `NOT_EXECUTED` in Competition, honoring WAG 7.4.2 chronological repetition):
* **MAG `FX`:** Direct acro connections (`D+ + B/C = +0.10`, `D+ + D+ = +0.20`), excluding counter-saltos and two EG 4 single twisting saltos.
* **MAG `HB`:** Direct flight/in-bar connections (`C + D+` or `D + D` = `+0.10`, `D+ + E+` = `+0.20`; non-flight `D+` + flight `D/E+` = `+0.10/+0.20`).
* **WAG `UB`:** Direct connections (`D+ + D+` with flight/180° turn = `+0.10`, `D+ (same bar/LB→HB flight) + C+ (flight/180° turn)` = `+0.10`, `E+ + E+` (1 flight) or `F+ + D+` (both flight) = `+0.20`).
* **WAG `BB`:** Direct acro (`C+C`, `B+E`, `B→D` = `+0.10`; `C+D+`, `B+F+`, `B+D` both fwd = `+0.20`), Dance CV (`C+C`, `A+C` turns = `+0.10`; `D+D+` = `+0.20`), Mixed CV (`B+D+` = `+0.10`; `D+D+` = `+0.20`), plus **Series Bonus (`+0.10`)** for 3+ linked `B+B+C+` elements.
* **WAG `FX`:** Direct acro (`A+D`, `C+C` = `+0.10`; `B/C+D+`, `A+E+` = `+0.20`), Indirect acro (`B+D+` = `+0.10`; `C+D+` = `+0.20`; 3-salto `A+A+D`/`A+A+E` = `+0.10/+0.20`), Mixed (`D+ salto → B+ dance` or `E+ salto → A+ dance` = `+0.10`), Turns (`D+ + B+` = `+0.10`).
* **Manual override:** If `slot.manualConnectionOverride?.enabled` is true, its `value` replaces `autoConnectionBonus` for that link.

### 5.5 Vault (`VT`) rules
* A single `VT` routine/vault has `maxCounted = 1`; its D-Score is the vault's tabular `difficultyValue` (no 8-element cap, no EG/CR, no CV).
* In Competition **2-Vault Finals** (`vaults` has 2 entries), the engine validates that the two vaults belong to **different Vault Groups** (`vaultGroup` 1–5) for Senior (WAG Junior allows same group) and emits a `VT_SAME_GROUP_WARNING` if they match.

---

## 6. Competition Integration (`skillOverrides`)

When a `CompetitionEvent` attaches a saved routine (`routineMode: 'SAVED' | 'MODIFIED'`):
1. **Initial population:** `event.dScore` is automatically populated with `effectiveDScore(routine, skills, context)`.
2. **Override recalculation:**
   * `CREDITED`: counted normally.
   * `NOT_RECOGNIZED` / `NOT_EXECUTED`: excluded from DV, EG/CR, and breaks any `connectedToNext` CV chain touching that slot.
   * `DOWNGRADED`: reduces that slot's `difficultyValue` by `0.10` (or to an optional downgraded letter), re-evaluating EG/CR thresholds and CV eligibility.
   * Whenever `skillOverrides` change, `event.dScore` updates automatically unless the user has manually edited the `dScore` input (a small `Recalculate` button lets them re-sync at any time).

---

## 7. Verification Plan (v2)

1. **Unit tests (Vitest):** Add `vitest` and write comprehensive pure-function tests in `tests/dscore/` covering:
   * 8-element selection & duplicate suppression
   * MAG & WAG EG/CR satisfaction (Senior vs Junior)
   * Dismount credit & `SR`/`PB` 3-strength-element cap
   * `BB`/`FX` 3-Dance + 3-Acro balance
   * CV & Series Bonus on `connectedToNext` chains + `manualConnectionOverride`
   * `VT` single-vault D-Value & 2-vault same-group warning
   * Competition `skillOverrides` (`NOT_RECOGNIZED`, `NOT_EXECUTED`, `DOWNGRADED`)
2. **Catalog validation:** `scripts/build-cop-catalog.mjs --check` verifies all parsed rows from `MAG_documentation/` and `WAG_documentation/` have valid codes, values, and EN/IT names.
3. **Browser smoke test:** Extend `scripts/smoke.mjs` to test picking a CoP skill from the search-first picker, linking two slots in Routine Builder, verifying auto-D-Score in Competition, Classic `lite-dark` mode switching, Stats filter persistence across reload, and the 2s Undo toast.

---

## 8. Round 2 UI/UX Fixes & Kakcal Parity

### 8.1 Classic Theme & Mode Parity with Kakcal (`light`, `lite-dark`, `dark`)
* **Three Classic modes:** Support `light`, `lite-dark` (soft slate `#272A33` canvas / `#323642` surface), and `dark` (deep charcoal), plus `system`.
* **Token & visual alignment:** Align `src/styles/theme-tokens.css`, `cards.css`, `chrome.css`, and `motion.css` with Kakcal's Classic style: warm oat `#EFE9DD` canvas / `#FBF8F2` surface in Light, `24px` card radius, `16px` micro radius, `999px` pill/badge/bar radius, thick pastel borders in Light, and balanced dark/lite-dark contrast without `border-[var(--border)]` on Classic pastel cards.

### 8.2 Settings Appearance Parity with Kakcal
* Refactor `SettingsModal.tsx` to match Kakcal's `SettingsModal` + `SettingsParts` layout: clean grouped sections/cards, segmented `Light | Lite Dark | Dark | System` mode picker, consistent row density, and inline sub-panels.

### 8.3 Modal Swipe-Down & Bottom Dock Suck Animation
* Port Kakcal's `Modal.tsx` + `dialogExit.ts` + `ActionDock.tsx` exit/gesture pipeline:
  * **Swipe down to close:** Dragging down on a modal sheet smoothly tracks the pointer and dismisses when past the threshold.
  * **Dock-suck exit (`dockId`):** Modals opened from an `ActionDock` button pass `dockId` so closing (via swipe-down, backdrop tap, or `×`) animates ("sucks") the dialog back into that exact dock button.
  * **Tap rescue & reduced-motion support:** Include Kakcal's `armTapRescue`, `createDialogHost`, and `finishExitAnimations` optimizations so rapid taps during exit never freeze the UI.

### 8.4 Compact CoP Skill Row Layout
* Across the **Search-first picker**, **Routine Builder slots**, and **Skills tab**, render CoP skills in a clean single-row layout:
  * `[EG + Letter badge / ShorthandSymbol]` + **Active-language Name** + muted `Code · Eponym` subtext + **DV** pill on the right.

### 8.5 Pointer-Event Drag-and-Drop Reordering
* Add a dedicated grip handle (`⋮⋮`) using **Pointer Events** (touch-friendly in Android WebView, does not block vertical scroll) to reorder:
  1. Routine elements in `RoutineBuilderModal`
  2. Training ActionDock buttons in `SettingsModal`
* Keep existing `↑` / `↓` arrow buttons as accessible fallbacks.

### 8.6 Instant/Confirmed Delete with 2-Second Swipeable Undo Toast
* **Attempts & Conditioning logs:** Delete immediately on tap (skipping the blocking confirmation dialog) and show a **2-second swipeable Undo toast** at the bottom (`"Deleted · Undo"`). Swiping the toast away dismisses it immediately.
* **Major entities (Routines, Vaults, Skills, Meets):** Keep the existing confirmation dialog, and after confirming, also show the **2-second swipeable Undo toast** to restore the deleted entity if needed.

### 8.7 Full UI & Stats Selection Persistence Across Reloads
* Persist **every user UI selection** across both tab switches and full app reloads (via `localStorage` bootstrap cache / `Settings`):
  * Active top tab
  * Stats `timeframe`, `apparatus`, and combinable `filters` (with a quick `Reset filters` pill)
  * Expanded/collapsed state of apparatus tiles across tabs
  * Selected Training date (or clear "Today" default policy when desired) and last-used logging modal preferences.

### 8.8 Unified Routine / Vault Creation (`RoutinesView`)
* **Vault (`VT`) is a routine:** Do **not** render a second separate button to add a vault on the Routines page. Use a single unified add-routine action (with apparatus selector including `VT`).

### 8.9 Circular Icon-Only Dock Buttons on Routines & Skills (`ActionDock`)
* On the **Routines** and **Skills** tabs, render `ActionDock` buttons as **circular icon-only buttons (no text labels)**, matching the **Competition** tab's circular dock button style.
