# Skill Redesign Authoring & Migration Checklist

Quick operational reference for authoring new skills or migrating `v1` pilot skills to `v2.x` kinematics. For full visual rules see `skill-redesign/SILHOUETTE_SPEC.md`; for architecture see `skill-redesign/WORKFLOW.md`.

## Existing Reusable Kinematic Families (`skill-redesign/families/*_v3.json` & `*_v2.json`)
Always reuse via `"extends": "<family_id>"` + compact overrides before creating a new family:
- **v3 Foundational Base Families (23 verified straight-arm, clutter-free templates):**
  - **FX:** `fx_hold_v3` (floor handstand/holds/scales 2s), `fx_salto_fwd_v3` (forward salto tucked/piked + front support), `fx_salto_bwd_v3` (backward salto tucked/piked/triple), `fx_leap_v3` (WAG floor dance leaps & jumps incl. front-lying-support landings), `fx_turn_v3` (WAG floor pirouette, scale, illusion & wolf turns), `fx_acro_v3` (floor handsprings, flysprings, flic-flacs, round-off, walkovers & aerials), `fx_hs_turn_v3` (handstand turns & back-roll/walkover-to-HS turns), `fx_arabian_v3` (single & double Arabians), `fx_circle_flair_v3` (MAG floor non-spindle circles & flairs), `fx_russian_v3` (MAG floor Russian wendeswings 360°–1080°+).
  - **PH:** `ph_scissor_v3` (forward/backward scissor), `ph_cross_circle_v3` (cross-support circles on end), `ph_travel_v3` (side-support travel circles + optional 1/4 turn).
  - **SR:** `sr_static_support_v3` (L-sit / straddled L-sit / support holds 2s), `sr_lever_hold_v3` (front/back lever hanging scales 2s), `sr_uprise_v3` (forward uprise swing to straight-arm support).
  - **VT:** `vt_handspring_v3` (forward handspring), `vt_tsukahara_v3` (handspring sideways 1/4 turn / Tsukahara), `vt_yurchenko_v3` (round-off flic-flac repulsion / Yurchenko).
  - **PB:** `pb_support_hold_v3` (L-sit / support holds on rails 2s), `pb_swing_hs_v3` (straight-arm swing to handstand), `pb_upper_arm_v3` (cast to upper arm hang), `pb_dismount_side_v3` (side/end-of-bars support salto dismounts), `pb_dismount_hang_v3` (hang-on-end backward salto dismounts), `pb_support_salto_v3` (support-swing fwd/bwd saltos to UA/support/HS/hang), `pb_giant_v3` (giant swing backward variants), `pb_felge_v3` (backward CCW & forward CW Felge variants), `pb_uprise_v3` (forward/backward uprise & backward roll from upper arm).
  - **HB:** `hb_giant_v3` (single-bar 360° backward/forward giant with CoP direction arrows), `hb_dismount_v3` (tap-swing forward/backward salto dismount).
  - **UB:** `ub_cast_hs_v3` (cast to handstand + optional 1/2 turn / straddle with LB context), `ub_sole_circle_v3` (sole circle backward on HB with LB context), `ub_flyaway_v3` (tucked/piked/stretched flyaway dismount with LB context).
  - **BB:** `bb_leap_v3` (side-view split leap forward), `bb_turn_v3` (side-view 1/1 turn in passé), `bb_acro_v3` (side-view flic-flac with flat-palm straight-arm handstand).
- **v2 Showcase Families:** `vt_yurchenko_v2`, `hb_tkatchev_v2`, `hb_tkatchev_straight_v2`, `ph_circle_flair_v2`, `ph_spindle_v2`, `sr_support_hold_v2`, `pb_moy_v2`, `fx_double_back_v2`, `ub_pak_v2`, `bb_ro_mount_v2`.

