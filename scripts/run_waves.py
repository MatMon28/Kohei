from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import fnmatch
import json
import re
import subprocess
import time
import zipfile
from pathlib import Path
from typing import Any

DEFERRED_FILE_MAP_FILTER = '-t "^(?!.*documents every src TS)"'

STANDING_PROMPT = (
    "You are executing a wave prompt in `prompts/`. Skip `docs/README.md` routing; "
    "read only the prompt's `Reference Files`. Edit strictly within `Owned files` and "
    "never touch `Out of Scope` files. Avoid calling `setState` synchronously inside `useEffect` "
    "(`react-hooks/set-state-in-effect`), and keep temporary backward-compatible optional props "
    "when changing an existing component's interface before its consumer wave runs. "
    "Never compact or minify code formatting to pass file line-count checks — keep readable "
    "formatting and split cohesive helpers into separate modules when approaching the limit "
    "(if `Owned files` does not include a new helper path, say so in `notes` rather than "
    "cramming code onto single lines). "
    "Do NOT run git commands, builds, or verification commands (`npm run check`, `npm run typecheck`, "
    "`tsc`, `npm run lint`, `eslint`, `vitest`, `npm test`) — the workflow runner executes verification "
    "and commits after the wave finishes (only run a targeted test if a sequential audit wave prompt "
    "explicitly asks you to inspect its output to find items to remove). "
    "Return compact JSON matching the schema."
)

WAVE_SCHEMA = {
    "type": "object",
    "properties": {
        "files_changed": {"type": "array", "items": {"type": "string"}},
        "notes": {"type": "string"},
    },
    "required": ["files_changed", "notes"],
}


def normalize_verify(raw: Any, default: list[str] | None = None) -> list[str]:
    if not raw:
        return list(default) if default is not None else []
    if isinstance(raw, str):
        return [raw]
    return [str(cmd) for cmd in raw if cmd]


def build_verify_cmds(waves: list[dict[str, Any]], root: Path) -> list[str]:
    verify_cmds: list[str] = []
    seen_cmds: set[str] = set()
    for w in waves:
        for cmd in normalize_verify(w.get("verify"), ["npm run typecheck"]):
            if cmd not in seen_cmds:
                seen_cmds.add(cmd)
                verify_cmds.append(cmd)

    owns_docs_or_manifest = any(
        (norm := str(p).replace("\\", "/").lstrip("./")).startswith("docs/")
        or norm == "scripts/export-agent-context.mjs"
        for w in waves
        for p in w.get("owned", [])
        if p
    )
    runs_full_invariants = any(
        "invariants.test.ts" in cmd
        and not re.search(r"(?:^|\s)(?:-t|--testNamePattern)(?:\s|=|$)", cmd)
        for cmd in verify_cmds
    )
    if not owns_docs_or_manifest and not runs_full_invariants:
        verify_cmds = [
            f"{cmd} {DEFERRED_FILE_MAP_FILTER}"
            if re.search(r"\bvitest\s+related\b", cmd)
            and not re.search(r"(?:^|\s)(?:-t|--testNamePattern)(?:\s|=|$)", cmd)
            else cmd
            for cmd in verify_cmds
        ]

    has_lint = any("eslint" in cmd or "npm run lint" in cmd for cmd in verify_cmds)
    if not has_lint:
        ts_files: list[str] = []
        seen_files: set[str] = set()
        for w in waves:
            for pattern in w.get("owned", []):
                if "*" in pattern:
                    continue
                norm = str(pattern).replace("\\", "/")
                if norm.endswith((".ts", ".tsx")) and norm not in seen_files and (root / norm).is_file():
                    seen_files.add(norm)
                    ts_files.append(f'"{norm}"')
        if ts_files:
            verify_cmds.append(
                f"node node_modules/eslint/bin/eslint.js --cache --cache-location node_modules/.tmp/.eslintcache {' '.join(ts_files)}"
            )
    return verify_cmds


