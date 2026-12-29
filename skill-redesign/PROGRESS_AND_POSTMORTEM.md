# Kohei Skill Graphics Redesign — Progress Log & Phase 1 Post-Mortem

**Date:** 2026-12-29  
**Scope:** Strictly confined to `skill-redesign/` (zero modifications to `src/`, `public/`, `docs/`, `android/`, `package.json`, or `scripts/`).  
**Operational skill:** `.agents/skills/kohei-skill-redesign/` (helpers: `prep-references.mjs`, `cluster-catalog.mjs`, `preflight.mjs`, `capture-diff.mjs`, `build-review-widget.mjs`; v3 orchestrator: `skill-redesign/workflow/run_batch.py`).

---

## 0. Current Status & Next Step (Zero-Prompt Handoff)

- **Phase / Engine:** **v3.3 + Batch 2 (`base24_b2/`) Complete — All 13 `base24/` Fixes AND 24 New High-Reuse Base Skills (`base24_b2/`, `24/24` PASS, `0` err, `0` warn, `IK err=0.0000`) Verified.**
  - **Completed Batch 2 (`skill-redesign/skills/base24_b2/` — 3 high-reuse skills per apparatus, zero overlap with `pilot/`, `hard15/`, `base24/`):**
    - **FX:** `cop-mag-FX-I.2` (V-sit 2s, `5.1 KB`), `cop-wag-FX-1.101` (Split leap fwd 180°, `13.5 KB`), `cop-mag-FX-III.2` (Straight & tempo back salto, 2 rows, `42.2 KB`).
    - **VT:** `cop-mag-VT-101` (Handspring fwd + tucked fwd w/ ½ / Cuervo tucked, 2 rows, `47.4 KB`), `cop-mag-VT-119` (Tsukahara sideways w/ ½ / Tsukahara tucked w/ 1/1, 2 rows, `50.7 KB`), `cop-wag-VT-1.10` (Yamashita, `24.2 KB`).
    - **HB:** `cop-mag-HB-I.1` (Back uprise to HS, `16.9 KB`), `cop-mag-HB-III.13` (Free hip circle to HS, `16.5 KB`), `cop-mag-HB-III.45` (Stalder legs together to HS, `20.6 KB`).
    - **UB:** `cop-wag-UB-1.101` (Glide kip on LB / w/ ½ turn, 2 rows, `34.8 KB`), `cop-wag-UB-2.305` (Clear hip circle to HS / hop / ½ turn, 3 rows, `42.1 KB`), `cop-wag-UB-5.105` (Sole circle forward, `19.3 KB`).
    - **PB:** `cop-mag-PB-I.1` (Forward uprise to support, `17.1 KB`), `cop-mag-PB-I.5` (Forward uprise w/ ½ turn to HS, `21.5 KB`), `cop-mag-PB-IV.1` (Salto fwd piked dismount / w/ ½ turn, 2 rows, `39.1 KB`).
    - **SR:** `cop-mag-SR-I.31` (Uprise backward to support, `19.0 KB`), `cop-mag-SR-I.25` (Dislocate backward, `23.0 KB`), `cop-mag-SR-IV.1` (Salto fwd piked dismount / w/ ½ turn, 2 rows, `44.2 KB`).
    - **PH:** `cop-mag-PH-I.25` (Scissor backward, `20.0 KB`), `cop-mag-PH-II.13` (Cross support rearways circles on end, `23.6 KB`), `cop-mag-PH-II.25` (Any 1/4 spindle, `25.5 KB`).
    - **BB:** `cop-wag-BB-2.108` (Sissone & stag jump, 2 rows, `23.8 KB`), `cop-wag-BB-4.103` (Kick to cross/side handstand 2s, 2 rows, `24.8 KB`), `cop-wag-BB-4.107` (Cartwheel, `16.8 KB`).
  - **Engine fix added in Batch 2:** `PhOrbitSegment` free/hover arm reach clamp (`skill-redesign/engine/kinematics.mjs`: `maxReach = 0.995`, `minStraightReach = 0.988`, unit horizontal fallback `[0.968, -0.25]` instead of `[0.85, -0.25]`) so PH hover elbows stay straight (`<= 18°`); verified `pilot/cop-mag-PH-II.1` PASS (`0` err, `0` warn).
  - **Batch 2 Rework Round (`base24_b2` — all 19 user review notes fixed & visually verified, `24/24` PASS, `0` err, `0` warn):**
    - `1) FX-I.2`: `pitch: +6, lSh/rSh: [6,8,0], lHip/rHip: [172,0,0]` (lifted butt higher off floor, near-perpendicular legs).
    - `2) FX-III.2`: lowered Row 2 tempo flight (`apexY: 1.72, startPitch: 46, somersaultDeg: 276`) + fixed both top `→` arrows (`118 → 62`).
    - `3) HB-I.1`: flipped to true back-uprise facing (`twist: 180` + `CCW`, heels-leading behind bar → HS facing left).
    - `4) HB-III.13`: rebuilt clean non-overlapping 4-frame CCW `BarSwingSegment` (`angles: [-218, -146, -62, 90]`, `twist: 0`) → HS.
    - `5) HB-III.45`: tilted 4th frame back parallel to ground (`angles[3]: 22, lHip/rHip: [124]`).
    - `6) PB-I.1`: replaced seated end frame with high back-swing frame + flipped F1 legs **forward** (`pitch: -36`).
    - `7) PB-I.5`: flipped F1 legs **forward** (`pitch: -36`) + bent F2 arms (`lElb/rElb: 34, allowBentArms: true, pos: [0.22, 1.84, 0]`).
    - `8) PB-IV.1`: extended rails to `xEnd: 4.25` with oblique view (`yaw: 14, pitch: 8`) & front-side landing (`z: 1.35`) so side dismount next to bars reads unmistakably.
    - `9) PH-I.25`: rebuilt backward scissor using `twist: 90` + `abd` + `roll: -28` high open peak on right (zero horse penetration).
    - `10) PH-II.13`: shifted all hand pins to RIGHT leather end (`offset.x: +0.44`, outside pommels).
    - `11) PH-II.25`: set `showPommels: false` (spindle performed on leather, not pommels).
    - `12) SR-I.25`: fixed F2 chest-down shoulder dislocate (`pitch: +124`) + split into 2 arrows (upward F0→F1 `-88→-16`, downward F1→F2 `-168→-96`).
    - `13) SR-I.31`: rebuilt true backward uprise (`pitch: 68→14→-68→0, twist: 180`) ending **above** rings in straight-arm support.
    - `14) SR-IV.1`: matched forward swing (`twist: 0, pitch: 56→4→-52`) to CW forward pike dismount momentum.
    - `15) VT-101`: tucked Row 2 Frame 4 (`post_b[0]`, `pose: "tuck"`).
    - `18) BB-4.103`: fixed Row 1 F2 horizontal scale (`pitch: 86, lHip: 86, rHip: 0`) + flipped Row 2 half-cartwheel turn direction (`twist: 0 → -45 → -90`).
    - `19) BB-4.107`: pinned both arms cleanly in frames 2 (`cw_1`) and 4 (`cw_3`).
    - `21) UB-1.101`: rebuilt clean Low Bar glide-kip sequence (`highBarY: 2.75, lowBarY: 1.62, floorY: 0.45`, 4 crisp frames per row).
    - `22) UB-2.305`: rebuilt all 3 rows as crisp 5-frame CCW `BarSwingSegment` clear-hip circles (`[-222, -162, -96, -28, 90]`, normal / hop / `½` twist).
  - **Systemic guardrails locked in `DSL_CHEATSHEET.md` & `SKILL.md`:** hair/nose/chest + leading-side rule for HB/UB/SR/PB, `swingArc` Y-up arrow table + split up/down arrows, PB `pitch` forward/back sign + side-dismount rail extension, PH hand-zone + `showPommels: false` + `abd/roll` scissor rule, and dual-arm BB cartwheel verification.
  - **Fixed Only the 13 Requested `base24/` Skills (11 Already-Approved Skills Untouched):**
    - `1) cop-mag-FX-I.19` (`fx_hold_v3`): `twist: 0` (chest/face LEFT, hair/back RIGHT) + engine flat-palm fix → sleek flat palms flush on floor pointing **RIGHT (`+X`)**.
    - `6) cop-mag-PB-II.1` (`pb_swing_hs_v3`): swapped `swingArc` `startDeg`/`endDeg` (`-142 → -42` → **`-42 → -142`**) so bottom arrow points **LEFT**.
    - `8) cop-mag-PB-III.97` (`pb_upper_arm_v3`): rebuilt `under_pike_1` / `under_pike_2` / `ua_catch` (`armSupportHeight: -0.06`, `pelvis.y < railY`) pose-for-pose vs crisp ref + bottom `→` arrow (`-145 → -42`).
    - `9) cop-mag-PH-I.1` (`ph_scissor_v3`): rebuilt high-amplitude V-scissor peaks (`lHip/rHip` lower `abd` `18–22°` on peaks), cleared horse bounds (`abd: 46°` on straddles), removed bent hover-arm pin (`61.5° → 0°`), kept bottom `→` arrow (`-145 → -35`).
    - `10) cop-mag-PH-II.7` (`ph_cross_circle_v3`): removed impossible hover pins (`104.8°`/`104.5°` → `0°`), tuned 3D flank orientation (`twist: ±42`, `roll: ±44`), spaced stations `[-3.4..3.4]`, fixed bottom arrow direction (`-38 → -142`, `←`).
    - `12) cop-mag-SR-I.1` (`sr_uprise_v3`): widened `ringHalfGaps[3]` (`0.24 → 0.46`) + `twist: 32` on F4 (`uprise_rise`) so wide outside arm/ring spread reads clearly.
    - `13) cop-mag-SR-II.1` (`base24/cop-mag-SR-II.1.json`): row 2 (`straddle_l`) tuned to 3/4 front camera (`yaw: 36`) and narrower straddle (`[90, 22, 6]`).
    - `15) cop-mag-VT-201` (`vt_handspring_v3`): engine flat-palm fix points F2 (`table_block`) hands **RIGHT (`+X`)** + trimmed redundant flight frame (`7 → 6` frames).
    - `17) cop-wag-BB-2.101` (`base24/cop-wag-BB-2.101.json`): `step_prep` `lLeg` forward (`lHip: 28`, `rHip: -24`), bottom row back knee straightened (`0°`), all airborne/unanchored feet pointed (`footFlat: false`, including `land_arabesque` `lFootFlat: false`).
    - `18) cop-wag-BB-3.101` (`bb_turn_v3`): `turn_prep` `lLeg` forward, rotation flipped to `0 → +90 → +180 → +270 → +360`, `activeTwistDeg: 360`, `dir: 1`.
    - `20) cop-wag-FX-4.101` (`base24/cop-wag-FX-4.101.json`): trimmed 1 redundant flight frame per row (`6 → 5` frames/row, `12 → 10` total).
    - `22) cop-wag-UB-5.108` (`ub_sole_circle_v3`): moved Low Bar context to `lowBarStations: [4], lowBarOffsetX: 0.62` so F0 high bar is completely free/clear.
    - `24) cop-wag-VT-1.40` (`vt_yurchenko_v3` via engine): engine flat-palm fix points F3 (`table_block`) hands **LEFT (`-X`)** toward springboard.
  - **Systemic Engine & Validator Guardrails Added (Inherited by Next 24 Base Skills):**
    1. **Flat-palm anatomical wrist-extension axis (`engine/skeleton.mjs`, `engine/renderer.mjs`, `engine/validate.mjs`):** `solveArmFK`, `solveHandPin`, and `validate.mjs` now align `handFlat` fingers along the anatomical wrist-extension axis (`arm.upperBasis.x` / `-thoraxBasis.x` fallback, NOT `+thoraxBasis.x`), fixing `FX-I.19`, `VT-201`, and `VT-1.40` simultaneously. `buildArmShape` (`renderer.mjs`) now draws sleek low-profile palms flush **on top of** `pContact` (no heel bulge dropping below floor/table). Verified with 400%+ zoom crops.
    2. **Airborne pointed-foot invariant (`engine/validate.mjs`):** Rejects `footFlat: true` on any foot not pinned/anchored to floor, beam, bar, or springboard (caught `pose: "arabesque"` inheriting `lFootFlat: true` on `BB-2.101`!).
    3. **PH straight-arm / hover-arm check (`engine/validate.mjs`):** Enforces `elbowAngle <= 18°` on ALL PH arms (including non-pinned / `hover` / `isFreeHand` arms unless explicitly exempted), catching `61.5°` on `PH-I.1` and `104.8°`/`104.5°` on `PH-II.7`. *(Note: untouched approved `cop-mag-PH-III.1` also logs `25.0°–54.4°` hover-arm bends under this new rule — left untouched per user rule; revisit only if requested.)*
    4. **Pre-edit crisp ref arrow & left/right check:** All 13 micro-specs (`startDeg → endDeg`, `lLeg=far / rLeg=near`) verified directly against crisp `prep-references.mjs --sheets` PNGs.
  - **Passing / Approved in `base24/` (UNTOUCHED):** `2) FX-III.1`, `3) HB-I.13`, `4) HB-I.31`, `5) HB-IV.1`, `7) PB-II.7`, `11) PH-III.1` *(untouched; pre-existing hover-arm bends noted above)*, `14) SR-II.13`, `16) VT-301`, `19) BB-5.202`, `21) UB-2.201`, `23) UB-6.104`.
