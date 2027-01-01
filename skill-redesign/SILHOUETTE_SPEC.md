# Silhouette & Visual Specification — Precision Blueprint (Default) & Style A3 (Legacy)

This document defines the active default visual style (**Precision Blueprint — Multi-Color · Technical**, `maskCompatible: false`) alongside the legacy monochrome **Style A3** presets (`classic-crisp`, `bold-contour`, `v2-classic`). All numeric defaults live in `skill-redesign/style.config.json`.

---

## 0. Active Default: Precision Blueprint (`precision-blueprint`, Multi-Color · Technical)

Preserves Kohei's 3D orthographic skeleton, IK solver, athletic anatomy, view-adaptive hair (WAG swept cap + bun, MAG short crop), and flat 100% frame weight (`phaseProgression.enabled: false`), rendered as a crisp technical blueprint that pairs cleanly with Kohei's soft pastel apparatus cards.

### Palette & Strokes (`style.config.json` → `presets["precision-blueprint"]`)
- **Primary contour & hair (`ink`):** `#1C2229` (deep charcoal), `1.65px` round join/cap on near skin, head, torso, and near shorts.
- **Garment (`garment` / `garmentFar` / `garmentBack` / `garmentBackFar`):** `#263445` (deep technical slate-navy) for front WAG leotard, MAG singlet & near shorts; `#4B5C70` for front MAG far shorts; `#546A80` for posterior torso panel & back-facing near shorts; `#6C8095` for back-facing MAG far shorts.
- **Skin (neutral head/neck + warm/cool R/L limbs):** Opaque `#F5F2EB` (`skinNear`) for head and neck; warm `#F7EFE2` (`skinNearR`) / `#DDD1BE` (`skinFarR`) with `#595046` (`farOutlineR`) for **right** arm & leg; cool `#E6EFF6` (`skinNearL`) / `#C5D2DF` (`skinFarL`) with `#455362` (`farOutlineL`) for **left** arm & leg — zero semi-transparent muddiness. Legacy `skinFar` (`#D6D1C6`) and `farOutline` (`#4A5563`) remain allow-listed.
- **Far outline:** `1.20px` at `0.80` opacity (`farOutlineR` on right limbs, `farOutlineL` on left limbs, `farOutline` fallback).
- **Orientation cue seam (`seam`) & ear ink (`earInk`):** `#FAF8F4` (crisp paper-white) for garment seams; `#1C2229` for ear arc/inner tick lines.
- **Joint ticks (`jointTick`):** `#1C2229` at `0.48` opacity, `1.05px`, ~`3px` perpendicular tick at near elbow and knee.
- **Apparatus & motion notation:** `apparatusFill: #CFD6DD` (`0.42`), `apparatusStroke: #3A4654` (`0.82`), `apparatusGuide: #5C6978` (`0.38`), `arrow: #2C3846` (`0.78`), `twistArrow: #2C3846` (`0.92`), `badgeFill: #FAF8F4`, `badgeStroke: #2C3846`, `badgeText: #1C2229`.
- **Overlap separation:** Painter's order (far limbs → torso → near limbs → head) with `1.4px` separation cutout (`0px` when `legsTogether: true`), preserving true 3D apparatus `<mask>` occlusion (PH horse body, PB near rail).

### Anatomical Orientation Cues (`cues` in `style.config.json`)
1. **Split-tone torso (`spl`):** From `chestDir = projectDir(thoraxBasis.x, camera)`, pure front (`z >= 0.86`) uses `garment`, pure back (`z <= -0.86`) uses `garmentBack`, and intermediate angles clip a posterior `garmentBack` panel along the camera-facing lateral seam (`sideSign = projectDir(thoraxBasis.z, camera).z >= 0 ? 1 : -1`) with a `0.90px` seam line (`0.42` opacity). The outer torso outline (`garmentRimWidth`) draws on top of the clipped panels so edges stay uniform.
2. **Paper-white collar / back neckline (`ccl` / `bcl`):** `1.25px` curved scoop neckline trim drawn on the lower/front edge when not back-facing (front scoop `<mask>` and `ccl` are suppressed when `isBackFacing: chestDir.z < -0.35`). When `chestDir.z < -0.30`, a high straight `1.20px` back neckline (`bcl`) marks the dorsal collar.
3. **Front V-chevron (`cvn`) / Back spine & scapula (`spn` / `scp`):** When `chestDir.z > -0.22`, a `1.35px` paper-white V-chevron connects chest-shoulders to mid-sternum (camera-facing half only when `|chestDir.z| < 0.22`). When `chestDir.z < 0.22`, a `1.20px` vertical dorsal spine seam along `-basis.x` pairs with a `1.05px` (`0.85` opacity) upper scapula V-tick.
4. **Shorts hem / leotard leg trim (`chm`):** `1.20px` paper-white distal hem line on MAG fitted shorts, and subtle hip/leg-cut rim on WAG leotards.
5. **Subtle joint ticks (`jtk`):** Understated `1.05px` charcoal ticks (`0.48` opacity, `3px` long) centered at near `elbow` and `knee`.
6. **Ear arc + inner tick lines (`ero` / `eri`, zero facial features):** Profile / 3/4 views draw a single C-arc (`1.15px`, `0.85` opacity) plus a smaller nested inner arc (`0.90px`, `0.70` opacity) at `pt(-0.10, -0.04)` after `hairMarkup`; front views draw symmetric ear arcs + short inner ticks at `±0.94r` after `hairMarkup`; back views draw outer C-arcs only at `±0.92r` **before** `hairMarkup` so they tuck behind the hair.

