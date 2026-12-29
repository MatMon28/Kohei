# Skill Redesign v3 — Reference-First, Multi-Agent & Tiered-Model Pipeline Plan (Approved)

**Status:** Approved by user on 2026-12-29 — ready for implementation in next chat.  
**Scope:** Strictly confined to `skill-redesign/` and `.agents/skills/kohei-skill-redesign/` (zero edits to `src/`, `public/`, `docs/`, `android/`, `package.json`, or `scripts/` until Phase 3 sign-off).

---

## 1. Locked User Decisions

1. **First Implementation Milestone (1A — Proof-Before-Scaling):** Build the full v3 pipeline (crisp reference preprocessor + missing non-VT/FX kinematic primitives + semantic validator + `run_workflow` parallel tiered-model script), then immediately **re-run and benchmark it on the broken skills in our existing 25-skill showcase (`pilot/` + `hard15/`)** — verifying real wall-clock duration, exact `tokens_used()` breakdown, and visual accuracy across all 8 apparatuses before touching the remaining ~1,240+ illustrated CoP skills.
2. **Single-Bar High Bar / Uneven Bars Release Convention (2A — CoP-Faithful Sequence):** Keep left-to-right chronophotography so 7–8 release frames stay legible without piling into an unreadable blob, **but** stop drawing two giant separate bars: render subtle **bar-pivot dots** at intermediate over-bar flight stations along one faint horizontal bar-height line, with thin reference uprights only on entry/exit stations (and on **UB**, render a subtle Low Bar context silhouette beside the High Bar so UB releases never disguise themselves as MAG HB).
3. **Missing-Image (37) & Shorthand-Only (~22) CoP Entries (3 — Preserve Existing App Behavior):** Automatically detect and **skip** skills with missing `skillImagePath` or shorthand-only SVGs (no figure drawing, e.g. `HB-II.96`, `PH-II.91..93`) during batch authoring. In Kohei, `SkillIllustration.tsx` and `ImageLightbox.tsx` already fall back cleanly to `ShorthandSymbol` (`shorthandSvgPath` → custom icon → `EG + letter` badge), so leaving these entries untouched preserves exact app behavior without wasting tokens or hallucinating non-existent CoP diagrams.

---

## 2. Empirical Root-Cause Diagnosis (v2.2 Visual Audit of 25 Skills)

Auditing all 6 v2.2 diff sheets (`v2.2-top3-diff.png`, `v2.2-upgraded7-diff.png`, `hard15-diff-1..3.png`, `hard15-qa-round2.png`), `hard15-originals.png`, and vector-scaled crops of the raw CoP originals identified **three interlocking root causes**:

### A. Reference Images Were Literally Unreadable During Authoring & QA
- **MAG `.svg` files (733 files)** are crisp vector drawings, but carry tiny intrinsic dimensions (`88×54` to `121×58` pt). Because `capture-diff.mjs` and `hard15-originals.png` used `<img style="max-width:100%; max-height:100%">` without scaling up (and packed 15 skills per sheet), Chromium rasterized infinite-resolution vectors as **~90×55px unreadable smudges**.
- **WAG `.webp` files (536 files)** frequently contain **1px full-height PDF table borders** (e.g. `UB_3.504_E.webp` is `643×2349` with a thin border line on the left) and wide vertical gaps between stacked variation rows (`UB_5.610_F.webp`), shrinking the actual gymnast down to ~35–40px tall.
- **No structured Reference Extraction step & no independent Critic:** The same agent guessed specs from `nameEn` and graded its own output against tiny blurry originals.

### B. Engine Primitives Were Mature for VT/FX, Thin for HB/UB/PB/PH/SR/BB
VT and FX looked acceptable because they live in a 2D sagittal plane with dedicated `VaultEntrySegment` and `ParabolicFlightSegment` builders. Non-VT/FX skills fell back to hand-typing **140–295 lines of raw `StaticPhaseSegment` Euler angles** (`PH-II.51`: 295 lines, `PB-II.28`: 170 lines, `SR-II.120`: 139 lines, `BB-2.505`: 148 lines):

