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
2. **Workspace isolation until Phase 3 sign-off:** Do **not** modify `src/`, `public/`, `docs/`, `android/`, `package.json`, or `scripts/`. Keep redesign code, specs, SVGs, and galleries inside `skill-redesign/` (and workflow improvements inside `.agents/skills/kohei-skill-redesign/`).
3. **Dual-mode rendering (Precision Blueprint default vs. legacy `.kh-mono-mask`):** Default preset `precision-blueprint` (`maskCompatible: false`, `data-render-mode="multicolor"`) emits explicit palette fills/strokes allow-listed in `style.config.json` (rendered via `<img>` in live app with `skillImageMultiColor: true` and `.kh-illustration-color` dark-mode paper backing). Legacy monochrome presets (`classic-crisp`, `bold-contour`, `v2-classic`) and un-migrated CoP assets keep `.kh-mono-mask` alpha-only ink (`#000000` outside `<mask>`, unique mask IDs across rows). `ShorthandSymbol.tsx` stays monochrome `.kh-mono-mask`.
4. **Windows `pwsh` hygiene:** Never write complex regexes, SVG/HTML snippets, or multi-line scripts inside inline `node -e` commands (causes PowerShell `ParserError`). Use the `.mjs` helpers below or a temporary script in the conversation scratch directory.
5. **No silent shortcuts:** Never weaken `validate.mjs` thresholds, delete variation rows, or drop frames to make a check pass.
6. **Straight limbs, exact directions & needed arrows:** Never bend elbows (`> 18°`) on straight-arm elements (**including ALL PH support and hover/free arms**) or knees (`> 18°`) on straight-leg elements (sole circles, giants, levers, splits). Always verify body-frame rotation direction (**trace hair/nose/chest AND leading body side** — `CCW` + `twist=180` = heels/back-leading back uprise on HB/SR vs `CCW` + `twist=0` = chest-leading backward giant/forward swing; **PB `pitch: -36` = legs forward `+X`, `+36` = back `-X`**), **flat-palm wrist-extension direction** (`arm.upperBasis.x` / dorsal side on handstands & vault blocks, flush on top of contact plane — never `+thoraxBasis.x`!), **uncrossed hand-pin Z signs** matching shoulder Z signs after changing `twist`, **pointed airborne feet** (`footFlat: false` unless pinned/anchored to a surface), **PH scissors starting with legs on the LEFT** whenever possible (**canonical `ph_scissor_v3` peak template**: F0 left peak `pitch: 44, twist: 162, pos.y: 1.94, lHand→pommelR, rSh:[108,32,0] free, lHip:[42,12,0] horiz, rHip:[132,16,0] up`; F1/F3 straddles `twist: 90`, **both hands on pommels**, `abd: 46` with near leg LEFT on F1 / RIGHT on F3; F2 right peak `pitch: -44, twist: 18, pos.y: 1.94, rHand→pommelL, lSh:[108,32,0] free, lHip:[132,16,0] up, rHip:[42,12,0] horiz`), **PH end circles placed outside the pommels** (`horseTop` + `offset.x`/right-or-left leather/`showPommels: false`, with the weight-bearing arm perpendicular to the floor and the free arm resting beside the body on flanks), **PB side dismounts extending `xEnd` past landing** with oblique view (`yaw: 14, pitch: 8`), **SR straddle legs projecting clearly outside the rings/straps while keeping a consistent side-ish camera (`yaw ~18°`) matching L-sit**, **both arms checked on BB cartwheels/half-cartwheels** (use pure side-abduction `lHip/rHip: [0, abd, 0]` — never sagittal `±flex` — during `±45°`/`±135°` oblique cartwheel turns so `lLeg`/`rLeg` never cross in Z and invert dark/light near-vs-far shading; also check `rArm`/`lArm` camera-Z vs `torsoZ - 0.014` when `camera.pitch > 0` on PH rear support so the near support arm stays dark/near!), **V-sit butt clearly raised off floor with near-perpendicular legs**, BB/FX near-vs-far lead leg & turn order, and zero apparatus penetration (VT table, PH horse, BB beam). Explicitly write `(startDeg → endDeg arrowhead direction)` in Y-up math (`-156→-28` bottom `→`, `118→62` top `→`, `42→-42` right `↓`, splitting into 2 arcs when CoP shows up+down arrows) and `(left=far / right=near)` directly from the crisp reference image before editing JSON. Direction arrows (`swingArc`/`orbitArrow`) are **not** forbidden — use them whenever actually needed to disambiguate direction (PH circles/scissors, PB/SR swings, HB giants), while skipping redundant arcs on obvious linear flights and omitting unused bar context when it clutters single-bar UB sequences. Match the CoP's actual key-frame count (3–4 for simple skills) instead of padding filler frames that shrink figures.
7. **Batching & subagent parallelization (`> 8` images) vs. quota guardrail:**
   - **Never** spawn 1 cold agent per skill (burned `2.42M` tokens on 18 skills & hit HTTP 429 quota).
   - **When a task involves `> 8` skills/images** (new batch creation or a rework with `> 8` flagged skills), split them into **disjoint batches of 4–6 skills** (grouped by apparatus) and invoke **staggered `self` subagents (`max 2` concurrent at a time to avoid HTTP 429 burst spikes; revive interrupted subagents via `send_message` to preserve warm context)** (`invoke_subagent`, `Workspace: "inherit"`). Each subagent owns only its assigned `skill-redesign/skills/<dir>/<id>.json` files (never edit shared `engine/` or `families/` files in parallel — report engine bugs to the coordinator to fix sequentially). Each subagent must follow the exact individual-ref, visual-transcription, targeted-preflight, and 1–2 up adversarial-QA loop below.
   - **When `<= 8` skills/images**, work directly in the main thread (1–2 skills per turn).
   - For large Phase 2 catalog scaling, still prefer verified parameterized families (`families/*_v3.json`), 1 reused `flash_lite` tagger (8–10 refs/call, tiny JSON tags, zero 3D coords), and deterministic 0-token compilation.