### Dual-Mode Live-App Rendering Contract
- **Multi-color redesigned SVGs (`data-render-mode="multicolor"`, `skillImageMultiColor: true`):** Rendered directly via `<img>` in `SkillIllustration.tsx` and `ImageLightbox.tsx` (preserving `useInView` lazy loading and `sanitizeLocalMediaPath`). In Light mode they sit directly on Kohei's `bg-tone-soft` pastel apparatus cards; in dark modes (`html:not([data-mode="light"])`) `.kh-illustration-color` applies a light paper backing (`#f5f2eb`) so charcoal outlines and arrows remain readable.
- **Legacy monochrome CoP assets & shorthands:** Continue rendering through `.kh-mono-mask` (CSS `mask-image`), preserving theme tinting across all 9 themes × 3 modes. `ShorthandSymbol.tsx` is untouched.

---

## 1. Legacy Monochrome Rendering & `.kh-mono-mask` Rules (A3 Presets)
Kohei renders every `skillImagePath` through `.kh-mono-mask` (`src/components/common/SkillIllustration.tsx`, `src/components/common/ImageLightbox.tsx`), which applies CSS `mask-image: url(...)` on a `bg-tone-soft text-tone-ink` container.

1. **Alpha channel = ink density:** CSS `mask-image` ignores RGB colors and multiplies `currentColor` (the apparatus tone across all 9 themes × 3 modes) by each SVG pixel's **alpha**.
2. **Use `#000` with explicit opacity:** Every visible shape in exported SVGs must use `fill="#000"` / `stroke="#000"` paired with `fill-opacity` / `stroke-opacity` (so external `mask-image: url(...)` and standalone preview both render identically).
3. **NEVER use white shapes for cutouts:** White has `alpha = 1.0`, which paints **solid apparatus color** inside a mask! All overlap gaps, collar necklines, hair-over-skin cuts, and shorts-over-thigh cuts MUST use true SVG `<mask>` (`<rect fill="white"/>` + cutout shapes in `fill="black"`).
4. **No double-blended semi-transparent overlaps:** Never stack two semi-transparent shapes of the same body part (e.g., neck + head, or skin under shorts/hair) — composite unified parts inside `<g opacity="...">` or mask the lower layer cleanly.
5. **Dual-scale readability:** Every SVG must read clearly both in `ImageLightbox` (~280–320px) and in compact list cards (**48px thumbnail**).

---

## 2. Style A3 Tonal Hierarchy (`style.config.json`)

| Element | Fill Opacity (v2.0 → v2.1 Bold Target) | Stroke / Rim | Purpose |
| --- | --- | --- | --- |
| **Garment — near / torso** (WAG leotard, MAG singlet & near shorts leg) | `0.98` → `1.00` | Optional crisp `1.2–1.5px` edge contour | Strong core anchor; makes torso orientation & twists unmistakable |
| **Garment — far shorts leg** (MAG only) | `0.60` → `0.68` | Subtle `1.0px` at `0.65` | Clearly separates far thigh from near thigh without fading out |
| **Hair** (WAG swept cap + bun, MAG styled short cut) | `0.96` → `0.98` | None | High contrast vs. face profile so head facing direction reads upside-down |
| **Near skin** (head, neck, near arm, near leg) | `0.70` → `0.80–0.84` | **`1.45–1.75px`** outer contour at `0.95–1.00` | Crisp, high-visibility foreground silhouette readable at both 320px and 48px |
| **Far skin** (far arm, far leg) | `0.35` → `0.46–0.50` | Subtle **`1.0px`** rim at `0.58–0.64` (keeps depth recession without ghosting) | Clear optical recession vs. near limbs while staying legible on soft pastel tones |
| **Overlap `<mask>` cutout gap** | `0` (transparent) | `1.7px` crossing limbs / **`0px` when `legsTogether`** | Clean seam for crossing limbs & overlapping phases; fused clean silhouette when legs are squeezed together |
| **Apparatus** (bars, beam, horse, rings, vault, floor) | `0.24–0.32` | `0.50–0.60` opacity | Crisp grounding spatial reference + true 3D occlusion behind PH horse / PB rails |
| **Motion / orbit / twist arrows** | — | **`1.8–2.0px`** at `0.55–0.78` (`16–17px` bold turn badges) | Clear trajectory & turn notation even inside 48px thumbnails |