| Apparatus | Observed Mistakes in v2.2 Showcase | Root Cause(s) | Exact v3 Fix |
| --- | --- | --- | --- |
| **VT** | `VT-4.62` initially clipped feet below floor; `VT-109` solid | Good sagittal segments; minor anchor/landing check | Add `entryStyle: "tsukahara"` to `VaultEntrySegment`; keep as Tier A fast-track (`flash_lite`/`flash`) |
| **FX** | `FX-4.605` (Arabian double pike) had awkward ½-turn split-jump & apex pitch | Missing ½-turn-to-front-salto helper | Add Arabian ½-turn entry support in `fx_double_back_v2` + verified dance/static poses |
| **HB** | `HB-II.78` (Gaylord) & `HB-II.89` (Kolman) rendered **2 separate bars 4.2m apart** with wrong swing/flight; `HB-II.16` Row 2 missed "back uprise to handstand" | 88×54px SVG smudge + copied Tkatchev 2-bar layout | 900px vector SVG ref + `buildHB` `layout: "single-bar-sequence"` (bar-pivot dots + faint guide + entry/exit uprights) + over-bar release & back-uprise helpers |
| **UB** | `UB-5.610` (Nabieva/Derwael) used `type: "HB"` (no LB!) and had **no feet on bar** for pike sole circle; `UB-3.504` (Pak 1/1) barely showed HB→LB height drop | WAG WebP stray PDF borders shrunk ref to 40px + `BarSwingSegment` only pins hands | Border-stripping + row-splitting WebP cropper + `BarSwingSegment` `contact: "sole-circle" | "stalder"` (pins feet AND hands to bar) + `buildUB` `showLowBarContext: true` |
| **PB** | `PB-II.28` (Diamidov) missed 2nd row (`1/4` vs `1/2`) & drew 3 cloned handstands; `PB-II.48` (Belle) ended in upright hand support instead of **upper arm hang**; `PB-III.4` (Moy) awkward transition | 105×79px SVG smudge + no upper-arm hang pin in `skeleton.mjs` + no 1-arm pirouette / PB swing segment | 900px vector SVG ref + `pins.lUpperArm`/`rUpperArm` in `skeleton.mjs` + `PbSwingSegment` + `PirouetteSegment` + validator check for `"upper arm hang"` |
| **PH** | `PH-II.51` (circle/flair to HS) drew disconnected floating statues; `PH-II.35` & `PH-II.26` spindles looked almost identical to `PH-II.1`; flair poses looked flat/front-facing | 121×58px SVG smudge + 295 lines of manual `StaticPhaseSegment` + missing spindle 180° back-facing hand-hop | 900px vector SVG ref + `PhHandstandSegment` (sideways rise → HS → lower) + upgraded `PhOrbitSegment` (180° back-facing spindle hand-hop + 3/4 flair torso twist) |
| **SR** | `SR-II.120` (Azarian to inverted swallow) ended **PRONE (face-down)** instead of **SUPINE (chest-up Victorian)**, with straps intersecting body; `SR-II.4` straps converged too steeply | 104×50px SVG smudge + manual `pitch: -270, twist: 180` sign bug + no supine/prone helper or ring-roll segment | 900px vector SVG ref + semantic `facing: "supine" | "prone"` solver & validator check + `RingTransitionSegment` + realistic strap convergence cap + locked SR hold poses |
| **BB** | `BB-2.505` (Switch leap to ring) folded like an origami V-chair; `BB-1.414` mixed vertical end-on post with floating mini-beam | Hand-guessed `arch: 54` + `lHip: 100, rHip: -82` without verified dance preset + inconsistent BB view | Verified dance/leap poses (`ring_leap`, `switch_leap`, `sheep_jump`, etc.) + strict end-on vs side-on view matching from `ReferenceFactSheet` |

### C. Monolithic Heavy-Model Loop Was Slow & Token-Heavy
One Frontier XHigh conversation carried 4,000+ lines of engine source and multiple screenshots across 30–50 sequential turns (**~5M–10M tokens**, **30–60 min** for ~20 skills).

---

