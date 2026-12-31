# Skill Redesign Authoring & Migration Checklist

Quick operational reference for authoring new skills or migrating `v1` pilot skills to `v2.x` kinematics. For full visual rules see `skill-redesign/SILHOUETTE_SPEC.md`; for architecture see `skill-redesign/WORKFLOW.md`.

## Existing Reusable Kinematic Families (`skill-redesign/families/*_v3.json` & `*_v2.json`)
Always reuse via `"extends": "<family_id>"` + compact overrides before creating a new family:
- **v3 Foundational Base Families (23 verified straight-arm, clutter-free templates):**
  - **FX:** `fx_hold_v3` (floor handstand/holds 2s), `fx_salto_fwd_v3` (forward salto tucked/piked), `fx_salto_bwd_v3` (backward salto tucked/piked).
  - **PH:** `ph_scissor_v3` (forward/backward scissor), `ph_cross_circle_v3` (cross-support circles on end), `ph_travel_v3` (side-support travel circles + optional 1/4 turn).
  - **SR:** `sr_static_support_v3` (L-sit / straddled L-sit / support holds 2s), `sr_lever_hold_v3` (front/back lever hanging scales 2s), `sr_uprise_v3` (forward uprise swing to straight-arm support).
  - **VT:** `vt_handspring_v3` (forward handspring), `vt_tsukahara_v3` (handspring sideways 1/4 turn / Tsukahara), `vt_yurchenko_v3` (round-off flic-flac repulsion / Yurchenko).
  - **PB:** `pb_support_hold_v3` (L-sit / support holds on rails 2s), `pb_swing_hs_v3` (straight-arm swing to handstand), `pb_upper_arm_v3` (cast to upper arm hang).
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
