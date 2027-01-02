---
name: kohei-skill-redesign
description: >-
  Runbook and helper scripts for the Kohei gymnastics skill graphics redesign
  under `skill-redesign/`. Use when redesigning, migrating (v1 to v2.x),
  tuning silhouettes/presets, validating physics/IK/masks, reviewing side-by-side
  renders, planning Phase 2 batch authoring, or importing a Gemini Chat / AI
  Studio redesign `.zip` from `prompts/` to move skill/family JSONs and update
  redesign docs.
---

# Kohei Skill Graphics Redesign Workflow

Follow this loop to iterate fast with minimal tokens, zero repeated setup, and always-current handoff documentation. Do not duplicate the visual spec or workflow architecture here — read those canonical files as linked below.

## Hard Rules (Always On)
1. **100% clean-room original artwork:** Never copy, crop, re-vectorize, recolor, or 1-to-1 trace any FIG CoP file in `public/cop-media/`. Inspect originals solely to confirm factual skill structure, variation row count, frame density, and movement direction.
2. **Minimal verbosity & direct communication:** No preambles, recaps, long explanations, or self-praise (*"flawless"*, *"perfect"*, *"museum-quality"*). If apparatus or count is missing when planning/picking skills, ask in 1 short line before proceeding; after presenting the interactive review view, ask concisely (`Changes?`).
3. **Workspace isolation until Phase 3 sign-off:** Do **not** modify `src/`, `public/`, `docs/`, `android/`, `package.json`, or `scripts/`. Keep redesign code, specs, SVGs, and galleries inside `skill-redesign/` (and workflow improvements inside `.agents/skills/kohei-skill-redesign/`).
4. **Dual-mode compiled rendering only (Precision Blueprint default vs. legacy `.kh-mono-mask`):** Never hand-draw raw SVG paths — always compile `engineVersion: 2` JSONs via the 3D kinematics engine. Default preset `precision-blueprint` (`maskCompatible: false`, `data-render-mode="multicolor"`) emits explicit palette fills/strokes allow-listed in `style.config.json` (rendered via `<img>` in live app with `skillImageMultiColor: true` and `.kh-illustration-color` dark-mode paper backing). Legacy monochrome presets (`classic-crisp`, `bold-contour`, `v2-classic`) and un-migrated CoP assets keep `.kh-mono-mask` alpha-only ink (`#000000` outside `<mask>`, unique mask IDs across rows). `ShorthandSymbol.tsx` stays monochrome `.kh-mono-mask`.
5. **Windows `pwsh` hygiene:** Never write complex regexes, SVG/HTML snippets, or multi-line scripts inside inline `node -e` commands (causes PowerShell `ParserError`). Use the `.mjs` helpers below or a temporary script in the conversation scratch directory.
6. **No silent shortcuts:** Never weaken `validate.mjs` thresholds, delete variation rows, or drop frames to make a check pass.
7. **Straight limbs, exact directions & needed arrows:** Never bend elbows (`> 18°`) on straight-arm elements (**including ALL PH support and hover/free arms**) or knees (`> 18°`) on straight-leg elements (sole circles, giants, levers, splits). Always verify body-frame rotation direction (**trace hair/nose/chest AND leading body side** — `CCW` + `twist=180` = heels/back-leading back uprise on HB/SR vs `CCW` + `twist=0` = chest-leading backward giant/forward swing; **PB `pitch: -36` = legs forward `+X`, `+36` = back `-X`**), **flat-palm wrist-extension direction** (`arm.upperBasis.x` / dorsal side on handstands & vault blocks, flush on top of contact plane — never `+thoraxBasis.x`!), **uncrossed hand-pin Z signs** matching shoulder Z signs after changing `twist`, **pointed airborne feet** (`footFlat: false` unless pinned/anchored to a surface), **PH scissors starting with legs on the LEFT** whenever possible (**canonical `ph_scissor_v3` peak template**: F0 left peak `pitch: 44, twist: 162, pos.y: 1.94, lHand→pommelR, rSh:[108,32,0] free, lHip:[42,12,0] horiz, rHip:[132,16,0] up`; F1/F3 straddles `twist: 90`, **both hands on pommels**, `abd: 46` with near leg LEFT on F1 / RIGHT on F3; F2 right peak `pitch: -44, twist: 18, pos.y: 1.94, rHand→pommelL, lSh:[108,32,0] free, lHip:[132,16,0] up, rHip:[42,12,0] horiz`), **PH end circles placed outside the pommels** (`horseTop` + `offset.x`/right-or-left leather/`showPommels: false`, with the weight-bearing arm perpendicular to the floor and the free arm resting beside the body on flanks), **PB side dismounts extending `xEnd` past landing** with oblique view (`yaw: 14, pitch: 8`), **SR straddle legs projecting clearly outside the rings/straps while keeping a consistent side-ish camera (`yaw ~18°`) matching L-sit**, **both arms checked on BB cartwheels/half-cartwheels** (use pure side-abduction `lHip/rHip: [0, abd, 0]` — never sagittal `±flex` — during `±45°`/`±135°` oblique cartwheel turns so `lLeg`/`rLeg` never cross in Z and invert dark/light near-vs-far shading; also check `rArm`/`lArm` camera-Z vs `torsoZ - 0.014` when `camera.pitch > 0` on PH rear support so the near support arm stays dark/near!), **V-sit butt clearly raised off floor with near-perpendicular legs**, BB/FX near-vs-far lead leg & turn order, and zero apparatus penetration (VT table, PH horse, BB beam). Explicitly write `(startDeg → endDeg arrowhead direction)` in Y-up math (`-156→-28` bottom `→`, `118→62` top `→`, `42→-42` right `↓`, splitting into 2 arcs when CoP shows up+down arrows) and `(left=far / right=near)` directly from the crisp reference image before editing JSON. Direction arrows (`swingArc`/`orbitArrow`) are **not** forbidden — use them whenever actually needed to disambiguate direction (PH circles/scissors, PB/SR swings, HB giants), while skipping redundant arcs on obvious linear flights and omitting unused bar context when it clutters single-bar UB sequences. Match the CoP's actual key-frame count (3–4 for simple skills) instead of padding filler frames that shrink figures.
8. **Script → sample → full batch + Two-Pass Visual QA & subagent parallelization:**
   - **Script → sample → full batch + 100% visual QA (default for large/patterned batches):** Never hand-author every skill one by one in a large batch. Build/update a deterministic generator script, validate & visually inspect a minimal representative sample (Pass 1) covering each distinct family/rig, movement/rotation/camera direction, and tricky edge case, fix root causes in the script/families until clean, then generate the full batch. **Do not stop at `validate.mjs`:** run a **Pass 2 Full-Batch Unbiased Visual Audit** on every generated skill using fresh `research` QA critic subagents (`Model: "flash"`, zero authoring context, `max 4` concurrent, up to 15 skills per subagent; or main thread if `<= 8` skills), tag defects `SCRIPT/FAMILY` vs `OUTLIER`, fix root causes first, and re-inspect **only** the skills that changed (never all of them) until clean.
   - **Never** spawn 1 cold agent per skill (burned `2.42M` tokens on 18 skills & hit HTTP 429 quota).
   - **When a bespoke creation or rework task involves `> 8` skills/images** that cannot be generated by a single deterministic script, split them into **disjoint batches of 4–6 skills** (grouped by apparatus) and invoke **staggered `self` subagents (`max 2` concurrent at a time to avoid HTTP 429 burst spikes; revive interrupted subagents via `send_message` to preserve warm context)** (`invoke_subagent`, `Workspace: "inherit"`). Each subagent owns only its assigned `skill-redesign/skills/<dir>/<id>.json` files (never edit shared `engine/` or `families/` files in parallel — report engine bugs to the coordinator to fix sequentially).
   - **When `<= 8` skills/images**, work directly in the main thread (1–2 skills per turn).
   - For large Phase 2 catalog scaling, prefer verified parameterized families (`families/*_v3.json`), 1 reused `flash_lite` tagger (8–10 refs/call, tiny JSON tags, zero 3D coords), and deterministic 0-token compilation.
