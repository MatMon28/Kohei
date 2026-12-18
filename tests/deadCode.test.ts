// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { en } from '../src/i18n/en';

const ROOT = path.resolve(__dirname, '..');

function walkFiles(relDir: string, extRe: RegExp): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    const abs = path.join(ROOT, dir);
    if (!fs.existsSync(abs)) return;
    for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
      const rel = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(rel);
      else if (extRe.test(entry.name)) out.push(rel);
    }
  };
  walk(relDir);
  return out;
}

const fileTextCache = new Map<string, string>();
const sourceFileCache = new Map<string, ts.SourceFile>();

function readCached(relPath: string): string {
  let text = fileTextCache.get(relPath);
  if (text === undefined) {
    text = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
    fileTextCache.set(relPath, text);
  }
  return text;
}

function getSourceFile(relPath: string): ts.SourceFile {
  let sf = sourceFileCache.get(relPath);
  if (!sf) {
    const code = readCached(relPath);
    const kind = relPath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    sf = ts.createSourceFile(relPath, code, ts.ScriptTarget.Latest, false, kind);
    sourceFileCache.set(relPath, sf);
  }
  return sf;
}

const ALL_SRC_TS = walkFiles('src', /\.(ts|tsx)$/);
const ALL_SRC_SET = new Set(ALL_SRC_TS);
const ALL_SRC = ALL_SRC_TS.filter((f) => !f.endsWith('.d.ts'));

function resolveRelativeImport(fromRel: string, spec: string): string | null {
  if (!spec.startsWith('./') && !spec.startsWith('../')) return null;
  const baseDir = path.dirname(fromRel);
  const joined = path.posix.normalize(path.posix.join(baseDir, spec));
  const candidates = [
    joined,
    `${joined}.ts`,
    `${joined}.tsx`,
    `${joined}/index.ts`,
    `${joined}/index.tsx`,
  ];
  for (const cand of candidates) {
    if (ALL_SRC_SET.has(cand)) return cand;
    if (!cand.startsWith('src/')) {
      const abs = path.join(ROOT, cand);
      if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
        return cand;
      }
    }
  }
  return null;
}

const DYNAMIC_IMPORT_RE = /\bimport\s*\(/;

function collectModuleSpecifiers(relPath: string): string[] {
  const code = readCached(relPath);
  const sf = getSourceFile(relPath);
  const specs: string[] = [];

  for (const stmt of sf.statements) {
    if (ts.isImportDeclaration(stmt) && ts.isStringLiteral(stmt.moduleSpecifier)) {
      specs.push(stmt.moduleSpecifier.text);
    } else if (ts.isExportDeclaration(stmt) && stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier)) {
      specs.push(stmt.moduleSpecifier.text);
    }
  }

  if (DYNAMIC_IMPORT_RE.test(code)) {
    const visitDynamic = (node: ts.Node) => {
      if (
        ts.isCallExpression(node) &&
        node.expression.kind === ts.SyntaxKind.ImportKeyword &&
        node.arguments.length > 0
      ) {
        const arg = node.arguments[0];
        if (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) {
          specs.push(arg.text);
        }
      }
      ts.forEachChild(node, visitDynamic);
    };
    ts.forEachChild(sf, visitDynamic);
  }
  return specs;
}

function isBarrelFile(sf: ts.SourceFile): boolean {
  if (sf.statements.length === 0) return false;
  return sf.statements.every((stmt) => ts.isExportDeclaration(stmt) && Boolean(stmt.moduleSpecifier));
}

function collectNamedRuntimeExports(relPath: string): string[] {
  const sf = getSourceFile(relPath);
  if (isBarrelFile(sf)) return [];

  const names: string[] = [];
  const hasExportModifier = (node: ts.Node): boolean =>
    Boolean(ts.canHaveModifiers(node) && ts.getModifiers(node)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword));
  const hasDefaultModifier = (node: ts.Node): boolean =>
    Boolean(ts.canHaveModifiers(node) && ts.getModifiers(node)?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword));

  for (const stmt of sf.statements) {
    if ((ts.isFunctionDeclaration(stmt) || ts.isClassDeclaration(stmt)) && hasExportModifier(stmt) && !hasDefaultModifier(stmt)) {
      if (stmt.name) names.push(stmt.name.text);
    } else if (ts.isVariableStatement(stmt) && hasExportModifier(stmt)) {
      const isConst = Boolean(stmt.declarationList.flags & ts.NodeFlags.Const);
      if (!isConst) continue;
      for (const decl of stmt.declarationList.declarations) {
        if (ts.isIdentifier(decl.name)) names.push(decl.name.text);
      }
    } else if (ts.isExportDeclaration(stmt) && !stmt.moduleSpecifier && !stmt.isTypeOnly && stmt.exportClause && ts.isNamedExports(stmt.exportClause)) {
      for (const el of stmt.exportClause.elements) {
        if (!el.isTypeOnly) names.push(el.name.text);
      }
    }
  }
  return names;
}