- **Locked default preset (unchanged):** `classic-crisp` (**A3 Classic Crisp** — `v2 Classic` proportions, `1.38px @ 0.94` near contour, **`phaseProgression: flat (100%)`**).
- **Locked User Decisions (Carry Forward):**
  1. **Bottom-Up Family Reuse Strategy:** Perfect the 24 foundational base skills (3 per apparatus) & their reusable `*_v3` families **1–2 apparatuses at a time** with high-res visual QA before scaling to harder skills.
  2. **CoP-Matched Key-Frame Density:** Remove the artificial `minFrames = 6` bloat; match each skill's actual CoP key-frame count (3–5 for simple skills, 5–7 for complex flights) so figures stay large and readable.
  3. **Direction Arrows When Needed:** Use crisp direction arrows whenever movement direction is ambiguous (circular swings, PH orbits/scissors, PB/SR swings) and skip redundant arcs on obvious linear flights.
  4. **Strict Biomechanics & Apparatus Clearance:** Straight arms (`<= 18°`, including PH hover arms), straight legs (`<= 18°`) on straight-leg elements (sole circles, giants, levers, splits), correct body-frame rotation direction (`fwd`/`bwd`), wrist-extension flat palms (verified at 400%+ zoom on handstands/vault blocks), pointed airborne feet (`footFlat: false`), accurate BB/FX lead-leg tracking, and zero apparatus penetration.
- **v3.3 Round 2 Follow-Up (8 Notes Resolved; 5 Additional Skills Approved):**
  - Already approved from Round 1: `PB-II.1`, `SR-I.1`, `VT-201`, `FX-4.101`, `VT-1.40`.
  - `FX-I.19` (`fx_hold_v3`): swapped `pins.lHand`/`rHand` Z signs (`-0.09`/`+0.09`) to match `twist: 0` shoulders (uncrossed arms — both arms clearly visible).
  - `PB-III.97` (`pb_upper_arm_v3`): inserted airborne `cast_flight` phase above `railY` between `under_pike_2` and `ua_catch` (4 → 5 frames, matching crisp ref flight phase).
  - `PH-I.1` (`ph_scissor_v3`): flipped scissor symmetry so legs start on the **LEFT** (`rLeg` forward/high on F0–F1, `lLeg` forward/high on F2–F3 at `twist: 90`). **Reusable rule locked for all future scissors.**
  - `PH-II.7` (`ph_cross_circle_v3` + `library/apparatus.mjs` `pommelOffsets`): seated hands on `horseTop` **outside** a single pommel (`pommelOffsets: [0.38]`) matching end-of-horse circles.
  - `SR-II.1` (`cop-mag-SR-II.1.json`): tuned row 2 (`straddle_l`) to `yaw: 80` and `abd: 36` so both straight legs clearly project **outside** the rings & straps.
  - `BB-2.101` (`cop-wag-BB-2.101.json`): bent near/right takeoff knee (`rKnee: 56`, `rHip: 72`) on bottom row (`side_arms`) frame 2 (`takeoff`).
  - `BB-3.101` (`bb_turn_v3`): flipped `turn_prep` starting arms (`rSh: [-46, 28, 0]` back, `lSh: [76, 36, 0]` forward) and switched frame 2 & frame 4 (`0 → -90 → -180 → -270 → -360`, `dir: -1`) without touching the `lLeg`-forward starting leg.
  - `UB-5.108` (`ub_sole_circle_v3`): removed unused Low Bar (`showLowBarContext: false`, `lowBarStations: []`).