## Segment Selection Guide (`engine/kinematics.mjs`)
- **`BarSwingSegment`** — HB/UB/PB circular bar swings, taps, giants, releases. Set `allowOverlap: true` for tight tap-swing fans separated by `interPhaseMaskGap`.
- **`ParabolicFlightSegment`** — Vault post-flight, FX tumbling, HB/UB release flight, dismounts. Pass continuous unwrapped state from previous segment; enforce monotonic `CW`/`CCW` pitch and `twistDeg`.
- **`VaultEntrySegment`** — Round-off → springboard → back-handspring/block entry. Enable `handFlat: true` on handstand/block phases and `legsTogether: true` on closed phases.
- **`PhOrbitSegment`** — Pommel Horse circles (`form: "circle"`, `legsTogether: true`) and flairs (`form: "flair"`, wide straddle + low free hand via `pinGripStyle: "hover"`). Supports `spindleDeg`.
- **`StaticPhaseSegment`** — Anchored holds (SR iron cross/maltese, FX V-sit, BB scale), landings, hangs. Add `holdBadge` when `2s` is required by `nameEn`.
- **`MultiRowComposer` (`rows`)** — Required whenever one original CoP entry depicts multiple variations stacked together (e.g., circle + flair).

## Anatomy & Depth Flags Checklist
- `legsTogether: true` — Required on all closed-leg phases (straight saltos, twists, bar swings, PH circles, stuck landings). Do **not** set on straddles, splits, scissors, or flairs.
- `handFlat: true` — Required on flat supporting palms (runway round-off handstand, vault table block, floor/beam handstands).
- `footFlat: true` — Required on planted landings, springboard stand, and standing mounts. On **VT**, anchor landing `feetMid` to `y = 0.14` (`matH` in `library/apparatus.mjs`) so soles rest flush on top of the landing mat rather than sinking into `y = 0`.
- **Athletic flat-foot landing lock (all apparatus):** Every floor landing (`FX`, `VT`, `PB`, `HB`, `SR`, `UB`, `BB`) must combine shoulders slightly forward over the legs, knees bent ~44–48°, AND feet dead parallel to the ground (`|toe.y - ankle.y| < 0.02m`). Until `skeleton.mjs` projects `footFlat` onto world horizontal `[x, 0, z]`, use `pitch: +20°` (mod 360), `lHip/rHip: [50, 0, 0]`, `lKnee/rKnee: 46`, `lFootFlat: false, rFootFlat: false, lFootAngle: 97, rFootAngle: 97, allowBentLegs: true`.
- **Aerial salto direction & kip/cast continuity:** Include a curved rotation `swingArc` on aerial saltos (Jaeger, double backs, double layouts). Include an intermediate pull/flying frame between under-rail hang/pike and upper support/handstand on PB glide kips, casts, and PB backward giants.
- **Apparatus penetration & PB upper-arm support:** Enforce zero apparatus penetration on every phase across all apparatus: non-hand body segments (torso, head, thighs, shins) must never cross or touch a steel HB/UB bar (`dist >= 0.08m`), and airborne PB phases must stay cleanly above `railY` unless outside `±railHalfGap` in `z`. On PB upper-arm support phases, position upper arms/armpits horizontally ON TOP of the rails (`shoulder.y ≈ railY + 0.12`, `elbow.y >= railY + 0.04`) rather than hanging between them.
- `pinGripStyle: "hover"` — Required on PH lifted free hands clearing a pommel so fingers stay extended instead of curled fists.
- **PH mixed 1-pommel + 1-horseTop end poses** — Keep `camera.yaw: 0` and add `offset.z: 0.08` on the `horseTop` hand pin (`y=1.15`) so positive `camera.pitch` (which brings the higher `pommelR` at `y=1.27` closer to the camera) does not push the lower arm behind `torso.z - dTorso` into faint `class="fs"` (`0.35`) shading.
- **3D apparatus occlusion** — Confirm `library/apparatus.mjs` emits `occluders` (`{ d, paths, zPlane, bounds }`) when limbs pass behind solid apparatus (e.g., PH front support, PB near rail `pb_near_rail`).
- **Inverted hand-pin polarity (`pitch ≈ ±180°, twist = 90°`)** — `rotPitch(180) * rotTwist(90)` flips world X, so right shoulder maps to `+X` (`pommelR`/`ringR`) and left shoulder maps to `-X` (`pommelL`/`ringL`), opposite of upright `pitch = 0°`.
- **Multi-directory review widget** — Use `build-review-widget.mjs --dirs pilot,hard15 --all --verify` to bundle multiple skill directories with group filter tabs and a compact dropdown selector (`<= 450px` height).
- **`labelOffset: "auto"`** — Always use `"auto"` on `twist` first; only override manually if the screenshot still shows a real collision.
- **BB custom mounts, rolls, prone spins & turns (`bb-custom-20`):**
  - *End-on mounts to rear support*: Start Frame 1 on the left (`-X`) side of `s0` reaching onto the beam, and place the final rear-support pelvis touching the beam top (`y ≈ 1.35`).
  - *Zero floating & zero head-through-beam on rolls/sits*: Verify solved `pelvis.y ≈ 1.31–1.34` on sits/prone frames, `thorax.y ≈ 1.31` on back-roll contact frames, and `headCenter.y >= 1.30` on all inverted shoulder/neck-stand roll frames.
  - *Prone horizontal spins*: Verify `lSh.y ≈ rSh.y` and `chest.y < -0.75` on every spinning frame so the stomach stays on the beam/floor.
  - *Non-crossing hand pins on sideward rolls*: Keep `lHand` left (`-X`) and `rHand` right (`+X`) across flanking/inverted frames (`pole.z < 0` on near-beam arm).
  - *Cartwheel & round-off handstand pins*: Use negative twist (`0 -> -90 -> -158 -> -180`, matching `cop-wag-BB-4.107`) with centered symmetric hand pins (`rHand: station - 0.13`, `lHand: station + 0.13`).
  - *Bent-arm hand pins & hand-to-foot grasp turns*: Pass explicit `pole` vectors whenever FK default pole bends elbows downward/backward; pin `lHand`/`rHand` directly to solved foot coords (`dist < 0.03m`) while keeping foot ~0.25–0.30m clear of head.
  - *Back-attitude / ring turns & twist labels*: Show core frames in alternating side profiles (`|Δtwist| <= 150°`) and position `twistArrow` labels clearly clear of figures.
  - *Cartwheels / half-cartwheels (pure side abduction)*: Use `lHip/rHip: [0, abd, 0]` (never sagittal `±flex`) during `±45°`/`±135°` oblique turns so legs never cross in Z and invert shading.
