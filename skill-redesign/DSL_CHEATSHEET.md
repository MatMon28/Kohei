# Kohei Skill Redesign — v3 Compact DSL Cheatsheet (~90 lines)

Stateless authoring reference for Spec Authors. Always emit valid JSON matching `engineVersion: 2`. Prefer `"extends": "<family_id>"` when a family fits; otherwise compose kinematic `segments` (and `rows` when the ReferenceFactSheet has `>= 2` variation rows). Never hand-type raw phase arrays for dynamic skills.

## 1. Coordinates, Camera & Joint Angle Signs
- World (meters): `+X` right (movement), `+Y` up (`floorY = 0`), `+Z` toward viewer.
- Camera (orthographic): `camera: { yaw: 5, pitch: 2, scale: 86 }` (for PH use `pitch: 16, scale: 76`; never use `az/el/fov/pos/target`).
- Root `(pitch, roll, twist)`: neutral `(0, 0, 0)` = upright facing `+X` right; `pitch: +90` face-down (head right), `-90` face-up (head left), `180` inverted. `twist`: `0` right, `90` viewer, `180` left, `-90/270` away.
- **Joint angle signs** (OR pass `{ t: 0.5, pose: "pike" }` inside `keyPoses` to inherit verified joint angles!):
  - `lHip/rHip: [flex, abd, rot]`: **`+114` = forward pike**, `+126` = tuck, **`-20` = arched back / split rear leg** (NEVER negative for pike!), `abd: +58` = wide straddle.
  - `lKnee/rKnee`: `0` = straight, `+122` = tucked bend backward.
  - `lSh/rSh: [flex, abd, rot]`: `0` = down, `+90` = forward, **`+174` = overhead**, `abd: +90` = T-cross.
  - `arch`: **`+24` = back arch**, **`-22` = hollow / pike curl**.
- Semantic helper: set `"facing": "supine" | "prone" | "inverted"` on any hold phase (`supine` = chest UP `+Y`, `prone` = chest DOWN `-Y`).
- Contact flags: `legsTogether: true` (all closed-leg phases; omit on splits/straddles/flairs), `handFlat: true` (runway/table/floor/beam palms), `lFootFlat/rFootFlat: true` (landings/stands), `pinGripStyle: "hover"` (PH lifted free hand), `straightArms: true | "up" | "down" | [ux,uy,uz]` (`"up"` = shoulder above hand pin for ALL supports on `BB`/`PH`/`PB`/`FX`/`VT`; `"down"` = shoulder below hand pin for hanging grips on `HB`/`UB`/`SR` only; explicit unit vector e.g. `[-0.98, -0.18, 0]` for angled stand-to-beam entries).
- **Horizontal prone-spin Euler formula & floor-parallel `twistArrow`:** For stomach spins on `BB`/`FX`, compute exact 3-axis angles (`roll = asin(st*sin θ)`, `pitch = atan2(st*cos θ, ct)`, `twist = atan2(cos(p)*sin θ, sin(p)*sin(r)*sin θ + cos(r)*cos θ)` — never naive `twist = θ`) with `twistArrow: { phase: -1, center: [x, y, 0], helixPitch: 0 }`.
- **Elbow bend & side-lying horizontal rolls:** Use `pin.pole: [px, py, pz]` to steer elbow bend direction and keep `lHand`/`rHand` X order non-crossing on floor/beam rolls (`BB-4.105`, `BB-4.206`). Use pure `pitch: 0, roll: 86` with `twist: 180` (left side on beam, chest `-X`) or `twist: 360` (right side on beam, chest `+X`) for side-lying horizontal rolls (`BB-4.207`, `BB-4.307`).

## 2. Kinematic Segments (`segments: [...]` — pass continuous unwrapped state)
1. **`BarSwingSegment`** (HB/UB circular swings & sole circles):
   `{ type: "BarSwingSegment", pivot: "highBar"|"lowBar", station: 0, direction: "CW"|"CCW", contact: "hands"|"sole-circle"|"stalder", startAngle: -110, endAngle: -195, samples: 3, radius: 0.96, twist: 180, legsTogether: true, releaseFeetOnLast: true, unpinLast: false, keyPoses: [{ t, arch, lHip, rHip, lSh, rSh }] }`
   *Use `contact: "sole-circle"` whenever CoP says "sole circle" or "toe-on" (pins both hands AND feet to bar).*
