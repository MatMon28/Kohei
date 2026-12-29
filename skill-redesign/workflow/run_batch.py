"""
Kohei Skill Redesign — v3 Reference-First, Multi-Agent & Tiered-Model Batch Pipeline
Executed via Antigravity `run_workflow`.

Args:
  skills: list[str]            Optional explicit skill IDs to process
  dirs: list[str]              Existing skill directories to search/update (default ["pilot", "hard15"])
  default_dir: str             Target directory under skill-redesign/skills/ for new skills (default "batch")
  apparatus: list[str]         Optional apparatus filter (e.g. ["HB", "UB"])
  force_facts: bool            Re-extract ReferenceFactSheets even if cached (default False)
  fix_rounds: int              Max Vision Critic fix rounds (default 2: round 1 flash, round 2 pro)
  escalate_model: str          Model for final stubborn-skill fix round (default "pro")
  max_tokens: int              Workflow token budget ceiling (default 2_500_000)
  max_seconds: int             Wall-clock ceiling in seconds (default 900)
  widget_out: str              Optional output HTML path for build-review-widget.mjs --verify
"""

import json
import os
import re
import subprocess
import time
from pathlib import Path

t_start = time.monotonic()

REPO_ROOT = Path(WORKSPACES[0])
REDESIGN_ROOT = REPO_ROOT / "skill-redesign"
SCRIPTS_DIR = REPO_ROOT / ".agents" / "skills" / "kohei-skill-redesign" / "scripts"
CACHE_DIR = REDESIGN_ROOT / "cache"
FACTS_DIR = CACHE_DIR / "facts"
CRITIC_DIR = CACHE_DIR / "critic"
REFS_SHEETS_DIR = CACHE_DIR / "refs" / "batch-sheets"

FACTS_DIR.mkdir(parents=True, exist_ok=True)
CRITIC_DIR.mkdir(parents=True, exist_ok=True)
REFS_SHEETS_DIR.mkdir(parents=True, exist_ok=True)

DIRS = list(args.get("dirs") or ["pilot", "hard15"])
DEFAULT_DIR = str(args.get("default_dir") or "batch")
TARGET_SKILLS = list(args.get("skills") or [])
APPARATUS_FILTER = {a.upper() for a in (args.get("apparatus") or [])}
FORCE_FACTS = bool(args.get("force_facts", False))
FIX_ROUNDS = int(args.get("fix_rounds", 2))
ESCALATE_MODEL = str(args.get("escalate_model") or "pro")
MAX_TOKENS = int(args.get("max_tokens", 2_500_000))
MAX_SECONDS = int(args.get("max_seconds", 900))
MAX_CONCURRENCY = int(args.get("max_concurrency", 5))
WIDGET_OUT = args.get("widget_out")

# Track token spend by model tier and stage
tier_tokens = {"flash_lite": 0, "flash": 0, "pro": 0, "inherit": 0}
stage_tokens = {}
stage_seconds = {}


def record_agent_tokens(handle, model_name):
    try:
        u = tokens_used(handle)
        tot = int(u.get("total_tokens", 0))
    except Exception:
        tot = 0
    key = model_name if model_name in tier_tokens else "inherit"
    tier_tokens[key] += tot
    return tot