### Near vs. Far Limb Classification
A limb (`lArm`, `rArm`, `lLeg`, `rLeg`) is classified as **far** whenever:
- Its average camera-space depth `z` is behind the torso (`z < torsoZ - 0.014`), **OR**
- It is meaningfully behind its opposite paired limb (`z < partnerLimbZ - 0.028`).

This guarantees clear front/back limb distinction in strides, split leaps, straddles, flairs, and twists — while keeping both limbs equally crisp when facing straight toward the camera (`twist ≈ 90°`).

---

## 3. Sculpted Anatomy, Hair & Outfits
Render smooth, continuous **quadratic/cubic Bézier silhouettes** projected from the 3D skeleton — **never** disconnected stick-capsules and **never** faceted 3D polygon triangles.

### Proportions, Contacts & Visibility Rules (v2.1 / v3.2 Refinements)
- **Arms, Palms & Straight-Arm Integrity:** Continuous smooth contour from rounded deltoid → bicep/tricep → clean elbow → forearm swell → slender wrist → sculpted athletic hand (extended blade hand in flight / PH hover, curled grip around bars/pommels/rings, and **flat flexed palm (`handFlat: true`)** when supporting on runway, vault table, floor, or balance beam). **Handstand palm direction (MANDATORY):** Flat palms on handstands/blocks MUST point forward under the face/chest (never backward toward the back!). **Straight-arm rule (MANDATORY):** On PB support/handstands/pirouettes, SR hangs/holds/crosses/swallows/rolls, HB/UB hangs/swings/sole-circles, and PH supporting arms, shoulder-to-anchor distance MUST sit at `~98.5–99.5%` of exact anthropometric reach so IK keeps elbows locked straight (`elbowAngle <= 15°`). Match authentic shoulder angles (e.g., SR front lever arms angled ~`55°–65°` from body, not a rigid `90°` T).
- **Legs, Straight-Leg Integrity & Lead-Leg Continuity:** Continuous smooth contour from hip → sculpted quad → knee → **anatomical calf bulge** → slim ankle → **defined heel** → arched instep → pointed toes (or `footFlat: true` when planted). Keep legs dead straight (`kneeAngle <= 15°`) on straight-leg elements (sole circles, giants, casts, handstands, levers, splits, stretched saltos). Whenever a phase specifies **`legsTogether: true`**, legs actively adduct (`abd ≈ -4.5°` to `-5.5°`) to midline (`z = 0`) with a `0px` seam. **BB / FX lead-leg rule (MANDATORY):** Explicitly track which leg (`near` dark vs `far` light) leads on takeoffs, leaps, switches, turns, and landings so lead-leg identity stays biomechanically accurate and matches the CoP.
- **CoP-Matched Key-Frame Density & Apparatus Clearance:** Never pad simple skills with redundant filler frames (use 3–4 crisp poses when the CoP uses 3–4, e.g., PB swing-to-HS, UB cast-to-HS, PH scissor) so every gymnast renders large and legible even in multi-row SVGs. Never allow limbs or torsos to pass through solid apparatus bodies (vault table, PH horse, BB beam), and keep linear sequences (`BB`, `VT`, `FX`, `PB`, `SR`) cleanly non-overlapping. Omit nonsensical bottom connecting bars on PB uprights.
- **Dual-Scale Boldness (320px & 48px):** Enforce athletic limb volume (`+10–15%` width scales + minimum wrist/ankle SVG pixel floor `>= 3.4px`), crisp `1.45–1.75px` contour strokes (avoiding inner stroke double-blending via clean stroke/fill layering), tighter chronophotography spacing so each figure occupies more of the `viewBox`, and a gentler `phaseProgression` floor (`entry >= 0.85`, `setup >= 0.91`, `core = 1.00`, `exit >= 0.89`) so outer frames and far limbs never fade out on pastel surfaces.
- **Torso:** Athletic shoulders tapering cleanly through ribcage and waist to hips/glutes; blends seamlessly between side-profile curve (chest + lumbar hollow + glutes) and front/back V-taper during longitudinal twists.

### Head & Hair (View-Adaptive from 3D Head Basis)
- **Head profile:** Smooth sculpted cranium with subtle forehead, nose ridge, chin, and jawline contour (no cartoonish eyes/mouth).
- **WAG Hair (`discipline: "WAG"`):**
  - *Profile / 3/4 view:* Sleek swept-back hair cap (`0.96`) from forehead hairline over crown to tapered nape, merging seamlessly into a sculpted athletic chignon/bun behind the upper-back skull.
  - *Front view:* Symmetric sleek crown framing the forehead with subtle top-bun peek.
  - *Back view:* Full swept back-of-head hair with centered bun (immediately signals back-facing during twists).
