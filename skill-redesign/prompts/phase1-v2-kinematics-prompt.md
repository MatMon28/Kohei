# Prompt: Kohei Skill Graphics Redesign — Phase 1 v2 (Clean-Room Physics Kinematics & CoP-Density Proof-of-Concept)

You are continuing the **Kohei gymnastics skill graphics redesign** strictly inside `skill-redesign/`. Pilot v1 built the Style A3 `.kh-mono-mask` renderer, apparatus rigs, validator, and gallery, **but failed visual review** for two critical reasons: (1) too few frames per skill (3–4 sparse poses instead of 5–9), and (2) biomechanically impossible pose transitions caused by hand-guessing isolated 3D Euler angles.

Your job is to upgrade the engine to a **100% clean-room, physics-driven kinematic trajectory system (v2)** with **CoP-density 5–9 frame layouts**, **subtle progressive phase emphasis**, and **multi-variation parity**, and prove it on **3 hardest stress-test skills** before touching the remaining 7 pilot skills.

---

## Strict Boundaries & Copyright Clean-Room Rule (Non-Negotiable)
1. **100% Clean-Room Original Artwork:** Do **NOT** copy, crop, re-vectorize, recolor, or 1-to-1 pixel-trace any FIG CoP image from `public/cop-media/`. Every silhouette, path, layout coordinate, and trajectory must be independently generated from gymnastics physics and Kohei's own Style A3 engine so nobody can claim original FIG artwork was reused without permission.
   - You MAY inspect the original CoP images *solely* to verify factual gymnastics structure: which skill variations are packed into the entry (e.g., circle + flair in `PH-II.1`), approximate movement phase density (5–9 frames), travel direction, and space-efficient CoP layout conventions.
2. **Workspace Isolation:** Do **NOT** modify `src/`, `public/`, `docs/`, `android/`, `package.json`, or any existing app file. Keep all code, configs, specs, SVGs, and galleries strictly inside `skill-redesign/`. Do not add npm packages.

---

## Mandatory First Reads
Read these files completely before designing or writing code:
1. `skill-redesign/PROGRESS_AND_POSTMORTEM.md` (exact summary of v1 modules + full breakdown of every Pilot v1 biomechanical & layout mistake to eliminate)
2. `skill-redesign/SILHOUETTE_SPEC.md` (locked Style A3 tonal hierarchy & `.kh-mono-mask` alpha-only rules)
3. `skill-redesign/style.config.json`
4. Existing engine files to refactor/extend: `skill-redesign/engine/skeleton.mjs`, `skill-redesign/engine/renderer.mjs`, `skill-redesign/engine/arrows.mjs`, `skill-redesign/library/apparatus.mjs`, `skill-redesign/engine/validate.mjs`

---

## Core Design Decisions Already Agreed With the User
1. **CoP-Proven Space-Efficient Layouts (5–9 Dense Frames):**
   - Represent skills using compact, high-density CoP spatial conventions rather than wide sparse strips:
     - **Pommel Horse (`PH`):** 5–6 continuous frames arrayed along **one continuous unified horse silhouette** with paired pommel grips (NOT separate miniature horses).
     - **Bars (`HB`, `UB`, `PB`) & Vault (`VT`):** 6–9 tightly sequenced frames allowing natural close/overlapping swing-arc frames around bar pivots (just like real CoP chronophotography), with clean `1.7px` transparent `<mask>` overlap seams separating overlapping figures.
2. **Multi-Variation / Multi-Skill Parity:**
   - Whenever a single CoP skill entry shows **multiple variations in the same image** (for example, `cop-mag-PH-II.1` illustrates *both* a closed-leg circle row and a straddled flair row in the same graphic), our generated SVG **MUST include all shown variations** cleanly stacked/composed in the same SVG!
