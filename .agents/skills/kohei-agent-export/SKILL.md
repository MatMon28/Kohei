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

- Full export: `node scripts/export-agent-context.mjs` (clears `exports/agent-context/`, writes size-capped `<= 250 KB` `.txt` chunks plus `README.md` and `CATALOG.md`).
- Symbol-enriched catalog only: `node scripts/export-agent-context.mjs --catalog` (writes `CATALOG.md` with module summary and per-file `export type`/`interface`/`function`/`const` symbols).
- Module export: `node scripts/export-agent-context.mjs --only=<id1,id2>`
- Single concatenated bundle: `node scripts/export-agent-context.mjs --files=<path1,path2> [--bundle=<name.md|.txt>] [--line-numbers]` (or combine `--only=<id1>` with `--bundle`; concatenates requested files into one `.txt`/`.md` file with `=== path/to/file.ts ===` separators and optional line numbers).
- Report `exports/agent-context/`, `README.md` / `CATALOG.md`, and the generated file count/sizes to the user.