- **v3.3 Round 3 Follow-Up (4 Final Notes Resolved; 4 More Approved):**
  - Already approved from Round 2: `FX-I.19`, `PB-III.97`, `BB-3.101`, `UB-5.108`.
  - `PH-I.1` (`ph_scissor_v3`): pinned **both** hands onto `pommelL`/`pommelR` across all 4 frames; narrowed `F0`/`F2` scissor spread (`128°` / `-40°`) while keeping `F1`/`F3` straddles clear of the horse (`abd: 46`).
  - `PH-II.7` (`ph_cross_circle_v3`): on `cross_flank1` (F2), pinned `rHand` straight/perpendicular onto `horseTop` with `lArm` free next to the body (mirrored on `cross_flank2`).
  - `SR-II.1` (`cop-mag-SR-II.1.json`): turned row 2 (`straddle_l`) back to a near-side view (`yaw: 18, pitch: 6`) matching row 1 (`l_sit`) with legs straddled outside the rings (`[92, 46, 0]`).
  - `BB-2.101` (`cop-wag-BB-2.101.json`): made bottom row (`side_arms`) 2nd frame (`takeoff`) **fully airborne** (`pos: [-1.12, 2.38, 0]`, unanchored, both feet pointed) with a deep bent right/stag knee (`rKnee: 108`).
- **Next chat action (zero-prompt start):**
  - Review `base24-4fixes-review.html`; once approved, proceed with the next batch of 24 new base skills (1–2 apparatuses at a time, inheriting all v3.3 guardrails + scissor both-hands/left-start + flank vertical-arm/free-arm + SR side-ish straddle + BB airborne stag-knee reference checks).

---

## 1. Phase 0 + Phase 1 Pilot v1 (Baseline & Post-Mortem Summary)

### What Worked in v1 (Retained in v2)
1. **`.kh-mono-mask` Alpha-Only Pipeline:** `#000000` ink + layered opacities + explicit-region SVG `<mask>` cutouts adapt seamlessly across all Kohei themes in Light and Dark modes with zero mask artifacts.
2. **Style A3 Tonal Hierarchy:** Garment (`0.98`), far MAG shorts (`0.60`), hair (`0.96`), near skin (`0.70` + rim), far skin (`0.35`), and apparatus (`0.24`/`0.44`).
3. **Zero-Cost Regeneration & Validation Infrastructure:** Deterministic ESM engine shared by Node CLI (`render-cli.mjs`, `validate.mjs`) and the live browser gallery (`gallery/pilot.html`).

### Why Pilot v1 Failed Visual Review
1. **Under-sampled phase counts (3–4 sparse statues instead of 5–9 continuous frames):** Compressed dynamic skills down to 3–4 poses and dropped multi-variation rows (e.g., `PH-II.1` omitted the closed-leg circle row entirely).
2. **Disconnected manual Euler guessing:** Hand-authored per-frame `pitch`/`twist` caused impossible physics (HB Tkatchev flipping head-first forward instead of releasing backward; VT Yurchenko flipping into a front handspring on the table and reversing somersault spin; PH flair waving the free arm overhead).
3. **Sparse `allowOverlap: false` spacing:** Forced wide, static spreads instead of tight CoP chronophotography with clean overlap seams and single continuous PH horse strips.

---

## 2. Phase 1 v2 — Clean-Room Physics Kinematics & CoP-Density Proof-of-Concept (Current)

**Clean-Room Rule Enforced:** 100% independently generated original artwork from gymnastics physics and Style A3 silhouettes (zero copying, cropping, re-vectorizing, or tracing of FIG CoP media; original CoP images inspected visually solely to confirm factual skill structure, variation count, and movement direction).

### Engine Upgrades Implemented (`skill-redesign/engine/` & `library/`)
1. **`engine/kinematics.mjs` (New — Pure ESM):** Continuous physics trajectory segments passing unwrapped physical state `(pos, vel, pitch, roll, twist, station)` from segment to segment:
   - **`BarSwingSegment`**: Exact circular swing around a bar pivot (`pitch = -(θ + 90°)`), auto-oriented hand Z-offsets so arms never cross, IK-locked hands (`0.000` error), and continuous body whip into release.
   - **`ParabolicFlightSegment`**: Exact constant-gravity parabola passing through `(startPos, apexY, endPos)` with monotonic somersault integration (`CW`/`CCW` enforced), monotonic longitudinal spin (`twistDeg` with dynamic spinal torsion lead), and smooth key-pose interpolation.
   - **`VaultEntrySegment`**: Authentic continuous Yurchenko entry (round-off handstand → springboard snap-down facing left → arched flic-flac back-handspring with chest facing up-right → vault table repulsion block) locking `twist = 180°` and monotonic CW rotation throughout.
   - **`PhOrbitSegment`**: Continuous 360° pommel-horse orbit (5–6 frames) in `circle` (closed legs) or `flair` (wide straddle + high rear flair) form with optional `spindleDeg`. Enforces shoulder counter-lean, authentic front-vs-rear support depth (no false 180° chest flip), and IK-verified low free-hand clearance right above the pommel (`~0.19–0.28m`, never overhead).
   - **`StaticPhaseSegment`** & **`MultiRowComposer` (`composeRenderedRows`)**: Continuous unwrapped state handoff into anchored landings/catches and tight multi-variation vertical stacking inside one unified SVG.
2. **`library/apparatus.mjs`:** Added CoP-proven `layout: "continuous-strip"` mode for `PH` (single unified horizontal horse strip with paired arched pommels at every station and compact vertical footprint).
3. **`engine/renderer.mjs` & `style.config.json`:**
   - **Inter-phase `<mask>` overlap cutouts (`1.7px` transparent seam):** Tight overlapping bar-swing and vault-entry figures separate cleanly with zero muddying or double-blending.
   - **Configurable `phaseProgression` (`style.config.json`):** Subtle role-based phase opacity scaling (`entry: 0.78`, `setup: 0.86`, `core: 1.00`, `exit: 0.85`, `static: 1.00`) applied cleanly at the outer `<g data-phase>` level (zero internal double-blending), plus `Phase Progression: On / Flat (100%)` toggle in `gallery/pilot.html`.
   - **Multi-row rendering:** Isolated `r{rowIdx}_` SVG `<mask>` namespaces and unified tight `viewBox` framing.
   - **Free blade hands (`pinGripStyle: "hover"`):** Keeps PH lifted clearing hands graceful and extended instead of curled grip fists.
4. **`engine/resolve.mjs`:** Evaluates kinematic `segments` and multi-variation `rows` transparently while maintaining full backwards compatibility with the 7 remaining v1 pilot specs.
5. **`engine/validate.mjs`:** Added v2 Physics Continuity & CoP-Density checks (`--v2` flag supported):
   - Minimum frame density (`>= 6` for dynamic VT/HB/UB/PB/FX, `>= 5` per PH variation row; `1` for static holds).
   - Strict monotonic sagittal `pitch` progression matching declared `CW`/`CCW` direction.
   - Facing/twist continuity rejecting unmotivated `> 75°` jumps and reversed twist steps.
   - PH free-hand clearance verification (hand must stay within realistic clearance above pommel and strictly below shoulder height).
   - Duplicate SVG `<mask>` ID detection for multi-row SVGs.

### 3-Skill Proof-of-Concept Verification Results

| Skill | Family (v2) | Frames / Rows | ViewBox | Max IK Error | Visual & Physics Status |
| --- | --- | --- | --- | --- | --- |
| **`cop-wag-VT-4.32`** | `vt_yurchenko_v2` | 9 frames (1 row) | `647×313` | `0.0007` | PASS — Continuous left-to-right round-off → springboard (facing left) → arched flic-flac (chest up-right) → table block → CW stretched back salto + continuous 360° (`1/1`) twist → open-out → stuck landing facing left |
| **`cop-mag-HB-II.23`** | `hb_tkatchev_v2` | 7 frames (1 row) | `611×343` | `0.0000` | PASS — 3 tight overlapping CW tap-swing frames (clean `<mask>` seams) → backward reverse-hecht release clearing bar in wide 3D straddle (chest facing back-left toward bar) → continuous 180° (`½`) twisting descent → double el-grip hang |
| **`cop-mag-PH-II.1`** | `ph_circle_flair_v2` | 10 frames (2 rows: 5 Circle + 5 Flair) | `621×281` | `0.0000` | PASS — Full multi-variation parity on unified continuous horse strips: Top Row 360° closed-leg circle (distinct front/flank/rear support) + Bottom Row 360° wide straddled flair, low clearing free hands throughout |