9. **Fresh individual ref reads & original CoP documentation fallback:** Never rely on reference images read earlier in the chat or edit from user text notes alone. Right before authoring **or reworking** any skill (or sample), read its **individual** `skill-redesign/cache/refs/<id>.png` at `MediaResolution: "high"` (never 4-up sheets as a substitute), at most **1–2 skills per turn**.
   - **Original CoP documentation (fallback only — do NOT use by default):** The original FIG CoP documentation is available in `MAG_documentation/` and `WAG_documentation/`. Do **not** read it by default; consult it **only** when the crisp reference image (`skill-redesign/cache/refs/<id>.png`) is unclear or ambiguous (e.g., illegible details, uncertain rotation/turn direction, or unclear skill description).
10. **Targeted rendering on error corrections ONLY:** When the user asks to correct errors on specific skills, pass `--skill <id1,id2,...>` to **every** command (`prep-references.mjs`, `preflight.mjs`, `capture-diff.mjs`, and `build-review-widget.mjs`). Render, diff, and show **only** the skills requested for correction (or use `--modified` for partial passes) — never re-render or rebuild the whole batch (`--all`).
11. **MAG/WAG dedup, `verySimilar` reuse & compact JSON:** `skill-redesign/skill-overlaps.json` + `skill-redesign/engine/overlaps.mjs` auto-synthesize & validate `identical` MAG↔WAG twin SVGs (including `HB ↔ UB` rig adaptation) from one primary `.json` during `render-cli.mjs` / `preflight.mjs` — never author duplicate alias `.json` files on disk. If asked for `N` new skills (e.g. 10), produce `N` distinct non-alias skills. For `verySimilar` skills (tagged `[reuse: <partnerId> — <diff>]` in `CATALOG_STATUS.md`), copy/adapt the partner JSON per `reuseHint` with only the required delta. Required v2 JSON fields: `id`, `engineVersion: 2`, `discipline`, `apparatus`, `nameEn`, `originalRef`, plus `extends` or `rig`/`camera`/`segments`/`rows`/`arrows`. Omit redundant defaults/boilerplate, and only add/edit `families/*_v3.json` when genuinely reusable across multiple skills without breaking existing dependents.

