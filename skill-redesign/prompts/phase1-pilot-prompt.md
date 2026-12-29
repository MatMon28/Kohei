# Prompt: Kohei Skill Graphics Redesign — Phase 0 + Phase 1 Hardest-Skills Pilot

You are building the **Phase 0 engine + Phase 1 pilot** for the Kohei gymnastics skill graphics redesign. Everything you create lives strictly inside `skill-redesign/`.

## Strict Boundaries (Do Not Touch)
- **DO NOT** modify `src/`, `public/`, `docs/`, `android/`, `package.json`, `scripts/prepare-cop-media.mjs`, or any existing app file.
- **DO NOT** add any npm packages (use Node.js built-ins + existing repo dependencies such as Playwright if needed for visual screenshot verification).
- Keep all generated code, data, SVGs, and galleries inside `skill-redesign/`.

## Mandatory First Reads
Read these three files completely before designing or writing code:
1. `skill-redesign/WORKFLOW.md`
2. `skill-redesign/SILHOUETTE_SPEC.md`
3. `skill-redesign/style.config.json`

Also check `src/components/common/SkillIllustration.tsx` (40 lines) to see the exact `.kh-mono-mask` CSS mask container Kohei uses.

---

## Deliverables

### Part 1 — Phase 0 Engine (`skill-redesign/engine/` & `skill-redesign/library/`)
Build a clean, modular ESM Node.js toolkit (reusable in both Node CLI and browser gallery):

1. **`engine/skeleton.mjs` — Biomechanical 3D Rig & 2-Bone Analytical IK**
   - Full 3D gymnast skeleton supporting:
     - World transform (`pos`, `pitch`, `roll`, `twist`) + **independent spinal torsion** (`hipTwist` vs. `shoulderTwist`), `arch` (hollow/arch flexion), `lateralFlex` (side bend), and `headTilt`.
     - Full 3D per-limb articulation (`lHip`/`rHip` [flexion, abduction, rotation], `lKnee`/`rKnee`, `lSh`/`rSh` [flexion, abduction, rotation], `lElb`/`rElb`, `lFootFlat`/`rFootFlat`, plus wrist/hand orientation).
     - **2-bone analytical IK solver** (`pins: { lHand, rHand, lFoot, rFoot }`) targeting either explicit 3D points or named apparatus anchors (e.g. `"pommelL"`, `"pommelR"`, `"highBar"`, `"lowBar"`, `"ringL"`, `"ringR"`, `"pbRailL"`, `"pbRailR"`, `"beamTop"`, `"springboard"`, `"vaultTable"`, `"floorY"`), with natural elbow/knee pole-vector hints so arms/legs never bend backward or detach.
     - Single-anchor translation snap fallback (`anchor: { joint, to }`) for whole-body positioning relative to ground/bar/beam.

2. **`library/poses.json` — Reusable Gymnastics Pose Library**
   - Define ~30–45 clean named base poses (e.g., `stand`, `landing`, `handstand`, `tuck`, `pike`, `layout`, `arch`, `hollow`, `straddle`, `split_leap`, `hang`, `tap_swing`, `support`, `l_sit`, `maltese`, `iron_cross`, `flair_front`, `flair_side`, `flair_rear`, `arabesque`, `roundoff_push`, `flicflac_arch`, `moy_pike`, `pak_arch`) that skill specs can reference by name and tweak with small deltas.

3. **`library/apparatus.mjs` — Parametric 3D Apparatus Rigs**
   - Clean 3D-projected vector templates + named 3D anchor dictionaries for all 8 apparatus:
     - `FX` (floor line), `PH` (pommel horse body, two pommels, legs — clean 3/4 view), `SR` (rings + vertical straps/cables), `VT` (runway, springboard, vault table), `PB` (dual parallel rails in true 3/4 depth + uprights), `HB` (high bar + height guide / pivot markers), `UB` (high bar + low bar at authentic relative spacing & height), `BB` (floor, springboard optional, balance beam + leg).
   - Support CoP-faithful layouts (sequential strips, multi-station shared rail/bar lines, or single-apparatus 3D view).

4. **`engine/arrows.mjs` — 3D-Anchored Motion & Twist Notation**
   - Semantic, anatomically anchored arrows projected through the exact same 3D camera as the poses:
     - `flightArc`: smooth trajectory arc from Phase *i* → Phase *i+1* center-of-mass (or specified joint), auto-offset clear of heads/limbs.
     - `swingArc`: circular swing arrow around an exact bar/ring pivot.
     - `orbitArrow`: true 3D ellipse projected in the exact perspective plane of the pommel horse / floor (with proper front/back depth feel and crisp directional arrowhead).
     - `twistArrow`: clean helical/curved rotation loop anchored directly around the twisting phase's spine axis + crisp CoP turn label (`½`, `1/1`, `3/2`, `2/1`, `5/2`, `3/1`).
     - `holdBadge`: subtle `2s` badge positioned cleanly beside strength/balance holds.

