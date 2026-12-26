import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { classifyFile } from '../scripts/export-agent-context.mjs';
import { emptyState } from '../src/context/appStorage';
import { translations } from '../src/i18n/translations';
import { SCHEMA_VERSION } from '../src/storage/migrations';
import { ENTITY_STORES, STORE_REGISTRY } from '../src/storage/storeRegistry';
import { THEMES } from '../src/utils/themes';

const ROOT = path.resolve(__dirname, '..');

const walkCache = new Map<string, string[]>();
const textCache = new Map<string, string>();

function walkDirCached(relDir: string, skipDirs?: ReadonlySet<string>): string[] {
  const key = skipDirs && skipDirs.size > 0 ? `${relDir}|${[...skipDirs].sort().join(',')}` : relDir;
  const cached = walkCache.get(key);
  if (cached) return cached;
  const out: string[] = [];
  const visit = (dir: string) => {
    const abs = path.join(ROOT, dir);
    if (!fs.existsSync(abs)) return;
    for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
      const rel = `${dir}/${entry.name}`;
      if (entry.isDirectory()) {
        if (!skipDirs?.has(entry.name)) visit(rel);
      } else {
        out.push(rel);
      }
    }
  };
  visit(relDir);
  walkCache.set(key, out);
  return out;
}

function readCached(relPath: string): string {
  let text = textCache.get(relPath);
  if (text === undefined) {
    text = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
    textCache.set(relPath, text);
  }
  return text;
}

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectKeys(v as Record<string, unknown>, next));
    } else {
      keys.push(next);
    }
  }
  return keys;
}