def resolve_stage_waves(
    stage: dict[str, Any],
    waves_by_id: dict[str, dict[str, Any]],
) -> list[dict[str, Any]]:
    resolved: list[dict[str, Any]] = []
    for entry in stage.get("waves", []):
        if isinstance(entry, str):
            if entry not in waves_by_id:
                raise KeyError(f"Wave id '{entry}' in stage '{stage.get('name')}' not found in manifest['waves']")
            resolved.append(waves_by_id[entry])
        else:
            resolved.append(entry)
    return resolved


def tail_lines(text: str, count: int = 80) -> str:
    lines = text.splitlines()
    if len(lines) <= count:
        return text
    return "\n".join(lines[-count:])


def summarize_verify_error(err_output: str, max_lines: int = 20) -> str:
    lines = [line for line in err_output.splitlines() if line.strip()]
    if len(lines) <= max_lines:
        return "\n".join(lines)
    return "\n".join(lines[:max_lines]) + f"\n... ({len(lines) - max_lines} more lines)"


def format_duration(seconds: float) -> str:
    total = max(0, int(round(seconds)))
    mins, secs = divmod(total, 60)
    return f"{mins}m{secs:02d}s" if mins else f"{secs}s"


def list_dirty_files(cwd: Path) -> list[str]:
    res = subprocess.run(
        ["git", "status", "--porcelain", "-uall"],
        cwd=cwd,
        capture_output=True,
        text=True,
    )
    if res.returncode != 0:
        return []
    files: list[str] = []
    for line in res.stdout.splitlines():
        if len(line) < 4:
            continue
        raw_path = line[3:].strip()
        if " -> " in raw_path:
            raw_path = raw_path.split(" -> ", 1)[1].strip()
        raw_path = raw_path.strip('"').replace("\\", "/")
        if raw_path and raw_path != "prompts/waves.json":
            files.append(raw_path)
    return files


def warn_out_of_scope_edits(cwd: Path, label: str, waves: list[dict[str, Any]]) -> None:
    patterns = [
        str(p).replace("\\", "/").lstrip("./")
        for w in waves
        for p in w.get("owned", [])
        if p
    ]
    if not patterns:
        return
    dirty = list_dirty_files(cwd)
    out_of_scope = [
        f for f in dirty if not any(fnmatch.fnmatch(f, pat) or f == pat for pat in patterns)
    ]
    if out_of_scope:
        log(f"[{label}] WARNING: modified outside Owned files: {out_of_scope}")


def verify_bucket(cmd: str) -> str:
    lower = cmd.lower()
    if "npm run check" in lower or "scripts/check.mjs" in lower:
        return "check"
    if "tsc" in lower or "typecheck" in lower:
        return "typecheck"
    if "eslint" in lower or "lint" in lower:
        return "lint"
    if "vitest" in lower or "test" in lower:
        return "test"
    if "vite" in lower or "build" in lower or "prepare-android" in lower:
        return "build"
    return cmd


def run_verify(commands: list[str], cwd: Path) -> tuple[bool, str]:
    def execute_one(cmd: str) -> str | None:
        res = subprocess.run(cmd, shell=True, cwd=cwd, capture_output=True, text=True)
        if res.returncode != 0:
            combined = "\n".join(part for part in (res.stdout, res.stderr) if part).strip()
            return f"$ {cmd} (exit {res.returncode})\n{tail_lines(combined, 80)}"
        return None

    if len(commands) <= 1:
        failures = [err for cmd in commands if (err := execute_one(cmd)) is not None]
        return (len(failures) == 0, "\n\n".join(failures))

    # Group by tool bucket so disjoint checks (typecheck / lint / vitest) run concurrently
    # without two processes of the same tool racing on .tsbuildinfo or .eslintcache.
    buckets: dict[str, list[tuple[int, str]]] = {}
    for idx, cmd in enumerate(commands):
        buckets.setdefault(verify_bucket(cmd), []).append((idx, cmd))

    if len(buckets) <= 1 or "check" in buckets:
        failures = [err for cmd in commands if (err := execute_one(cmd)) is not None]
        return (len(failures) == 0, "\n\n".join(failures))

    def run_bucket(items: list[tuple[int, str]]) -> list[tuple[int, str]]:
        out: list[tuple[int, str]] = []
        for idx, cmd in items:
            err = execute_one(cmd)
            if err is not None:
                out.append((idx, err))
        return out

    ordered_failures: list[tuple[int, str]] = []
    with ThreadPoolExecutor(max_workers=len(buckets)) as pool:
        for bucket_failures in pool.map(run_bucket, buckets.values()):
            ordered_failures.extend(bucket_failures)

    ordered_failures.sort(key=lambda pair: pair[0])
    failures = [err for _, err in ordered_failures]
    return (len(failures) == 0, "\n\n".join(failures))