---

## Step-by-Step Runbook

### 1. Load Live State & Pick Skills (No Prompt Needed)
Read these files first (only what the task needs):
- [PROGRESS_AND_POSTMORTEM.md](../../../skill-redesign/PROGRESS_AND_POSTMORTEM.md) — start with **Section 0 (Current Status & Next Step)**; this replaces hand-written continuation prompts.
- [CATALOG_STATUS.md](../../../skill-redesign/CATALOG_STATUS.md) — compact auto-generated map of all done vs. pending CoP skills grouped by apparatus and matched `*_v3`/`*_v2` family (regenerated via `cluster-catalog.mjs`; excludes pending `identical` MAG/WAG aliases and tags `verySimilar` pending skills with `[reuse: <partnerId> — <diff>]`). When asked *"what's left?"* or to pick a batch/family, **never guess IDs** — read `CATALOG_STATUS.md` (regenerating it if stale) and select `N` distinct non-alias IDs. If apparatus or count is missing, ask in 1 short line first.
- [V3_PIPELINE_PLAN.md](../../../skill-redesign/V3_PIPELINE_PLAN.md) — approved v3 reference-first, non-VT/FX primitive & tiered `run_workflow` implementation plan (follow this when implementing or running the v3 batch pipeline).
- [SILHOUETTE_SPEC.md](../../../skill-redesign/SILHOUETTE_SPEC.md) — locked Style A3 anatomy, contact, hair, outfit, and occlusion rules.
- [style.config.json](../../../skill-redesign/style.config.json) — active preset, tokens, and `presets` definitions.
- When authoring or migrating skills, read [authoring-checklist.md](./references/authoring-checklist.md).

### 2. Scope Gate, Crisp Reference Prep & Script / Family Authoring (v3.3 Loop)
- **Large / patterned batches (Script → Sample → Full Batch → Unbiased Critic QA):**
  - Inspect CoP references for recurring patterns, edge cases, and variation deltas right before coding.
  - Build/update a deterministic generator script and pick the **smallest representative sample** covering each distinct:
    1. `extends` family or rig/apparatus variant
    2. pose/movement/rotation direction or camera angle
    3. tricky edge case (multi-row variation, twist/flight/orbit arrow, `handFlat`/`footFlat` transition, clearance risk)
  - **Pass 1 (Sample Gate):** Run Steps 3–4 on the sample first (`--per-page 1` or `2` at `MediaResolution: "high"`), fix root causes in the script/families (not one-off manual patches) until clean, and show the sample in the interactive view if user confirmation is needed.
  - **Pass 2 (Full Generation + 100% Unbiased Critic Audit):** Run the deterministic script for the full batch, run `preflight.mjs`, then capture diff sheets for **every** generated skill and run the **Unbiased QA Critic** subagent audit in Step 4 (fixing `SCRIPT/FAMILY` bugs first, then `OUTLIER` overrides, and re-inspecting only modified skills until clean).