- **Automated validation (`validate.mjs`):** `0 errors, 0 warnings` across all 3 v2 proof-of-concept skills (and all 10 pilot skills overall; the remaining 7 pilot skills remain intact as `v1` pending v2 approval).
- **Playwright visual self-QA (`gallery/screenshots/v2-poc-{light,dark,light-flat}.png`):** Verified in Light & Dark Kohei `.kh-mono-mask` apparatus tones, Progression On vs. Flat 100%, and 48×48px thumbnails across 4 visual QA iterations.

---

## 3. Post-PoC Visual Review Findings & v2.1 Polish Roadmap (Before Scaling)

Visual review of the 3 v2 proof-of-concept skills confirmed the physics continuity, 5–9 frame CoP density, and multi-variation PH layout are on the right track, while surfacing specific quality & iteration-speed upgrades to fix in **v2.1** before scaling to the remaining 7 pilot skills:

### Remaining Visual Defects to Fix in v2.1
1. **Legs visibly separated when they should be pressed together (`legsTogether` bug):**
   - *Root cause:* Anatomical `hipHalfWidth` (`~14 cm` socket spacing) + positive `abd` (`+1°..+2°`) + camera `yaw` (`5°–7°`) + `1.7px` `lLeg`/`rLeg` `<mask>` split + PH flank `±3°` leg stagger caused closed legs to render as two parallel/V-split rails (visible in `VT-4.32` inverted twist, `HB-II.23` descending twist, and `PH-II.1` Circle Stations 0–4).
   - *Fix:* Add first-class `legsTogether: true` in `skeleton.mjs` / `kinematics.mjs` / `renderer.mjs` that actively adducts knees & ankles to touch cleanly at midline (`z = 0`, `abd ≈ -4.5°` to `-5.5°`), removes artificial leg stagger, and drops the inter-leg `<mask>` gap to `0px` (or hairline `<= 0.5px`) when squeezed together.
2. **Silhouettes still slightly faint / thin (especially at 48×48px & on pastel tones):**
   - *Root cause:* `nearSkinRimWidth: 0.92px` in a `~640px`-wide viewBox scales down to `< 0.5px` on cards and `< 0.1px` at 48px; `skinNear: 0.70` and `skinFar: 0.35` (further reduced by `phaseProgression: 0.78` → `0.54` / `0.27`) make far limbs ghost-like and make dark torsos (`0.98`) read as floating dots at thumbnail scale; generous horizontal gaps shrink each gymnast relative to the viewBox.
   - *Fixes (bundled with live visibility presets in the review widget):*
     - **Thicker crisp contour outlines:** Bump near-limb/head rim width to `~1.5–1.75px` (`0.95–1.00` opacity, layered cleanly without inner stroke double-blending) and add a subtle `~1.0px` rim (`~0.58–0.64`) on far limbs.
     - **Stronger balanced tonal opacities & gentler progression floor:** Lift `skinNear` (`0.70 → 0.80–0.84`) and `skinFar` (`0.35 → 0.46–0.50`) while preserving clear near-vs-far depth separation; raise `phaseProgression` floor (`entry >= 0.85`, `setup >= 0.91`, `exit >= 0.89`) so outer frames never wash out.
     - **Bolder athletic proportions & tighter chronophotography packing:** Increase limb/head visual weight (`+10–15%` width scales + minimum SVG pixel thickness floor on wrists/ankles) and pack `VT`/`HB` frames ~`12–18%` tighter horizontally using our clean `<mask>` cutouts so every gymnast renders ~15–20% larger inside the same card & 48px thumbnail.
     - **Bolder apparatus strokes & turn notation:** Bump `apparatusStroke` (`0.44 → 0.54`), `arrowWidth` (`1.5 → 1.85`), `twistArrow` (`0.60 → 0.76`), and `1/1` / `½` badge font size (`16–17px`).
3. **True 3D apparatus occlusion (PH front support legs behind horse):**
   - In `PH-II.1` Circle Front Support (Stations 0 & 4), legs physically behind the horse (`-Z`) currently render in front of `apparatus-back`. Support per-limb depth occlusion against the horse strip (and future PB/UB bars) so front support vs. rear support reads unmistakably in 3D.
4. **Flat palm / wrist contact (`handFlat: true`):**
   - Add `handFlat: true` (mirroring `footFlat: true`) so hands flex ~75° flat onto the runway, vault table, floor, or beam during handstands and blocks (`VT-4.32` F0 & F3).

### Speed & Production Optimizations for Scaling (Also in v2.1)
5. **Automated collision-free spacing & `twistArrow` label placement:**
   - Replace manual Playwright trial-and-error nudging of `labelOffset` and flight `tValues` with deterministic quadrant clearance scoring in `arrows.mjs` (auto-placing `1/1` / `½` labels in the clearest open area) and a phase-spacing overlap warning/hint in `validate.mjs`.
6. **Leaner SVG output (~50–60% smaller files):**
   - Round SVG path coordinates to 1 decimal place (`toFixed(1)`) and strictly filter `<mask>` cutout shapes by exact 2D overlap bounds so dense 7–10 frame SVGs shrink from ~230–360 KB to ~90–140 KB with identical visuals and 100% `.kh-mono-mask` safety.

### Ready-to-Run Next Prompt
Used [`skill-redesign/prompts/phase1-v2.1-polish-prompt.md`](prompts/phase1-v2.1-polish-prompt.md) to deliver all v2.1 engine upgrades below.

---

## 4. Phase 1 v2.1 — Silhouette Visibility, Anatomy Fixes & Scaling Automation (Completed)

**Clean-Room & Isolation Verification:** 100% independently generated original artwork strictly inside `skill-redesign/` (zero edits to `src/`, `public/`, `docs/`, `android/`, `package.json`, or `scripts/`; `node scripts/export-agent-context.mjs --check` passes cleanly).

### v2.1 Engine & Quality Upgrades Implemented
1. **Closed-Leg Midline Convergence (`legsTogether: true`) — `skeleton.mjs`, `kinematics.mjs`, `renderer.mjs`:**
   - Added first-class `legsTogether: true` across `BarSwingSegment`, `ParabolicFlightSegment`, `VaultEntrySegment` (all closed phases; `F0` round-off keeps authentic scissor), `PhOrbitSegment` (`form === "circle"`), and `StaticPhaseSegment`.
   - `skeleton.mjs` computes exact anthropometric adduction (`abd ≈ -4.4°` MAG / `-4.9°` WAG) converging knees, calves, and ankles cleanly onto local midline `z = 0` across side, 3/4, and front/back views (skipped automatically whenever `abd > 8°` so straddles remain intact).
   - Removed artificial `±3°` flank leg stagger on PH closed circles, upgraded PH closed circles (`PhOrbitSegment` `form === "circle"`) to full straight-body extended form across flanks (`pitch = ±68°`, `flex = +4°`) and rear support in front of the horse (`roll = -74°`, `flex = +6°`, `arch = +4°` — zero pike), and switched `lLeg`/`rLeg` intra-phase overlap masks to a **`0px` seamless join** whenever `legsTogether` is enabled.
2. **Flat Palm / Wrist Surface Contacts (`handFlat: true`) — `skeleton.mjs`, `kinematics.mjs`, `renderer.mjs`:**
   - Added `handFlat: true` (and `flat: true` hand pins) mirroring `footFlat: true`: wrists dorsiflex cleanly ~75° with flat palms resting flush along runway/vault-table/floor/beam surfaces (`handFlatDrop = 0.026m`, fingers oriented along surface-projected `+thoraxBasis.x`). Enabled on `VT-4.32` `roundoff_hs` (F0) and `table_block` (F3).
3. **True 3D Apparatus Occlusion — `library/apparatus.mjs`, `engine/renderer.mjs`:**
   - `buildPH` (`continuous-strip` and `stations`) emits `occluders: [{ d, paths, zPlane: +bodyDepth * 0.20, bounds }]`.
   - `renderer.mjs` compares each anatomical item's world depth (`item.worldZ < occ.zPlane - 0.02`) and 2D bounds against apparatus occluders, cleanly masking occluded legs behind the horse strip (`0px` cutout with `0.5px` prism-seam seal, zero bleed-through). On `PH-II.1`, Front Support (`0°`/`360°`) legs pass cleanly **behind** the horse strip while Rear Support (`180°`) hips & legs pass **in front of / above** it.