## 3. Target v3 Architecture (4-Stage Clean-Room Factory)

```mermaid
flowchart LR
    S0["Stage 0: Deterministic Prep (0 tokens)<br/>prep-references.mjs (900px SVG + border-strip WebP)<br/>cluster-catalog.mjs (Tier A extends / Tier B / Skip)"]
    S1["Stage 1: Reference Analyst (Parallel flash, read-only)<br/>2-4 crisp cropped refs -> JSON ReferenceFactSheet<br/>(rows, apparatus view, sequence, facing, contacts, family)"]
    S2["Stage 2: Spec Author (Parallel flash_lite / flash, 1-turn)<br/>FactSheet + 90-line DSL_CHEATSHEET + family JSON<br/>-> returns JSON via finish (0 file reads; Python writes)"]
    S3["Stage 3: Deterministic Render + Semantic Validator (0 tokens)<br/>preflight.mjs (IK, bones, facing polarity, row parity,<br/>apparatus parity, upper-arm/sole-circle checks, masks)"]
    S4["Stage 4: Independent Vision Critic (Parallel flash)<br/>4-skill crisp diff sheet -> PASS / FIX_SPEC / ESCALATE_ENGINE"]
    FIX["Selective Fix Loop<br/>Retry ONLY failed skills (flash -> pro/inherit max 1 escalation)<br/>Circuit-break on ESCALATE_ENGINE"]
    UI["Stage 5: Review Widget (0 tokens)<br/>Upgraded build-review-widget.mjs (crisp vector refs)"]

    S0 --> S1 --> S2 --> S3
    S3 -- "CLI errors" --> FIX
    S3 -- "0 errors" --> S4
    S4 -- "FIX_SPEC" --> FIX --> S3
    S4 -- "PASS" --> UI
    S4 -- "ESCALATE_ENGINE" --> HALT["Report exact missing engine primitive"]
```

### Target Cost & Speed Budget per 20-Skill Batch

| Metric | Old v2.2 (Single Heavy Agent) | Target v3 (`run_workflow` Tiered Pipeline) |
| --- | --- | --- |
| **Reference Quality** | 90×55px SVG blur / uncropped WebP borders | 900px vector-crisp SVGs + border-stripped row-split WebPs |
| **Reference Analysis** | Informal, mixed into authoring | Dedicated parallel `flash` Analyst → cached `ReferenceFactSheet` |
| **Spec Authoring** | Sequential XHigh reading 4k lines of engine code | Parallel **1-turn** `flash_lite` (Tier A) / `flash` (Tier B), ~5k context |
| **Visual QA** | Same agent grades own 5-skill sheet with tiny refs | Independent parallel `flash` Critic on 4-skill crisp diff sheets |
| **Target Tokens / 20 Skills** | ~5M–10M tokens (100% Frontier XHigh) | **~450k–650k tokens (~90% Flash / Flash-Lite)** |
| **Target Wall-Clock / 20 Skills** | ~30–60 minutes | **~1.5–3 minutes** |

---

## 4. Component-by-Component Implementation Spec

### Component 1 — Crisp Reference Preprocessor & Visual QA Upgrade
1. **[NEW] `.agents/skills/kohei-skill-redesign/scripts/prep-references.mjs`**
   - CLI: `--skill <id1,id2>`, `--dir <pilot,hard15>`, `--apparatus <HB,PB,...>`, `--sheets` (optional 2×2 max = 4 skills/sheet).
   - Writes crisp cropped PNGs to `skill-redesign/cache/refs/<id>.png` and metadata to `skill-redesign/cache/refs/manifest.json`.
   - **MAG `.svg` vector zoom:** Parses SVG `viewBox`, rewrites intrinsic `width`/`height` to `900px` wide (preserving aspect ratio) before Playwright rasterization, then tight-crops non-white ink with 12px padding.
   - **WAG `.webp` border-stripping & row-compacting:** Strips stray 1–3px PDF table borders spanning `> 70%` of canvas height/width (fixing `UB_3.504_E.webp`), detects horizontal blank gaps (`> 12%` height) between stacked variation rows (`UB_5.610_F.webp`), and compacts dead whitespace while preserving row separation.
   - **Auto-skip classification (`refStatus`):** Tags each skill as `"ok"`, `"missing"` (37 entries with no `skillImagePath`), or `"shorthand-only"` (tiny SVG `< 1.8 KB` or single-glyph shorthand without gymnast figures, e.g. `HB-II.96`, `PH-II.91..93`) plus `detectedRowCount`.
