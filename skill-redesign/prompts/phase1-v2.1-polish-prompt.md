# Prompt: Kohei Skill Graphics Redesign — Phase 1 v2.1 (Silhouette Visibility, Anatomy Fixes & Scaling Automation)

You are continuing the **Kohei gymnastics skill graphics redesign** strictly inside `skill-redesign/`. Phase 1 v2 built the clean-room physics kinematics engine (`engine/kinematics.mjs`), multi-row composer, inter-phase `<mask>` cutouts, continuous PH horse strip, `phaseProgression`, and physics continuity validator, and proved them on 3 stress-test skills (`cop-wag-VT-4.32`, `cop-mag-HB-II.23`, `cop-mag-PH-II.1`) with `0` validation errors.

User review of those 3 skills identified specific **anatomy**, **silhouette readability / line-weight**, **3D depth**, and **scaling-speed** improvements to lock in **before** scaling to the remaining 7 pilot skills. Your job is to implement all v2.1 engine upgrades, verify them on the 3 stress-test skills with live visibility preset comparison, and prepare the engine for rapid Phase 1 scaling.

---

## Strict Boundaries & Clean-Room Rule (Non-Negotiable)
1. **100% Clean-Room Original Artwork:** Never copy, crop, re-vectorize, recolor, or 1-to-1 trace any FIG CoP image in `public/cop-media/`. Every silhouette, path, layout coordinate, and trajectory must come from our own physics engine and Style A3 renderer.
2. **Workspace Isolation:** Do **NOT** modify `src/`, `public/`, `docs/`, `android/`, `package.json`, or `scripts/`. Keep all code, configs, specs, SVGs, and galleries strictly inside `skill-redesign/`. Do not add npm packages.
3. **`.kh-mono-mask` Alpha-Only Integrity:** Every SVG shape outside `<mask>` must strictly use `#000000` ink + explicit opacities (zero white paint, zero RGB colors, zero double-blended semi-transparent overlaps, zero broken/duplicate `<mask>` IDs).

---

## Mandatory First Reads
Read these files completely before editing:
1. `skill-redesign/PROGRESS_AND_POSTMORTEM.md` (Section 2 & Section 3 — exact root-cause diagnosis of every v2.1 item below)
2. `skill-redesign/SILHOUETTE_SPEC.md` (updated v2.1 tonal hierarchy, `legsTogether`, `handFlat`, occlusion & visibility targets)
3. `skill-redesign/style.config.json`
4. Core engine files to refine: `skill-redesign/engine/skeleton.mjs`, `skill-redesign/engine/kinematics.mjs`, `skill-redesign/engine/renderer.mjs`, `skill-redesign/engine/arrows.mjs`, `skill-redesign/library/apparatus.mjs`, `skill-redesign/engine/validate.mjs`

---

## Deliverables (v2.1 Engine & Quality Upgrades)

### Part 1 — Anatomy & Contact Fixes (`skeleton.mjs`, `kinematics.mjs`, `renderer.mjs`)
1. **Fix Legs Apart When Closed (`legsTogether: true`):**
   - *Problem:* Hip socket width (`hipHalfWidth`), slight positive abduction (`+1°..+2°`), camera `yaw` (`5°–7°`), PH flank `±3°` leg stagger, and the `1.7px` `lLeg`/`rLeg` `<mask>` split cause closed legs to visually separate into parallel rails or tiny V-splits (visible in `VT-4.32` twists/layouts, `HB-II.23` tap-swing/descent/catch, and `PH-II.1` top-row Circle).
   - *Fix:*
     - Support **`legsTogether: true`** on phases and kinematic segments (`BarSwingSegment`, `ParabolicFlightSegment`, `VaultEntrySegment`, `PhOrbitSegment` when `form === "circle"`, and `StaticPhaseSegment`).
     - In `skeleton.mjs`: when `phase.legsTogether` is enabled (and legs are not straddled/split), actively adduct thighs/shins (`abd ≈ -4.5°` to `-5.5°`, or direct convergence toward local midline `z = 0`) so **knees, calves, and ankles press cleanly together** with zero gap across side, 3/4, and front/back views!
     - In `kinematics.mjs`: remove artificial `±3°` leg stagger on closed PH circles and enable `legsTogether: true` on all closed-leg phases of `VT-4.32` (except round-off entry scissor), `HB-II.23` (tap-swing, closed descent, el-grip catch), and `PH-II.1` (`circle_row`).
     - In `renderer.mjs`: when `phase.legsTogether` is true, switch the `lLeg`/`rLeg` intra-phase overlap cutout from `1.7px` transparent gap to **`0px` seamless join** (so pressed-together legs read as a unified, tight gymnastics line while keeping near/far shading clean).

