---
name: kohei-agent-export
description: >-
  Use whenever creating or deleting uncategorized code/doc files (to keep
  scripts/export-agent-context.mjs MODULES updated), or when the user asks to
  export/regenerate the aggregated .txt context files for another agent.
---

# Kohei Agent Context Export

## 1. Keeping the export manifest up to date

`scripts/export-agent-context.mjs` groups files via glob-based `MODULES` (`include` / `exclude`) and skips `BINARY_MEDIA_RE` assets. Directory globs (such as `src/components/coach/**`, `src/i18n/**`, `docs/**/*.md`, `scripts/*.{mjs,py}`, and `android/app/src/main/java/**`) auto-include new files, while explicit lists (such as `src/components/modals/*.tsx` or new top-level folders) require a `MODULES` update. `--check` enforces coverage for tracked files under `src/`, `docs/`, and `android/app/src/main/java/`.

Whenever you **create, rename, or delete** a file under `src/`, `docs/`, `android/app/src/main/java/`, or `scripts/`:

1. Update the matching table in `docs/file-map/*.md` (and `docs/README.md` for new docs).
2. Run:
   ```bash
   node scripts/export-agent-context.mjs --check
   ```
3. If `--check` reports any uncategorized or duplicate file, update `MODULES` in [scripts/export-agent-context.mjs](../../../scripts/export-agent-context.mjs) and re-run `--check`.

## 2. Running or filtering the export

- Full export: `node scripts/export-agent-context.mjs` (clears `exports/agent-context/`, writes size-capped `<= 250 KB` `.txt` chunks plus `README.md`, `CATALOG.md`, and `CATALOG_STATUS.md`).
- Symbol-enriched catalog & skill redesign status only: `node scripts/export-agent-context.mjs --catalog` (writes `CATALOG.md` with module summary and per-file `export type`/`interface`/`function`/`const` symbols, and syncs `CATALOG_STATUS.md` from `skill-redesign/CATALOG_STATUS.md`).
- Module export: `node scripts/export-agent-context.mjs --only=<id1,id2>`
- Single concatenated bundle: `node scripts/export-agent-context.mjs --files=<path1,path2> [--bundle=<name.md|.txt>] [--line-numbers]` (or combine `--only=<id1>` with `--bundle`; concatenates requested files into one `.txt`/`.md` file with `=== path/to/file.ts ===` separators and optional line numbers).
- Multiple named bundles (supports globs): `node scripts/export-agent-context.mjs --block=<name1>.md:<path1,glob2> [--line-numbers]`
- Single-file or size-capped Skill Redesign bundle + optional reference images (Gemini Chat / AI Studio): `node scripts/export-agent-context.mjs --preset=skill-redesign [--apparatus=PH,HB] [--skills=cop-mag-PH-II.31] [--discipline=MAG|WAG] [--group=1] [--limit=20] [--include-done] [--max-kb=250] [--refs[=pdf|sheets|png]] [--refs-per-page=1|2|4] [--bundle=<name.md|.txt>]` (or `--preset=skill-redesign-full` to include all verified skill examples across every apparatus). With `--refs` (default `pdf`), exports the `.md` bundle (split into `<= max-kb` parts when `--max-kb` is set) + 1 single multi-page PDF (`<stem>-refs.pdf`) containing all crisp 900px CoP reference images.
- Report `exports/agent-context/`, `README.md` / `CATALOG.md`, and the generated file count/sizes to the user.
