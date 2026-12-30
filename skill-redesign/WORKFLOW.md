# Kohei Skill Graphics Redesign — Workflow & Architecture

## Goal & Scope
Redesign all illustrated **FIG 2025–2028 CoP skill diagrams** (`1,306` total catalog entries: `733` MAG `.svg` + `536` WAG `.webp`, minus `37` missing-image and ~`22` shorthand-only entries skipped to preserve Kohei's existing `SkillIllustration` → `ShorthandSymbol` fallback) under `public/cop-media/skills/` into a single unified, clean, modern, and theme-adaptive **SVG** system.
- **FIG shorthands (`public/cop-media/shorthands/`) and shorthand-only / missing-image entries are out of scope** (preserved as-is so Kohei continues falling back to `ShorthandSymbol` / shorthand SVG).
- **Do not modify `public/cop-media/`, `public/data/`, `src/`, or `docs/`** until Phase 3 sign-off. All prototyping, rigs, schemas, specs, rendered test SVGs, workflow scripts, and review galleries live strictly inside `skill-redesign/` (and helper scripts inside `.agents/skills/kohei-skill-redesign/`).

## Core Architecture (Minimum Tokens, Maximum Script Automation & 100% Clean-Room)
**Copyright Clean-Room Rule:** Never copy, crop, re-vectorize, or 1-to-1 pixel-trace any FIG CoP file in `public/cop-media/`. Every silhouette, trajectory, and layout is independently generated from gymnastics physics and Style A3 silhouettes (original CoP images are inspected visually solely to confirm factual skill structure, variation count, and movement direction).

Instead of asking agents to draw raw SVG paths per skill (expensive, inconsistent, impossible to restyle), we separate **style**, **physics kinematics & rendering**, **reusable patterns**, and **skill data** into four clean layers:

1. **Style Config (`skill-redesign/style.config.json`) — 0 tokens to change**
   - Controls all visual constants (locked to **Style A3 · Two-Tone Sculpted Silhouette · Foreground Focus** — see `SILHOUETTE_SPEC.md`), including contour rim widths, near/far opacities, `phaseProgression` weights, and visibility presets.
   - Editing any visual token regenerates every SVG via script in milliseconds with **zero agent calls**.

2. **Deterministic Physics Kinematics & 3D-to-2D Renderer (`skill-redesign/engine/`) — 0 tokens per render**
   - Pure Node/ESM (zero heavy 3D installs, fast batch execution, directly embeddable in the browser review gallery).
   - **Continuous Physics Trajectory Engine (`engine/kinematics.mjs`)**: Connected motion segments (`BarSwingSegment`, `ParabolicFlightSegment`, `VaultEntrySegment`, `PhOrbitSegment`, `StaticPhaseSegment`, `MultiRowComposer`) pass continuous unwrapped `(pos, vel, pitch, roll, twist)` state from segment to segment and sample CoP-density **5–9 frames** automatically (plus stacked multi-variation rows when a CoP skill shows multiple variations in one entry).
   - **Biomechanical 3D skeleton (`engine/skeleton.mjs`)** with:
     - **2-bone analytical IK** for pinning hands and feet (`lHand`, `rHand`, `lFoot`, `rFoot`) directly onto exact apparatus anchors (`pommelL/R`, `highBar`, `lowBar`, `ringL/R`, `pbRailL/R`, `beamTop`, `vaultTable`, `springboard`, `floorY`), plus `legsTogether` midline convergence and `footFlat` / `handFlat` surface contacts.
     - **Independent spinal torsion** (`hipTwist` vs. `shoulderTwist`), **arch/hollow flexion**, and **lateral torso bend** (`lateralFlex`) so PH flairs/circles/spindles, twisting saltos, and bar pirouettes read authentically.
     - **Smooth continuous Bézier silhouette projection** with inter-phase `<mask>` overlap cutouts, true 3D apparatus depth occlusion, and crisp high-visibility contours.
   - **3D-projected semantic arrows (`engine/arrows.mjs`)** anchored directly to poses & apparatus (flight arcs, bar/ring swing arcs, true 3D perspective orbit ellipses on PH, spine-wrapped twist spirals + auto-placed CoP turn badges, and `2s` hold badges).
   - **Automated validator (`engine/validate.mjs`)** checking IK contact distance, anatomical joint limits, CoP frame density, monotonic pitch & twist continuity, PH free-hand clearance, viewBox bounds, alpha-mask compliance, and twist/hold parity against `nameEn`.

3. **Reusable Building Blocks (`skill-redesign/library/` & `skill-redesign/families/`)**
   - **`library/poses.json`**: ~45–60 reusable named base poses (`handstand`, `tuck`, `pike`, `layout`, `arch`, `hollow`, `straddle`, `split_leap`, `hang`, `support`, `l_sit`, `maltese`, `iron_cross`, `flair_front`, `flair_side`, `flair_rear`, `arabesque`, `landing`, etc.).
   - **`library/apparatus.mjs`**: 10 parametric apparatus templates (FX, PH, SR, VT, PB, HB, UB, BB) with standardized 3D anchors and CoP-faithful layout modes (sequential strips vs. single-apparatus/multi-view composites).
   - **`families/*.json`**: ~150–250 reusable base skill archetypes (e.g. `hb_tkatchev`, `ph_flair_circle`, `fx_double_back`, `vt_yurchenko`, `ub_pak`, `bb_acro_mount`).

4. **Skill Specs with Inheritance (`skill-redesign/skills/`)**
   - Each CoP skill either **inherits** from a family via `extends` + compact declarative modifiers (shape, twist degrees/phase, grip, phase overrides) — cutting token cost by **3–5×** and keeping entire skill progressions visually consistent — or defines custom keyframes when unique.
   - Fixing a shared family template fixes every variant that extends it automatically.

---

## Execution Phases

### Phase 0 — Core Engine, Validator & Interactive Gallery (Code Only)
Build the v1 biomechanical rig, Style A3 renderer, 10 apparatus templates, 3D arrow system, `validate.mjs`, and `gallery/pilot.html` (side-by-side `[Original CoP | New A3 SVG tinted via .kh-mono-mask | 48px Card Thumb]` + a live browser pose/arrow tweaker drawer for 0-token manual polish).

### Phase 1 — Hardest-Skills Pilot (10 Real CoP Skills)
Stress-test the engine on **10 verified complex CoP skills** covering all 8 apparatus (`FX`, `PH`, `SR`, `VT`, `PB`, `HB`, `UB`, `BB`) across MAG and WAG, including **at least two family-inheritance pairs** (`extends`).
- Every pilot skill is authored by **visually inspecting its actual original CoP diagram** in `public/cop-media/skills/` alongside `nameEn`.
- Run `validate.mjs` + render Playwright screenshots of the side-by-side gallery and iterate until every pose, contact, proportion, and arrow reads cleanly at both lightbox (~320px) and thumbnail (48px) sizes.
- **Gate:** User visual sign-off on `gallery/pilot.html` before scaling.

### Phase 1.5 (v3 Pipeline Upgrade & 25-Skill Benchmark — Completed)
Full specification in [`V3_PIPELINE_PLAN.md`](V3_PIPELINE_PLAN.md). Implemented and verified across all 25 showcase skills (`0` errors, `0` warnings):
1. Crisp reference preprocessing (`prep-references.mjs`: 900px vector-scaled MAG SVGs, border-stripped + row-compacted WAG WebPs, auto-skip detection for `37` missing + `19` shorthand-only entries) wired into `capture-diff.mjs` (4 skills/page) and `build-review-widget.mjs`.
2. Non-VT/FX kinematic primitives (`BarSwingSegment` `sole-circle`/`stalder` feet+hands pins, `PbSwingSegment`, `PirouetteSegment`, `PhHandstandSegment`, `PhOrbitSegment` 3D spindle, `RingTransitionSegment`, `VaultEntrySegment` `tsukahara`, `pins.lUpperArm`/`rUpperArm`, `sampleKeyPoses` named `pose` expansion, CW/CCW sign auto-normalization, `HB`/`UB` `single-bar-sequence` + Low Bar context, realistic `SR` cable convergence, semantic `facing` + biomechanical/fact-sheet parity checks in `validate.mjs`, and `DSL_CHEATSHEET.md`).
3. Deterministic catalog clustering (`cluster-catalog.mjs`: `1,250` illustrated skills across 8 apparatus) and budgeted `run_workflow` script (`skill-redesign/workflow/run_batch.py` with `max_concurrency=5` wave throttling and rollback-on-CLI-fail).

### Phase 2 — Reference-First Parallel Batch Authoring (v3 `run_workflow` Pipeline)
1. **Stage 0 — Deterministic Prep & Clustering (Scripts, 0 tokens):** `prep-references.mjs` produces crisp cropped references and auto-skips missing-image / shorthand-only entries; `cluster-catalog.mjs` groups remaining skills into **Tier A (`extends` family)** vs **Tier B (new family / custom)**.
2. **Stage 1 — Parallel Reference Analysts (`flash`, read-only, 2–4 crisp refs/worker):** Emit cached, schema-validated `ReferenceFactSheet` JSONs (`variationRows`, apparatus view, ordered movement sequence, contacts, facing, matched family).
3. **Stage 2 — Parallel 1-Turn Spec Authors (`flash_lite` for Tier A batches; `flash` for Tier B):** Receive ONLY `DSL_CHEATSHEET.md` + `ReferenceFactSheet` + matched family JSON (zero engine code reads, zero tool calls) and return skill JSON via `finish`; Python writes files and runs `preflight.mjs --json --fact-sheet` (0 tokens), retrying ONLY CLI failures.
4. **Stage 3 — Independent Vision Critics (`flash`, read-only, 4 skills/crisp diff sheet):** Grade `[Crisp Original | New Light | New Dark | 48px]` against `ReferenceFactSheet` and return `PASS`, `FIX_SPEC`, or `ESCALATE_ENGINE`. Selective fixes retry only flagged skills (at most 1 `flash` fix + 1 `pro`/`inherit` escalation) and halt immediately on `ESCALATE_ENGINE`.

### Phase 3 — Human Review & Publish
1. Review per-apparatus interactive widgets (`build-review-widget.mjs`) and use the browser tweaker for minor 0-token nudges if needed.
2. Publish final SVGs through `scripts/prepare-cop-media.mjs`, update WAG catalog entries (`.webp` → `.svg`) in `scripts/build-cop-catalog.mjs` / `public/data/cop-wag-2025.json` (leaving skipped missing/shorthand-only entries untouched), and verify with `npm run check:quiet` and `npm run test:themes`.

---

## Folder Layout (`skill-redesign/`)

```text
skill-redesign/
├── WORKFLOW.md                           # This file — agreed process & architecture
├── V3_PIPELINE_PLAN.md                   # Approved v3 reference-first & multi-agent implementation plan
├── DSL_CHEATSHEET.md                     # (v3) Compact ~90-line DSL reference for stateless worker prompts
├── SILHOUETTE_SPEC.md                    # Locked Style A3 visual, anatomy & visibility spec
├── PROGRESS_AND_POSTMORTEM.md            # Live Section 0 handoff, post-mortem & retrospective log
├── CATALOG_STATUS.md                     # Auto-generated compact done/pending & family-to-skills map
├── style.config.json                     # Single source of truth for Style A3 visual tokens
├── .gitignore                            # (v3) Ignores cache/ (cropped refs, fact sheets, clusters)
├── workflow/                             # (v3) Python run_workflow orchestrator (run_batch.py)
├── cache/                                # (v3, gitignored) Crisp refs, ReferenceFactSheets & catalog clusters
├── prompts/                              # Historical Phase 1 prompts
├── engine/                               # 3D rig, kinematics, IK solver, Style A3 renderer, arrows, validator
├── library/                              # Named poses & parametric apparatus rigs (incl. PH continuous-strip)
├── families/                             # Shared base skill archetypes (`*_v2.json` for kinematics)
├── skills/                               # Skill JSON specs (pilot/, hard15/, then mag/ & wag/)
├── output/                               # Generated standalone .svg outputs
└── gallery/                              # Side-by-side HTML review sheets, Playwright capture & live tweaker
```