- **Bespoke batches & subagent parallelization (`> 8` images):**
  - If a bespoke creation or rework task covers **`> 8` skills/images**, split into disjoint **4–6 skill batches** (by apparatus) and dispatch **staggered `self` subagents (`max 2` concurrent)** (`Workspace: "inherit"`). Keep shared `engine/` and `families/` edits sequential in the coordinator.
  - Inside any single thread (coordinator or subagent), work on **1–2 skills per turn** — never load 6–24 references in one turn and bulk-author all of them from memory.
- **Crisp reference hygiene (MANDATORY on initial authoring AND every rework turn):** Raw MAG CoP SVGs carry tiny intrinsic dimensions (`~90×55pt`) and WAG WebPs often include 1px PDF table borders and large vertical row gaps. Always ensure crisp `900px` individual PNGs exist in `skill-redesign/cache/refs/<id>.png` via `prep-references.mjs` (pass `--skill <id1,id2>` when correcting specific skills):

```powershell
node .agents/skills/kohei-skill-redesign/scripts/prep-references.mjs --skill <id1,id2>
node .agents/skills/kohei-skill-redesign/scripts/cluster-catalog.mjs
```

- **Fresh individual ref read + written visual transcription BEFORE touching JSON:**
  1. Read **1–2 individual** `skill-redesign/cache/refs/<id>.png` files at **`MediaResolution: "high"`** right before authoring or editing them (mandatory even on rework rounds 2, 3, 4+ — never assume earlier-turn images are still accurate in memory). Only consult `MAG_documentation/` or `WAG_documentation/` if the crisp reference image is genuinely unclear or ambiguous — never by default.
  2. Before writing or editing JSON, write a brief **visual transcription** directly from the image: `(1) CoP key-frame count & row count, (2) exact entry / core / exit poses & body facing, (3) support hand/leg & lead leg (near vs far), (4) movement + rotation/turn direction & arrow count with (startDeg → endDeg), (5) apparatus clearances & camera angle`.
- **Quota-safe catalog scaling (Phase 2):** Prefer verified parameterized families (`families/*_v3.json`) + 1 reused `flash_lite` tagger (8–10 refs/call, tiny JSON tags, zero 3D coords) + deterministic 0-token compilation. Reserve bespoke LLM authoring for new families or rare outliers.