2. **[MODIFY] `.agents/skills/kohei-skill-redesign/scripts/capture-diff.mjs`**
   - Load crisp prepped references from `skill-redesign/cache/refs/<id>.png` (auto-running `prep-references` helper on-demand if missing) in the **Original CoP** column.
   - Default `--per-page` to `4` with `185px` stage height so Vision Critics can see every limb, grip, and variation row clearly.
3. **[MODIFY] `.agents/skills/kohei-skill-redesign/scripts/build-review-widget.mjs`**
   - Embed crisp vector-scaled / border-stripped originals for `origUri` so human review is equally sharp.
4. **[NEW] `skill-redesign/.gitignore`**
   - Ignore `cache/` so cached reference PNGs, fact sheets, and cluster JSONs stay out of `git status` and isolation checks.

### Component 2 — Non-VT/FX Kinematic Primitives, Semantic Facing & Extended Validator
1. **[MODIFY] `skill-redesign/engine/skeleton.mjs`**
   - Add **upper-arm / elbow rail contact pins** (`pins.lUpperArm`, `pins.rUpperArm` or `gripMode: "upper-arm"`): anchor upper-arm midpoint / elbow onto `pbRailL`/`pbRailR` with forearm flexed forward along the rail for authentic PB upper-arm hang.
   - Export **`getBodyFacing(skel)`**: returns normalized world chest normal (`thoraxBasis.x`) and spine-up (`pelvisBasis.y`) plus semantic flags (`supine`, `prone`, `inverted`, `facingRight`, `facingLeft`, `frontToViewer`, `backToViewer`).
2. **[MODIFY] `skill-redesign/engine/kinematics.mjs`**
   - **`BarSwingSegment` `contact` modes (`"hands" | "sole-circle" | "stalder"`):** When `"sole-circle"`, pins **both hands AND both feet** (`lFoot`/`rFoot`) onto the bar pivot with authentic piked toe-on geometry.
   - **`PbSwingSegment` (NEW):** Support swing, under-rail swing, swing-to-handstand, and cast-to-upper-arm with automatic `pbRailL`/`pbRailR` pinning and near-rail 3D occlusion.
   - **`PirouetteSegment` (NEW):** 1-arm handstand pirouette around one supporting rail (`Diamidov`, `Healy`, `Stutz`; `1/4`, `1/2`, `1/1`, `3/2` turns) with progressive rotation frames and natural free-arm lift/re-grasp.
   - **`PhHandstandSegment` (NEW):** Circle or flair sideways rise through handstand (optional `1/2` turn) and lower back to circle/flair (replaces 295-line manual `PH-II.51`).
   - **`PhOrbitSegment` upgrade:** True 3D spindle rotation with explicit **180° back-facing (`twist ≈ 270°`) mid-spindle cross-pommel hand shift**, plus improved 3/4 flair torso counter-rotation.
   - **`RingTransitionSegment` (NEW):** Still Rings hang → back/front roll (`Azarian`, `Honma`, `felge`, `uprise`) → target hold with constant `ringY`, verified supine/prone chest normal, and clean strap geometry.
   - **`VaultEntrySegment` upgrade:** Add `entryStyle: "tsukahara"` alongside `"yurchenko"` and `"handspring"`.
3. **[MODIFY] `skill-redesign/library/apparatus.mjs`**
   - **`buildHB` `layout: "single-bar-sequence"`:** Thin entry & exit reference uprights + subtle **bar-pivot dots** at intermediate over-bar stations along a faint horizontal bar-height guide (Decision 2A).
   - **`buildUB` `showLowBarContext: true`:** Optional subtle Low Bar silhouette alongside High Bar release sequences so UB skills always read as Uneven Bars (Decision 2A).
   - **`buildSR` strap realism:** Cap overhead strap convergence to authentic ~50cm ring-cable spacing.