- **Extra apparatus locks:**
  - *HB/SR facing*: `CCW + twist: 180` = back-leading back uprise; `CCW + twist: 0` = chest-leading backward giant/forward swing.
  - *PH scissors (`ph_scissor_v3`)*: Start legs LEFT when possible (`F0` left peak `pitch: 44`, `twist: 162`, `pos.y: 1.94`, `lHand->pommelR`, `rSh:[108,32,0]` free, `lHip:[42,12,0]` horiz, `rHip:[132,16,0]` up; `F1`/`F3` straddles `twist: 90`, both hands on pommels, `abd: 46`, near leg LEFT on `F1` / RIGHT on `F3`; `F2` right peak `pitch: -44`, `twist: 18`, `pos.y: 1.94`, `rHand->pommelL`, `lSh:[108,32,0]` free, `lHip:[132,16,0]` up, `rHip:[42,12,0]` horiz).
  - *PB side dismounts*: `xEnd >= 4.25` past landing, oblique camera (`yaw: 14, pitch: 8`), front-side landing `z`.
  - *SR straddles*: Legs clearly outside rings/straps, camera `yaw ~18°`.

## Phase 2 Batch Scaling Notes
1. Pre-cluster `public/data/cop-{mag,wag}-2025.json` deterministically by `apparatus + elementGroup + normalized nameEn`.
2. Reuse family templates with `extends` + minimal modifier JSON (~150–250 output tokens/skill).
3. Run `preflight.mjs` across each batch before any visual capture; inspect compact contact sheets only for newly authored families and validator-flagged outliers.

## `PROGRESS_AND_POSTMORTEM.md` Section 0 Handoff Template
Keep this exact compact block at the top of `skill-redesign/PROGRESS_AND_POSTMORTEM.md`:
- **Phase / Engine:** (e.g., `Phase 1 v2.1 — waiting on preset lock before scaling remaining 7 pilot skills`)
- **Active default preset:** (`<key>` + options awaiting confirmation)
- **Completed v2.x skills:** comma-separated IDs
- **Remaining pilot / batch skills:** comma-separated IDs + family status (`extends` vs. new family)
- **Open user decisions:** bullet list (empty when resolved)
- **Next chat action (zero-prompt start):** 1–2 sentences naming the exact skills and command to run first.