def run_node(script_name, cli_args, check=True):
    cmd = ["node", str(SCRIPTS_DIR / script_name)] + [str(a) for a in cli_args]
    res = subprocess.run(
        cmd,
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if check and res.returncode != 0:
        raise RuntimeError(
            f"{script_name} failed (exit {res.returncode}):\nSTDOUT:\n{res.stdout[-1500:]}\nSTDERR:\n{res.stderr[-1500:]}"
        )
    return res


def extract_json_object(raw_text):
    txt = str(raw_text or "").strip()
    if txt.startswith("```"):
        txt = re.sub(r"^```[a-zA-Z0-9_-]*\s*", "", txt)
        txt = re.sub(r"\s*```$", "", txt)
    return json.loads(txt)


def load_catalog_and_existing():
    catalog = {}
    for rel in ["public/data/cop-mag-2025.json", "public/data/cop-wag-2025.json"]:
        fp = REPO_ROOT / rel
        if not fp.exists():
            continue
        data = json.loads(fp.read_text(encoding="utf-8"))
        items = data if isinstance(data, list) else data.get("skills", [])
        for it in items:
            catalog[it["id"]] = it

    existing_dir_by_id = {}
    existing_spec_by_id = {}
    for d in DIRS:
        sd = REDESIGN_ROOT / "skills" / d
        if not sd.exists():
            continue
        for fp in sorted(sd.glob("*.json")):
            spec = json.loads(fp.read_text(encoding="utf-8"))
            sid = spec.get("id")
            if sid:
                existing_dir_by_id[sid] = d
                existing_spec_by_id[sid] = spec

    families = {}
    fam_dir = REDESIGN_ROOT / "families"
    if fam_dir.exists():
        for fp in sorted(fam_dir.glob("*_v2.json")):
            fam = json.loads(fp.read_text(encoding="utf-8"))
            families[fam.get("id") or fp.stem] = fam

    cheatsheet = (REDESIGN_ROOT / "DSL_CHEATSHEET.md").read_text(encoding="utf-8")
    return catalog, existing_dir_by_id, existing_spec_by_id, families, cheatsheet


def chunk_list(items, size):
    return [items[i : i + size] for i in range(0, len(items), size)]


async def parallel_bounded(items, fn, limit=MAX_CONCURRENCY):
    """Run fn(item) in bounded parallel waves to prevent API 429 burst exhaustion."""
    out = []
    for wave in chunk_list(items, max(1, limit)):
        res = await parallel(wave, fn)
        out.extend(res)
    return out


# ── Schemas ──────────────────────────────────────────────────────────────────

FACT_SHEET_LIST_SCHEMA = {
    "type": "object",
    "properties": {
        "factSheets": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "id": {"type": "string"},
                    "rowCount": {"type": "integer"},
                    "variationRows": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "rowLabel": {"type": "string"},
                                "description": {"type": "string"},
                                "frameCount": {"type": "integer"},
                                "direction": {"type": "string"},
                                "startingPose": {"type": "string"},
                                "keyAction": {"type": "string"},
                                "endingPose": {"type": "string"},
                            },
                            "required": [
                                "rowLabel",
                                "description",
                                "frameCount",
                                "direction",
                                "startingPose",
                                "keyAction",
                                "endingPose",
                            ],
                        },
                    },
                    "apparatusView": {"type": "string"},
                    "facingPolarity": {"type": "string"},
                    "requiredContacts": {"type": "array", "items": {"type": "string"}},
                    "recommendedSegments": {"type": "array", "items": {"type": "string"}},
                    "recommendedFamily": {"type": "string"},
                    "twistLabels": {"type": "array", "items": {"type": "string"}},
                    "hasHold2s": {"type": "boolean"},
                    "notes": {"type": "string"},
                },
                "required": [
                    "id",
                    "rowCount",
                    "variationRows",
                    "apparatusView",
                    "facingPolarity",
                    "requiredContacts",
                    "recommendedSegments",
                    "twistLabels",
                    "hasHold2s",
                    "notes",
                ],
            },
        }
    },
    "required": ["factSheets"],
}

SINGLE_SPEC_SCHEMA = {
    "type": "object",
    "properties": {
        "id": {"type": "string"},
        "specJson": {
            "type": "string",
            "description": "Complete, valid JSON string for the Kohei v2/v3 skill spec.",
        },
        "summary": {"type": "string"},
    },
    "required": ["id", "specJson"],
}

BATCH_SPEC_SCHEMA = {
    "type": "object",
    "properties": {
        "specs": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "id": {"type": "string"},
                    "specJson": {"type": "string"},
                },
                "required": ["id", "specJson"],
            },
        }
    },
    "required": ["specs"],
}

CRITIC_VERDICT_SCHEMA = {
    "type": "object",
    "properties": {
        "verdicts": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "id": {"type": "string"},
                    "verdict": {"type": "string", "enum": ["PASS", "FIX_SPEC", "ESCALATE_ENGINE"]},
                    "defects": {"type": "array", "items": {"type": "string"}},
                    "fixHint": {"type": "string"},
                },
                "required": ["id", "verdict", "defects", "fixHint"],
            },
        }
    },
    "required": ["verdicts"],
}