3. **Subtle Progressive Phase Emphasis (Experimental — User Wants to Evaluate Visually):**
   - Add a configurable `phaseProgression` block in `style.config.json` (e.g. entry/setup/follow-through frames rendered at `~0.74–0.84` overall phase opacity multiplier, ramping smoothly to `1.00` on the core skill-defining peak/flight/twist/release frames), while preserving Style A3's internal tonal hierarchy (`garment > hair > near skin + rim > far skin`) and crisp `<mask>` cutouts between overlapping phases!
   - Expose a **Phase Progression: On / Flat (100%)** toggle in the interactive review viewer so the user can directly compare subtle progression vs. equal-strength frames.

---

## Deliverables

### Part 1 — Kinematic Physics Engine & Renderer Upgrades (`skill-redesign/engine/`)
1. **Create `engine/kinematics.mjs` — Continuous Physics Trajectory Generators (Pure ESM):**
   Replace isolated manual Euler guessing with connected physical motion segments that pass continuous state `(pos, velocity, facing, pitch, twist)` from segment to segment and sample dense frames automatically:
   - **`BarSwingSegment`**: Rotates continuously around an exact bar pivot (`startAngle → endAngle`, explicit `CW`/`CCW` direction) with hands IK-locked (`0.000` error), sampling 2–3 close swing/tap frames with continuous body whip and guaranteed facing continuity into release.
   - **`ParabolicFlightSegment`**: Starts from the exact exit pitch, facing, and position of the previous segment and integrates continuous somersault rotation (`pitch(t) = pitch0 + somersaultDeg * t`) and longitudinal spin (`twist(t) = twist0 + twistDeg * t`) along a true parabola (`x(t), y(t)`), sampling 3–5 evenly spaced frames so reversed somersaults or mid-air facing teleports are **mathematically impossible**.
   - **`PhOrbitSegment`**: Continuously drives hips & legs around a full 360° circular orbit (`0° → 72° → 144° → 216° → 288° → 360°`, sampling 5–6 frames along one continuous unified horse strip) in either `closed` (circle) or `straddle` (flair) form, with optional continuous `spindleDeg`. Enforces authentic PH biomechanics: sweeping legs travel in a wide horizontal/diagonal plane around the horse, shoulders counter-lean naturally, and the releasing hand lifts **just enough above the pommel** for legs/hips to clear (NEVER waving overhead!).
   - **`VaultEntrySegment`**: Models authentic continuous round-off handstand → snap-down onto springboard → arched flic-flac back-handspring (`+180°` clockwise rotation preserving backward-facing entry onto table, NEVER flipping into a front handspring!) → repulsion block into `ParabolicFlightSegment`.
   - **`MultiRowComposer`**: Supports stacking multiple variation rows cleanly inside one SVG (e.g., Top Row: 5-frame PH Circle; Bottom Row: 5-frame PH Flair) with unified tight `viewBox` framing.

2. **Upgrade `engine/renderer.mjs` & `library/apparatus.mjs`:**
   - Support **inter-phase `<mask>` overlap cutouts** cleanly so tightly packed / overlapping bar-swing and vault frames separate cleanly without muddying into blobs.
   - Support **`phaseProgression`** opacity scaling (per-phase `weight` or role-based `entry`/`core`/`exit` multiplier from `style.config.json`) without causing double-blending inside any single gymnast figure!
   - Add **continuous single-strip PH apparatus mode** (`layout: "continuous-strip"` with clean horse rail + per-station pommels + minimal legs) to `library/apparatus.mjs`, and refine silhouette proportions (athletic torso/thighs/calves/neck/head) so figures look dynamic and fluid at both 320px and 48px.

3. **Upgrade `engine/validate.mjs` — Physics Continuity & Density Checks:**
   Keep all existing checks (IK accuracy, bone integrity, joint limits, `.kh-mono-mask` alpha-only compliance, semantic parity) and ADD:
   - **Minimum frame density:** Reject dynamic skills with `< 5` frames (multi-phase vaults/releases/double saltos `>= 6`, PH full circles/flairs `>= 5` per variation; static holds remain `1`).
   - **Kinematic rotation continuity:** Verify frame-to-frame `pitch` progression strictly matches the declared somersault direction (`CW`/`CCW`) with no backwards jumps.
   - **Facing/twist continuity:** Reject unmotivated facing flips (`> 75°` twist delta between adjacent frames without an active declared twist).
   - **PH free-hand sanity:** Verify lifted hands during PH circles/flairs stay within realistic clearance above pommel height (never overhead).