def git_checkout_feature(cwd: Path, feature: str) -> None:
    branch = f"feat/{feature}"
    ref_check = subprocess.run(
        ["git", "show-ref", "--verify", "--quiet", f"refs/heads/{branch}"],
        cwd=cwd,
        capture_output=True,
        text=True,
    )
    if ref_check.returncode == 0:
        subprocess.run(["git", "checkout", branch], cwd=cwd, check=True)
    else:
        subprocess.run(["git", "checkout", "-B", branch], cwd=cwd, check=True)
    log(f"Active branch: {branch}")


def git_merge_to_main(cwd: Path, feature: str) -> None:
    branch = f"feat/{feature}"
    subprocess.run(["git", "checkout", "main"], cwd=cwd, check=True)
    subprocess.run(["git", "merge", "--no-ff", branch, "-m", f"chore(wave): merge {branch} into main"], cwd=cwd, check=True)
    log(f"Merged {branch} into main")


def git_commit(cwd: Path, message: str) -> None:
    subprocess.run(["git", "add", "-A"], cwd=cwd, check=True)
    # Keep temporary waves.json out of checkpoint commits so final cleanup leaves git clean.
    subprocess.run(
        ["git", "reset", "-q", "HEAD", "--", "prompts/waves.json"],
        cwd=cwd,
        capture_output=True,
        text=True,
    )
    diff_check = subprocess.run(["git", "diff", "--cached", "--quiet"], cwd=cwd)
    if diff_check.returncode == 0:
        log(f"Working tree clean; skipped commit '{message}'")
        return
    subprocess.run(["git", "commit", "-m", message], cwd=cwd, check=True)
    log(f"Committed: {message}")


def cleanup_prompts(prompts_dir: Path) -> None:
    for entry in list(prompts_dir.rglob("*")):
        if entry.name == ".gitignore":
            continue
        if entry.is_file() and (entry.suffix in (".md", ".zip") or entry.name == "waves.json"):
            entry.unlink()
    for entry in sorted(prompts_dir.rglob("*"), key=lambda p: len(p.parts), reverse=True):
        if entry.is_dir():
            try:
                entry.rmdir()
            except OSError:
                pass


def extract_zip(zip_path: Path, prompts_dir: Path) -> None:
    prompts_dir.mkdir(parents=True, exist_ok=True)
    dest_root = prompts_dir.resolve()
    with zipfile.ZipFile(zip_path, "r") as zf:
        for member in zf.infolist():
            target = (dest_root / member.filename).resolve()
            if target != dest_root and dest_root not in target.parents:
                raise ValueError(f"Unsafe zip entry path: {member.filename}")
        zf.extractall(dest_root)