2. **`ParabolicFlightSegment`** (VT/FX/HB/UB/PB/BB flight arcs):
   `{ type: "ParabolicFlightSegment", startPos: [x,y,z], endPos: [x,y,z], apexY: 3.1, direction: "CW"|"CCW", startPitch, somersaultDeg: 360, startTwist, twistDeg: 0, twistStartT: 0.05, twistEndT: 0.92, tValues: [0.15, 0.42, 0.68, 0.90], legsTogether: true, keyPoses: [...] }`
   *Sign convention: `direction: "CW"` uses positive `somersaultDeg` (forward salto left→right, or Yurchenko back salto); `direction: "CCW"` uses negative `somersaultDeg` (backward salto moving left→right, e.g. `-680` for double back). For Arabian (1/2 turn to front salto): `startTwist: 180, twistDeg: 180, twistStartT: 0.0, twistEndT: 0.25, direction: "CW", somersaultDeg: 660`.*
3. **`VaultEntrySegment`** (VT runway → board → table):
   `{ type: "VaultEntrySegment", entryStyle: "yurchenko"|"handspring"|"tsukahara", blockPitch: 164 }`
4. **`PhOrbitSegment`** (PH 360° circle/flair + optional spindle):
   `{ type: "PhOrbitSegment", form: "circle"|"flair", samples: 5, stations: [0,1,2,3,4], startOrbitDeg: 0, totalOrbitDeg: 360, orbitDir: 1, startTwist: 90, spindleDeg: 0|180|360 }`
5. **`PhHandstandSegment`** (PH flair/circle rise through HS + optional 1/2 turn + lower):
   `{ type: "PhHandstandSegment", form: "flair"|"circle", stations: [0,1,2,3,4,5], startTwist: 90, turnDeg: 0|180 }`
6. **`PhRotationSegment`** (PH rotational position changes — composes verified poses, manages unwrapped twist + `phGrip`, emits turn arrows):
   `{ type: "PhRotationSegment", style: "dsa"|"dsb"|"reverse_stockli"|"kehr"|"sohn"|"bezugo"|"czechkehre", form: "circle"|"flair", turnDeg: 180|270|360, fromGrip, pivotAnchor, toGrip, stations: [0,1,2,3,4] }`
7. **`PbSwingSegment`** (PB support / under-rail / to-handstand / upper-arm):
   `{ type: "PbSwingSegment", mode: "support"|"under-rail"|"to-handstand"|"upper-arm", stations: [0,1,2], startPitch: -38, endPitch: 180, twist: 0, legsTogether: true }`
   *Use `mode: "upper-arm"` (or `pins: { lUpperArm, rUpperArm }`) whenever CoP says "to upper arm hang".*
8. **`PirouetteSegment`** (PB 1-arm handstand pirouette: Diamidov, Healy, Stutz):
   `{ type: "PirouetteSegment", stations: [2,3,4,5], startPitch: 152, endPitch: 180, startTwist: 0, twistDeg: 90|180|360, supportRail: "pbRailL", supportHand: "lHand", finalGrip: "auto"|"same-rail"|"two-rails" }`
9. **`RingTransitionSegment`** (SR hang → Azarian/Honma roll → strength hold):
   `{ type: "RingTransitionSegment", stations: [0,1,2,3,4], rollDir: "backward"|"forward", targetHold: "inverted_swallow"|"maltese"|"planche", facing: "supine"|"prone" }`
10. **`StaticPhaseSegment`** (landings, catches, static 2s holds, BB dance poses, PH pose+grip phases):
   `{ type: "StaticPhaseSegment", id: "land", role: "exit", pose: "ph_side_front", phGrip: "pommels", station: 0, pos: [x,y,z], pitch, twist, facing, legsTogether: true, alignPitchToPrev: true, alignTwistToPrev: true, autoBarGrip: { anchor: "highBar" }, anchor: { joint: "feetMid", to: "floorY", axis: "y" }, pins: { lHand, rHand, lUpperArm, rUpperArm, lFoot, rFoot } }`
   *Pose-first inheritance: omitting `pitch`/`twist` inherits them from `poses.json` unless `alignPitchToPrev`/`alignTwistToPrev` is explicitly set. Setting `phGrip` auto-maps uncrossed `lHand`/`rHand` pins, sets `flat: true` on leather, and defaults `straightArms: "up"`.*