4. **High-Visibility Styling & 3 Live Visibility Presets — `style.config.json`, `renderer.mjs`, `arrows.mjs`, `gallery/pilot.html`:**
   - **Zero-double-blending contour rims (`drawContouredPath`):** Composites opaque strokes (`stroke-opacity="1"`) and scaled interior fills (`fillOp / outerOp`) inside a single `<g opacity="outerOp">` so both near rims (`1.65px @ 0.98`) and subtle far-limb rims (`1.0px @ 0.62`) render razor-sharp in `.kh-mono-mask` with zero muddy inner halo bands.
   - **Bolder athletic volume & 48px floor:** `+13–15%` limb scales, `+8%` head clarity, `minLimbHalfWidthPx` floor (`1.70–1.75px` half-width = `>= 3.4px` SVG diameter on wrists/ankles), gentler `phaseProgression` floor (`entry: 0.86 / setup: 0.92 / core: 1.00 / exit: 0.90`), tighter horizontal chronophotography packing (`VT-4.32`, `HB-II.23`, `PH-II.1`), bolder apparatus (`apparatusStroke: 0.54`, `barRadius: 4.4`), and bolder turn arrows/badges (`16.5px` bold, `×1.18` optical scaling on single Unicode fractions like `½`).
   - **3 live presets in `style.config.json` (`presets` block) + `applyStylePreset()`:**
     - `bold-contour` (**A3 Bold Contour**, new default)
     - `high-contrast-ink` (**A3 High-Contrast Ink**, `2.2px` `1.00`-ink contour for maximum 48px pop)
     - `v2-classic` (**A3 v2 Classic**, previous v2.0 baseline for direct A/B comparison)
5. **Scaling Automation & Leaner SVG Output (~60% Smaller) — `arrows.mjs`, `renderer.mjs`, `validate.mjs`:**
   - **Automated `twistArrow` label placement (`labelOffset: "auto"`):** Evaluates 8 compass quadrants across 2 concentric clearance rings against projected skeleton bone capsules, flight/swing/orbit arcs, twist ribbons, apparatus anchors, and content bounds; both `VT-4.32` (`1/1`) and `HB-II.23` (`½`) now use `"labelOffset": "auto"`.
   - **Automated flight-overlap spacing diagnostics (`validate.mjs`):** Flags unintended torso/head collisions on non-swing flight/entry/orbit frames in 73ms CLI runs while preserving intentional same-bar `BarSwingSegment` overlap fans.
   - **Leaner SVG export (~60% byte reduction, zero `<use>`-in-`<mask>` WebView risks):** 1-decimal coordinate formatting (`toFixed(1)`), mathematically exact relative smooth cubic Catmull-Rom `c`/`s` path encoding, exact polygon-proximity mask pruning (`polysWithinDist`) eliminating diagonal-AABB false positives, and tight per-mask bounding rects.

### v2.1 Verification & Byte-Size Results (Locked `A3 Classic Crisp` · Flat 100%)

| Skill | Frames / Rows | ViewBox (v2.0 → v2.1) | SVG Size Raw (v2.0 → v2.1) | Gzip Size | Max IK Error | Validation |
| --- | --- | --- | --- | --- | --- | --- |
| **`cop-wag-VT-4.32`** | 9f (1 row) | `647×313` → `639×325` | `231.9 KB` → **`58.7 KB` (−74.7%)** | `12.9 KB` | `0.0004` | **PASS** (0 err, 0 warn) |
| **`cop-mag-HB-II.23`** | 7f (1 row) | `611×343` → `571×341` | `223.5 KB` → **`55.6 KB` (−75.1%)** | `11.9 KB` | `0.0000` | **PASS** (0 err, 0 warn) |
| **`cop-mag-PH-II.1`** | 10f (2 rows) | `621×281` → `602×283` | `363.7 KB` → **`92.8 KB` (−74.5%)** | `15.9 KB` | `0.0000` | **PASS** (0 err, 0 warn) |

- **Lossless compaction applied:** Opaque `garment: 1.00` / `hair: 1.00` zero-cut mask elision (cuts ~55–60% of `<mask>` definitions with zero visual change), compact SVG path grammar (dropping leading `0.` and spaces before `-`), integer-pixel `<mask>` cutout paths (`dec = 0`), and clean `data-phase` markup.
- **Full pilot batch (`render-cli.mjs` + `validate.mjs` + `validate.mjs --v2`):** All 10 pilot skills pass with **0 errors, 0 warnings** (`10.3–92.8 KB` raw).
- **All 3 presets verified `.kh-mono-mask` clean (`bold-contour`, `high-contrast-ink`, `v2-classic`):** 0 mask/color errors.
- **Playwright visual inspection (`v2-poc-light.png`, `v2-poc-dark.png`, `v2-poc-light-flat.png`, `v2-poc-preset-high-contrast.png`, `v2-poc-preset-classic.png`):** Verified closed legs, flat palms, 3D PH horse occlusion, auto-placed `1/1` / `½` badges, and full-card + 48×48px legibility across Light & Dark `.kh-mono-mask`.

### Next Step
See **Section 0 (Current Status & Next Step)** at the top of this file.

---

## 4.5. Phase 1 v2.2 — Lossless SVG Compaction, Full 10-Pilot Upgrade & Hard-15 Stress Test (Completed)

