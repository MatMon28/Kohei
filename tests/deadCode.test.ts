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
    const abs = path.join(ROOT, cand);
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
      return cand;
    }
  }
  return null;
}

function collectModuleSpecifiers(relPath: string): string[] {
  const abs = path.join(ROOT, relPath);
  const code = fs.readFileSync(abs, 'utf8');
  const kind = relPath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(relPath, code, ts.ScriptTarget.Latest, true, kind);
  const specs: string[] = [];

  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      specs.push(node.moduleSpecifier.text);
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      specs.push(node.moduleSpecifier.text);
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments.length > 0
    ) {
      const arg = node.arguments[0];
      if (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) {
        specs.push(arg.text);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return specs;
}

function isBarrelFile(sf: ts.SourceFile): boolean {
  if (sf.statements.length === 0) return false;
  return sf.statements.every((stmt) => ts.isExportDeclaration(stmt) && Boolean(stmt.moduleSpecifier));
}

function collectNamedRuntimeExports(relPath: string): string[] {
  const abs = path.join(ROOT, relPath);
  const code = fs.readFileSync(abs, 'utf8');
  const kind = relPath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(relPath, code, ts.ScriptTarget.Latest, true, kind);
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
    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (reachable.has(cur)) continue;
      reachable.add(cur);
      for (const spec of collectModuleSpecifiers(cur)) {
        const resolved = resolveRelativeImport(cur, spec);
        if (resolved && !reachable.has(resolved)) queue.push(resolved);
      }
    }

    const allSrc = walkFiles('src', /\.(ts|tsx)$/).filter((f) => !f.endsWith('.d.ts'));
    const unreachable = allSrc.filter((f) => !reachable.has(f) && !TEST_ONLY_ALLOWLIST.has(f));
    expect(unreachable, `Unreachable src/ files: ${unreachable.join(', ')}`).toEqual([]);

    for (const allowed of TEST_ONLY_ALLOWLIST) {
      expect(allSrc.includes(allowed) && !reachable.has(allowed), `Stale TEST_ONLY_ALLOWLIST entry: ${allowed}`).toBe(true);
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
      'src/utils/focusNative.ts#isFocusPinned',
    ]);

    const allSrc = walkFiles('src', /\.(ts|tsx)$/).filter((f) => !f.endsWith('.d.ts'));
    const searchFiles = [
      ...allSrc,
      ...walkFiles('tests', /\.(ts|tsx)$/),
      ...walkFiles('scripts', /\.(ts|tsx|mjs)$/),
    ];
    const contentsByFile = new Map<string, string>(
      searchFiles.map((rel) => [rel, fs.readFileSync(path.join(ROOT, rel), 'utf8')]),
    );

    const unused: string[] = [];
    const seenKeys = new Set<string>();

    for (const rel of allSrc) {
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
        const re = new RegExp(`\\b${name}\\b`);
        let usedElsewhere = false;
        for (const [otherRel, text] of contentsByFile.entries()) {
          if (otherRel === rel) continue;
          if (re.test(text)) {
            usedElsewhere = true;
            break;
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
    // Wave 1 GAM i18n keys wired by Wave 2/3 RoutineBuilder & ElementSelector UI.
    const I18N_ALLOWLIST = new Set<string>([
      'gamDscore.pinnedGoldBadge',
      'gamDscore.pinnedSilverBadge',
      'gamDscore.veLabel',
      'gamDscore.bonusTotalLabel',
      'gamDscore.startingScore15',
      'gamDscore.bonusesTitle',
      'gamDscore.bonusGroupLabel',
      'gamDscore.a1BonusLabel',
      'gamDscore.nationalExtraBonusLabel',
      'gamDscore.phNoPommelsLabel',
      'gamDscore.a1CompulsoryPicker',
      'gamDscore.loadA1Compulsory',
      'gamDscore.a1CompulsoryHint',
      'gamDscore.maxDifficultyLabel',
      'gamDscore.mtJump1',
      'gamDscore.mtJump2',
      'gamDscore.mtAvgScore',
      'selector.gamBonusOnly',
      'selector.officialGamGold',
      'selector.officialGamSilver',
      'selector.gamPrepElement',
      'selector.gamCompulsoryRow',
    ]);
    const GENERIC_LEAVES = new Set([
      'title', 'name', 'body', 'label', 'desc', 'empty', 'notes',
      'count', 'one', 'all', 'reset', 'save', 'delete', 'edit', 'add',
    ]);

    const srcContents = walkFiles('src', /\.(ts|tsx)$/)
      .filter((f) => !f.startsWith('src/i18n/') && !f.endsWith('.d.ts'))
      .map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8'));
    const combinedSrc = srcContents.join('\n');

    const leaves = collectI18nLeaves(en);
    const orphaned: string[] = [];

    for (const leafPath of leaves) {
      if (DYNAMIC_I18N_PREFIXES.some((prefix) => leafPath.startsWith(prefix))) continue;
      if (I18N_ALLOWLIST.has(leafPath)) continue;

      const parts = leafPath.split('.');
      const leaf = parts[parts.length - 1];
      const parent = parts.length >= 2 ? parts[parts.length - 2] : '';

      const leafRe = new RegExp(`(?:\\.${leaf}\\b|['"]${leaf}['"])`);
      const hasLeaf = leafRe.test(combinedSrc);
      const hasParent = !GENERIC_LEAVES.has(leaf) || !parent || new RegExp(`\\b${parent}\\b`).test(combinedSrc);

      if (!hasLeaf || !hasParent) {
        orphaned.push(leafPath);
      }
    }

    expect(orphaned, `Orphaned i18n keys:\n${orphaned.join('\n')}`).toEqual([]);
  });
});