def match_relevant_waves(
    err_output: str,
    wave_entries: list[tuple[dict[str, Any], Any]],
    first_results: list[dict[str, Any]],
) -> list[tuple[dict[str, Any], Any]]:
    normalized_err = err_output.replace("\\", "/")
    by_id = {r["wave"]["id"]: r for r in first_results}
    relevant: list[tuple[dict[str, Any], Any]] = []

    for wave, ag in wave_entries:
        needles: list[str] = []
        for pattern in wave.get("owned", []):
            cleaned = pattern.replace("\\", "/").split("*")[0].rstrip("/")
            if cleaned:
                needles.append(cleaned)
        res = by_id.get(wave["id"], {}).get("result") or {}
        for changed in res.get("files_changed", []):
            if changed:
                needles.append(str(changed).replace("\\", "/"))
        for cmd in normalize_verify(wave.get("verify")):
            if cmd and cmd in err_output:
                needles.append(cmd)

        if any(needle in normalized_err or needle in err_output for needle in needles):
            relevant.append((wave, ag))

    return relevant or wave_entries


async def run_sequential_stage(
    stage: dict[str, Any],
    waves_by_id: dict[str, dict[str, Any]],
    prompts_dir: Path,
    root: Path,
    max_retries: int,
) -> None:
    stage_name = stage.get("name") or ""
    for w in resolve_stage_waves(stage, waves_by_id):
        wave_start = time.monotonic()
        wave_id = w["id"]
        prompt_path = prompts_dir / w["file"]
        prompt_text = prompt_path.read_text(encoding="utf-8")
        verify_cmds = build_verify_cmds([w], root)

        a = agent(
            STANDING_PROMPT,
            WAVE_SCHEMA,
            role=w.get("role", wave_id),
            model=w.get("model", "inherit"),
            workspace="inherit",
        )
        try:
            res = await a(prompt_text, WAVE_SCHEMA)
            log(f"[{wave_id}] changed={res.get('files_changed', [])} notes={res.get('notes', '')}")

            ok, err_output = run_verify(verify_cmds, root)
            retries = 0
            while not ok and retries < max_retries:
                retries += 1
                log(
                    f"[{wave_id}] verification failed; retry {retries}/{max_retries}:\n"
                    f"{summarize_verify_error(err_output)}"
                )
                fix_res = await a(
                    f"Fix these verification errors within your Owned files:\n\n{err_output}",
                    WAVE_SCHEMA,
                )
                log(
                    f"[{wave_id}] fix {retries} changed={fix_res.get('files_changed', [])} "
                    f"notes={fix_res.get('notes', '')}"
                )
                ok, err_output = run_verify(verify_cmds, root)

            if not ok:
                raise RuntimeError(
                    f"Wave '{wave_id}' failed verification after {max_retries} retries:\n{err_output}"
                )
        finally:
            del a

        warn_out_of_scope_edits(root, wave_id, [w])
        commit_label = f"{stage_name} [{wave_id}]" if stage_name and stage_name != wave_id else wave_id
        git_commit(root, f"chore(wave): {commit_label}")
        log(f"[{wave_id}] done in {format_duration(time.monotonic() - wave_start)}")