## 3. Apparatus Rigs (`rig: { type, ... }`)
- **`HB`**: `{ type: "HB", layout: "single-bar-sequence", stations: [-2.0, 0.0, 2.0], pivotDots: [-0.65, 0.65], barY: 2.35 }` (uses entry/exit uprights + subtle intermediate bar-pivot dots!).
- **`UB`** (HB→LB transfer): `{ type: "UB", highBarX: -1.15, lowBarX: 1.05, highBarY: 2.52, lowBarY: 1.62 }`.
- **`UB`** (HB-only release): `{ type: "UB", layout: "single-bar-sequence", showLowBarContext: true, stations: [-2.0, 2.0], pivotDots: [-0.55, 0.55], lowBarOffsetX: -0.78, highBarY: 2.48, lowBarY: 1.66 }` (*NEVER use `type: "HB"` for UB!*).
- **`PB`**: `{ type: "PB", xStart: -2.4, xEnd: 2.4, railY: 1.78, railHalfGap: 0.24, stations: [-1.8, -0.9, 0, 0.9, 1.8] }`.
- **`PH`**: `{ type: "PH", layout: "continuous-strip", stations: [-2.6, -1.3, 0, 1.3, 2.6], horseTopY: 1.15, pommelHalfGap: 0.22, pommelOffsets?: [o] | [[o0,o1], ...] }`.
  - **5-Zone PH Anchors** (both `continuous-strip` & per-station modes): `leftLeather`, `pommelL` (`pommelLFront`/`pommelLBack`), `centerLeather`, `pommelR` (`pommelRFront`/`pommelRBack`), `rightLeather`, `pommelMid`, `horseTop`.
  - **`phGrip` Shorthand Presets:**
    - Pommels: `"pommels"`, `"pommel-l"`, `"pommel-r"`, `"one-pommel-l"`, `"one-pommel-r"`
    - Leather (`flat: true`): `"leather-left"`, `"leather-center"`, `"leather-right"`, `"wide-leather"`, `"leather-left-1"`, `"leather-center-1"`, `"leather-right-1"`
    - Cross support: `"cross-leather-l"`, `"cross-leather-r"`, `"cross-center"`, `"cross-pommel-l"`, `"cross-pommel-r"`, `"cross-leather-l-1"`, `"cross-leather-r-1"`, `"cross-center-1"`
    - Transitions: `"leather-to-pommel-l"`, `"pommel-l-to-center"`, `"center-to-pommel-r"`, `"pommel-to-leather-r"`, `"pommel-to-pommel-r"`, `"pommel-to-pommel-l"`
- **`SR`**: `{ type: "SR", stations: [-2.2, -1.1, 0, 1.1, 2.2], ringY: 1.55, ringHalfGap: 0.28, ringHalfGaps: [0.25, 0.28, 0.34, 0.36, 0.38], ringAxis: "z"|"x", strapTopY: 2.65 }`.
- **`BB`**: `{ type: "BB", view: "end"|"side", beamY: 1.25, stations: [...], springboardX: -1.6 }` (*match `ReferenceFactSheet.apparatusView`!*).
- **`VT`**: `{ type: "VT", springboardX: -1.55, tableX: -0.15, tableY: 1.25, matStart: 0.85, matEnd: 3.65 }`.
- **`FX`**: `{ type: "FX", xStart: -2.6, xEnd: 2.8, floorY: 0 }`.