## 5. PH Library Standing Rules (`ph_lib_30`)
- **CoP starting orientation check:** Before writing a spindle or Russian wendeswing, verify whether frame 1 faces **toward (`+90`)** or **away (`270`)** from the viewer so hand roles (`lHand`/`rHand`) and pivot continuity match the CoP drawing.
- **Spindle vs circle sign:** CCW PH circles pair with **CW spindles (`+Δtwist`, `twistArrow.dir: +1`)**; `orbitArrow` for CCW circles uses **decreasing** angles (`startDeg: 330, endDeg: 35`).
- **Closed-leg PH poses:** Set `legsTogether: false` and `abd: -2` to prevent front/rear-view toe crossing caused by `skeleton.mjs` `targetAnkleHalfZ = 0.006m`.
- **`twistArrow.labelOffset`:** Always specify in **3D world meters** (e.g. `[-0.52, 0.34]`), never pixels.
- **Flair flanks & spindles:** Enforce pure frontal plane on `ph_flair_flank_*` (`pitch: ±74, roll: 0, hipTwist: 0, shoulderTwist: 0, lateralFlex: 0`, legs `[0, 100, 0]` / `[0, 2, 0]`); put intermediate cross hands on the **same outer side** (`cross-leather-r` / `cross-leather-l`) instead of straddling pommels; align shoulders directly over the **single planted pivot hand** when the traveling hand has not landed yet.
- **Sideways flair travel transitions:** When a sideways frame must show legs on the viewer side (`+Z`), use `twist: 360, pitch: -48, hipTwist: 55` with elevated hip flex (`[120, 24, 10]` / `[78, 18, 8]`) rather than low slumped `pitch: -28, twist: 315`.
- **Russian wendeswing verticality:** Align shoulders plumb over hands at `twist: 90, pitch: 0, roll: 44, lSh/rSh: [44, 0, 0]` so chest faces viewer while straight legs swing behind the horse (`-Z`).
- **Hops:** Keep apexes at `y = 1.76–1.84m` with asymmetric push-off/reach arms; use `ph_side_front_back` (`twist: -90`) for CoP back-view front-support hops and opposite-pommel anchors on adjacent flank phases.

## 6. Parallel Bars Compiler Rules (`pb_script_batch` / `compile-pb.mjs`)
- **Facing & swing chirality truth table:** Facing RIGHT (`twist: 0`) = backswing `pitch > 0` (`+120°`), forward swing `pitch < 0` (`-14°`, `hipFlex: +110°`), backward salto `CCW`, forward salto `CW` (`PB-IV.15`, `PB-II.111`, `PB-II.119`, `PB-III.10`, `PB-III.127–128`). Facing LEFT (`twist: 180`) = forward swing `pitch > 0` (`+14°`, `hipFlex: +110°`), backswing `pitch < 0` (`-120°`), forward salto `CCW` (`PB-IV.5/8–12/18`, `PB-II.101–117`, `PB-I.51–60`), backward salto `CW` (`PB-IV.32`, `PB-I.35`).
- **Legs cleanly above rail in support:** Never use `pitch: ±48°, hipFlex: 0` for above-rail swings (legs droop below rails). Use `pitch: ±120°, hipFlex: 0` for high straight-body backswings, `pitch: ∓12°, hipFlex: 106` for high L-sit/front swings, and `pitch: -38°, hipFlex: 84` for backward-salto forward-swing takeoffs.
- **Upper-arm hang elbow-on-top pole & pelvis gate:** Keep `|localPitch| <= 56°` with `thoraxY = railY + 0.08` so `pelvis.y <= railY - 0.12`, pass `pole: [-facingDir * 0.78, 0.32, sideSign * 0.52]` on `lUpperArm`/`rUpperArm` pins so elbows rest on top of the rails, and represent higher legs via `hipFlex`.
- **Pike/straight `< >` flight spacing & twist-window frame sizing:** Use horizontal flight spans `>= 5.45–5.95m` on 4-frame straight/pike double saltos so consecutive pikes pointing toward each other never overlap at apex; compute `flightFrames >= ceil((|twistDeg| / 128) * (0.74 / (twistEndT - twistStartT))) + 1` so every frame-to-frame twist step stays `<= 130°`.

## HB/UB batch `hb_ub_30` learnings

# Retrospective Notes — `hb-ub-30`