4. **[MODIFY] `skill-redesign/library/poses.json`**
   - Add verified base poses:
     - **SR:** `inverted_cross`, `inverted_swallow` (verified supine `chest.y > +0.85`), `planche`, `front_lever`, `back_lever`, `manna`.
     - **PB:** `upper_arm_hang`, `upper_arm_swing_fwd`, `upper_arm_swing_back`, `pb_support_hs`.
     - **BB / FX:** `switch_leap`, `ring_leap` (verified deep thoracic arch, head back, straight front leg, bent back shin toward crown), `stag_ring`, `sheep_jump`, `wolf_jump`, `arabesque_scale`, `turn_passe`.
     - **HB / UB:** `sole_circle_pike`, `stalder_straddle`, `clear_hip_hs`, `mixed_el_grip_hang`.
5. **[MODIFY] `skill-redesign/engine/resolve.mjs`**
   - Support declarative `facing: "supine" | "prone" | "inverted"` helper on poses/`StaticPhaseSegment`.
   - Dispatch `PbSwingSegment`, `PirouetteSegment`, `PhHandstandSegment`, and `RingTransitionSegment`.
6. **[MODIFY] `skill-redesign/engine/validate.mjs`**
   - Add deterministic biomechanical & fact-sheet parity checks:
     - **Supine vs Prone polarity:** `"inverted swallow"` / `"victorian"` / `"back lever"` → final hold `chest.y > +0.55`; non-inverted `"swallow"` / `"maltese"` / `"planche"` → `chest.y < -0.55`.
     - **Upper-arm hang check:** `"to upper arm hang"` / `"to upper arm"` → final pelvis below `railY` and shoulders near `railY`.
     - **Sole circle / toe-on check:** `"sole circle"` / `"toe-on"` → entry phase feet within `0.18m` of bar.
     - **Apparatus parity:** `apparatus === "UB"` cannot use `rig.type === "HB"` without UB Low Bar context.
     - **Fact-sheet parity (`--fact-sheet <dir-or-file>`):** Assert `rendered.rows.length === factSheet.variationRows.length`.
7. **[NEW] `skill-redesign/DSL_CHEATSHEET.md`**
   - Compact **~90-line authoring reference** listing all segment types, props, apparatus layouts, pose names, and family IDs — injected directly into stateless worker prompts so workers **never** read the 4,000+ lines of engine JS.

### Component 3 — Catalog Clustering & Parallel Tiered-Model `run_workflow` Pipeline
1. **[NEW] `.agents/skills/kohei-skill-redesign/scripts/cluster-catalog.mjs`**
   - Clusters all 1,306 skills in `public/data/cop-{mag,wag}-2025.json` by `discipline + apparatus + archetype` into `skill-redesign/cache/clusters/<app>.json`.
   - Assigns `refStatus: "ok" | "skip-missing" | "skip-shorthand"` (Decision 3) and `tier: "A"` (`extends` locked family → `flash_lite`/`flash` batched 3–5 per 1-turn call) vs `tier: "B"` (custom/new family → `flash` 1 skill/call).