## 4. Named Base Poses (`library/poses.json`)
- Standing/Landing/Tumbling: `stand`, `stand_arms_up`, `landing`, `landing_deep`, `takeoff_back`, `takeoff_front`, `handstand`, `handstand_arch`, `tuck`, `tuck_open`, `pike`, `pike_open`, `layout`, `layout_twist`, `arch`, `hollow`, `straddle`, `roundoff_push`, `flicflac_arch`
- Bar/PB/UB: `hang`, `hang_el_grip`, `mixed_el_grip_hang`, `tap_swing`, `tap_swing_back`, `sole_circle_pike`, `stalder_straddle`, `clear_hip_hs`, `support`, `support_cast`, `pb_support_hs`, `upper_arm_hang`, `upper_arm_swing_fwd`, `upper_arm_swing_back`, `moy_pike`, `moy_straddle`, `pak_arch`, `tkatchev_straight`, `tkatchev_straddle`
- SR/Static: `iron_cross`, `inverted_cross`, `maltese`, `inverted_swallow`, `planche`, `front_lever`, `back_lever`, `l_sit`, `v_sit`, `manna`
- PH:
  - Legacy: `flair_front`, `flair_side`, `flair_rear`
  - Side circles (viewer & away): `ph_side_front`, `ph_side_flank_r`, `ph_side_rear`, `ph_side_flank_l`, `ph_side_front_back`, `ph_side_flank_r_back`, `ph_side_rear_back`, `ph_side_flank_l_back`
  - Cross circles: `ph_cross_front`, `ph_cross_flank_r`, `ph_cross_rear`, `ph_cross_flank_l`, `ph_cross_front_l`, `ph_cross_rear_l`
  - Side & cross flairs: `ph_flair_front`, `ph_flair_flank_r`, `ph_flair_rear`, `ph_flair_flank_l`, `ph_flair_front_back`, `ph_flair_flank_r_back`, `ph_flair_rear_back`, `ph_flair_flank_l_back`, `ph_cross_flair_front`, `ph_cross_flair_flank_r`, `ph_cross_flair_rear`, `ph_cross_flair_flank_l`
  - Linear travels: `ph_travel_flank_shift_r`, `ph_travel_flank_shift_l`, `ph_travel_bridge_front`, `ph_travel_bridge_rear`, `ph_travel_cross_bridge_front`, `ph_travel_cross_bridge_rear`, `ph_flair_travel_shift_r`, `ph_flair_travel_shift_l`
  - Rotational transitions & spindle: `ph_rot_inward_45`, `ph_rot_inward_90`, `ph_rot_inward_135`, `ph_rot_inward_180`, `ph_rot_inward_270`, `ph_rot_outward_45`, `ph_rot_outward_90`, `ph_rot_outward_135`, `ph_rot_outward_180`, `ph_rot_outward_270`, `ph_flair_rot_inward_90`, `ph_flair_rot_inward_135`, `ph_flair_rot_outward_90`, `ph_flair_rot_outward_135`, `ph_spindle_quarter`
  - Russians & handstands: `ph_russian_front`, `ph_russian_pivot`, `ph_russian_side_r`, `ph_russian_back`, `ph_russian_side_l`, `ph_hs_rise_circle`, `ph_hs_rise_flair`, `ph_hs_side`, `ph_hs_straddle`, `ph_hs_cross`, `ph_hs_lower_circle`, `ph_hs_lower_flair`
- BB/FX Dance: `split_leap`, `switch_leap`, `ring_leap`, `stag_ring`, `sheep_jump`, `wolf_jump`, `arabesque`, `arabesque_scale`, `turn_passe`

## 5. Semantic Arrows, Direction Polarity & Biomechanics Rules
- **Body-frame HB/UB/SR/PB rotation & swing-facing rule (CRITICAL — prevents inverted directions!):**
  - Trace **hair/nose/chest** AND **leading body side** (heels/back = back uprise / backward swing; chest/toes = forward swing / giant) directly from the crisp CoP ref — NEVER assume `twist = 0` for `CCW`!
  - At bottom hang (`-90°`), if chest faces **`+X` (`twist = 0`)**: **`CCW`** (`left → bottom → right`, `pitch` decreasing) = **chest leads** (backward giant, backward sole circle, forward swing); **`CW`** = **heels lead / forward giant**.
  - At bottom hang (`-90°`), if chest faces **`-X` (`twist = 180`)**: **`CCW`** (`left → bottom → right`) = **back/heels lead** (**back uprise** on HB/SR!); **`CW`** = forward giant / forward salto dismount.
  - On **SR/PB `swingArc` arrows**: `renderSwingArc` uses **Y-up** math (`0°` right, `+90°` top, `-90°` bottom) — use **`-156 → -28`** for bottom `CCW` (`→`), **`118 → 62`** for top `CW` (`→`), and **`42 → -42`** for right-side `CW` (`↓`). Split into 2 arcs when CoP shows separate up/down segments (e.g. SR dislocate).
  - On **PB**: `pitch: -36` = legs **forward (`+X`)**, `pitch: +36` = legs **back (`-X`)**. For **side dismounts** ("next to the bars"), keep `xEnd` extending past landing (`>= 4.2m`) with oblique camera (`yaw: 14, pitch: 8`) and non-zero landing `z`.
  - On **PH**: explicitly lock hand zone (`between pommels` vs `on pommels` vs `on leather end right/left` with `showPommels: false` when off pommels). For `twist: 90` scissors, open legs sideways with `abd` + `roll` (never `flex` alone!).
  - Never reverse angular momentum between a bar/ring swing and a flight dismount (unless an explicit counter-rotation release like Tkatchev/Jaeger).