async def run_parallel_stage(
    stage: dict[str, Any],
    waves_by_id: dict[str, dict[str, Any]],
    prompts_dir: Path,
    root: Path,
    max_retries: int,
) -> None:
    stage_start = time.monotonic()
    waves = resolve_stage_waves(stage, waves_by_id)
    stage_name = stage.get("name") or ", ".join(w["id"] for w in waves)
    wave_agents: list[tuple[dict[str, Any], Any]] = [
        (
            w,
            agent(
                STANDING_PROMPT,
                WAVE_SCHEMA,
                role=w.get("role", w["id"]),
                model=w.get("model", "inherit"),
                workspace="inherit",
            ),
        )
        for w in waves
    ]

    async def run_first_turn(item: tuple[dict[str, Any], Any]) -> dict[str, Any]:
        w, ag = item
        try:
            prompt_text = (prompts_dir / w["file"]).read_text(encoding="utf-8")
            res = await ag(prompt_text, WAVE_SCHEMA)
            return {"ok": True, "wave": w, "result": res, "error": None}
        except Exception as exc:
            return {"ok": False, "wave": w, "result": None, "error": str(exc)}

    async def run_fix_turn(item: tuple[dict[str, Any], Any], err_output: str) -> dict[str, Any]:
        w, ag = item
        try:
            res = await ag(
                f"Fix these verification errors within your Owned files:\n\n{err_output}",
                WAVE_SCHEMA,
            )
            return {"ok": True, "wave": w, "result": res, "error": None}
        except Exception as exc:
            return {"ok": False, "wave": w, "result": None, "error": str(exc)}

    try:
        first_results = await parallel(wave_agents, run_first_turn)
        failed_first = [r for r in first_results if not r["ok"]]
        for r in first_results:
            if r["ok"]:
                res = r["result"] or {}
                log(f"[{r['wave']['id']}] changed={res.get('files_changed', [])} notes={res.get('notes', '')}")
            else:
                log(f"[{r['wave']['id']}] first turn error: {r['error']}")
        if failed_first:
            details = "; ".join(f"{r['wave']['id']}: {r['error']}" for r in failed_first)
            raise RuntimeError(f"Parallel stage '{stage_name}' had failed wave(s): {details}")

        verify_cmds = build_verify_cmds(waves, root)

        ok, err_output = run_verify(verify_cmds, root)
        retries = 0
        while not ok and retries < max_retries:
            retries += 1
            targets = match_relevant_waves(err_output, wave_agents, first_results)
            target_ids = [w["id"] for w, _ in targets]
            log(
                f"[{stage_name}] verification failed; retry {retries}/{max_retries} on {target_ids}:\n"
                f"{summarize_verify_error(err_output)}"
            )
            fix_results = await parallel(targets, lambda item: run_fix_turn(item, err_output))
            for r in fix_results:
                if r["ok"]:
                    res = r["result"] or {}
                    log(
                        f"[{r['wave']['id']}] fix {retries} changed={res.get('files_changed', [])} "
                        f"notes={res.get('notes', '')}"
                    )
                else:
                    log(f"[{r['wave']['id']}] fix {retries} error: {r['error']}")
            failed_fix = [r for r in fix_results if not r["ok"]]
            if failed_fix:
                details = "; ".join(f"{r['wave']['id']}: {r['error']}" for r in failed_fix)
                raise RuntimeError(f"Parallel stage '{stage_name}' fix turn failed: {details}")
            ok, err_output = run_verify(verify_cmds, root)

        if not ok:
            raise RuntimeError(
                f"Parallel stage '{stage_name}' failed verification after {max_retries} retries:\n{err_output}"
            )
    finally:
        while wave_agents:
            _, ag = wave_agents.pop()
            del ag

    warn_out_of_scope_edits(root, stage_name, waves)
    git_commit(root, f"chore(wave): {stage_name}")
    log(f"[{stage_name}] done in {format_duration(time.monotonic() - stage_start)}")