2. **Flat Palm / Wrist Surface Contacts (`handFlat: true`):**
   - Add `handFlat: true` support to `skeleton.mjs` & `renderer.mjs` (analogous to `footFlat: true`) so supporting palms flex cleanly ~75° flat onto horizontal/angled surfaces (runway, vault table, floor, balance beam) rather than poking straight down like blades.
   - Enable `handFlat: true` on `VaultEntrySegment` round-off handstand (`F0`) and vault table repulsion block (`F3`).

3. **True 3D Apparatus Occlusion (`PH` Horse Strip & Extensible to `PB`/`UB`):**
   - *Problem:* In `PH-II.1` Circle Front Support (Stations 0 & 4), legs physically hanging behind the horse (`-Z`) currently draw *in front of* the horse body.
   - *Fix:* Allow `library/apparatus.mjs` to return an optional `occluders: [{ d, zPlane }]` list (e.g., the continuous PH horse body prism at `zPlane = +bodyDepth * 0.20`). In `renderer.mjs`, any anatomical item whose 3D depth sits physically behind an apparatus occluder (`item.z < occ.zPlane - 0.02` AND whose 2D bounds overlap) cleanly gets masked behind that apparatus polygon (`0px` cutout in `<mask>`)!
   - Verify on `PH-II.1`: Front Support (`0°` & `360°`) legs pass cleanly **behind** the horse strip while hands grip the pommels on top; Rear Support (`180°`) hips & legs pass unmistakably **in front of / above** the horse strip!

---

### Part 2 — Silhouette Readability & High-Visibility Styling (`style.config.json`, `renderer.mjs`, `arrows.mjs`)
*User feedback:* "The silhouette is still not the most easy to see. Maybe making the lines a bit thicker could help? Feel free to think about other possible solutions."

Implement a comprehensive, `.kh-mono-mask`-safe visibility upgrade AND expose **live style presets** in `style.config.json` + the review viewer so the user can visually pick their favorite contrast/thickness level:

1. **Crisper, Thicker Contour Outlines (Zero Double-Blending!):**
   - Increase near-skin rim width from `0.92px` → **`1.55–1.75px`** at **`0.96–1.00`** opacity!
   - IMPORTANT `.kh-mono-mask` detail: if you draw a semi-transparent fill (`0.80`) with a thicker `1.7px` stroke (`0.98`) on the *same* `<path>`, the inner half of the stroke blends over the fill cleanly if drawn with `paint-order="stroke fill"` OR by masking/layering cleanly — verify in Light & Dark `.kh-mono-mask` that edges look razor-sharp with zero muddy halos!
   - Add a **subtle far-limb rim** (`farSkinRimWidth: ~1.0px`, `farSkinRimOpacity: ~0.60`) and lift `skinFar` (`0.35 → 0.46–0.48`) and `skinNear` (`0.70 → 0.80–0.82`), plus `garment: 1.00` and `shortsFar: 0.68`, so far arms/legs stay clearly recessed behind near limbs (`0.82` vs `0.48`) without ghosting out on soft pastel backgrounds (`VT` sand, `PH` rose).
2. **Bolder Athletic Proportions + Minimum Limb Pixel Floor (48×48px Legibility):**
   - Bump athletic limb width scales by ~`+12–15%` (`style.config.json`) and enforce a subtle minimum SVG stroke/width floor on wrists, ankles, and feet (`>= 3.4px` in SVG space) plus ~`+8%` head/hair visual clarity so 7–9 frame figures read solidly instead of looking spindly inside 48×48px thumbnails.
3. **Tighter Chronophotography Packing (Bigger Figures in the Same Box):**
   - Leverage our crisp `1.7px` inter-phase `<mask>` cutouts to pack `VT-4.32` and `HB-II.23` ~`12–16%` tighter horizontally (reducing wasted blank air between phases) so every gymnast renders noticeably larger inside both the Lightbox and 48px cards!
4. **Gentler `phaseProgression` Visibility Floor:**
   - Raise default `phaseProgression` outer weights from `entry: 0.78 / setup: 0.86 / exit: 0.85` → **`entry: 0.86 / setup: 0.92 / core: 1.00 / exit: 0.90`** so subtle focus progression stays visible without ever washing out entry/landing frames or far limbs.