8. **Never edit from memory — fresh individual ref reads on EVERY pass (especially reworks):** Never rely on reference images read earlier in the chat or edit from user text notes alone. Right before authoring **or reworking** any skill, read its **individual** `skill-redesign/cache/refs/<id>.png` at `MediaResolution: "high"` (never 4-up sheets as a substitute), at most **1–2 skills per turn**.
9. **Targeted rendering on error corrections ONLY:** When the user asks to correct errors on specific skills, pass `--skill <id1,id2,...>` to **every** command (`prep-references.mjs`, `preflight.mjs`, `capture-diff.mjs`, and `build-review-widget.mjs`). Render, diff, and show **only** the skills requested for correction — never re-render or rebuild the whole batch (`--all`).
10. **No duplicate MAG/WAG pairs & compact JSON:** `skill-redesign/skill-overlaps.json` + `skill-redesign/engine/overlaps.mjs` auto-synthesize & validate `identical` MAG↔WAG twin SVGs (including `HB ↔ UB` rig adaptation) from one primary `.json` during `render-cli.mjs` / `preflight.mjs` — never author duplicate alias `.json` files on disk. If asked for `N` new skills (e.g. 10), produce `N` distinct skills, not `N/2` gender-duplicated pairs. Keep every new skill JSON compact/compressed like existing ones (`extends` on a `*_v3`/`*_v2` family + minimal overrides, no redundant defaults).

---

## Step-by-Step Runbook

### 1. Load Live State (No Prompt Needed)
Read these files first (only what the task needs):
- [PROGRESS_AND_POSTMORTEM.md](../../../skill-redesign/PROGRESS_AND_POSTMORTEM.md) — start with **Section 0 (Current Status & Next Step)**; this replaces hand-written continuation prompts.
- [CATALOG_STATUS.md](../../../skill-redesign/CATALOG_STATUS.md) — compact auto-generated map of all done vs. pending CoP skills grouped by apparatus and matched `*_v3`/`*_v2` family (regenerated via `cluster-catalog.mjs`; excludes pending `identical` MAG/WAG aliases and tags `verySimilar` pending skills with `[reuse: <partnerId> — <diff>]`).
- [V3_PIPELINE_PLAN.md](../../../skill-redesign/V3_PIPELINE_PLAN.md) — approved v3 reference-first, non-VT/FX primitive & tiered `run_workflow` implementation plan (follow this when implementing or running the v3 batch pipeline).
- [SILHOUETTE_SPEC.md](../../../skill-redesign/SILHOUETTE_SPEC.md) — locked Style A3 anatomy, contact, hair, outfit, and occlusion rules.
- [style.config.json](../../../skill-redesign/style.config.json) — active preset, tokens, and `presets` definitions.
- When authoring or migrating skills, read [authoring-checklist.md](./references/authoring-checklist.md).

### 2. Scope Gate, Crisp Reference Prep & Incremental Family Authoring (v3.3 Loop)
- **Batch sizing & parallel subagents (`> 8` images):**
  - If the request covers **`> 8` skills/images** (new creation or `> 8` rework fixes), split into disjoint **4–6 skill batches** (by apparatus) and dispatch **parallel `self` subagents** (`Workspace: "inherit"`). Keep shared `engine/` and `families/` edits sequential in the coordinator.
  - Inside any single thread (coordinator or subagent), work on **1–2 skills per turn** — never load 6–24 references in one turn and bulk-author all of them from memory.