5. **`engine/renderer.mjs` — Style A3 Smooth Bézier SVG Renderer**
   - Reads ALL visual parameters from `skill-redesign/style.config.json`.
   - Projects the 3D skeleton into smooth continuous Bézier anatomical paths strictly following `SILHOUETTE_SPEC.md`:
     - Profiled head + view-adaptive **WAG swept hair & bun** / **MAG sculpted short hair** (`0.96`).
     - Athletic torso with scoop neckline cutout; **WAG sleeveless leotard** (`0.98`) vs. **MAG singlet + fitted mid-thigh shorts** (`0.98` near / `0.60` far shorts) following 3D thigh geometry.
     - Sculpted arms (deltoid → forearm → hand) and legs (quad → knee → calf curve → ankle → heel → instep → pointed/flat foot).
     - **Style A3 depth hierarchy**: near skin `0.70` + `0.85px` crisp rim (`0.90`), far skin `0.35` with no rim, `1.7px` transparent `<mask>` overlap seams, zero white cutout paint, zero double-blended semi-transparent subpaths.
   - Tight automatic `viewBox` framing with consistent padding and `#000` alpha-only output (`100% .kh-mono-mask` safe).

6. **`engine/resolve.mjs` + `engine/render-cli.mjs` — Family Inheritance & Batch CLI**
   - Resolves `extends` inheritance from `skill-redesign/families/*.json` + declarative modifiers (`shape`, `twist`, `grip`, `phases` overrides, `arrows` overrides) into full skill specs.
   - CLI renders all skills under `skill-redesign/skills/pilot/` into `skill-redesign/output/pilot/<id>.svg`.

7. **`engine/validate.mjs` — Automated Biomechanical & Spec Validator**
   - Validates every skill JSON and rendered SVG:
     - Schema completeness & `extends` resolution.
     - IK pin accuracy (all pinned hands/feet within tight tolerance of target anchors).
     - Anatomical joint sanity (no inverted knees/elbows or detached limbs).
     - Bounding-box framing (no clipped elements, no unintended pose collisions).
     - `.kh-mono-mask` safety (no opaque white cutout fills/strokes in exported SVGs).
     - Semantic parity against `public/data/cop-{mag,wag}-2025.json` (`nameEn` twist/hold cues matched by `twistArrow` / `holdBadge`).

---

### Part 2 — Phase 1 Hardest-Skills Pilot (10 Real CoP Skills)
Author **all 10 verified complex skills** below in `skill-redesign/families/` and `skill-redesign/skills/pilot/`, demonstrating **`extends` family inheritance** on at least the two pairs marked below (`PH` flair/spindle and `HB` Tkatchev variants):

| # | Skill ID | Disc. | App. | Exact CoP Name (`nameEn`) | Original CoP Reference File | Key Stress Test |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `cop-mag-PH-II.1` | MAG | PH | Any circle or flair in side support | `public/cop-media/skills/mag/PH/PH_GR2_001.svg` | Base `ph_flair` family: 3D spinal torsion, 2-hand/1-hand pommel IK, 3D orbit ellipse |
| 2 | `cop-mag-PH-II.26` | MAG | PH | Any 1/2 spindle | `public/cop-media/skills/mag/PH/PH_GR2_026.svg` | **`extends` PH circle/flair family** + 180° spindle turn |
| 3 | `cop-mag-SR-II.10` | MAG | SR | Support scale at ring height (swallow or Maltese cross) (2 s.) | `public/cop-media/skills/mag/SR/SR_GR2_010.svg` | 2-hand ring IK + vertical straps + horizontal hold + `2s` badge |
| 4 | `cop-mag-HB-II.16` | MAG | HB | Tkatchev straight, also with 1/2 turn to mixed el-grip into back uprise to handstand | `public/cop-media/skills/mag/HB/HB_GR2_016.svg` | Base `hb_tkatchev` family: bar grip IK + straight release + recatch |
| 5 | `cop-mag-HB-II.23` | MAG | HB | Tkatchev straddled 1/2 turn to double el-grip | `public/cop-media/skills/mag/HB/HB_GR2_023.svg` | **`extends` `hb_tkatchev` family** + 3D straddle + 1/2 twist |
| 6 | `cop-mag-PB-III.4` | MAG | PB | Moy piked with straddle backward to handstand | `public/cop-media/skills/mag/PB/PB_GR3_004.svg` | Dual 3D parallel rails + 2-hand rail IK + straddle cut to handstand |
| 7 | `cop-mag-FX-III.4` | MAG | FX | Salto backward with 1/1 turn and salto backward (double salto backward tucked with 1/1 turn) | `public/cop-media/skills/mag/FX/FX_GR3_004.svg` | Double salto flight arc + 1/1 spine twist arrow + tucked/twist phases |
| 8 | `cop-wag-UB-3.504` | WAG | UB | Pak salto with 1/1 turn (360°) | `public/cop-media/skills/wag/UB/UB_3.504_E.webp` | High-bar → low-bar 2-bar flight + 360° twist + WAG leotard/hair |
| 9 | `cop-wag-BB-1.414` | WAG | BB | Round-off in front of beam – jump with 1/2 twist (180°) to near side handstand – lower to optional position | `public/cop-media/skills/wag/BB/BB_1.414_D.webp` | Springboard + multi-phase mount + 180° twist + handstand pin on beam |
| 10 | `cop-wag-VT-4.32` | WAG | VT | Round-off, flic-flac on – stretched salto backward with 1/1 twist (360°) off | `public/cop-media/skills/wag/VT/VT_4.32.webp` | Yurchenko entry + vault table push IK + stretched 360° flight + landing |