5. **Bolder Apparatus Edges & Motion/Twist Notation:**
   - Bump `apparatusStroke` (`0.44 → 0.54`), `barRadius` (`3.8 → 4.4`), `arrowWidth` (`1.5 → 1.85`), `arrow` (`0.48 → 0.58`), `twistArrow` (`0.60 → 0.78`), and `1/1` / `½` badge typography (`16.5px` bold).
6. **Live Style Presets (`style.config.json` `presets` block):**
   - Define 3 named presets driven directly by `style.config.json` so the user can toggle them live in both `gallery/pilot.html` and the inline review widget:
     - **`A3 Bold Contour` (new default):** thicker `1.65px` near rim + `1.0px` subtle far rim, `0.82 / 0.48` skin, `+14%` bolder proportions, tighter packing.
     - **`A3 High-Contrast Ink`:** even punchier `1.95px` outer contour (`1.00` ink outline around the whole near silhouette + stronger `0.88 / 0.54` fills) for maximum 48px thumbnail pop.
     - **`A3 v2 Classic`:** previous v2.0 softer tokens for direct A/B comparison.

---

### Part 3 — Scaling Automation & SVG Size Hygiene (`arrows.mjs`, `renderer.mjs`, `validate.mjs`)
To make scaling to the remaining 7 pilot skills (and eventually all 1,379 CoP skills) **dramatically faster** with far fewer manual Playwright nudging loops:

1. **Automated `twistArrow` Label Placement (`arrows.mjs`):**
   - When `labelOffset` is `"auto"` (or omitted), automatically evaluate 8 candidate quadrants around the twisting phase's spine center against all phase bounding boxes, apparatus bounds, and flight arcs, and pick the **highest-clearance empty position** automatically! Keep explicit `labelOffset` as an optional override.
2. **Automated Phase-Overlap / Spacing Diagnostics (`validate.mjs`):**
   - Add a clean diagnostic warning (non-blocking for intentional `allowOverlap` swing fans, flagged for unintended flight-frame collisions) reporting torso/head overlaps between non-swing flight frames so spacing issues surface in 50ms CLI runs before opening Playwright.
3. **Leaner SVG Export (`renderer.mjs`):**
   - Format SVG path/transform coordinates to 1 decimal place (`toFixed(1)` instead of `toFixed(2)`) and tighten mask-cutout bounding-box pruning (only include foreground paths whose *individual* path bounds overlap the target item's bounds!) to reduce SVG file size by ~40–60% with zero visual change and zero `<use>`-in-`<mask>` WebView compatibility risks.

---

### Part 4 — Re-Verify 3 Stress-Test Skills & Present Interactive Review
1. Re-render all pilot skills (`render-cli.mjs`) and run `validate.mjs` + `validate.mjs --v2` — **0 errors, 0 warnings** (keeping the other 7 pilot skills intact as `v1`).
2. Capture high-resolution Playwright screenshots (`v2-poc-light.png`, `v2-poc-dark.png`, plus preset comparison) and **visually inspect EVERY screenshot with `read_file`**, specifically auditing:
   - Are closed legs truly **glued together** with zero unintended gaps on `VT-4.32`, `HB-II.23`, and `PH-II.1` Circle?
   - Do `PH-II.1` Front Support legs cleanly pass **behind** the continuous horse strip while Rear Support legs pass clearly in front/above?
   - Are hands flat on the runway and vault table in `VT-4.32`?
   - Are silhouettes, outlines, apparatus, and `1/1` / `½` labels immediately crisp and easy to see at BOTH full card width AND **48×48px** in Light and Dark `.kh-mono-mask`?
   - Did SVG byte sizes drop meaningfully with zero mask artifacts?
3. Update `skill-redesign/PROGRESS_AND_POSTMORTEM.md`, run `node scripts/export-agent-context.mjs --check`, and present a **compact self-contained inline interactive HTML comparison widget** (`<agent-embed>`, `<= 450px` tall, pure base64 `data:image/svg+xml` URLs + fallback CSS in `<style>`) featuring:
   - Skill tabs (`VT-4.32`, `HB-II.23`, `PH-II.1`)
   - Live **Style Preset switcher** (`A3 Bold Contour` | `A3 High-Contrast Ink` | `A3 v2 Classic`)
   - Live toggles: `Kohei Mask / Raw SVG`, `Light / Dark Tone`, `Progression On / Flat 100%`, and `48px Card` preview
   so the user can lock the final visual preset and approve scaling directly to the remaining 7 Phase 1 pilot skills!