- **Handstand palms, BB lead leg, & CoP-matched frame count:**
  - Flat handstand palms (`handFlat: true`) MUST point forward under the face/chest (`pitch: 180, twist: 180` faces `+X` right).
  - On BB/FX leaps, switches, and turns, explicitly match **near vs far lead leg** (`rLeg` = near/dark, `lLeg` = far/light) and **exact turn direction** (`twist` `+90` front-first vs `-90` back-first) to the CoP original.
  - Match the original CoP's key-pose count (3–4 frames for simple casts/swings/scissors; 5–7 for complex flights) — never add redundant filler frames that shrink the figure.
  - Never let flight limbs/torsos intersect solid apparatus (VT table, PH horse, BB beam) and avoid overlapping linear frames.
- **Direction arrows (use when actually needed — NOT forbidden!):** Include `swingArc` / `orbitArrow` whenever direction would otherwise be ambiguous (HB/UB circular swings, PH circles/scissors/cross-circles, PB/SR swings). Omit redundant `flightArc` clutter on obvious left-to-right vaults, saltos, and leaps. Always include `twistArrow` for turns/twists and `holdBadge` for `(2 s.)`.
- **Straight limbs rule (MANDATORY):** Keep pinned supporting/hanging elbows straight (`<= 15°`, via `straightArms: true | "up" | "down" | [ux,uy,uz]`), keep knees straight (`<= 15°`) on straight-leg elements (sole circles, giants, casts, levers, splits), and match realistic shoulder angles (e.g., ~`60°` on SR front lever, not `90°`).
- `arrows`:
  - `flightArc` (only if in CoP): `{ type: "flightArc", fromPhase: 2, toPhase: 6, fromJoint: "pelvis", toJoint: "thorax", lift: 0.55, trimStart: 20, trimEnd: 20 }` (or `apex: [x,y,z]`)
  - `swingArc` (only if in CoP): `{ type: "swingArc", pivot: "highBar", station: 0, radius: 1.12, startDeg: -145, endDeg: -45 }`
  - `orbitArrow` (only if in CoP): `{ type: "orbitArrow", layer: "back", station: 2, center: "pommelMid", offset: [0,0.28,0], rx: 0.94, rz: 0.48, startDeg: 195, endDeg: 505 }`
  - `twistArrow`: `{ type: "twistArrow", phase: 3, turns: "½"|"1/1"|"3/2"|"2/1", dir: 1|-1, radius: 0.25, labelOffset: "auto" }`
  - `holdBadge`: `{ type: "holdBadge", phase: 4, text: "2s", offset: [0, -0.45, 0] }`
- **Multi-row variations vs. wrapped continuation sequences:** use `"rows": [ { id, rig, camera, segments, arrows }, ... ]` matching `ReferenceFactSheet.variationRows.length` exactly. For independent variations keep the default centered stack; when multiple rows depict **one continuous wrapped sequence** (e.g., long PH travels/spindles), set `"layout": { "rowFlow": "continuation", "rowGapPx": 24 }` to left-align rows and draw dashed return-flow connectors from the right end of row `r` to the left start of row `r + 1`.

## 6. Reusable Families (`extends`)
- **v3 Base Families (23 verified straight-arm, clutter-free templates):**
  - FX: `fx_hold_v3`, `fx_salto_fwd_v3`, `fx_salto_bwd_v3`
  - PH: `ph_scissor_v3`, `ph_cross_circle_v3`, `ph_travel_v3`
  - SR: `sr_static_support_v3`, `sr_lever_hold_v3`, `sr_uprise_v3`
  - VT: `vt_handspring_v3`, `vt_tsukahara_v3`, `vt_yurchenko_v3`
  - PB: `pb_support_hold_v3`, `pb_swing_hs_v3`, `pb_upper_arm_v3`, `pb_dismount_side_v3`, `pb_dismount_hang_v3`, `pb_support_salto_v3`, `pb_giant_v3`, `pb_felge_v3`, `pb_uprise_v3`
  - HB: `hb_giant_v3`, `hb_dismount_v3`
  - UB: `ub_cast_hs_v3`, `ub_sole_circle_v3`, `ub_flyaway_v3`
  - BB: `bb_leap_v3`, `bb_turn_v3`, `bb_acro_v3`
- **v2 Showcase Families:** `vt_yurchenko_v2`, `hb_tkatchev_v2`, `hb_tkatchev_straight_v2`, `ph_circle_flair_v2`, `ph_spindle_v2`, `sr_support_hold_v2`, `pb_moy_v2`, `fx_double_back_v2`, `ub_pak_v2`, `bb_ro_mount_v2`