async def main() -> None:
    if not WORKSPACES:
        raise RuntimeError("WORKSPACES is empty; cannot resolve repository root.")
    raw_root = str(Path(WORKSPACES[0]).resolve())
    if len(raw_root) >= 2 and raw_root[1] == ":":
        raw_root = raw_root[0].upper() + raw_root[1:]
    root = Path(raw_root)
    prompts_dir = root / "prompts"

    zip_arg = args.get("zip")
    start_stage = int(args.get("start_stage", 1))
    max_retries = int(args.get("max_retries", 2))
    skip_android = bool(args.get("skip_android", False))
    merge_to_main = bool(args.get("merge_to_main", True))

    phase("Step 0: Setup")
    waves_json_path = prompts_dir / "waves.json"
    if start_stage <= 1 or not waves_json_path.is_file():
        if not zip_arg:
            raise ValueError("Missing required workflow arg 'zip' (e.g. 'prompts/<feature>-prompts.zip').")
        zip_path = Path(zip_arg)
        if not zip_path.is_absolute():
            zip_path = root / zip_path
        if not zip_path.is_file():
            raise FileNotFoundError(f"Prompts archive not found: {zip_path}")
        extract_zip(zip_path, prompts_dir)
    else:
        log(f"Resuming from start_stage={start_stage} using existing {waves_json_path}")

    if not waves_json_path.is_file():
        raise FileNotFoundError(f"Expected waves manifest at {waves_json_path}")

    manifest = json.loads(waves_json_path.read_text(encoding="utf-8"))
    feature = manifest["feature"]
    waves_by_id = {w["id"]: w for w in manifest.get("waves", []) if isinstance(w, dict) and "id" in w}
    for idx, stage in enumerate(manifest.get("stages", []), start=1):
        for w in resolve_stage_waves(stage, waves_by_id):
            owned_norm = [str(p).replace("\\", "/").lstrip("./") for p in w.get("owned", []) if p]
            if any(p.startswith("docs/file-map/") for p in owned_norm) and "scripts/export-agent-context.mjs" not in owned_norm:
                log(
                    f"Warning: {w.get('id', f'stage-{idx}')} owns docs/file-map/ without "
                    "scripts/export-agent-context.mjs; add it if new files fall outside directory globs."
                )
    git_checkout_feature(root, feature)

    for idx, stage in enumerate(manifest.get("stages", []), start=1):
        stage_name = stage.get("name") or f"Stage {idx}"
        if idx < start_stage:
            log(f"Skipping {stage_name} (start_stage={start_stage})")
            continue
        phase(stage_name)
        if stage.get("parallel", False):
            await run_parallel_stage(stage, waves_by_id, prompts_dir, root, max_retries)
        else:
            await run_sequential_stage(stage, waves_by_id, prompts_dir, root, max_retries)

    phase("Final Verification")
    final_start = time.monotonic()
    final_cmd = "npm run check:quiet" if skip_android else manifest.get("final_verify", "npm run check:android")
    log(f"Running final verification: `{final_cmd}`")
    ok, err_output = run_verify([final_cmd], root)
    if not ok:
        fixer = agent(
            "You are fixing final verification errors for a multi-wave feature. "
            "Do NOT run git commands; fix only the reported errors and return compact JSON.",
            WAVE_SCHEMA,
            role="Final Verification Fixer",
            model="inherit",
            workspace="inherit",
        )
        try:
            retries = 0
            while not ok and retries < max_retries:
                retries += 1
                log(
                    f"Final verification `{final_cmd}` failed; fixer retry {retries}/{max_retries}:\n"
                    f"{summarize_verify_error(err_output)}"
                )
                fix_res = await fixer(
                    f"Final verification `{final_cmd}` failed. Fix these errors:\n\n{err_output}",
                    WAVE_SCHEMA,
                )
                log(
                    f"Fixer changed={fix_res.get('files_changed', [])} "
                    f"notes={fix_res.get('notes', '')}"
                )
                ok, err_output = run_verify([final_cmd], root)
        finally:
            del fixer

    if not ok:
        raise RuntimeError(f"Final verification `{final_cmd}` failed:\n{err_output}")

    log(f"Final verification passed in {format_duration(time.monotonic() - final_start)}")
    git_commit(root, "chore(wave): final verification")
    cleanup_prompts(prompts_dir)
    log("Workflow complete; prompts/ cleaned up.")
    if merge_to_main:
        git_merge_to_main(root, feature)

    if not skip_android:
        try:
            install_res = subprocess.run(
                ["node", "scripts/install-android.mjs", "--if-connected"],
                cwd=root,
                capture_output=True,
                text=True,
            )
            if install_res.returncode == 0:
                if "Skipped Android install" in (install_res.stdout or ""):
                    log("Android install skipped: no connected device.")
                else:
                    log("Android APK installed and launched on connected device.")
            else:
                log("Warning: Android auto-install failed; run `npm run android:install` manually.")
        except Exception as exc:
            log(f"Warning: Android auto-install failed ({exc}); run `npm run android:install` manually.")


await main()