### 3. Implement & Run CLI Preflight Gate (Before Any Screenshot)
Batch edits for the current 1–2 skills (or subagent's 4–6 skill batch), then run the targeted single-command gate (**always pass `--skill <id1,id2,...>` on error-correction runs** — never re-render untouched skills; add `--fact-sheet skill-redesign/cache/facts` when fact sheets exist):

```powershell
node .agents/skills/kohei-skill-redesign/scripts/preflight.mjs --dir <batchDir> --skill <id1,id2> --v2 --fact-sheet skill-redesign/cache/facts --strict-isolation
```

(Only omit `--skill` when intentionally validating a brand-new full batch at the end; omit `--v2` to also verify v1 baseline skills; add `--preset <key>` to audit a specific preset.)

The script renders SVGs, runs `validateSkill` + `validateMonoMaskSvg`, prints byte-size/IK/viewBox deltas, checks `git status --short` for edits outside allowed folders, and runs `node scripts/export-agent-context.mjs --check`.
**Fix all errors and unintended overlap warnings in CLI before opening Playwright.**

### 4. High-Resolution Adversarial Visual QA (Two-Pass + Unbiased Critic Subagent)
Capture crisp side-by-side contact sheets (`--per-page 2` by default; auto-escalate to **`--per-page 1`** for multi-row variations, `verySimilar` deltas, twist/orbit-arrow skills, or near-threshold IK/clearance warnings — never 3-up/4-up):

```powershell
node .agents/skills/kohei-skill-redesign/scripts/capture-diff.mjs --dir <batchDir> --skill <id1,id2> --per-page 2
```

Optional flags: `--presets` (compare all presets in `style.config.json`), `--flat` (add Flat 100% column), `--out <pngPath>`. (On error-correction turns, always pass `--skill <id1,id2>` — never `--all`.)

- **Unbiased QA Critic subagent (MANDATORY for Pass 2 full-batch audits, reworks & stubborn skills):** To eliminate author confirmation bias while keeping 100% visual coverage even on script-generated batches, invoke fresh `research` subagents (`Model: "flash"`; zero authoring context; `max 4` concurrent; **up to 15 skills per subagent**; or main thread for quick `<= 8` skill passes if preferred). Give each critic **only** its assigned diff PNG paths (read at `MediaResolution: "high"`, 1–2 skills per turn) and the 7-point checklist below, and require a blunt per-skill verdict:
  - `PASS`, or
  - concrete defects tagged **`SCRIPT/FAMILY`** (shared pattern bug to fix in the generator/family) vs **`OUTLIER`** (single-skill override).
  - If the critic hits a genuine ambiguity in `cache/refs/<id>.png`, it may consult `MAG_documentation/` or `WAG_documentation/` for **that specific skill only** (never by default).
- **Adversarial defect-listing (ban self-praise):** Never rubber-stamp a sheet with generic praise (*"flawless"*, *"museum-quality"*, *"perfect execution"*). For each skill, actively hunt for mismatches between `Original CoP` and `New SVG` across the **7-point visual audit**, writing down every concrete difference found (or confirming zero mismatch per point):
  1. **Movement / rotation / turn direction** (HB/UB `fwd` vs `bwd` swing & dismount momentum; BB/FX turn facing order).
  2. **Hand & palm orientation** (handstand fingers forward under face, never backward; exact support hand vs free/hover hand on PH).
  3. **Straight arms & straight legs + key angles** (sole circles, giants, levers ~60° shoulder angle, high PH scissor amplitude).
  4. **Lead-leg & camera clarity** (BB/FX near vs far leg continuity across takeoffs/switches/turns; 3/4 view for straddles).
  5. **Zero apparatus penetration & clean spacing** (no arms/body passing through VT table, PH horse, or BB beam; no crowded linear overlaps).
  6. **CoP-matched frame count & figure scale** (no redundant filler frames shrinking the gymnast; clean apparatus silhouettes without extra bars).
  7. **Needed direction arrows & `.kh-mono-mask` legibility** (direction arrows present and matching CoP start/end/arrowhead; clean Light/Dark & 48×48px rendering).
- **Pass 3 — Root-Cause Fix & Targeted Re-QA (no ceremonial final QA):** Never ship right after viewing a QA sheet that still has any visible mismatch. Fix all `SCRIPT/FAMILY` defects in the deterministic script/family first, patch only true `OUTLIER` skills, and re-run Steps 3–4 on **only those modified skills** (`--skill ... --per-page 1` or `2`, `high` res) until every skill returns `PASS`. If a skill needs `> 2` manual nudges, pause and fix the underlying engine/layout rule instead.

### 5. Mandatory Interactive Review View (Strict Vertical List!)
After **every** run that produces or updates skill SVGs, generate the reusable interactive review view directly into the conversation artifact directory (never hand-write a one-off HTML viewer). On a new batch, replace the previous batch completely in the interactive preview (zero leftovers from earlier batches):

```powershell
node .agents/skills/kohei-skill-redesign/scripts/build-review-widget.mjs --dir <batchDir> --skill <id1,id2> --out "<ArtifactDir>/skill-review.html" --verify
```

**Strict Interactive View format (enforced by `build-review-widget.mjs`):**
- Single vertical numbered list (`1.`, `2.`, `3.`, ...) with each skill's ID/name + CoP description.
- Side-by-side: **Original CoP** (left) vs rendered **Precision Blueprint · multi-color** (right; never single-color mono mask or raw/unmasked SVG).
- **On partial redesign passes:** pass `--modified <id1,id2>` alongside the batch so the default tab shows only modified skills (preserving original batch numbers) and a second tab shows untouched skills. When showing only targeted skills (`--skill <id1,id2>` without `--modified`), no tabs are rendered.
- **Zero clutter:** no raw SVG/JSON toggle, theme/surface switcher, preset switcher, 48px thumbnail, diagnostics panel, or extra metadata text.

Save or register the generated `.html` in `<ArtifactDir>/skill-review.html` (with `ArtifactMetadata` when creating as a user-facing artifact), include `<agent-embed src="file:///..."></agent-embed>` (or link the standalone artifact when tall) in your response, and ask concisely: `Changes?`

### 6. Keep Docs Always Handoff-Ready (Zero-Prompt Continuity)
Update [PROGRESS_AND_POSTMORTEM.md](../../../skill-redesign/PROGRESS_AND_POSTMORTEM.md) at the end of every run so the user **never** needs to ask you to write a prompt for the next chat:
- Update **Section 0 (Current Status & Next Step)**: active/default preset, completed v2.x skills vs. remaining backlog, open user decisions, and the exact next task/skills to run.
- Append compact metrics for modified skills (frames/rows, viewBox, SVG bytes, max IK error, validation status).
- Update `SILHOUETTE_SPEC.md` or `WORKFLOW.md` if any visual rule, preset, or phase decision changed.
- Regenerate `skill-redesign/CATALOG_STATUS.md` and `skill-redesign/cache/clusters/` via `node .agents/skills/kohei-skill-redesign/scripts/cluster-catalog.mjs` whenever skills or families are added.

### 7. Mandatory Post-Run Workflow Retrospective
Before finishing any run, spend one quick check asking:
- Did any file take `> 2` manual tuning edits? → Add/fix an engine default, auto-placement rule, or validator diagnostic.
- Did any command, shell quote, Playwright call, or mask check fail? → Fix the helper script or add a guardrail here.
- Did the run read unnecessary images/files or repeat manual steps? → Tighten `capture-diff.mjs`, `preflight.mjs`, or `authoring-checklist.md`.
- Did a new reusable pattern emerge (e.g., new family or occlusion helper)? → Record it in [authoring-checklist.md](./references/authoring-checklist.md) and log a 1-line entry in **Section 5 (Workflow Retrospective Log)** of `PROGRESS_AND_POSTMORTEM.md`.

Only finish after any workflow improvement discovered in that check is applied to the relevant doc/script.

---

### 8. Importing a Gemini Chat / AI Studio Redesign `.zip` from `prompts/`
When the user places a `skill-redesign-*.zip` exported from Gemini Chat / Google AI Studio (following [gemini-chat-skill.md](../../../skill-redesign/prompts/gemini-chat-skill.md)) into `prompts/` and asks to import/move the skills and update docs:

1. **Inspect & extract into `skill-redesign/`** (validates JSON schemas, blocks path traversal / disallowed files, places `skills/<batchDir>/<id>.json`, optional `families/<id>.json`, and optional `scripts/<name>.mjs|.js`, and prints `docs-updates/*.md`):
   ```powershell
   node .agents/skills/kohei-skill-redesign/scripts/import-gemini-zip.mjs --zip prompts/<file>.zip --dry-run
   node .agents/skills/kohei-skill-redesign/scripts/import-gemini-zip.mjs --zip prompts/<file>.zip
   ```
   *(Omit `--zip` when there is only one `.zip` in `prompts/`.)*
2. **Ensure crisp references & run targeted CLI preflight** for every imported batch/skill (renders standalone `.svg`s to `skill-redesign/output/<batchDir>/` and verifies `0` errors, `0` warnings, and workspace isolation):
   ```powershell
   node .agents/skills/kohei-skill-redesign/scripts/prep-references.mjs --skill <importedIds>
   node .agents/skills/kohei-skill-redesign/scripts/preflight.mjs --dir <batchDir> --skill <importedIds> --v2 --strict-isolation
   ```
   If `preflight.mjs` flags any validation error or warning, fix the imported JSON (or check the crisp ref) before proceeding.
3. **Merge `docs-updates/*.md` cleanly (never overwrite whole docs):**
   - Merge `docs-updates/progress-section0.md` into **Section 0 (Current Status & Next Step)** of [PROGRESS_AND_POSTMORTEM.md](../../../skill-redesign/PROGRESS_AND_POSTMORTEM.md) (including SVG byte sizes & IK metrics from `preflight.mjs`).
   - If `docs-updates/retrospective-notes.md` or `docs-updates/doc-patches.md` is present (or new `families/*_v3.json` were imported), merge new family entries into [authoring-checklist.md](./references/authoring-checklist.md) and `skill-redesign/DSL_CHEATSHEET.md`, and log 1-line takeaways into **Section 5** of `PROGRESS_AND_POSTMORTEM.md` (and `SILHOUETTE_SPEC.md` / `SKILL.md` only if a durable visual or biomechanical rule changed).
   - Regenerate `skill-redesign/CATALOG_STATUS.md` via `node .agents/skills/kohei-skill-redesign/scripts/cluster-catalog.mjs` so done/pending counts and family mappings stay current.
4. **Build targeted review widget** for only the imported skills and embed `<agent-embed src="file:///..."></agent-embed>` in your reply:
   ```powershell
   node .agents/skills/kohei-skill-redesign/scripts/build-review-widget.mjs --dir <batchDir> --skill <importedIds> --out "<ArtifactDir>/skill-review.html" --verify
   ```
5. **Clean up the processed `.zip`** from `prompts/` once preflight passes and docs are updated (never delete `prompts/.gitignore`):
   ```powershell
   Remove-Item prompts/<file>.zip
   ```