### 1. Cross-Apparatus HB↔UB Family Inheritance (`rig.type`)
- **Defect & root cause**: `resolve.mjs` merges `baseRig` over `{ type: appCode }`, so a UB skill extending an HB-default family (`bar_tkatchev_v3`, `bar_salto_release_v3`, `bar_close_circle_v3`) silently inherits `rig.type: "HB"` unless `rig.type: "UB"` is explicitly set.
- **Fix pattern**: Always emit explicit `rig.type: "UB"` (with `showLowBarContext: true`, `highBarY: 2.48`, `lowBarY: 1.66`, `floorY: 0`) on UB skills extending shared HB↔UB families.
- **Scope**: All cross-apparatus HB↔UB families (`bar_tkatchev_v3`, `bar_salto_release_v3`, `bar_close_circle_v3`).

### 2. Law-of-Cosines Straight Arms on `BarSwingSegment` `contact: "sole-circle"`
- **Defect & root cause**: Passing partial `keyPoses` (e.g. `[{ t: 1, ... }]`) on a `contact: "sole-circle"` segment overrides the solver's exact straight-arm triangle via `sampleKeyPoses` clamping and introduces `~33°` elbow bend.
- **Fix pattern**: Omit `keyPoses` on `contact: "sole-circle"` segments (relying on `releaseFeetOnLast: true`) and author any preceding handstand entry as a separate `StaticPhaseSegment` (`pose: "handstand"`). When following a forward sole circle (`twist: 180`) with a handstand, keep `>= 1.9m` station gap before the handstand station so the rising extended legs clear the handstand cleanly.
- **Scope**: All HB/UB sole-circle entries and transitions (`UB-5.410`, `UB-5.510`, `UB-5.305`, `UB-5.409`).

### 3. Bar-Dot Placement Relative to Each Flight Frame (Over-Bar vs Same-Side Releases)
- **Defect & root cause**: Centering `pivotDots` underneath every flight frame makes same-side releases (Jaeger `HB-II.40`/`II.41`, Deltchev `HB-II.57`) look like the gymnast crosses over the bar, and makes left-to-right over-bar releases (Kovacs `HB-II.88`/`II.95`) misalign with the gymnast's progression past the bar.
- **Fix pattern**: Compute each flight frame's exact world X and position its reference `pivotDot` strictly to the **left** (`flightX - 0.70..0.95m`) for same-side releases (`HB-II.40`, `HB-II.41`, `HB-II.57`) and Kovacs/Gaylord progressions (`HB-II.88`, `HB-II.95`, `HB-II.65`, `HB-II.66`).
- **Scope**: All HB and UB release skills (`bar_tkatchev_v3`, `bar_salto_release_v3`, `hb_overbar_release_v3`).

### 4. Backward vs Forward Giant Swing & Facing Orientation
- **Defect & root cause**: In `BarSwingSegment`, a **forward giant swing** moving left→right (`CCW`) requires `rotation: "forward"` with `twist: 180` (stomach facing down on the right upswing, as in Markelov `HB-II.9`), whereas `twist: 0` produces a backward giant swing. Likewise, true backward Kovacs (`HB-II.88`/`II.95`) requires `twist: 180` with CW `somersaultDeg > 0`.
- **Fix pattern**: Verify chest/stomach orientation relative to the bar on every frame, keep `pitch` continuous across same-direction transitions, and set `counterRotationRelease: true` on BOTH adjacent segments when reversing spin direction.
- **Scope**: All over-bar releases and bar transitions (`hb_overbar_release_v3`, `bar_salto_release_v3`, `ub_bar_transition_v3`).

### 5. Directional `straightArms: [ux, uy, uz]` for Free-Hip, Inlocate, Seat-Circle & Forward-Drop Poses
- **Defect & root cause**: `straightArms: "up"` forces shoulders strictly vertical `[0, +1, 0]` above the bar, which breaks angled close-bar silhouettes (free hip circle under/behind bar on `HB-II.28`/`II.34`, Adler inlocate `HB-III.63`, forward straddle drop right of bar on `UB-4.101`, rear-support horizontal-right rise on `UB-4.107`).
- **Fix pattern**: Pass an explicit unit direction vector `straightArms: [ux, uy, uz]` (from bar to shoulders) on `StaticPhaseSegment`s so elbows stay `0°` while the shoulders/hips sit at the exact CoP angle relative to the bar (e.g. `[-0.88, -0.48, 0]` for free-hip under-bar, `[0.76, 0.65, 0]` & `[0.42, -0.91, 0]` for Adler inlocate, `[0.68, 0.73, 0]` for `UB-4.101` forward drop, `[0.96, 0.28, 0]` for `UB-4.107` horizontal bar-top drape).
- **Scope**: Close-bar circles and free-hip entries (`bar_close_circle_v3`, `bar_tkatchev_v3`).