### Engine & Size Optimization Upgrades
1. **Combined Lever #1 + Lever #2 + Lossless SVG Compaction (`engine/renderer.mjs`, `engine/validate.mjs`):**
   - **Adaptive straight-limb station pruning (Lever #1):** Uses 5 anatomical rib stations when elbow/knee `< 12°` (preserving deltoid, forearm swell, quad, calf bulge, feet, hands, heads, and full 7-station curves on bent limbs).
   - **Shared `<defs><path id="s*"/></defs>` + `<use href="#s*"/>` (Lever #2):** Hoists every path referenced `>= 2` times (visible limbs + intra/inter-phase `<mask>` cutouts + head fill/rim) once into `<defs>` using identical 0.1px precision (sharper masks + zero duplicate path geometry).
   - **Lossless CSS `<style>` classes + shared `<rect id="w"/>` backdrop + `<mask>` & occluder `<g id="o*">` deduplication:** Eliminates repeated `stroke-linejoin`/`stroke-linecap`/mask rect boilerplate with `0.000` pixel diff; validated in Chromium `.kh-mono-mask` (data URI, HTTP URL, and `<img>`).
   - **Result vs v2.1 (v2.0):** `VT-4.32` `58.7 → 32.2 KB` (−45%, `9.6 KB` gz), `HB-II.23` `55.6 → 29.2 KB` (−47%, `8.7 KB` gz), `PH-II.1` (10f 2-row) `92.8 → 47.0 KB` (−49%, `11.8 KB` gz). (Skipped Lever #3 integer outer coords because Chromium test showed 3.8× higher edge MAE `0.68/255` vs `0.18/255` for only ~18% extra savings.)
2. **Biomechanics & Apparatus Upgrades (`kinematics.mjs`, `apparatus.mjs`, `validate.mjs`):**
   - Polished `VT-4.32` (`board_takeoff` arms `172°`, `roundoff_hs` ¼+¼ torsion, elevated-hip `table_block` at `164°`/`162°` arms), `HB-II.23` (hollow→whip→arch tap-swing & narrower arched double el-grip recatch), and `PH-II.1` (elevated vertical-torso flair front support + `13–15cm` low clearing free hand).
   - Added **PB 3D near-rail occlusion** (`buildPB` emits `pb_near_rail` occluder at `zPlane = +halfGap - 0.04`), **SR splayed suspension straps + buckle collar + multi-station support** (`buildSR`), **spindle-aware PH uncrossed hand-swap** (`PhOrbitSegment`), and **`VaultEntrySegment` `entryStyle: "handspring"`**.
   - Fixed two `validate.mjs` false positives (`(leg separation 180°)` split angle vs twist; `3/2` / `2/1` precedence over parenthetical alternates) and added `<use href="#..."/>` integrity checks.
3. **Full 10-Pilot Migration + 15 Difficult CoP Skills (`skills/pilot/`, `skills/hard15/`, `families/*_v2.json`):**
   - Migrated all remaining 7 v1 pilots (`PH-II.26`, `HB-II.16`, `SR-II.10`, `PB-III.4`, `FX-III.4`, `UB-3.504`, `BB-1.414`) to 7 new reusable `*_v2.json` families (`5.9–61.1 KB`, `0` errors, `0` warnings).
   - Authored 15 hard showcase skills across all 8 apparatuses (`5.7–50.1 KB`, `0` errors, `0` warnings), including floor pike twists (`FX-II.48`, `FX-III.36`, `FX-4.605`), PH handstand & 1/1 spindle (`PH-II.51`, `PH-II.35`), SR inverted cross & Azarian to inverted swallow (`SR-II.4`, `SR-II.120`), Biles II & Handspring front pike 3/2 (`VT-4.62`, `VT-109`), Belle piked & Diamidov (`PB-II.48`, `PB-II.28`), Kolman & Gaylord piked (`HB-II.89`, `HB-II.78`), Nabieva/Derwael (`UB-5.610`), and Switch Ring Leap (`BB-2.505`).

---

## 4.6. v2.2 Visual Quality & Workflow Audit → Approved v3 Pipeline Plan (`V3_PIPELINE_PLAN.md`)

User visual review of the 25 v2.2 skills flagged that while **VT** and **FX** looked decent, many **HB, UB, PB, PH, SR, and BB** skills had severe accuracy failures and 20 skills took far too long and too many tokens. Deep inspection of all 6 diff sheets, raw CoP media dimensions, catalog counts (`1,306` total entries: `733` MAG `.svg`, `536` WAG `.webp`, `37` missing `skillImagePath`, ~`22` shorthand-only SVGs), and failing JSON specs confirmed three root causes:

1. **Unreadable original references:** Raw MAG CoP SVGs carry tiny intrinsic `width`/`height` (`88×54` to `121×58` pt), so `<img style="max-width:100%">` and 15-up contact sheets rendered vector art as ~90×55px blurs; WAG `.webp` files (`UB_3.504`, `UB_5.610`) had stray 1px PDF table borders and huge vertical row gaps shrinking gymnasts to ~40px tall. Vector-scaling SVGs to 900px immediately exposed missed 2nd rows (`PB-II.28`), supine vs prone inversion (`SR-II.120`), missing feet-on-bar sole circles (`UB-5.610`), single-bar over-bar releases (`HB-II.78`, `HB-II.89`), and sideways circle/flair-to-HS rises (`PH-II.51`).
2. **Non-VT/FX kinematic & semantic gaps:** Authors bypassed kinematics on non-VT/FX and hand-typed 140–295 lines of raw `StaticPhaseSegment` Euler angles (`PH-II.51`, `PB-II.28`, `SR-II.120`, `BB-2.505`), lacking upper-arm hang pins (`PB`), sole-circle foot+hand pins (`UB`/`HB`), single-bar bar-dot sequence layout (`HB`/`UB`), 1-arm pirouette / PB swing / PH handstand / Ring transition segments, semantic `supine`/`prone` facing validation, and verified dance leap poses (`BB`).
3. **Monolithic single-agent bottleneck:** Running one Frontier XHigh conversation across 30–50 sequential turns with 4,000+ lines of engine code in context burned ~5M–10M tokens and 30–60 min per 20 skills.

**Approved v3 Solution:** See [`V3_PIPELINE_PLAN.md`](V3_PIPELINE_PLAN.md) — replaces the monolithic loop with a **4-stage `run_workflow` pipeline** (`prep-references.mjs` → parallel `flash` Reference Analysts → 1-turn stateless `flash_lite`/`flash` Spec Authors fed a 90-line `DSL_CHEATSHEET.md` → deterministic CLI + semantic validator → independent parallel `flash` Vision Critics with selective escalation and `ESCALATE_ENGINE` circuit breaker).

---

## 4.7. Phase 1.5 v3 — Pipeline Implementation & 18-Skill Benchmark Results (Completed)

- **Components Built:**
  - `prep-references.mjs` (11s for 25 skills + 7 crisp 2×2 sheets), `cluster-catalog.mjs` (`1,306` CoP entries → `1,250` ok [`106` Tier A, `1,144` Tier B], `37` skip-missing, `19` skip-shorthand), upgraded `capture-diff.mjs` (4/page, 185px stage, crisp refs) & `build-review-widget.mjs` (900px crisp refs), `skill-redesign/.gitignore`.
  - Non-VT/FX engine primitives (`PbSwingSegment`, `PirouetteSegment`, `PhHandstandSegment`, `RingTransitionSegment`, `BarSwingSegment` `sole-circle`/`stalder`, `VaultEntrySegment` `tsukahara`, `pins.lUpperArm`/`rUpperArm`, `getBodyFacing()`, declarative `facing`, `sampleKeyPoses` named `pose` expansion, CW/CCW `somersaultDeg` sign auto-normalization, `HB`/`UB` `single-bar-sequence` + Low Bar context, realistic `SR` cable convergence, 21 new verified base poses, semantic/fact-sheet checks in `validate.mjs`, `DSL_CHEATSHEET.md`).
  - `skill-redesign/workflow/run_batch.py` (`run_workflow` orchestrator with bounded parallel waves, rollback-on-CLI-fail, and cached `ReferenceFactSheet`s).
- **18-Skill Benchmark Run Telemetry (`run_batch.py`):**
  - Stage 0–1 (Prep + 5 parallel `flash` Ref Analysts): `18/18` fact sheets extracted cleanly and cached.
  - Stage 2 (1 Tier A `flash_lite` + 17 Tier B `flash` Spec Authors): `16/18` CLI PASS (`12/18` first-pass on Turn 1!).
  - Stage 3–4 (Independent `flash` Critics + Fix R1): 11 of 15 Fix-R1 skills completed cleanly before hitting the 900s cap & Flash 429 burst quota (`2,424,289` total tokens: `1,025,134` in, `975,637` out, `423,518` cache read — ~100% Flash/Flash-Lite, zero Pro/XHigh spend during workflow!).
  - **Root causes identified & fixed immediately post-benchmark:** (1) `DSL_CHEATSHEET.md` lacked joint angle sign conventions & `camera: { yaw, pitch, scale }` and `sampleKeyPoses` did not expand named `pose` strings, causing 4 skills to flip `lHip`/`somersaultDeg` signs; (2) 18 simultaneous Flash calls triggered burst 429s + high thinking-token burn → added `max_concurrency=5` wave throttling, rollback-on-CLI-fail, and concise-reasoning guidance in `run_batch.py`, plus `ParabolicFlightSegment` CW/CCW sign auto-normalization and `sampleKeyPoses` named-pose expansion in `kinematics.mjs`.
- **Final Verified State (All 25 Showcase Skills):**
  - `pilot/` (10 skills): `10/10` PASS, `0` errors, `0` warnings (`5.9–96.3 KB`, `maxIK <= 0.0201`).
  - `hard15/` (15 skills): `15/15` PASS, `0` errors, `0` warnings (`10.0–55.3 KB`, `maxIK <= 0.0206`).
  - Interactive review widget (`skill-review-v3.html`): verified `height=421px (<= 450px)`, `orig=OK`, `mask=OK (10.3% ink)`, `raw=OK`, `0` console errors.

---

## 5. Workflow Retrospective Log

| Date / Run | Friction Found | Fix Applied |
| --- | --- | --- |
| 2026-12-28 (Chats 1–2) | Skipped clean-room/density/multi-variation checks and 3-skill gate; Pilot v1 (~10.4M tokens) was rejected | Locked clean-room + CoP-density + continuous kinematics engine + 1–3 skill stress-test gate in `kohei-skill-redesign/SKILL.md` |
| 2026-12-28 (Chats 2–4) | Rebuilt `capture.mjs` and one-off inline review widgets 3× each; 57 screenshot reads across 4 chats | Added reusable `.agents/skills/kohei-skill-redesign/scripts/{preflight,capture-diff,build-review-widget}.mjs` |
| 2026-12-28 (Chats 3–4) | Repeated PowerShell `ParserError` on inline `node -e` regex/HTML strings | Added Windows `pwsh` hygiene rule in `SKILL.md` (use `.mjs` scripts instead of inline `node -e`) |
| 2026-12-28 (Chats 3–4) | Manual continuation prompts required after every chat | Added live **Section 0 (Zero-Prompt Handoff)** + mandatory post-run retrospective step in `SKILL.md` |
| 2026-12-28 (v2.2 Run) | `validate.mjs` flagged `(leg separation 180°)` and parenthetical `(Cuervo ... 1/1)` as twist mismatches; `build-review-widget.mjs` only supported a single `--dir` with wrapping tabs on 25 skills; `build-review-widget.mjs` emitted `style="mask-image:url("...")"` via `JSON.stringify` (unmatched double quotes broke Kohei Mask) and `--verify` didn't assert visible mask pixels | Fixed `validate.mjs` twist regex & precedence; added `--dirs` group tabs + compact selector dropdown, switched Kohei Mask styling to DOM `el.style.maskImage`, and added computed CSS + painted ink-pixel verification to `build-review-widget.mjs --verify` |
| 2026-12-29 (v3 Plan Audit) | Raw MAG CoP SVGs had ~90×55pt intrinsic dimensions (`max-width:100%` never scaled them up) and WAG WebPs had 1px PDF borders + multi-row gaps, making originals unreadable; non-VT/FX skills lacked primitives & fell back to 200-line raw Euler guesses in a slow monolithic XHigh loop | Authored and locked [`V3_PIPELINE_PLAN.md`](V3_PIPELINE_PLAN.md) (900px vector SVG + border-strip WebP preprocessor, missing non-VT/FX primitives & semantic validators, parallel tiered `run_workflow` pipeline, skip rule for missing/shorthand-only entries) for immediate implementation in next chat |
| 2026-12-29 (v3 Impl & Benchmark) | `prep-references.mjs --json` leaked `SHEET ...` to stdout; Flash authors guessed wrong `lHip` pike signs, `camera` keys, and positive `somersaultDeg` on `CCW` flights because `DSL_CHEATSHEET.md` omitted sign rules and `sampleKeyPoses` didn't expand `pose` strings; 18 unthrottled parallel Flash agents triggered HTTP 429 quota bursts and failed candidates overwrote valid JSON on disk | Silenced `SHEET` logs under `--json`; auto-normalized `somersaultDeg` sign for explicit `CW`/`CCW` and added named `pose` expansion in `sampleKeyPoses` (`kinematics.mjs`/`resolve.mjs`); added exact joint-sign + camera rules to `DSL_CHEATSHEET.md`; added `max_concurrency=5` wave throttling and rollback-on-CLI-fail in `run_batch.py` |
| 2026-12-29 (User v3 Visual & Quota Review) | (1) Arms bent unnaturally (`65–135°`) on PB, SR, and PH because hardcoded `supportH = 0.46–0.47m` / close `thoraxOff` sat inside straight-arm reach (`0.577m` MAG) and `validate.mjs` lacked a straight-arm check; (2) dashed `flightArc` / `swingArc` trajectories cluttered diagrams that had none in the original CoP; (3) `run_batch.py` spawned 42 cold `flash` agents (`63` turns) burning `2.42M` tokens (`975k` thinking/output!) on 18 skills & hit shared Gemini HTTP 429 quota | Recorded hard rules in Section 0, `SILHOUETTE_SPEC.md`, `DSL_CHEATSHEET.md`, and `SKILL.md`: derive straight-arm `supportH`/ring reach dynamically + add `elbowAngle <= 18°` validator gate; default to **zero** trajectory arrows unless present in original CoP; pivot Phase 2 from 1-agent-per-skill bespoke `flash` authoring + Critic loops to verified parameterized `families/*_v3.json` + batched `flash_lite` tagger (8–10 skills/reused agent) + 0-token Node compiler |
| 2026-12-29 (v3.1 Fix + Base-24 Batch) | Tilted/twisted 2-hand supports (`PhHandstandSegment`, `PhOrbitSegment` quarter-spindle, `tsukahara` block) bent one arm when shifting thorax strictly vertically because shoulders sat at different heights; family-generator spread order (`...makeRow(...)`) accidentally overwrote `fam.id` | Added exact 2-hand equal-reach bisector solve (`balanceTwoHands: true`) in `solveStraightArmPelvis()` (`skeleton.mjs`) + hard `elbowAngle <= 18°` gate in `validate.mjs`; built 23 reusable `*_v3` families & 24 foundational base skills (`skills/base24/`) with 0-token deterministic authoring and 1 visual QA polish round (`49/49` total skills PASS) |
| 2026-12-29 (Base-24 User Audit → v3.2 Plan) | Authoring 24 new families in one bulk script and eyeballing 4-up medium-res QA sheets missed 18 real domain defects: HB/UB forward-vs-backward rotation inversions (`HB-IV.1`, `UB-5.108`), reversed BB turn (`BB-3.101`), backward handstand palms (`FX-I.19`), VT arms piercing vault table (`VT-301`, `VT-1.40`), bent sole-circle knees (`UB-5.108`), wrong BB lead leg (`BB-2.101`), `minFrames=6` frame bloat shrinking multi-row SVGs (`PB-II.1`, `UB-2.201`, `UB-6.104`), PB bottom connecting bar (`PB-II.7`), over-stripped direction arrows (`PH-II.7`), wrong `PB-III.97` cast sequence, flat SR straddle camera (`SR-II.1`), and rigid 90° SR front lever arms (`SR-II.13`) | Documented all 18 findings + v3.2 workflow overhaul in `PROGRESS_AND_POSTMORTEM.md`, `SILHOUETTE_SPEC.md`, `DSL_CHEATSHEET.md`, and `SKILL.md`: shift to 1–2 apparatuses per round with high-res 2–3-up QA + mandatory 5-line pre-authoring micro-spec + 5 new deterministic validator gates (body-frame rotation & momentum continuity, handstand palm direction, apparatus penetration, straight-leg check, CoP-matched frame count) |
| 2026-12-29 (v3.2 Guardrails + Round A) | (1) `solveFootPin` always added world `[0, +footFlatDrop, 0]`, breaking radial sole circles at bottom/top of bar; (2) `sole-circle` `arch: -6°` shortened chord and folded elbows 27°; (3) `renderSwingArc` silently ignored `anchor`/`startAngle`/`endAngle` keys (defaulting to `highBar` `-150°→-45°`); (4) `validate.mjs` crashed printing `res.viewBox.width` on resolution failure | Added `surfaceNormal` to `solveFootPin`, exact Law-of-Cosines `sole-circle` triangle (`defaultArch: 0`, `IK err=0.0000` straight knees & elbows), `pivot ?? anchor` / `startDeg ?? startAngle` fallback in `renderSwingArc`, safe `res.viewBox` formatting in `validate.mjs`, all 5 v3.2 validator gates, streamlined `build-review-widget.mjs`, and completed Round A (`HB-IV.1`, `UB-2.201`, `UB-5.108`, `UB-6.104`) with 2-up high-res QA |
| 2026-12-29 (v3.2 Rounds B + C) | `prep-references.mjs` overwrites `cache/refs/sheets/refs-*.png` across calls; at `twist=90°` on PH, `hipTwist=-34°` aimed the scissor back leg along `-X` inside the horse; BB leap `anchor` shifted `takeoff` right beneath `split_apex` | Completed all remaining 14 `base24/` skills (Round B: `FX-I.19`, `VT-301`, `VT-1.40`, `BB-2.101`, `BB-3.101`, `BB-5.202`; Round C: `PB-II.1`, `PB-II.7`, `PB-III.97`, `PH-I.1`, `PH-II.7`, `PH-III.1`, `SR-II.1`, `SR-II.13`) — `24/24` PASS (`0` err, `0` warn, high-res 2-up QA verified) |
| 2026-12-29 (User QA on `base24-v32`) | 13 specific defects remained: systemic flat-palm direction mismatch (`FX-I.19`, `VT-201`, `VT-1.40`), reversed `PB-II.1` arrow, `PB-III.97` / `PH-I.1` / `PH-II.7` pose fidelity & `PH-II.7` bent hover arm, `SR-I.1` F4 grip width, `SR-II.1` over-wide straddle, `BB-2.101` lead leg / back knee / unpointed airborne feet, `BB-3.101` lead leg & turn direction, extra frames on `VT-201` / `FX-4.101`, `UB-5.108` F0 bar context | Logged exact 13-skill fix list & 4 new guardrails (400% flat-palm zoom audit, airborne pointed-foot check, PH non-pinned arm check, explicit arrow & left/right micro-specs) in `PROGRESS_AND_POSTMORTEM.md` Section 0 |
| 2026-12-29 (v3.3 13-Fix Round) | (1) `solveArmFK`, `solveHandPin`, and `validate.mjs` all projected `+thoraxBasis.x` (chest forward) instead of dorsal wrist-extension axis (`arm.upperBasis.x` / `-thoraxBasis.x`), flipping ALL handstand & vault-block palms 180°, and `buildArmShape` dropped `wristHeel` below `pContact` like a boot; (2) `validate.mjs` skipped PH `hover`/`isFreeHand` arms (hiding `61.5°` on `PH-I.1` & `104.8°`/`104.5°` on `PH-II.7`, plus `25°–54.4°` on untouched `PH-III.1`); (3) `pose: "arabesque"` leaked `lFootFlat: true` onto airborne trailing feet; (4) `SR-I.1` side-view hid Z-only `ringHalfGaps` spread | Fixed wrist-extension flat palms + flush palm silhouette (`skeleton.mjs`, `renderer.mjs`, `validate.mjs`), added airborne pointed-foot & PH hover-arm validator gates, fixed all 13 `base24/` skills (`13/13` PASS, `0` err, `0` warn, 400%+ zoom + 2-up high-res QA + `base24-13fixes-review.html` verified); added `twist: 32` + `ringHalfGaps[3]: 0.46` on `SR-I.1` |
| 2026-12-29 (v3.3 Round 2 — 8 Notes) | Changing `FX-I.19` `twist` to `0` left `pins.lHand/rHand` Z signs crossed (hiding near arm); `PH` `continuous-strip` always drew paired pommels right over end-of-horse hands; `SR-II.1` `abd: 22` tucked legs inside rings; `PB-III.97` lacked airborne release frame before upper-arm catch | Swapped `FX-I.19` pin Z signs, added `pommelOffsets`/`showPommels` to `buildPH`, added `cast_flight` to `PB-III.97`, flipped `PH-I.1` scissor to start on LEFT (locked as rule in `SKILL.md`), tuned `SR-II.1` `yaw: 80`/`abd: 36`, bent `BB-2.101` bottom-row F2 right knee, fixed `BB-3.101` starting arms & F2/F4 (`lLeg` untouched), removed unused UB low bar on `UB-5.108` (`8/8` PASS, `0` err, `0` warn) |
| 2026-12-29 (v3.3 Round 3 — 4 Final Notes) | `PH-I.1` lifted one hand on peaks & spread too wide; `PH-II.7` F2 weighted wrong arm (`lHand` instead of perpendicular `rHand`); `SR-II.1` `yaw: 80` felt too front-facing vs L-sit; `BB-2.101` bottom-row F2 was still anchored to beam & under-bent | Pinned both hands on pommels on `PH-I.1` & narrowed peaks (`abd: 46` on straddles for horse clearance); weighted `rHand` perpendicular + `lArm` free next to body on `PH-II.7` F2; matched `SR-II.1` row 2 to `yaw: 18`, `abd: 46`; made `BB-2.101` bottom-row F2 airborne (`y=2.38`, `rKnee: 108`, both feet pointed); locked all rules in `SKILL.md` (`4/4` PASS, `0` err, `0` warn) |
| 2026-12-29 (v3.3 Round 4 — `PH-I.1` F3) | At `twist: 90`, `lHip/rHip` `flex` pointed toward `+Z` viewer instead of X–Y plane, keeping hips low and right leg off horizontal | Set `scissor_right_peak` to `twist: 18`, `pitch: -44`, `pos.y: 1.94`, `rHand` pinned on `pommelL`, `lArm` straight free in air (`lSh: [108, 32, 0]`), `lLeg` vertical (`132°`), `rLeg` near-horizontal (`42°`); `PASS`, `0` err, `0` warn |
| 2026-12-29 (v3.3 Round 5 — `PH-I.1` F1 Mirror) | Needed symmetrical high-hip peak with lifted arm & horizontal leg on F1 (`scissor_left_peak`) to lock as canonical scissor template | Mirrored F1 (`pitch: 44, twist: 162, pos.y: 1.94, lHand→pommelR, rSh:[108,32,0] free, lHip:[42,12,0], rHip:[132,16,0]`); locked exact `ph_scissor_v3` peak template in `SKILL.md` for all future scissors (`PASS`, `0` err, `0` warn, `IK err=0.0000`) |
| 2026-12-29 (v3.3 Engine Fix — Far Shorts Cutout Bug) | When a MAG far leg swung toward camera (`leg.z > shorts.z`), `far_legSkin` sorted in front of its OWN `far_shorts` and punched a 100% transparent hole through the shorts via `<mask>` (shrinking thighs to floating grey sticks) | Fixed `renderer.mjs`: set `shorts.z = Math.max(shorts.z, leg.z) + 0.004` and explicitly skip self-masking when `cur.kind === 'shorts' && front.kind === 'legSkin' && cur.id === front.id + '_shorts'`; all 8 MAG `base24/` skills pass (`0` err, `0` warn, `-0.3%` to `-2.6%` smaller SVGs!) |
| 2026-12-29 (`base24_b2` Batch) | `PhOrbitSegment` hover-hand clamp used `maxReach = 0.94` and non-unit `[0.85, -0.25]` (`len=0.886`), forcing `36–54°` bent PH hover elbows; `swingArc` uses Y-up math (`-156→-28` = bottom CCW, `42→-42` = right CW); `SR` `swingArc` `pivot` requires `[x,y,z]` coords rather than `s1.ringMid`; `FX-I.2` V-sit needed `straightArms: "up"` (not `"down"`) | Fixed `PhOrbitSegment` reach clamp in `engine/kinematics.mjs` (`maxReach = 0.995`, unit `[0.968, -0.25]`), authored & visually verified 24 new high-reuse base skills (`skill-redesign/skills/base24_b2/`, `24/24` PASS, `0` err, `0` warn, `IK err=0.0000`) across 4 apparatus-gated rounds with `base24-b2-review.html` |
| 2026-12-29 (`base24_b2` 19-Fix Rework) | User review flagged 19 issues rooted in 5 systemic mistakes: (1) assuming `twist=0` for `CCW` instead of tracing hair/chest + leading side (`HB-I.1`, `SR-I.31`, `SR-IV.1`); (2) PB `pitch` sign (`+36` back vs `-36` forward) & truncated side-dismount rails (`PB-I.1/I.5/IV.1`); (3) PH hand-zone placement (`PH-II.13`, `PH-II.25`) & using `flex` instead of `abd+roll` on `twist=90` scissors (`PH-I.25`); (4) single vs 2-segment `SR-I.25` arrows + Y-up top arrows (`FX-III.2`); (5) crowded `UB-1.101`/`UB-2.305`, `BB-4.103` scale/turn sign, and unpinned `BB-4.107` arm | Fixed all 19 skills (`24/24` PASS, `0` err, `0` warn, high-res 3-up QA + `base24-b2-v2-review.html` verified) and locked all 6 guardrails in `DSL_CHEATSHEET.md`, `SKILL.md`, and `PROGRESS_AND_POSTMORTEM.md` |
| 2026-12-29 (`base24_b2` v3 Polish) | Follow-up 15-skill polish: V-sit needed reclined `-18°` torso with hands behind hips (`FX-I.2`); clear-hip/free-hip circles need tight `radius: 0.58–0.62` so hips hug bar (`HB-III.13`, `UB-2.305`); PH flat end circles need horizontal `orbitArrow` (not vertical `swingArc`); SR arrows should sit cleanly **between** frames; PB/SR transitions need exact intermediate frames (`SR-I.31` F4, `UB-1.101` jump-reach F1); `UB-5.105` free LB context removed & arrow placed after F0 | Fixed all 15 skills (`24/24` PASS, `0` err, `0` warn, `IK err=0.0000`, 5 high-res 3-up QA sheets + `base24-b2-v3-review.html` verified) |
| 2026-12-29 (`base24_b2` v4 Polish) | `BarSwingSegment` places the *pelvis* at `radius` below bar so free/clear-hip circles never hug bar; switched `HB-III.13` & `UB-2.305` to explicit straight-arm `StaticPhaseSegment`s with `pelvis` ~0.2m from bar (`lHip: 82–96°`); added `showPivotDots: false` option to `buildUB` (`library/apparatus.mjs`); rebuilt `PH-I.25` peak from `ph_scissor_v3`, flipped `PH-II.13` `orbitArrow` (`160→-120`) + free `lHand`, elevated `PH-II.25` camera, fixed `SR-I.25` inter-frame arrows, `SR-IV.1` back swing (`twist: 180`), `BB-4.103` `lLeg` right spread, `BB-4.107` back-facing cartwheel (`twist: -90`), and `PB-I.1` hands/bent arms | Fixed all 12 skills (`24/24` PASS, `0` err, `0` warn, `IK err=0.0000`, 4 high-res 3-up QA sheets + `base24-b2-v4-review.html` verified) |
| 2026-12-29 (`base24_b2` v5 10-Fix Polish) | Guessing 3D joint signs from prose led to repeat misses on `FX-I.2` (`pelv.y=0.06m`), `BB-4.103`/`BB-4.107` inverted `lHip`/`rHip` X-sides, `UB-2.305` (`straightArms` pushing `pelv` 0.58m from bar + over-piked `84–96°`), `FX-III.2` linear-pitch `/^\` tent, `PH-II.13` front/rear order, and `SR-IV.1` inverted hanging pitch | Printed exact 3D joint coordinates (`pelvis`, `shoulders`, `hands`, `ankles`, `chest`) before rendering, fixing all 10 requested skills (`1, 2, 9, 10, 12, 14, 18, 19, 21, 22`: `24/24` PASS, `0` err, `0` warn, `IK err=0.0000`, high-res QA + 10-skill `base24-b2-10fixes-review.html` verified) |