---

### Part 2 — 3-Skill Proof-of-Concept (Fix the 3 Hardest Failures First!)
Before touching the other 7 pilot skills, prove the v2 engine on these **3 exact stress-test skills** (inspect their original CoP images visually via Playwright screenshot ONLY to confirm factual skill structure, variation count, and movement direction):

1. **`cop-wag-VT-4.32`** — *Round-off, flic-flac on – stretched salto backward with 1/1 twist (360°) off* (`public/cop-media/skills/wag/VT/VT_4.32.webp`):
   - **7–8 continuous frames** left-to-right: round-off handstand → snap-down onto springboard (facing left) → arched flic-flac back-handspring block on vault table (chest facing UP-RIGHT — true backward entry!) → rising stretched backward salto with clockwise somersault rotation & continuous 360° twist (`1/1` arrow) → inverted twist → descending open-out → stuck landing facing left on mat.
2. **`cop-mag-HB-II.23`** — *Tkatchev straddled 1/2 turn to double el-grip* (`public/cop-media/skills/mag/HB/HB_GR2_023.svg`):
   - **6–7 continuous frames**: 2–3 close counter-clockwise forward tap-swing frames around the high bar (hands IK-locked) → backward release clearing the bar in wide 3D straddle (**feet/back leading backward over the bar while chest faces back toward the bar**, NEVER head-first forward!) → continuous 180° (`½`) twisting descent → double el-grip re-catch hang on bar.
3. **`cop-mag-PH-II.1`** — *Any circle or flair in side support* (`public/cop-media/skills/mag/PH/PH_GR2_001.svg`):
   - **Multi-variation parity (2 stacked rows in ONE SVG)** along continuous unified horse strips:
     - **Top row (5 frames):** Complete 360° closed-leg circle (front support → right flank with low left-hand lift → rear support → left flank with low right-hand lift → front support).
     - **Bottom row (5 frames):** Complete 360° wide straddled flair (front → right flank → high wide rear flair → left flank → front), plus clean subtle direction/orbit cue.

---

### Part 3 — Visual Self-QA & Interactive Side-by-Side Review
1. Run `render-cli.mjs` and `validate.mjs` — **0 errors** across all 3 v2 proof-of-concept skills (keeping the other 7 pilot skills intact or clearly marked as v1 until v2 is approved).
2. Capture high-resolution Light & Dark Playwright screenshots of the 3 v2 skills side-by-side against the originals and **visually inspect EVERY screenshot with `read_file`**, ruthlessly verifying:
   - Are there 5–8 readable frames showing the complete continuous movement?
   - Is every single frame's facing, rotation direction, arch/hollow, and hand/foot contact 100% physically possible and biomechanically true?
   - Does the subtle phase progression look helpful and crisp (and stay legible at 48×48px)?
   - Does `PH-II.1` cleanly display BOTH the circle row and flair row in one well-proportioned SVG?
   - Does `.kh-mono-mask` render cleanly with zero mask artifacts in Light and Dark modes?
3. Iterate until all 3 pass visual inspection cleanly, then update `skill-redesign/PROGRESS_AND_POSTMORTEM.md`, run `node scripts/export-agent-context.mjs --check`, and present the **3 v2 skills in a self-contained interactive inline HTML side-by-side widget** (Original vs. New v2, with `Kohei Mask / Raw`, `Light / Dark Tone`, `Progression On / Flat 100%`, and `48px` thumbnail toggles) so the user can approve the v2 approach before scaling to the rest of Phase 1.