function collectI18nLeaves(obj: unknown, prefix = ''): string[] {
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) {
    return prefix ? [prefix] : [];
  }
  const out: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${k}` : k;
    out.push(...collectI18nLeaves(v, next));
  }
  return out;
}

const PURE_WORD_RE = /^[A-Za-z0-9_]+$/;

describe('dead code & orphaned i18n checks', () => {
  it('ensures every src/ TS/TSX file is reachable from index.html / src/main.tsx', { timeout: 60000 }, () => {
    const TEST_ONLY_ALLOWLIST = new Set<string>([]);

    const entryPoints = new Set<string>(['src/main.tsx']);
    const htmlPath = path.join(ROOT, 'index.html');
    if (fs.existsSync(htmlPath)) {
      const html = fs.readFileSync(htmlPath, 'utf8');
      for (const m of html.matchAll(/<script[^>]*type=["']module["'][^>]*src=["']([^"']+)["']/g)) {
        const cleaned = m[1].replace(/^\//, '');
        if (cleaned.startsWith('src/')) entryPoints.add(cleaned);
      }
    }

    const reachable = new Set<string>();
    const queue = [...entryPoints];
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      if (reachable.has(cur)) continue;
      reachable.add(cur);
      for (const spec of collectModuleSpecifiers(cur)) {
        const resolved = resolveRelativeImport(cur, spec);
        if (resolved && !reachable.has(resolved)) queue.push(resolved);
      }
    }

    const unreachable = ALL_SRC.filter((f) => !reachable.has(f) && !TEST_ONLY_ALLOWLIST.has(f));
    expect(unreachable, `Unreachable src/ files: ${unreachable.join(', ')}`).toEqual([]);

    for (const allowed of TEST_ONLY_ALLOWLIST) {
      expect(ALL_SRC.includes(allowed) && !reachable.has(allowed), `Stale TEST_ONLY_ALLOWLIST entry: ${allowed}`).toBe(true);
    }
  });

  it('ensures every named runtime export in src/ is referenced in another file', { timeout: 60000 }, () => {
    const UNUSED_EXPORT_ALLOWLIST = new Set<string>([
      'src/components/common/UndoRemovalNotice.tsx#useRemovalScope',
      'src/context/actions/music.ts#pruneOrphanedMusicTracks',
      'src/engine/dscore/index.ts#DSCORE_ENGINE_VERSION',
      'src/storage/audioStore.ts#deleteAudioBlob',
      'src/storage/audioStore.ts#clearAllAudioBlobs',
      'src/storage/audioStore.ts#listAudioBlobIds',
      'src/storage/uiState.ts#sanitizeStatsUi',
      'src/utils/focusNative.ts#isFocusPinned',
    ]);

    const searchFiles = [
      ...ALL_SRC,
      ...walkFiles('tests', /\.(ts|tsx)$/),
      ...walkFiles('scripts', /\.(ts|tsx|mjs)$/),
    ];
    const contentsByFile = new Map<string, string>(
      searchFiles.map((rel) => [rel, readCached(rel)]),
    );

    // Single-pass word index: maps each \w+ token to its sole file, or MULTIPLE when present in >= 2 files.
    const MULTIPLE = '__MULTIPLE__';
    const wordOwner = new Map<string, string>();
    const wordTokenRe = /[A-Za-z0-9_]+/g;
    for (const [fileRel, text] of contentsByFile.entries()) {
      wordTokenRe.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = wordTokenRe.exec(text)) !== null) {
        const token = match[0];
        const prev = wordOwner.get(token);
        if (prev === undefined) wordOwner.set(token, fileRel);
        else if (prev !== fileRel && prev !== MULTIPLE) wordOwner.set(token, MULTIPLE);
      }
    }

    const unused: string[] = [];
    const seenKeys = new Set<string>();

    for (const rel of ALL_SRC) {
      if (
        rel.startsWith('src/types/') ||
        rel.startsWith('src/i18n/') ||
        rel === 'src/main.tsx' ||
        rel === 'src/App.tsx'
      ) {
        continue;
      }
      const exportsList = collectNamedRuntimeExports(rel);
      for (const name of exportsList) {
        const key = `${rel}#${name}`;
        seenKeys.add(key);
        let usedElsewhere = false;
        if (PURE_WORD_RE.test(name)) {
          const owner = wordOwner.get(name);
          usedElsewhere = owner === MULTIPLE || (owner !== undefined && owner !== rel);
        } else {
          const re = new RegExp(`\\b${name}\\b`);
          for (const [otherRel, text] of contentsByFile.entries()) {
            if (otherRel === rel) continue;
            if (re.test(text)) {
              usedElsewhere = true;
              break;
            }
          }
        }
        if (!usedElsewhere && !UNUSED_EXPORT_ALLOWLIST.has(key)) {
          unused.push(key);
        }
      }
    }

    expect(unused, `Unused named runtime exports:\n${unused.join('\n')}`).toEqual([]);

    for (const allowed of UNUSED_EXPORT_ALLOWLIST) {
      expect(seenKeys.has(allowed), `Stale UNUSED_EXPORT_ALLOWLIST entry: ${allowed}`).toBe(true);
    }
  });

  it('ensures every non-dynamic i18n key in en.ts is referenced in src/', { timeout: 60000 }, () => {
    const DYNAMIC_I18N_PREFIXES = [
      'nav.',
      'colors.',
      'discipline.',
      'category.',
      'env.',
      'landing.',
      'routineType.',
      'status.',
      'areas.',
      'elementIcon.',
      'prep.modes.',
      'dscore.warnings.',
      'plan.weekdays.',
      'plan.weekdaysShort.',
      'firstVisit.tips.',
      'firstVisit.coachTips.',
      'focus.rankingRules.',
      'deleteData.categories.',
      'excel.sheets.',
      'coach.attendance.',
      'comp.',
    ];
    const I18N_ALLOWLIST = new Set<string>([]);
    const GENERIC_LEAVES = new Set([
      'title', 'name', 'body', 'label', 'desc', 'empty', 'notes',
      'count', 'one', 'all', 'reset', 'save', 'delete', 'edit', 'add',
    ]);

    const nonI18nSrc = ALL_SRC.filter((f) => !f.startsWith('src/i18n/'));
    const combinedSrc = nonI18nSrc.map((f) => readCached(f)).join('\n');

    // Single-pass extraction of `.word` / `'word'` / `"word"` references and standalone word tokens.
    const dotOrQuotedTokens = new Set<string>();
    const leafScanRe = /(?:\.([A-Za-z0-9_]+)\b|['"]([A-Za-z0-9_]+)(?=['"]))/g;
    let m: RegExpExecArray | null;
    while ((m = leafScanRe.exec(combinedSrc)) !== null) {
      dotOrQuotedTokens.add(m[1] ?? m[2]);
    }
    const wordTokens = new Set<string>();
    const wordScanRe = /[A-Za-z0-9_]+/g;
    while ((m = wordScanRe.exec(combinedSrc)) !== null) {
      wordTokens.add(m[0]);
    }

    const leaves = collectI18nLeaves(en);
    const orphaned: string[] = [];

    for (const leafPath of leaves) {
      if (DYNAMIC_I18N_PREFIXES.some((prefix) => leafPath.startsWith(prefix))) continue;
      if (I18N_ALLOWLIST.has(leafPath)) continue;

      const parts = leafPath.split('.');
      const leaf = parts[parts.length - 1];
      const parent = parts.length >= 2 ? parts[parts.length - 2] : '';

      const hasLeaf = PURE_WORD_RE.test(leaf)
        ? dotOrQuotedTokens.has(leaf)
        : new RegExp(`(?:\\.${leaf}\\b|['"]${leaf}['"])`).test(combinedSrc);
      const hasParent = !GENERIC_LEAVES.has(leaf) || !parent || (
        PURE_WORD_RE.test(parent)
          ? wordTokens.has(parent)
          : new RegExp(`\\b${parent}\\b`).test(combinedSrc)
      );

      if (!hasLeaf || !hasParent) {
        orphaned.push(leafPath);
      }
    }

    expect(orphaned, `Orphaned i18n keys:\n${orphaned.join('\n')}`).toEqual([]);
  });
});