- **MAG Hair (`discipline: "MAG"`):**
  - *Profile / 3/4 view:* Clean modern athletic short haircut with subtle forward brow/quiff sweep, neat temple contour, and tapered nape.
  - *Front / back view:* Clean symmetric short athletic crop adapting to front vs. back orientation.

### Outfits
- **WAG — Sleeveless Leotard:** Solid garment fill (`0.98`) across the torso with a clean curved **scoop neckline** `<mask>` exposing the base of the neck, clean high-cut hip/pelvis line where legs emerge cleanly in skin tone.
- **MAG — Singlet & Fitted Shorts:** Solid singlet (`0.98`) with scoop collarbone neckline + fitted **mid-thigh shorts** extending ~42% down each thigh, constructed directly along the 3D thigh geometry (with underlying thigh skin masked out) so shorts follow straddles, splits, tucks, and flairs cleanly.

---

## 4. Biomechanics, Composition & 3D Arrow Grammar

### Required Rig Capabilities
1. **2-Bone Analytical IK:** Lock hands and feet (`pins: { lHand, rHand, lFoot, rFoot }`) to exact 3D apparatus anchors so grips on pommels, rails, bars, rings, and landings on floor/beam/springboard never float or clip.
2. **Spinal Torsion & Lateral Bend:** Support independent `hipTwist` and `shoulderTwist`, `arch` (hollow/arch flexion), and `lateralFlex` (side bend) so PH circles/flairs/spindles and twisting skills look biomechanically accurate.
3. **CoP-Faithful Composition & True Apparatus Occlusion:** Match CoP movement density (**5–9 continuous frames** for dynamic skills; **multi-variation stacked rows** via `MultiRowComposer` when a CoP entry depicts multiple variations in one graphic, such as PH circle + flair; unified continuous PH horse strips; tight overlapping bar-swing frames separated by `1.7px` transparent `<mask>` cutouts). Mask limbs physically behind solid apparatus (`z < apparatusFrontZ`, e.g., PH front-support legs behind the horse body, far PB rail) so 3D depth reads unmistakably.
4. **Tight Auto-Framing & Compact SVG Output:** Compute exact bounding boxes across all rendered poses, apparatus, and arrows with consistent clean padding (zero clipping, balanced aspect ratio), auto-place twist labels in the clearest empty quadrant, format path coordinates to 1 decimal, and prune non-overlapping `<mask>` shapes to keep file sizes lean for production.

### Semantic 3D-Anchored Arrows (Use When Direction Is Needed — Skip Redundant Clutter)
- **Use direction arrows when needed (NOT forbidden!):** Emit crisp `swingArc` / `orbitArrow` / directional arcs whenever movement direction would otherwise be ambiguous — especially on circular HB/UB swings (giants, sole circles), PH circles/cross-circles/scissors, PB swings, SR swings/uprises, and whenever the original CoP relies on a direction arrow. Skip redundant dashed `flightArc` overlays on obvious left-to-right parabolic vaults, floor saltos, and beam leaps where the pose progression already reads unmistakably.
- **`flightArc`**: Use only when needed or present in CoP — smooth dashed trajectory curve connecting Phase *i* → Phase *i+1*, automatically curved away from heads/limbs, with a crisp open arrowhead.
- **`swingArc`**: Use on circular bar/ring/PB swings where direction (CW vs CCW) needs explicit visual clarity — circular arc centered on the pivot tracing the swing direction.
- **`orbitArrow`**: Use on PH circles, cross-circles, scissors, and spindles where orbit direction needs clarity — true 3D ellipse projected through the same camera as the apparatus.
- **`twistArrow`**: Clean curved/helical rotation arrow wrapped directly around the twisting phase's spine axis, paired with crisp standardized CoP turn text (`¼`, `½`, `1/1`, `3/2`, `2/1`, `5/2`, `3/1`, `12px+` readable sans-serif) whenever the CoP specifies a turn/twist/spindle. On **half-turn handstand/bar pivots**, use a single-arm pivot pin with the free arm lifted/reaching across (`allowBentArms: true`) instead of dual-hand pretzel grips at `twist: 90`, and place `twistArrow` around the thighs/legs (`t: -0.78`, `radius: 0.44`, `aspect: 0.34`, `sweepDeg: 255`, `strokeWidth: 2.0`) rather than buried on the chest.
- **`holdBadge`**: Subtle, crisp `2s` indicator placed cleanly near strength/balance holds (SR iron cross, maltese/swallow, FX V-sit, BB scale) whenever `(2 s.)` is required.