async def run_pipeline(budget_scope):
    # ═════════════════════════════════════════════════════════════════════════
    # STAGE 0: Deterministic Reference Prep & Clustering (0 tokens)
    # ═════════════════════════════════════════════════════════════════════════
    phase("0. Prep References & Clustering")
    t0 = time.monotonic()

    catalog, existing_dir_by_id, existing_spec_by_id, families, cheatsheet = load_catalog_and_existing()

    # Build catalog cluster metadata (0 tokens)
    run_node("cluster-catalog.mjs", [])
    cluster_by_id = {}
    for fp in (CACHE_DIR / "clusters").glob("*.json"):
        if fp.name == "summary.json":
            continue
        cdata = json.loads(fp.read_text(encoding="utf-8"))
        for sk in cdata.get("skills", []):
            cluster_by_id[sk["id"]] = sk

    # Determine target skill IDs
    if TARGET_SKILLS:
        selected_ids = list(dict.fromkeys(TARGET_SKILLS))
    else:
        selected_ids = list(existing_dir_by_id.keys())

    if APPARATUS_FILTER:
        selected_ids = [
            sid
            for sid in selected_ids
            if str(catalog.get(sid, {}).get("apparatus", "")).upper() in APPARATUS_FILTER
        ]

    if not selected_ids:
        raise RuntimeError("No matching skills found for run_batch.py")

    # Prep crisp references + 2x2 sheets (0 tokens)
    prep_res = run_node(
        "prep-references.mjs",
        [
            "--skill",
            ",".join(selected_ids),
            "--sheets",
            "--sheets-out",
            str(REFS_SHEETS_DIR),
            "--prefix",
            "batch",
            "--per-sheet",
            "4",
            "--json",
        ],
    )
    prep_data = json.loads(prep_res.stdout)
    records_by_id = {r["id"]: r for r in prep_data.get("records", [])}

    ok_ids = []
    skipped = []
    for sid in selected_ids:
        rec = records_by_id.get(sid)
        if not rec or rec.get("refStatus") != "ok":
            skipped.append((sid, rec.get("refStatus") if rec else "unknown"))
        else:
            ok_ids.append(sid)

    log(f"Selected {len(selected_ids)} skills: {len(ok_ids)} ok, {len(skipped)} skipped ({skipped[:5]})")
    stage_seconds["0_prep"] = round(time.monotonic() - t0, 2)
    stage_tokens["0_prep"] = 0

    if not ok_ids:
        return {"ok": [], "skipped": skipped}

    # ═════════════════════════════════════════════════════════════════════════
    # STAGE 1: Parallel Reference Analysts (flash, read-only, 2-4 per sheet)
    # ═════════════════════════════════════════════════════════════════════════
    phase("1. Reference Analysis (Parallel Flash)")
    t1 = time.monotonic()
    tok_before_s1 = tokens_used(budget_scope)["total_tokens"]

    facts_by_id = {}
    need_facts = []
    for sid in ok_ids:
        fp = FACTS_DIR / f"{sid}.json"
        if fp.exists() and not FORCE_FACTS:
            facts_by_id[sid] = json.loads(fp.read_text(encoding="utf-8"))
        else:
            need_facts.append(sid)

    if need_facts:
        # Build fresh 2x2 sheets specifically for skills needing fact sheets
        sheet_res = run_node(
            "prep-references.mjs",
            [
                "--skill",
                ",".join(need_facts),
                "--sheets",
                "--sheets-out",
                str(REFS_SHEETS_DIR),
                "--prefix",
                "facts",
                "--per-sheet",
                "4",
                "--json",
            ],
        )
        sheet_data = json.loads(sheet_res.stdout)
        sheet_paths = [str((REPO_ROOT / s).resolve()) for s in sheet_data.get("sheets", [])]
        fact_chunks = chunk_list(need_facts, 4)

        async def analyze_chunk(idx_pair):
            chunk_idx, chunk_ids = idx_pair
            sheet_abs = sheet_paths[chunk_idx] if chunk_idx < len(sheet_paths) else None
            meta_lines = []
            for sid in chunk_ids:
                cat = catalog.get(sid, {})
                rec = records_by_id.get(sid, {})
                cl = cluster_by_id.get(sid, {})
                meta_lines.append(
                    f"- {sid} ({cat.get('discipline')} {cat.get('apparatus')}): \"{cat.get('nameEn')}\" "
                    f"[est_rows={rec.get('detectedRowCount', 1)}, suggested_archetype={cl.get('archetype')}, family={cl.get('matchedFamily') or 'none'}]"
                )
            prompt = (
                f"Reference Analyst for {len(chunk_ids)} CoP skills.\n"
                f"Read ONLY this single crisp reference sheet image via read_file (MediaResolution='high'):\n"
                f"  {sheet_abs}\n\n"
                f"Skills shown on this sheet:\n" + "\n".join(meta_lines) + "\n\n"
                "For EACH skill on the sheet, carefully inspect the drawing and extract an exact factual ReferenceFactSheet:\n"
                "- rowCount & variationRows: Count ONLY real gymnast figure rows (ignore small shorthand glyphs or 'O' hold symbols below the drawing). "
                "When a skill shows 2 distinct variations (e.g. PH Circle + Flair, PB Diamidov 1/4 + 1/2, UB Nabieva + Derwael, HB Straight Tkatchev + 1/2 turn to mixed L-grip back uprise), include BOTH rows! "
                "When a PH spindle continues across 2 strips for 1.5-2 circles, capture that accurately too.\n"
                "- apparatusView: exact view ('single-bar-sequence' for HB/UB release over same bar, 'hb-to-lb' for UB Pak/transition, 'continuous-strip' for PH, 'end-on' or 'side-on' for BB, 'front-and-side' for dual-angle SR holds like Inverted Cross, 'side-on' for PB/SR/VT/FX).\n"
                "- facingPolarity: 'supine' (chest UP, e.g. inverted swallow/Victorian), 'prone' (chest DOWN, e.g. maltese/swallow/planche), 'inverted' (inverted cross), 'upright', or 'dynamic'.\n"
                "- requiredContacts: include exact tags from ['sole-circle', 'upper-arm-hang', 'legsTogether', 'handFlat', 'footFlat', 'low-bar-context', 'two-rows', 'ring-leap', 'arabian-half-turn', '1-arm-pirouette', 'ph-handstand', 'ph-spindle', 'azarian-roll'].\n"
                "- recommendedSegments: pick exact segment types from ['BarSwingSegment', 'ParabolicFlightSegment', 'VaultEntrySegment', 'PhOrbitSegment', 'PhHandstandSegment', 'PbSwingSegment', 'PirouetteSegment', 'RingTransitionSegment', 'StaticPhaseSegment'].\n"
                "- notes: concise concrete visual observations (also explicitly note if the original PDF clipped the top of an airborne somersault like HB-II.89 or PB-II.48 so the author completes the full aerial arc cleanly).\n"
                "Do NOT read any other files. After reading the single image, immediately call finish."
            )
            a = agent(
                prompt,
                schema=FACT_SHEET_LIST_SCHEMA,
                role=f"Ref Analyst {chunk_idx + 1} ({len(chunk_ids)})",
                type_name="research",
                model="flash",
            )
            try:
                res = await a
                record_agent_tokens(a, "flash")
                return {"ok": True, "sheets": res.get("factSheets", [])}
            except BudgetExceeded:
                raise
            except Exception as exc:
                return {"ok": False, "error": str(exc), "ids": chunk_ids}

        chunk_results = await parallel(list(enumerate(fact_chunks)), analyze_chunk)
        for cr in chunk_results:
            if not cr.get("ok"):
                log(f"WARN Ref Analyst chunk failed: {cr.get('error')}")
                continue
            for fs_item in cr["sheets"]:
                sid = fs_item.get("id")
                if sid:
                    facts_by_id[sid] = fs_item
                    (FACTS_DIR / f"{sid}.json").write_text(
                        json.dumps(fs_item, indent=2) + "\n", encoding="utf-8"
                    )

    log(f"Fact sheets ready: {len(facts_by_id)}/{len(ok_ids)}")
    stage_seconds["1_facts"] = round(time.monotonic() - t1, 2)
    stage_tokens["1_facts"] = tokens_used(budget_scope)["total_tokens"] - tok_before_s1

    # ═════════════════════════════════════════════════════════════════════════
    # STAGE 2: Parallel 1-Turn Stateless Spec Authoring + CLI Repair
    # ═════════════════════════════════════════════════════════════════════════
    phase("2. Spec Authoring & CLI Repair")
    t2 = time.monotonic()
    tok_before_s2 = tokens_used(budget_scope)["total_tokens"]

    def resolve_target_dir(sid):
        return existing_dir_by_id.get(sid, DEFAULT_DIR)

    def write_and_preflight(sid, spec_obj, rollback_on_fail=False):
        tdir = resolve_target_dir(sid)
        out_dir = REDESIGN_ROOT / "skills" / tdir
        out_dir.mkdir(parents=True, exist_ok=True)
        target_path = out_dir / f"{sid}.json"
        prev_text = target_path.read_text(encoding="utf-8") if target_path.exists() else None
        # Ensure canonical metadata fields
        cat = catalog.get(sid, {})
        spec_obj["id"] = sid
        spec_obj["discipline"] = spec_obj.get("discipline") or cat.get("discipline")
        spec_obj["apparatus"] = spec_obj.get("apparatus") or cat.get("apparatus")
        spec_obj["nameEn"] = spec_obj.get("nameEn") or cat.get("nameEn")
        spec_obj["engineVersion"] = 2
        if not spec_obj.get("originalRef"):
            rel = records_by_id.get(sid, {}).get("origRel")
            if rel:
                spec_obj["originalRef"] = rel

        target_path.write_text(json.dumps(spec_obj, indent=2) + "\n", encoding="utf-8")
        res = run_node(
            "preflight.mjs",
            [
                "--dir",
                tdir,
                "--skill",
                sid,
                "--v2",
                "--skip-export-check",
                "--fact-sheet",
                str(FACTS_DIR),
                "--json",
            ],
            check=False,
        )
        try:
            parsed = json.loads(res.stdout)
            sk = (parsed.get("skills") or [{}])[0]
            pf = {
                "exitCode": res.returncode,
                "errors": sk.get("errors", []),
                "warnings": sk.get("warnings", []),
                "bytes": sk.get("bytes", 0),
                "phases": sk.get("phases", 0),
                "rows": sk.get("rows", 1),
                "maxIkErr": sk.get("maxIkErr", 0),
            }
        except Exception:
            pf = {
                "exitCode": res.returncode or 1,
                "errors": [f"Preflight crash: {(res.stderr or res.stdout)[-800:]}"],
                "warnings": [],
            }
        if rollback_on_fail and pf["exitCode"] != 0 and prev_text is not None:
            target_path.write_text(prev_text, encoding="utf-8")
        return pf

    # Partition into Tier A (extends locked family -> flash_lite) vs Tier B (custom -> flash)
    tier_a_ids = []
    tier_b_ids = []
    for sid in ok_ids:
        cl = cluster_by_id.get(sid, {})
        fs_obj = facts_by_id.get(sid, {})
        fam_name = fs_obj.get("recommendedFamily") or cl.get("matchedFamily")
        if cl.get("tier") == "A" and fam_name in families and sid not in {"cop-mag-HB-II.23", "cop-mag-HB-II.16", "cop-wag-UB-3.504"}:
            tier_a_ids.append((sid, fam_name))
        else:
            tier_b_ids.append((sid, fam_name if fam_name in families else None))

    log(f"Authoring plan: {len(tier_a_ids)} Tier A (flash_lite), {len(tier_b_ids)} Tier B (flash)")

    cli_first_pass_ok = 0
    cli_status = {}

    async def author_one_skill(sid, fam_name, model_name):
        cat = catalog.get(sid, {})
        fs_obj = facts_by_id.get(sid, {})
        orig_rel = records_by_id.get(sid, {}).get("origRel", "")
        fam_block = ""
        if fam_name and fam_name in families:
            fam_block = f"\nMatched reference family `{fam_name}` JSON:\n```json\n{json.dumps(families[fam_name], indent=2)}\n```\n"

        standing_prompt = (
            f"You are a stateless Kohei Gymnastics SVG Spec Author for `{sid}`.\n"
            "CRITICAL RULES:\n"
            "- Do NOT call read_file, run_command, or any research/search tools. Everything you need is in this prompt.\n"
            "- Keep reasoning brief and immediately return the complete valid Kohei v2/v3 JSON skill spec inside `specJson` via `finish`.\n"
            "- Use kinematic `segments` (and `rows` when `rowCount >= 2`). Never dump raw unpinned static Euler poses for dynamic skills.\n"
            "- Obey every contact & polarity rule: UB MUST use `rig.type: 'UB'` (with `layout: 'single-bar-sequence', showLowBarContext: true` for HB-only releases, or `highBarX/lowBarX` for transfers); "
            "HB releases over same bar MUST use `rig.type: 'HB', layout: 'single-bar-sequence'` with entry/exit uprights + intermediate `pivotDots`; "
            "sole-circle/toe-on MUST use `BarSwingSegment` `contact: 'sole-circle'`; "
            "PB 'to upper arm hang' MUST finish with `PbSwingSegment mode: 'upper-arm'` or `pins: { lUpperArm, rUpperArm }` with pelvis below `railY`; "
            "inverted swallow/Victorian MUST be `facing: 'supine'` (`chest.y > +0.55`); "
            "BB MUST match `apparatusView` (`end` vs `side`); "
            "include `twistArrow` (`labelOffset: 'auto'`) whenever CoP name specifies a turn/twist/spindle, and `holdBadge` (`text: '2s'`) whenever CoP name includes `(2 s.)`.\n"
            "- Ensure >= 6 frames for dynamic VT/HB/UB/PB/FX tracks, >= 5 frames per PH/BB track, and 1-2 frames for static 2s holds.\n"
            "- Keep `rows.length` equal to `ReferenceFactSheet.rowCount`.\n\n"
            f"=== DSL CHEATSHEET ===\n{cheatsheet}\n"
        )
        turn1 = (
            f"Author `{sid}`:\n"
            f"- discipline: {cat.get('discipline')}\n"
            f"- apparatus: {cat.get('apparatus')}\n"
            f"- nameEn: {cat.get('nameEn')}\n"
            f"- originalRef: {orig_rel}\n\n"
            f"ReferenceFactSheet:\n```json\n{json.dumps(fs_obj, indent=2)}\n```"
            f"{fam_block}\n"
            "Call `finish` now with `{ id, specJson, summary }`."
        )

        a = agent(
            standing_prompt,
            schema=SINGLE_SPEC_SCHEMA,
            role=f"Author {sid}",
            type_name="research",
            model=model_name,
        )
        try:
            res = await a(turn1)
            spec_obj = None
            parse_err = None
            try:
                spec_obj = extract_json_object(res.get("specJson", ""))
            except Exception as pe:
                parse_err = f"Invalid JSON: {pe}"

            pf = {"exitCode": 1, "errors": [parse_err], "warnings": []} if parse_err else write_and_preflight(sid, spec_obj, rollback_on_fail=False)
            first_pass = pf["exitCode"] == 0 and len(pf["errors"]) == 0

            # Up to 2 fast CLI repair turns on the same agent handle
            attempts = 0
            while (pf["exitCode"] != 0 or pf["errors"] or pf["warnings"]) and attempts < 2:
                attempts += 1
                diag_lines = [f"ERROR: {e}" for e in pf["errors"]] + [f"WARN: {w}" for w in pf["warnings"]]
                repair_prompt = (
                    f"CLI validator reported issues on `{sid}`:\n"
                    + "\n".join(diag_lines)
                    + "\n\nFix ALL errors and spacing/overlap warnings cleanly in the JSON spec and call `finish` with the corrected full `specJson`. Keep thinking brief and do NOT call any other tools."
                )
                res = await a(repair_prompt)
                try:
                    spec_obj = extract_json_object(res.get("specJson", ""))
                    pf = write_and_preflight(sid, spec_obj, rollback_on_fail=(attempts == 2))
                except Exception as pe:
                    pf = {"exitCode": 1, "errors": [f"Invalid JSON on repair {attempts}: {pe}"], "warnings": []}

            record_agent_tokens(a, model_name)
            del a
            return {"id": sid, "firstPass": first_pass, "pf": pf, "model": model_name}
        except BudgetExceeded:
            raise
        except Exception as exc:
            record_agent_tokens(a, model_name)
            del a
            return {"id": sid, "firstPass": False, "pf": {"exitCode": 1, "errors": [str(exc)], "warnings": []}, "model": model_name}

    author_tasks = [(sid, fam, "flash_lite") for sid, fam in tier_a_ids] + [
        (sid, fam, "flash") for sid, fam in tier_b_ids
    ]

    author_results = await parallel_bounded(
        author_tasks,
        lambda item: author_one_skill(item[0], item[1], item[2]),
    )

    for r in author_results:
        cli_status[r["id"]] = r["pf"]
        if r["firstPass"]:
            cli_first_pass_ok += 1

    passing_ids = [sid for sid in ok_ids if cli_status.get(sid, {}).get("exitCode") == 0]
    failing_cli = [sid for sid in ok_ids if sid not in passing_ids]
    log(
        f"Stage 2 CLI: {len(passing_ids)}/{len(ok_ids)} PASS (first-pass={cli_first_pass_ok}/{len(ok_ids)}, "
        f"failed={failing_cli})"
    )
    stage_seconds["2_author_cli"] = round(time.monotonic() - t2, 2)
    stage_tokens["2_author_cli"] = tokens_used(budget_scope)["total_tokens"] - tok_before_s2

    # ═════════════════════════════════════════════════════════════════════════
    # STAGE 3 & 4: Independent Vision Critic + Selective Fix Loop
    # ═════════════════════════════════════════════════════════════════════════
    async def run_critic_round(skill_ids, round_tag):
        if not skill_ids:
            return {}
        chunks = chunk_list(skill_ids, 4)
        sheet_infos = []
        for ci, ch in enumerate(chunks):
            out_png = CRITIC_DIR / f"diff-{round_tag}-{ci + 1}.png"
            run_node(
                "capture-diff.mjs",
                [
                    "--dirs",
                    ",".join(list(dict.fromkeys(DIRS + [DEFAULT_DIR])) if (REDESIGN_ROOT / "skills" / DEFAULT_DIR).exists() else DIRS),
                    "--skill",
                    ",".join(ch),
                    "--per-page",
                    "4",
                    "--out",
                    str(out_png),
                ],
            )
            sheet_infos.append((ci, ch, str(out_png)))

        async def critique_chunk(info):
            ci, ch, png_path = info
            fact_summaries = []
            for sid in ch:
                fs_obj = facts_by_id.get(sid, {})
                cat = catalog.get(sid, {})
                fact_summaries.append(
                    f"- {sid} ({cat.get('discipline')} {cat.get('apparatus')}): \"{cat.get('nameEn')}\" | "
                    f"expected_rows={fs_obj.get('rowCount', 1)}, view={fs_obj.get('apparatusView')}, "
                    f"polarity={fs_obj.get('facingPolarity')}, contacts={fs_obj.get('requiredContacts')}, "
                    f"notes={fs_obj.get('notes', '')[:180]}"
                )
            prompt = (
                f"Independent Vision Critic (Round {round_tag}) for {len(ch)} Kohei redesigned skills.\n"
                f"Read ONLY this single side-by-side diff sheet via read_file (MediaResolution='high'):\n"
                f"  {png_path}\n\n"
                "Each row shows: [Original CoP | New Light | New Dark | 48px Card].\n"
                "Expected ReferenceFactSheet targets:\n" + "\n".join(fact_summaries) + "\n\n"
                "Audit EACH skill STRICTLY against its Original CoP & FactSheet:\n"
                "1. Row parity: does New have the exact same number of variation rows as Original CoP?\n"
                "2. Apparatus accuracy: UB shows Low Bar context or HB->LB transfer (never plain MAG HB); HB uses single-bar-sequence pivot dots; BB matches end-on vs side-on; PH uses continuous strip.\n"
                "3. Biomechanical fidelity: sole-circle puts feet ON bar; PB upper-arm hang drops pelvis below rails with arms cradling rails; supine vs prone chest direction matches (Victorian/inverted swallow = chest UP); ring leap has deep arch + bent rear leg toward crown (not folded chair); twists/spindles/pirouettes actually visibly rotate; closed legs together; no ugly collisions, clipped limbs, or floating detached poses.\n"
                "4. Clean legibility on Light, Dark, and 48px thumbnail.\n\n"
                "Return for EACH skill:\n"
                "- PASS: accurate, clean, CoP-faithful, production-ready (minor stylistic differences allowed since clean-room).\n"
                "- FIX_SPEC: spec/JSON issue fixable with existing v3 DSL segments/poses/coordinates (give concrete defects + actionable fixHint!).\n"
                "- ESCALATE_ENGINE: ONLY if an impossible engine/renderer bug cannot be fixed in JSON.\n"
                "Do NOT read any other files. Immediately call `finish`."
            )
            a = agent(
                prompt,
                schema=CRITIC_VERDICT_SCHEMA,
                role=f"Critic {round_tag}-{ci + 1} ({len(ch)})",
                type_name="research",
                model="flash",
            )
            try:
                res = await a
                record_agent_tokens(a, "flash")
                return res.get("verdicts", [])
            except BudgetExceeded:
                raise
            except Exception as exc:
                return [{"id": sid, "verdict": "FIX_SPEC", "defects": [f"Critic error: {exc}"], "fixHint": "Re-verify spec"} for sid in ch]

        nested = await parallel(sheet_infos, critique_chunk)
        verdict_map = {}
        for lst in nested:
            for v in lst:
                if v.get("id"):
                    verdict_map[v["id"]] = v
        return verdict_map

    phase("3. Independent Vision Critic (Parallel Flash)")
    t3 = time.monotonic()
    tok_before_s3 = tokens_used(budget_scope)["total_tokens"]

    verdicts = await run_critic_round(passing_ids, "r0")
    passed_r0 = [sid for sid, v in verdicts.items() if v.get("verdict") == "PASS"]
    fix_queue = [sid for sid, v in verdicts.items() if v.get("verdict") == "FIX_SPEC"]
    escalated = [sid for sid, v in verdicts.items() if v.get("verdict") == "ESCALATE_ENGINE"]

    # Also include any skills that failed CLI in Stage 2 into fix_queue
    for sid in failing_cli:
        if sid not in fix_queue:
            verdicts[sid] = {
                "id": sid,
                "verdict": "FIX_SPEC",
                "defects": cli_status.get(sid, {}).get("errors", ["CLI preflight failed"]),
                "fixHint": "Resolve all CLI validation errors while matching ReferenceFactSheet.",
            }
            fix_queue.append(sid)

    log(
        f"Critic R0: PASS={len(passed_r0)}, FIX_SPEC={len(fix_queue)} ({fix_queue}), ESCALATE_ENGINE={len(escalated)} ({escalated})"
    )
    stage_seconds["3_critic_r0"] = round(time.monotonic() - t3, 2)
    stage_tokens["3_critic_r0"] = tokens_used(budget_scope)["total_tokens"] - tok_before_s3

    phase("4. Selective Fix Loop & Telemetry")
    t4 = time.monotonic()
    tok_before_s4 = tokens_used(budget_scope)["total_tokens"]

    for fround in range(1, FIX_ROUNDS + 1):
        if not fix_queue:
            break
        use_model = "flash" if fround < FIX_ROUNDS else ESCALATE_MODEL
        log(f"Fix Round {fround}/{FIX_ROUNDS} ({use_model}) on {len(fix_queue)} skill(s): {fix_queue}")

        async def fix_one(sid):
            tdir = resolve_target_dir(sid)
            cur_spec_path = REDESIGN_ROOT / "skills" / tdir / f"{sid}.json"
            cur_spec = cur_spec_path.read_text(encoding="utf-8") if cur_spec_path.exists() else "{}"
            fs_obj = facts_by_id.get(sid, {})
            vd = verdicts.get(sid, {})
            cat = catalog.get(sid, {})

            standing = (
                f"You are a Kohei Gymnastics SVG Spec Repair Author for `{sid}`.\n"
                "Do NOT call read_file or any other tool. Everything you need is provided inline.\n"
                "Return the complete corrected JSON inside `specJson` via `finish`.\n\n"
                f"=== DSL CHEATSHEET ===\n{cheatsheet}\n"
            )
            turn_fix = (
                f"Targeted Spec Fix (Round {fround}) for `{sid}` ({cat.get('discipline')} {cat.get('apparatus')}: \"{cat.get('nameEn')}\").\n\n"
                f"Vision Critic Defects:\n- " + "\n- ".join(vd.get("defects") or ["Visual mismatch"]) + "\n"
                f"Actionable Fix Hint: {vd.get('fixHint', '')}\n\n"
                f"ReferenceFactSheet:\n```json\n{json.dumps(fs_obj, indent=2)}\n```\n\n"
                f"Current Skill JSON:\n```json\n{cur_spec}\n```\n\n"
                "Fix ALL reported visual & biomechanical defects and call `finish` now with `{ id, specJson, summary }`."
            )
            a = agent(
                standing,
                schema=SINGLE_SPEC_SCHEMA,
                role=f"Fix R{fround} {sid}",
                type_name="research",
                model=use_model,
            )
            try:
                res = await a(turn_fix)
                spec_obj = extract_json_object(res.get("specJson", ""))
                pf = write_and_preflight(sid, spec_obj, rollback_on_fail=True)
                attempts = 0
                while (pf["exitCode"] != 0 or pf["errors"] or pf["warnings"]) and attempts < 2:
                    attempts += 1
                    diag = "\n".join([f"ERROR: {e}" for e in pf["errors"]] + [f"WARN: {w}" for w in pf["warnings"]])
                    res = await a(f"Fix CLI issues:\n{diag}\nReturn complete fixed JSON via `finish`. Keep reasoning brief; no other tools.")
                    spec_obj = extract_json_object(res.get("specJson", ""))
                    pf = write_and_preflight(sid, spec_obj, rollback_on_fail=True)
                record_agent_tokens(a, use_model)
                del a
                return {"id": sid, "pf": pf}
            except BudgetExceeded:
                raise
            except Exception as exc:
                record_agent_tokens(a, use_model)
                del a
                return {"id": sid, "pf": {"exitCode": 1, "errors": [str(exc)], "warnings": []}}

        fix_results = await parallel_bounded(fix_queue, fix_one)
        regrade_ids = []
        next_fix_queue = []
        for fr in fix_results:
            cli_status[fr["id"]] = fr["pf"]
            if fr["pf"]["exitCode"] == 0:
                regrade_ids.append(fr["id"])
            else:
                verdicts[fr["id"]] = {
                    "id": fr["id"],
                    "verdict": "FIX_SPEC",
                    "defects": fr["pf"]["errors"],
                    "fixHint": "Fix remaining CLI validation errors.",
                }
                next_fix_queue.append(fr["id"])

        re_verdicts = await run_critic_round(regrade_ids, f"r{fround}")
        for sid, v in re_verdicts.items():
            verdicts[sid] = v
            if v.get("verdict") == "FIX_SPEC":
                next_fix_queue.append(sid)
            elif v.get("verdict") == "ESCALATE_ENGINE" and sid not in escalated:
                escalated.append(sid)

        fix_queue = next_fix_queue
        log(f"After Fix R{fround}: remaining FIX_SPEC={fix_queue}, ESCALATE_ENGINE={escalated}")

    stage_seconds["4_fix_loop"] = round(time.monotonic() - t4, 2)
    stage_tokens["4_fix_loop"] = tokens_used(budget_scope)["total_tokens"] - tok_before_s4

    # Optional Stage 5: Review Widget Build
    widget_info = None
    if WIDGET_OUT:
        phase("5. Build Interactive Review Widget")
        wres = run_node(
            "build-review-widget.mjs",
            [
                "--dirs",
                ",".join(DIRS),
                "--all",
                "--out",
                str(WIDGET_OUT),
                "--title",
                "Kohei Skill Redesign v3 — 25-Skill Showcase Review",
                "--verify",
            ],
            check=False,
        )
        widget_info = {"exitCode": wres.returncode, "output": (wres.stdout + "\n" + wres.stderr).strip()}
        log(widget_info["output"])

    total_usage = tokens_used(budget_scope)
    total_elapsed = round(time.monotonic() - t_start, 2)
    final_passed = [sid for sid in ok_ids if verdicts.get(sid, {}).get("verdict") == "PASS" and cli_status.get(sid, {}).get("exitCode") == 0]

    summary = {
        "wallClockSeconds": total_elapsed,
        "skillsRequested": len(selected_ids),
        "skillsProcessed": len(ok_ids),
        "skillsSkipped": skipped,
        "cliFirstPass": f"{cli_first_pass_ok}/{len(ok_ids)}",
        "criticR0Pass": f"{len(passed_r0)}/{len(ok_ids)}",
        "finalPass": f"{len(final_passed)}/{len(ok_ids)}",
        "remainingFixSpec": fix_queue,
        "escalatedEngine": escalated,
        "tokensTotal": total_usage,
        "tokensByTier": tier_tokens,
        "tokensByStage": stage_tokens,
        "secondsByStage": stage_seconds,
        "verdicts": verdicts,
        "widget": widget_info,
    }
    (CACHE_DIR / "last-batch-summary.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    log(
        f"DONE in {total_elapsed}s | Final PASS: {len(final_passed)}/{len(ok_ids)} | "
        f"Total tokens: {total_usage['total_tokens']:,} (in={total_usage['input_tokens']:,}, "
        f"out={total_usage['output_tokens']:,}, cache={total_usage['cache_read_tokens']:,}) | "
        f"By tier: {tier_tokens}"
    )
    return summary


try:
    result = await with_budget(run_pipeline, max_tokens=MAX_TOKENS, max_seconds=MAX_SECONDS)
    print(json.dumps(result, indent=2))
except BudgetExceeded as be:
    log(f"Workflow stopped by budget: {be}")
    print(json.dumps({"budgetExceeded": str(be), "tokensUsed": tokens_used()}, indent=2))