- **Crisp reference hygiene (MANDATORY on initial authoring AND every rework turn):** Raw MAG CoP SVGs carry tiny intrinsic dimensions (`~90×55pt`) and WAG WebPs often include 1px PDF table borders and large vertical row gaps. Always ensure crisp `900px` individual PNGs exist in `skill-redesign/cache/refs/<id>.png` via `prep-references.mjs` (pass `--skill <id1,id2>` when correcting specific skills):

```powershell
node .agents/skills/kohei-skill-redesign/scripts/prep-references.mjs --skill <id1,id2>
node .agents/skills/kohei-skill-redesign/scripts/cluster-catalog.mjs
```

- **Fresh individual ref read + written visual transcription BEFORE touching JSON:**
  1. Read **1–2 individual** `skill-redesign/cache/refs/<id>.png` files at **`MediaResolution: "high"`** right before authoring or editing them (mandatory even on rework rounds 2, 3, 4+ — never assume earlier-turn images are still accurate in memory).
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

### 4. High-Resolution Adversarial Visual QA (1–2 Skills/Sheet, Zero Self-Praise)
Capture a crisp side-by-side contact sheet for **only the touched / requested skills** (`--per-page 2`, or `--per-page 1` for complex multi-row skills — never 3-up/4-up):

```powershell
node .agents/skills/kohei-skill-redesign/scripts/capture-diff.mjs --dir <batchDir> --skill <id1,id2> --per-page 2
```

Optional flags: `--presets` (compare all presets in `style.config.json`), `--flat` (add Flat 100% column), `--out <pngPath>`. (Do **not** pass `--all` on error-correction turns.)

- Read **1–2 skills per turn** with `read_file` at **`MediaResolution: "high"`** (never dump 4–6 multi-skill sheets in one turn and glance over them).
- **Adversarial defect-listing (ban self-praise):** Never rubber-stamp a sheet with generic praise (*"flawless"*, *"museum-quality"*, *"perfect execution"*). For each skill, actively hunt for mismatches between `Original CoP` and `New SVG` across the **7-point visual audit**, writing down every concrete difference found (or confirming zero mismatch per point):
  1. **Movement / rotation / turn direction** (HB/UB `fwd` vs `bwd` swing & dismount momentum; BB/FX turn facing order).
  2. **Hand & palm orientation** (handstand fingers forward under face, never backward; exact support hand vs free/hover hand on PH).
  3. **Straight arms & straight legs + key angles** (sole circles, giants, levers ~60° shoulder angle, high PH scissor amplitude).
  4. **Lead-leg & camera clarity** (BB/FX near vs far leg continuity across takeoffs/switches/turns; 3/4 view for straddles).
  5. **Zero apparatus penetration & clean spacing** (no arms/body passing through VT table, PH horse, or BB beam; no crowded linear overlaps).
  6. **CoP-matched frame count & figure scale** (no redundant filler frames shrinking the gymnast; clean apparatus silhouettes without extra bars).
  7. **Needed direction arrows & `.kh-mono-mask` legibility** (direction arrows present and matching CoP start/end/arrowhead; clean Light/Dark & 48×48px rendering).
- **Mandatory fix loop (no ceremonial final QA):** Never ship right after viewing a QA sheet that still has any visible mismatch. Fix every noted defect and re-run Steps 3–4 on **only those fixed skills** until clean. If a skill needs `> 2` manual nudges, pause and fix the underlying engine/layout rule instead.
- **Unbiased QA Critic subagent (recommended for reworks & stubborn skills):** To eliminate author confirmation bias, invoke a fresh `research` subagent (zero sunk-cost context) to inspect the 1–2 skill diff PNG at `high` resolution and return a blunt defect list (`Original CoP` vs `New SVG`) before declaring the skill done.

### 5. Mandatory Interactive Review View (Targeted on Corrections!)
After **every** run that produces or updates skill SVGs, generate the reusable inline comparison widget directly into the conversation artifact directory (never hand-write a one-off HTML viewer):

```powershell
node .agents/skills/kohei-skill-redesign/scripts/build-review-widget.mjs --dir <batchDir> --skill <id1,id2> --out "<ArtifactDir>/skill-review.html" --verify
```

- **On error-correction runs:** Always pass `--skill <only-the-corrected-ids>` so the widget shows **only** the skills the user asked to fix (never `--all`).
- **On brand-new batch creation:** Pass `--all` (or the comma-separated batch IDs) with `--title "..."` and `--verify` to confirm zero console errors, loaded assets, and compact height via headless Playwright.

Include the printed `<agent-embed src="file:///..."></agent-embed>` tag directly in your response so the user can toggle **Skill tabs**, **Presets** (loaded dynamically from `style.config.json`), **Kohei Mask / Raw SVG**, **Light / Dark**, **Progression On / Flat 100%**, and **48px Card** view.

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