### 6. Twist-Before-Pike Timing & Catch Swing Momentum
- **Defect & root cause**: `validate.mjs` enforces `<= 150°` twist per frame, and catch hangs look static if feet hang vertically or tilt backward (`pitch mod 360 > 0`).
- **Fix pattern**: Align `tValues` with `[twistStartT, twistEndT]` so each flight step stays `<= 135°` (early twist on Deltchev `HB-II.57` and Jaeger 360° `UB-3.608`; late 1/2 turn at end of piked salto on `UB-6.302` Row 3). For forward-right catch swing momentum (`HB-II.65`, `HB-II.66`, `UB-3.608`, `UB-3.505`), use `pitch mod 360 ≈ -34°..-40°` (e.g. `322°`, `-398°`) and add a `swingArc` arrow when CoP shows catch direction.
- **Scope**: All releases and dismounts (`bar_salto_release_v3`, `hb_overbar_release_v3`, `ub_underswing_dismount_v3`).

### 7. Aligned Catch Hang Shoulder Line (`straightArms: [ux, uy, uz]` vs `"down"`)
- **Defect & root cause**: Using `straightArms: "down"` on angled catch hangs (`|pitch mod 360| ≈ 24°–38°`) forces the arms vertically `[0, -1, 0]` behind the shoulders, creating a hyperextended/open shoulder kink on Jaeger, Deltchev, Mo, Kovacs, Gaylord, Markelov, Stoop-Cut, and Gienger catches.
- **Fix pattern**: Compute `straightArms: [-sin(dirAngle), -cos(dirAngle), 0]` where `dirAngle` matches the catch torso pitch plus `5°–12°` toward the chest side, keeping arms straight in line with the torso at a closed, natural shoulder angle.

## 7. Floor Exercise Compiler Rules (`fx_script_batch` / `compile-fx-all.mjs`)
- **Zero camera pitch on FX (`camera.pitch: 0`):** Always set `camera.pitch: 0` on FX diagrams (and `camera.yaw: 0` on `fx_hs_turn_v3`) so the floor line stays razor-flat and near-side `+Z` feet/hands never project below `floorY = 0`.
- **Level-shoulder oblique horizontal support (`tan(pitch) * tan(twist) = sin(roll)`):** Because `skeleton.mjs` composes `R_pitch(p) * R_roll(r) * R_twist(t)`, oblique floor circle/Russian passes must satisfy `tan(p) * tan(t) = sin(r)` so `pelvisBasis.z.y = 0` (e.g., `pitch: ±56, roll: ∓74, twist: baseTw + 57` for near-horizontal Russian passes; `pitch: ±42, roll: ±64, twist: 45` for circle front/rear) with `levelObliqueHandPins` under the thorax.
- **Anti-aliasing salto frame counts:** Use `>= 5–6` aerial frames for double saltos and `7` aerial frames for triple saltos (`ParabolicFlightSegment`) so single-step pitch stays `<= 150°`, every inversion is visible, and the pre-landing frame opens upright (`pitch mod 360 ≈ -15°..-26°`).
- **Crisp FX dance silhouettes:** Keep front-view `straddle` at `roll: 22, lHip/rHip: [56, 86, 0], lSh/rSh: [54, 86, 0]` (never `roll: 52` which foreshortens into a bent-knee tent), `pike` at `pitch: 48, lHip/rHip: [148, 0, 0]`, `wolf` with knees together (`lHip: [128,0,0], rHip: [126,6,0], rKnee: 118`), and `sheep` with `pitch: -18, arch: 48, lHip/rHip: [-36,0,0], lKnee/rKnee: 124`.
- **Unbiased QA batching:** Run fresh `research` QA critics on `Model: "flash"` with `15–20` skills per critic (`max 2` concurrent) for fast, low-token full-batch verification.
- **Scope**: All HB/UB catch hangs (`bar_salto_release_v3`, `hb_overbar_release_v3`, `bar_close_circle_v3`).