describe('repository invariants', () => {
  it('preserves CSS @import cascade order in src/index.css', () => {
    const css = readCached('src/index.css');
    const imports = [...css.matchAll(/@import\s+"([^"]+)"(?:\s+source\([^)]+\))?;/g)].map((m) => m[1]);

    expect(imports[0]).toBe('tailwindcss');
    const ORDER = [
      './styles/fonts.css', './styles/theme-tokens.css', './styles/theme-angular.css', './styles/theme-aurora.css', './styles/theme-pop.css',
      './styles/theme-playful.css', './styles/theme-minimal-mono.css', './styles/theme-glass.css', './styles/theme-material.css',
      './styles/motion.css', './styles/chrome.css', './styles/cards.css', './styles/themed-cards.css', './styles/themed-overrides.css',
      './styles/themed-tones.css', './styles/themed-glass.css', './styles/themed-material.css',
    ];
    expect(imports.slice(1)).toEqual(ORDER);
  });

  it('keeps index.html pre-paint BG_MAP canvas colours exactly aligned with every THEMES canvas', () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const bgMapMatch = html.match(/var\s+BG_MAP\s*=\s*(\{[\s\S]*?\});/);
    expect(bgMapMatch, 'BG_MAP object literal not found in index.html').not.toBeNull();
    const bgMap: Record<string, Record<string, string>> = {};
    for (const row of bgMapMatch![1].matchAll(/(\w+)\s*:\s*\{\s*light:\s*'([^']+)',\s*'lite-dark':\s*'([^']+)',\s*dark:\s*'([^']+)'\s*\}/g)) {
      bgMap[row[1]] = { light: row[2], 'lite-dark': row[3], dark: row[4] };
    }
    const themeIds = Object.keys(THEMES).sort();
    expect(Object.keys(bgMap).sort(), 'BG_MAP theme keys in index.html').toEqual(themeIds);
    for (const theme of Object.values(THEMES)) {
      for (const mode of ['light', 'lite-dark', 'dark'] as const) {
        expect(bgMap[theme.id]?.[mode], `index.html BG_MAP.${theme.id}['${mode}']`).toBe(theme.canvas[mode]);
      }
    }
  });

  it('keeps raw palette colours and hardcoded fonts out of components and App.tsx', () => {
    const files = ['src/App.tsx', ...walkDirCached('src/components').filter((f) => /\.tsx?$/.test(f))];
    const palette = /\b(?:bg|text|border|ring|fill|stroke)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/;
    const hex = /\b(?:bg|text|border|ring|fill|stroke)-\[#[0-9a-fA-F]{3,8}\]/;
    for (const file of files) {
      const src = readCached(file);
      expect(palette.test(src), `${file} raw palette class`).toBe(false);
      expect(hex.test(src), `${file} arbitrary hex class`).toBe(false);
      expect(/font-family\s*:/.test(src), `${file} hardcoded font-family`).toBe(false);
    }
  });

  it('keeps recursive EN and IT translation keys identical', () => {
    const enKeys = collectKeys(translations.en).sort();
    const itKeys = collectKeys(translations.it).sort();
    expect(itKeys).toEqual(enKeys);
  });

  it('initializes every persisted ENTITY_STORES key as an array in emptyState()', () => {
    const state = emptyState();
    for (const store of ENTITY_STORES) {
      expect(Array.isArray(state[store]), `missing array for ${store} in emptyState()`).toBe(true);
    }
  });

  it('keeps STORE_REGISTRY as the single source of truth for persisted stores', () => {
    const state = emptyState();
    const registryKeys = Object.keys(STORE_REGISTRY).sort();
    expect([...ENTITY_STORES].sort()).toEqual(registryKeys);
    const arrayKeys = Object.keys(state).filter((k) => Array.isArray((state as unknown as Record<string, unknown>)[k])).sort();
    expect(arrayKeys).toEqual(registryKeys);
    const backupSrc = fs.readFileSync(path.join(ROOT, 'src/utils/backup.ts'), 'utf8');
    expect(backupSrc).not.toMatch(/\bMERGE_STORES\b|\bARRAY_KEYS\b/);
    const registrySrc = fs.readFileSync(path.join(ROOT, 'src/storage/storeRegistry.ts'), 'utf8');
    expect([...registrySrc.matchAll(/^import .*$/gm)].map((m) => m[0])).toEqual(["import type { AppState } from '../types';"]);
  });

  it('keeps frozen backup fixtures covering every schema migration up to SCHEMA_VERSION', () => {
    const dir = path.join(ROOT, 'tests/fixtures');
    const versions = fs
      .readdirSync(dir)
      .filter((f) => /^backup-.*\.json$/.test(f))
      .map((f) => (JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as { schemaVersion: number }).schemaVersion);
    expect(Math.min(...versions), 'a schemaVersion 1 fixture exercises every migration step').toBe(1);
    expect(
      Math.max(...versions),
      'SCHEMA_VERSION was bumped: add or extend a frozen fixture in tests/fixtures/ for the latest step',
    ).toBeGreaterThanOrEqual(SCHEMA_VERSION - 1);
  });

  it('documents every src TS/TSX file in docs/file-map and registers every tracked file in export-agent-context', () => {
    const fileMapDir = path.join(ROOT, 'docs/file-map');
    const fileMapText = fs
      .readdirSync(fileMapDir)
      .filter((f) => f.endsWith('.md'))
      .map((f) => fs.readFileSync(path.join(fileMapDir, f), 'utf8'))
      .join('\n');

    const srcFiles = [
      ...walkDirCached('src'),
      ...walkDirCached('docs'),
      ...walkDirCached('android/app/src/main/java'),
    ];

    const tsSrcFiles = srcFiles.filter((rel) => rel.startsWith('src/') && /\.(ts|tsx)$/.test(rel));
    const baseCount = new Map<string, number>();
    for (const rel of tsSrcFiles) {
      const base = path.basename(rel);
      baseCount.set(base, (baseCount.get(base) ?? 0) + 1);
    }
    const missingFromFileMap = tsSrcFiles.filter((rel) => {
      const base = path.basename(rel);
      if (!fileMapText.includes(base)) return true;
      if ((baseCount.get(base) ?? 0) > 1) {
        const parent = path.basename(path.dirname(rel));
        if (!fileMapText.includes(`${parent}/`)) return true;
      }
      return false;
    });
    expect(missingFromFileMap, `Unmapped src file(s) missing from docs/file-map/*.md`).toEqual([]);

    const uncategorized = srcFiles.filter((rel) => {
      if (/\.(png|jpg|jpeg|webp|svg|ico|wav|bin|woff2?|ttf|jar|apk|aab|patch)$/i.test(rel)) return false;
      return classifyFile(rel) === null;
    });
    expect(uncategorized, `File(s) missing from scripts/export-agent-context.mjs`).toEqual([]);

    const readme = fs.readFileSync(path.join(ROOT, 'docs/README.md'), 'utf8');
    const docsNotIndexed = fs
      .readdirSync(path.join(ROOT, 'docs'))
      .filter((f) => f.endsWith('.md') && f !== 'README.md')
      .filter((f) => !readme.includes(f));
    expect(docsNotIndexed, `Doc file(s) missing from docs/README.md`).toEqual([]);
  });

  it('enforces the anti-cheating suppression ratchet across src, vite.config.ts, and tests', () => {
    const ALLOWLIST: Record<string, number> = {
      'src/components/modals/TrimSilenceModal.tsx': 1,
      'vite.config.ts': 2,
    };

    const files = [
      ...walkDirCached('src').filter((f) => /\.tsx?$/.test(f)),
      'vite.config.ts',
      ...walkDirCached('tests').filter((f) => /\.tsx?$/.test(f)),
    ];
    const cheatRe = new RegExp(
      ['@ts-' + 'ignore', '@ts-' + 'expect-error', 'eslint-' + 'disable', ':\\s*' + 'any\\b', '\\bas\\s+' + 'any\\b'].join('|'),
      'g',
    );
    const skippedTestRe = new RegExp(
      '\\b(?:it|test|describe)\\.(?:skip|only|todo)\\s*\\(|\\b(?:xit|xtest|xdescribe|fit|fdescribe)\\s*\\(',
    );

    const counts: Record<string, number> = {};
    const skippedTestFiles: string[] = [];
    for (const rel of files) {
      if (rel === 'tests/invariants.test.ts') continue;
      const src = readCached(rel);
      const matches = src.match(cheatRe);
      if (matches && matches.length > 0) counts[rel] = matches.length;
      if (rel.startsWith('tests/') && skippedTestRe.test(src)) skippedTestFiles.push(rel);
    }

    expect(skippedTestFiles, `Skipped/focused/todo test(s) forbidden in tests/`).toEqual([]);

    for (const [rel, count] of Object.entries(counts)) {
      expect(ALLOWLIST[rel], `Unlisted suppression(s) in ${rel} (${count})`).toBeDefined();
      expect(count, `Suppression count increased in ${rel}`).toBeLessThanOrEqual(ALLOWLIST[rel]);
    }
    for (const rel of Object.keys(ALLOWLIST)) {
      expect(counts[rel] ?? 0, `Stale anti-cheating allowlist entry: ${rel}`).toBeGreaterThan(0);
    }
  });

  it('enforces the undo inverse-operation ratchet for offerRemovalUndo', () => {
    const ALLOWLIST = new Set<string>();

    const offenders: string[] = [];
    for (const rel of walkDirCached('src')) {
      if (!/\.tsx?$/.test(rel)) continue;
      const src = readCached(rel);
      if (!src.includes('offerRemovalUndo(')) continue;
      const hasWholeSnapshot =
        /offerRemovalUndo\([\s\S]{0,600}replaceState\(/.test(src) ||
        /offerRemovalUndo\([\s\S]{0,600}mutate\(\(\)\s*=>\s*(?:prev|snap)/.test(src);
      if (hasWholeSnapshot) offenders.push(rel);
    }

    for (const rel of offenders) {
      expect(ALLOWLIST.has(rel), `Unlisted whole-state undo in ${rel}`).toBe(true);
    }
    for (const rel of ALLOWLIST) {
      expect(offenders.includes(rel), `Stale undo allowlist entry: ${rel}`).toBe(true);
    }
  });

  it('enforces the Android native canonical-path containment ratchet', () => {
    const ALLOWLIST = new Set<string>();

    const offenders: string[] = [];
    for (const rel of walkDirCached('android/app/src/main/java')) {
      if (!rel.endsWith('.java')) continue;
      const src = readCached(rel);
      if (/new\s+File\(/.test(src) && /(?:getFilesDir|getCacheDir)\(\)/.test(src) && !/getCanonicalPath\(\)/.test(src)) {
        offenders.push(rel);
      }
    }

    for (const rel of offenders) {
      expect(ALLOWLIST.has(rel), `Unlisted Java file missing getCanonicalPath(): ${rel}`).toBe(true);
    }
    for (const rel of ALLOWLIST) {
      expect(offenders.includes(rel), `Stale Android path-containment allowlist entry: ${rel}`).toBe(true);
    }
  });

  it('enforces the unused runtime dependencies ratchet', () => {
    const ALLOWLIST = new Set<string>();
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>;
    };

    const corpusParts: string[] = [
      readCached('index.html'),
      readCached('vite.config.ts'),
    ];
    const textExtRe = /\.(?:ts|tsx|js|mjs|css|html|gradle|xml|json)$/;
    const collectText = (relDir: string, skipDirs?: ReadonlySet<string>) => {
      for (const rel of walkDirCached(relDir, skipDirs)) {
        if (textExtRe.test(rel)) corpusParts.push(readCached(rel));
      }
    };
    collectText('src');
    collectText('scripts');
    collectText('android', new Set(['build', '.gradle', 'assets']));
    const corpus = corpusParts.join('\n');

    const unused = Object.keys(pkg.dependencies).filter((dep) => !corpus.includes(dep));
    for (const dep of unused) {
      expect(ALLOWLIST.has(dep), `Unlisted unused dependency in package.json: ${dep}`).toBe(true);
    }
    for (const dep of ALLOWLIST) {
      expect(unused.includes(dep), `Stale unused-dependency allowlist entry: ${dep}`).toBe(true);
    }
  });

  it('enforces the file-size ceiling ratchet across src/ (soft target 650, hard ceiling 1000; 350 on src/types/)', () => {
    const MAX_LINES = 1000;
    const MAX_TYPES_LINES = 350;
    const CEILINGS: Record<string, number> = {};

    const lineCounts: Record<string, number> = {};
    for (const rel of walkDirCached('src')) {
      if (!/\.tsx?$/.test(rel) || rel.startsWith('src/i18n/')) continue;
      const lines = readCached(rel).split(/\r?\n/).length;
      if (rel.startsWith('src/types/')) {
        expect(lines, `Type file ${rel} exceeded ${MAX_TYPES_LINES} lines`).toBeLessThanOrEqual(MAX_TYPES_LINES);
        continue;
      }
      lineCounts[rel] = lines;
      if (lines > MAX_LINES) {
        expect(CEILINGS[rel], `Unlisted file over ${MAX_LINES} lines: ${rel} (${lines})`).toBeDefined();
        expect(lines, `File ${rel} exceeded its ceiling`).toBeLessThanOrEqual(CEILINGS[rel]);
      }
    }

    for (const rel of Object.keys(CEILINGS)) {
      expect(lineCounts[rel] ?? 0, `Stale file-size allowlist entry (<= ${MAX_LINES} lines): ${rel}`).toBeGreaterThan(MAX_LINES);
    }
  });

  it('keeps wipeStorage() synced with every persisted localStorage key across src/', () => {
    // 1. Collect every string constant assigned to localStorage.setItem(...) anywhere in src/.
    const constValues = new Map<string, string>();
    for (const rel of walkDirCached('src')) {
      if (!/\.tsx?$/.test(rel)) continue;
      for (const m of readCached(rel).matchAll(/(?:export\s+)?const\s+([A-Z0-9_]+)\s*=\s*['"]([^'"]+)['"]/g)) {
        constValues.set(m[1], m[2]);
      }
    }

    const writtenKeys = new Set<string>();
    for (const rel of walkDirCached('src')) {
      if (!/\.tsx?$/.test(rel)) continue;
      for (const m of readCached(rel).matchAll(/localStorage\.setItem\(\s*(?:['"]([^'"]+)['"]|([A-Z0-9_]+))\s*,/g)) {
        const key = m[1] ?? constValues.get(m[2]);
        expect(key, `Unresolved localStorage.setItem key in ${rel}: ${m[0]}`).toBeDefined();
        writtenKeys.add(key!);
      }
    }
    expect(writtenKeys.size).toBeGreaterThan(0);

    // 2. Collect every localStorage.removeItem(...) key invoked by wipeStorage() and its called clear helpers.
    const repoSrc = readCached('src/storage/repository.ts');
    const wipeMatch = repoSrc.match(/export async function wipeStorage\(\)[\s\S]*?\n\}/);
    expect(wipeMatch, 'wipeStorage() not found in src/storage/repository.ts').not.toBeNull();
    const wipeBody = wipeMatch![0];

    const storageCorpus = [
      wipeBody,
      ...['src/storage/bootCache.ts', 'src/storage/uiState.ts', 'src/storage/focusSession.ts']
        .map((rel) => readCached(rel))
        .flatMap((src) => {
          const calledBodies: string[] = [];
          for (const m of wipeBody.matchAll(/\b(clear[A-Za-z0-9_]+)\(\)/g)) {
            const fnMatch = src.match(new RegExp(`export function ${m[1]}\\([^)]*\\)[\\s\\S]*?\\n\\}`));
            if (fnMatch) calledBodies.push(fnMatch[0]);
          }
          return calledBodies;
        }),
    ].join('\n');

    const clearedKeys = new Set<string>();
    for (const m of storageCorpus.matchAll(/localStorage\.removeItem\(\s*(?:['"]([^'"]+)['"]|([A-Z0-9_]+))\s*\)/g)) {
      const key = m[1] ?? constValues.get(m[2]);
      if (key) clearedKeys.add(key);
    }

    const uncleared = [...writtenKeys].filter((k) => !clearedKeys.has(k)).sort();
    expect(uncleared, `localStorage key(s) written in src/ but never cleared by wipeStorage()`).toEqual([]);
  });

  it('forbids src/components/common/ from importing coach/, focus/, or modals/', () => {
    const ALLOWLIST = new Set<string>();
    const forbiddenRe = /(?:from\s+['"]\.\.\/(?:coach|focus|modals)(?:\/|['"])|import\(\s*['"]\.\.\/(?:coach|focus|modals)(?:\/|['"]))/;
    const offenders: string[] = [];
    for (const rel of walkDirCached('src/components/common')) {
      if (/\.tsx?$/.test(rel) && forbiddenRe.test(readCached(rel))) offenders.push(rel);
    }

    for (const rel of offenders) {
      expect(ALLOWLIST.has(rel), `Unlisted common layer boundary violation in ${rel}`).toBe(true);
    }
    for (const rel of ALLOWLIST) {
      expect(offenders.includes(rel), `Stale common layer allowlist entry: ${rel}`).toBe(true);
    }
  });

  it('ratchets prefers-reduced-motion matchMedia usage to src/utils/spring.ts', () => {
    const ALLOWLIST = new Set<string>();
    const matchRe = /matchMedia[^\n]*prefers-reduced-motion/;
    const offenders: string[] = [];
    for (const rel of walkDirCached('src')) {
      if (/\.tsx?$/.test(rel) && rel !== 'src/utils/spring.ts' && matchRe.test(readCached(rel))) {
        offenders.push(rel);
      }
    }

    for (const rel of offenders) {
      expect(ALLOWLIST.has(rel), `Unlisted prefers-reduced-motion matchMedia usage in ${rel}`).toBe(true);
    }
    for (const rel of ALLOWLIST) {
      expect(offenders.includes(rel), `Stale prefers-reduced-motion allowlist entry: ${rel}`).toBe(true);
    }
  });

  it('forbids native <select>, type="date", and type="time" controls in src/components/', () => {
    const ALLOWLIST = new Set<string>();
    const forbiddenRe = /<select\b|type\s*=\s*["'](?:date|time)["']/;
    const offenders: string[] = [];
    for (const rel of walkDirCached('src/components')) {
      if (!rel.endsWith('.tsx')) continue;
      const src = readCached(rel)
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(?:^|\s)\/\/.*$/gm, '');
      if (forbiddenRe.test(src)) offenders.push(rel);
    }

    for (const rel of offenders) {
      expect(ALLOWLIST.has(rel), `Unlisted native <select>/date/time control in ${rel}`).toBe(true);
    }
    for (const rel of ALLOWLIST) {
      expect(offenders.includes(rel), `Stale native control allowlist entry: ${rel}`).toBe(true);
    }
  });

  it('restricts @media (prefers-reduced-motion: reduce) CSS rules to src/styles/motion.css', () => {
    const ALLOWLIST = new Set<string>();
    const offenders: string[] = [];
    for (const rel of walkDirCached('src/styles')) {
      if (rel.endsWith('.css') && rel !== 'src/styles/motion.css' && /prefers-reduced-motion/.test(readCached(rel))) {
        offenders.push(rel);
      }
    }

    for (const rel of offenders) {
      expect(ALLOWLIST.has(rel), `Unlisted prefers-reduced-motion CSS rule in ${rel}`).toBe(true);
    }
    for (const rel of ALLOWLIST) {
      expect(offenders.includes(rel), `Stale prefers-reduced-motion CSS allowlist entry: ${rel}`).toBe(true);
    }
  });

  it('forbids deleted legacy CSS classes and native date/time selectors', () => {
    const ALLOWLIST = new Set<string>();
    const legacyRe = /\bkh-mode-pill\b|\bkh-swipe-rail\b|\bkh-swipe-pane\b|input\[type=["'](?:date|time)["']\]/;
    const offenders: string[] = [];
    for (const rel of walkDirCached('src/styles')) {
      if (rel.endsWith('.css') && legacyRe.test(readCached(rel))) offenders.push(rel);
    }
    for (const rel of walkDirCached('src/components')) {
      if (rel.endsWith('.tsx') && legacyRe.test(readCached(rel))) offenders.push(rel);
    }

    for (const rel of offenders) {
      expect(ALLOWLIST.has(rel), `Unlisted legacy CSS class or native selector in ${rel}`).toBe(true);
    }
    for (const rel of ALLOWLIST) {
      expect(offenders.includes(rel), `Stale legacy CSS allowlist entry: ${rel}`).toBe(true);
    }
  });

  it('enforces a single Coach (i) tour trigger (CoachInfoButton)', () => {
    const ALLOWED = new Set<string>([
      'src/components/common/Header.tsx',
      'src/components/coach/CoachSpotlightTour.tsx',
      'src/components/coach/coachTabs.ts',
      'src/App.tsx',
    ]);
    const offenders: string[] = [];
    const checkFile = (rel: string) => {
      if (/<CoachInfoButton\b/.test(readCached(rel)) && !ALLOWED.has(rel)) offenders.push(rel);
    };
    checkFile('src/App.tsx');
    for (const rel of walkDirCached('src/components')) {
      if (rel.endsWith('.tsx')) checkFile(rel);
    }

    expect(offenders, 'Unexpected <CoachInfoButton rendering outside allowed files').toEqual([]);
  });

  it('forbids -rotate-90 disclosure chevron anti-pattern in src/components/', () => {
    const ALLOWLIST = new Set<string>();
    const offenders: string[] = [];
    for (const rel of walkDirCached('src/components')) {
      if (rel.endsWith('.tsx') && /-rotate-90\b/.test(readCached(rel))) offenders.push(rel);
    }

    for (const rel of offenders) {
      expect(ALLOWLIST.has(rel), `Unlisted -rotate-90 disclosure chevron in ${rel}`).toBe(true);
    }
    for (const rel of ALLOWLIST) {
      expect(offenders.includes(rel), `Stale -rotate-90 allowlist entry: ${rel}`).toBe(true);
    }
  });

  it('centralizes swipe physics in src/utils/spring.ts and forbids resurrected Focus keypad/pager duplicates', () => {
    const ALLOWLIST = new Set<string>();
    const swipeRe = /(?:function|const)\s+(?:hasScrollableHorizontalAncestor|SWIPE_LOCK_DISTANCE|swipeCommitDistance)\b/;
    const offenders: string[] = [];
    for (const rel of walkDirCached('src')) {
      if (/\.tsx?$/.test(rel) && rel !== 'src/utils/spring.ts' && swipeRe.test(readCached(rel))) {
        offenders.push(rel);
      }
    }

    for (const rel of offenders) {
      expect(ALLOWLIST.has(rel), `Unlisted swipe physics duplicate in ${rel}`).toBe(true);
    }
    for (const rel of ALLOWLIST) {
      expect(offenders.includes(rel), `Stale swipe physics allowlist entry: ${rel}`).toBe(true);
    }

    expect(fs.existsSync(path.join(ROOT, 'src/components/focus/FocusNumericKeypad.tsx'))).toBe(false);
    expect(fs.existsSync(path.join(ROOT, 'src/components/focus/SwipeModePager.tsx'))).toBe(false);
  });

  it('ratchets Intl.DateTimeFormat out of src/components/ into src/utils/dates.ts', () => {
    const ALLOWLIST = new Set<string>(['src/components/stats/charts.tsx']);
    const offenders: string[] = [];
    for (const rel of walkDirCached('src/components')) {
      if (/\.tsx?$/.test(rel) && /Intl\.DateTimeFormat/.test(readCached(rel))) offenders.push(rel);
    }

    for (const rel of offenders) {
      expect(ALLOWLIST.has(rel), `Unlisted Intl.DateTimeFormat usage in ${rel}`).toBe(true);
    }
    for (const rel of ALLOWLIST) {
      expect(offenders.includes(rel), `Stale Intl.DateTimeFormat allowlist entry: ${rel}`).toBe(true);
    }
  });

  it('requires <ApparatusIcon /> drawings instead of abbreviation-only apparatus tags, chips, and circles', () => {
    const ALLOWLIST = new Set<string>();
    const abbrTagOrChipRe = /<(?:span|button)\b[^>]*\bkh-(?:tag|chip|ap-circle)\b[^>]*>\s*\{code\([^)]+\)\}\s*<\/(?:span|button)>/;
    const abbrChipOptionRe = /<Chip(?:Multi|Choice)\b[\s\S]*?label:\s*code\([^)]+\)/;
    const offenders: string[] = [];
    for (const rel of walkDirCached('src/components')) {
      if (!rel.endsWith('.tsx')) continue;
      const src = readCached(rel)
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(?:^|\s)\/\/.*$/gm, '');
      if (abbrTagOrChipRe.test(src) || abbrChipOptionRe.test(src)) {
        offenders.push(rel);
      }
    }

    for (const rel of offenders) {
      expect(ALLOWLIST.has(rel), `Abbreviation-only apparatus icon/chip/tag in ${rel} (use <ApparatusIcon /> drawing)`).toBe(true);
    }
    for (const rel of ALLOWLIST) {
      expect(offenders.includes(rel), `Stale apparatus icon allowlist entry: ${rel}`).toBe(true);
    }
  });
});