**CRITICAL — Reference-First Authoring:**
- You MUST visually inspect every single original CoP diagram above before authoring its pose spec!
  - For `.webp` files (UB, BB, VT), read them directly with `read_file`.
  - For `.svg` files (PH, SR, HB, PB, FX), render a quick HTML reference contact sheet and capture a PNG via Playwright so you can **visually inspect the actual original drawings** with `read_file` (do NOT guess drawings from SVG path coordinates or from skill names alone!).
- Match the **same movement phases, body shapes, direction of travel, apparatus viewpoint, and twist/movement cues** shown in each original CoP diagram.

---

### Part 3 — Interactive Side-by-Side Gallery & Visual Self-Verification (`skill-redesign/gallery/pilot.html`)
Build `skill-redesign/gallery/pilot.html` (generated or served via a tiny local script / static HTML that works directly) showing for all 10 skills:
1. **Original CoP diagram** (tinted via `.kh-mono-mask` in Kohei apparatus tone).
2. **New Style A3 SVG** (tinted via the exact same `.kh-mono-mask` CSS mask in the matching Kohei apparatus tone, with light/dark mode toggle).
3. **48px card thumbnail preview** (to verify miniature legibility).
4. **Live Pose & Style Tweaker Drawer** (interactive controls to adjust `style.config.json` tokens or nudge a phase's angles/pins/arrows in real time and copy updated JSON with 0 agent tokens).

---

## Mandatory Verification & Visual QA Loop (Do Not Skip)
Before finishing, you MUST complete this loop:
1. Run `node skill-redesign/engine/render-cli.mjs` and `node skill-redesign/engine/validate.mjs` — **0 errors across all 10 skills**.
2. Launch a local static server + Playwright (already installed in this workspace) to screenshot **`gallery/pilot.html`** showing all 10 skills side-by-side (`Original CoP | New A3 SVG | 48px Thumb`), in **both light and dark modes** (saved under `skill-redesign/gallery/screenshots/`).
3. **Visually inspect EVERY screenshot with `read_file`**, critically comparing each redesigned skill against its original CoP diagram:
   - Are the phases faithful to the original CoP movement?
   - Do hands/feet lock cleanly onto pommels, bars, rings, vault table, beam, and floor?
   - Do PH flairs, twists, and straddles look genuinely athletic and easy to understand at a glance?
   - Are all movement/orbit/twist arrows well-placed, non-overlapping, and readable?
   - Does the Style A3 visual hierarchy (hair, leotard/shorts, near rim vs. soft far limbs, overlap cutouts) render cleanly through `.kh-mono-mask` with zero mask artifacts?
4. **Fix every issue you spot** in the engine, pose specs, or arrow generator and re-screenshot until all 10 skills pass visual inspection cleanly.
5. Run `node scripts/export-agent-context.mjs --check` to confirm nothing in the existing repo was broken.

## Final Report Format
When finished, report concisely:
- File tree created under `skill-redesign/`
- Commands to re-render, validate, and open `skill-redesign/gallery/pilot.html`
- Validation summary (`validate.mjs` results + confirmation of `.kh-mono-mask` check)
- Honest per-skill visual QA notes for the 10 pilot skills (highlighting any subtle edge cases for user review)