### 8. Markelov Built-In 1/2 Twist & Same-Side vs Over-Bar Flight Framing
- **Defect & root cause**: A base Markelov (`HB-II.9`) inherently performs a 1/2 twist (`180°`) from forward giant to regular catch, so "+1/2 turn" requires a full `360°` twist total. Similarly, Tkatchev pre-catch frames (`HB-II.28`, `HB-II.34`) must stay strictly left of their reference bar dot, while same-side Gienger flight frames (`UB-3.505`) must never cross left of their bar uprights.
- **Fix pattern**: Author Markelov rows with `twistDeg: 180` (`½` arrow) and `twistDeg: 360` (`1/1` arrow) while centering `pivotDots[0..1]` beneath low over-bar flight frames; enforce `maxX(frame 6) < pivotDots[2]` on HB Tkatchevs and `minX(flightFrame) >= stationX` on UB Gienger.
- **Scope**: All HB/UB release progressions (`bar_tkatchev_v3`, `bar_salto_release_v3`, `hb_overbar_release_v3`).

### Standing Rule Additions & Engine Patch — `hb-ub-30`

#### Required Engine Patch: `skill-redesign/engine/library/apparatus.mjs` (`buildUB` two-bar mode)
Add optional `cfg.springboardX` and `cfg.floorLeftX` support to `buildUB` (two-bar mode) so UB mount specs (`ub_mount_v3`, `UB-1.206`, `UB-1.308`, `UB-1.407`) render the springboard and extended floor mat cleanly:

```js
  const sbX = cfg.springboardX ?? null;
  const anchors = {
    highBar: [hbX, hbY, 0],
    lowBar: [lbX, lbY, 0],
    floorY: [0, floorY, 0],
  };
  if (sbX != null) {
    anchors.springboard = [sbX - 0.08, floorY + 0.21, 0];
    anchors.springboardTail = [sbX - 0.85, floorY, 0];
  }
  // Extend floor mat allX bounds:
  const allX = [hbX, lbX, ...extraLowStations, ...(sbX != null ? [sbX - 0.95] : []), ...(cfg.floorLeftX != null ? [cfg.floorLeftX] : [])];
  // After pushing floor mat rect to backParts:
  if (sbX != null) {
    backParts.push(drawSpringboard(sbX, floorY, 1, camera, style, bounds));
  }
```

#### Standing Authoring Rules
- **Explicit `rig.type` on cross-apparatus `extends`**: Any UB skill extending an HB-default `*_v3` family MUST set `rig.type: "UB"` explicitly so `resolve.mjs` builds the UB rig instead of inheriting `HB`.
- **Never override `keyPoses` on `contact: "sole-circle"`**: Omit `keyPoses` on `BarSwingSegment` when `contact: "sole-circle"` to preserve exact `0°` Law-of-Cosines straight-arm geometry.
- **Position middle bar dots accurately relative to each flight frame**: Keep `pivotDots` strictly left of each flight frame (`flightX - 0.70..0.95m`) on same-side releases (Jaeger/Deltchev) and Kovacs/Gaylord sequences so bar-crossing vs non-crossing is visually unambiguous.
- **Use directional `straightArms: [ux, uy, uz]` for angled close-bar silhouettes**: Do not use `straightArms: "up"` when shoulders sit under, beside, or angled off the bar (free-hip circles, inlocate/Adler, forward straddle drop, rear-support horizontal rise) — pass `[ux, uy, uz]` directly.
- **180°-twist athletic floor landing pitch & aligned catch shoulder angle**: Use `pitch: 340` (`-20° mod 360`) for `twist: 180` athletic forward landings (reserve `pitch: 380` / `+20°` for `twist: 0`). On diagonal catch hangs (`|pitch mod 360| >= 20°`), replace `straightArms: "down"` with `[-sin(p ± 6°), -cos(p ± 6°), 0]` (biased toward chest) so the shoulder angle stays cleanly closed in line with the torso.
- **Strict bar-side invariance**: On same-side UB releases (Gienger `UB-3.505`, Jaeger), keep every flight frame strictly to the right of its bar upright (`minX >= stationX`); on HB Tkatchevs (`HB-II.28`, `HB-II.34`), keep the pre-catch descending frame strictly to the left of its bar dot (`maxX < pivotDots[2]`).
- **UB `single-bar-sequence` vs `extraLowStations` + `springboardX`**: Use `layout: "single-bar-sequence"` + `showLowBarContext: true` for high-bar-only UB skills; default two-bar UB mode + `extraLowStations` for LB→HB multi-station transitions; and `springboardX` (+ optional `floorLeftX` for round-off approach) for UB mounts.