2. **[NEW] `skill-redesign/workflow/run_batch.py`**
   - Executed via `run_workflow(ScriptPath=..., Args={ dir, skills, apparatus, max_tokens, fix_rounds })` with `with_budget` + `tokens_used()` logging per phase:
     - **`phase("0. Prep References")`**: `subprocess.run(["node", ".../prep-references.mjs", ...])` (0 tokens). Automatically skips `refStatus != "ok"` entries.
     - **`phase("1. Reference Analysis")`**: `parallel(...)` chunks of 2–4 crisp cropped refs using `agent(..., type_name="research", model="flash", schema=FACT_SHEET_LIST_SCHEMA)` → 2 turns/chunk, cached to `skill-redesign/cache/facts/<id>.json`.
     - **`phase("2. Spec Authoring & CLI Repair")`**: `parallel(...)` **1-turn stateless agents** (`flash_lite` for Tier A `extends` batches; `flash` for Tier B) with `DSL_CHEATSHEET.md` + `ReferenceFactSheet` + matched family JSON injected into prompt (0 tool calls; returns JSON via `finish`; Python writes `skill-redesign/skills/<dir>/<id>.json`). Python runs `preflight.mjs --json --fact-sheet ...` (0 tokens) and retries ONLY failing skills (up to 2 turns with exact CLI errors).
     - **`phase("3. Independent Vision Critic")`**: Python runs `capture-diff.mjs --per-page 4` (0 tokens) and fans out `parallel(...)` fresh `flash` critics (`type_name="research"`, 4 skills/sheet, `schema=CRITIC_VERDICT_SCHEMA`) returning `PASS`, `FIX_SPEC` (with defect codes & hint), or `ESCALATE_ENGINE`.
     - **`phase("4. Selective Fix Loop & Telemetry")`**: Retries ONLY `FIX_SPEC` skills (1 `flash` fix pass, escalating to `pro`/`inherit` at most once if still flagged), halts & reports immediately on `ESCALATE_ENGINE`, runs `build-review-widget.mjs --verify`, and logs wall-clock time + `tokens_used()` per phase/tier.
3. **[MODIFY] `.agents/skills/kohei-skill-redesign/SKILL.md` & `skill-redesign/WORKFLOW.md`**
   - Make the v3 `prep-references.mjs` → `run_batch.py` (`run_workflow`) pipeline the canonical loop once implemented.

### Component 4 — Benchmark Proof on the Existing 25 Showcase Skills
- Re-run `run_batch.py` on the ~18 non-VT/FX (plus Arabian FX) skills in `pilot/` and `hard15/`:
  - `HB`: `cop-mag-HB-II.78`, `cop-mag-HB-II.89`, `cop-mag-HB-II.23`, `cop-mag-HB-II.16`
  - `UB`: `cop-wag-UB-5.610`, `cop-wag-UB-3.504`
  - `PB`: `cop-mag-PB-II.28`, `cop-mag-PB-II.48`, `cop-mag-PB-III.4`
  - `PH`: `cop-mag-PH-II.51`, `cop-mag-PH-II.35`, `cop-mag-PH-II.26`, `cop-mag-PH-II.1`
  - `SR`: `cop-mag-SR-II.120`, `cop-mag-SR-II.4`
  - `BB`: `cop-wag-BB-2.505`, `cop-wag-BB-1.414`
  - `FX`: `cop-wag-FX-4.605`
- Record measured wall-clock seconds, `tokens_used()` breakdown by model tier, first-pass CLI/Critic pass rates, and present the upgraded `<agent-embed>` review widget across all 25 skills for user sign-off before Phase 2 scaling.

---

## 5. Verification Checklist (When Implementing in Next Chat)

1. `node .agents/skills/kohei-skill-redesign/scripts/prep-references.mjs --dir pilot,hard15 --sheets` — verify 900px vector-crisp MAG SVGs, border-stripped WAG WebPs (`UB_3.504`, `UB_5.610`), and accurate `manifest.json` skip flags.
2. `node .agents/skills/kohei-skill-redesign/scripts/preflight.mjs --dir pilot --v2 --strict-isolation` and `--dir hard15 --v2 --strict-isolation` — verify `0` errors, `0` warnings (including new supine/prone, upper-arm hang, sole-circle, apparatus parity, and fact-sheet row parity checks) + clean `git status` isolation + `export-agent-context.mjs --check`.
3. End-to-end `run_workflow` benchmark run of `skill-redesign/workflow/run_batch.py` on the ~18 showcase skills — verify budget telemetry (`tokens_used()`), speedup, and Critic `PASS` verdicts.
4. `node .agents/skills/kohei-skill-redesign/scripts/build-review-widget.mjs --dirs pilot,hard15 --all --out "<ArtifactDir>/skill-review-v3.html" --verify` — inspect crisp side-by-side originals vs v3 SVGs in Light, Dark, and 48px Card views.
