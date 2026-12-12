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
    const css = fs.readFileSync(path.join(ROOT, 'src/index.css'), 'utf8');
    const imports = [...css.matchAll(/@import\s+"([^"]+)";/g)].map((m) => m[1]);

    expect(imports[0]).toBe('tailwindcss');
    const idx = (target: string) => imports.indexOf(target);
    const ORDER = [
      './styles/fonts.css', './styles/theme-tokens.css', './styles/theme-angular.css', './styles/theme-aurora.css', './styles/theme-pop.css',
      './styles/theme-playful.css', './styles/theme-minimal-mono.css', './styles/theme-glass.css', './styles/theme-material.css',
      './styles/motion.css', './styles/chrome.css', './styles/cards.css', './styles/themed-cards.css', './styles/themed-overrides.css',
      './styles/themed-tones.css', './styles/themed-glass.css', './styles/themed-material.css',
    ];
    expect(imports.slice(1)).toEqual(ORDER);
    for (const part of ORDER) expect(idx(part), `missing ${part} in src/index.css`).toBeGreaterThan(-1);
  });

  it('keeps index.html pre-paint canvas colours aligned with every THEMES canvas', () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    for (const theme of Object.values(THEMES)) {
      for (const mode of ['light', 'lite-dark', 'dark'] as const) expect(html, `${theme.id} ${mode}`).toContain(theme.canvas[mode]);
    }
  });

  it('keeps raw palette colours and hardcoded fonts out of components and App.tsx', () => {
    const files: string[] = [path.join(ROOT, 'src/App.tsx')];
    const walk = (dir: string) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) walk(f); else if (/\.tsx?$/.test(e.name)) files.push(f); } };
    walk(path.join(ROOT, 'src/components'));
    const palette = /\b(?:bg|text|border|ring|fill|stroke)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/;
    const hex = /\b(?:bg|text|border|ring|fill|stroke)-\[#[0-9a-fA-F]{3,8}\]/;
    for (const file of files) {
      const src = fs.readFileSync(file, 'utf8');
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

    const srcFiles: string[] = [];
    const walk = (relDir: string) => {
      const absDir = path.join(ROOT, relDir);
      if (!fs.existsSync(absDir)) return;
      for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
        const relPath = `${relDir}/${entry.name}`;
        if (entry.isDirectory()) walk(relPath);
        else srcFiles.push(relPath);
      }
    };
    walk('src');
    walk('docs');
    walk('android/app/src/main/java');

    const missingFromFileMap = srcFiles
      .filter((rel) => rel.startsWith('src/') && /\.(ts|tsx)$/.test(rel))
      .filter((rel) => !fileMapText.includes(path.basename(rel)));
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

    const walkTs = (relDir: string): string[] => {
      const out: string[] = [];
      const abs = path.join(ROOT, relDir);
      if (!fs.existsSync(abs)) return out;
      for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
        const rel = `${relDir}/${entry.name}`;
        if (entry.isDirectory()) out.push(...walkTs(rel));
        else if (/\.tsx?$/.test(entry.name)) out.push(rel);
      }
      return out;
    };

    const files = [...walkTs('src'), 'vite.config.ts', ...walkTs('tests')];
    const cheatRe = new RegExp(
      ['@ts-' + 'ignore', '@ts-' + 'expect-error', 'eslint-' + 'disable', ':\\s*' + 'any\\b', '\\bas\\s+' + 'any\\b'].join('|'),
      'g',
    );

    const counts: Record<string, number> = {};
    for (const rel of files) {
      if (rel === 'tests/invariants.test.ts') continue;
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      const matches = src.match(cheatRe);
      if (matches && matches.length > 0) counts[rel] = matches.length;
    }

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
    const walkSrc = (relDir: string) => {
      const abs = path.join(ROOT, relDir);
      if (!fs.existsSync(abs)) return;
      for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
        const rel = `${relDir}/${entry.name}`;
        if (entry.isDirectory()) walkSrc(rel);
        else if (/\.tsx?$/.test(entry.name)) {
          const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
          if (!src.includes('offerRemovalUndo(')) continue;
          const hasWholeSnapshot =
            /offerRemovalUndo\([\s\S]{0,600}replaceState\(/.test(src) ||
            /offerRemovalUndo\([\s\S]{0,600}mutate\(\(\)\s*=>\s*(?:prev|snap)/.test(src);
          if (hasWholeSnapshot) offenders.push(rel);
        }
      }
    };
    walkSrc('src');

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
    const walkJava = (relDir: string) => {
      const abs = path.join(ROOT, relDir);
      if (!fs.existsSync(abs)) return;
      for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
        const rel = `${relDir}/${entry.name}`;
        if (entry.isDirectory()) walkJava(rel);
        else if (entry.name.endsWith('.java')) {
          const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
          if (/new\s+File\(/.test(src) && /(?:getFilesDir|getCacheDir)\(\)/.test(src) && !/getCanonicalPath\(\)/.test(src)) {
            offenders.push(rel);
          }
        }
      }
    };
    walkJava('android/app/src/main/java');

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
      fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'),
      fs.readFileSync(path.join(ROOT, 'vite.config.ts'), 'utf8'),
    ];
    const collectText = (relDir: string, skipDirs = new Set<string>()) => {
      const abs = path.join(ROOT, relDir);
      if (!fs.existsSync(abs)) return;
      for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          if (!skipDirs.has(entry.name)) collectText(`${relDir}/${entry.name}`, skipDirs);
        } else if (/\.(?:ts|tsx|js|mjs|css|html|gradle|xml|json)$/.test(entry.name)) {
          corpusParts.push(fs.readFileSync(path.join(ROOT, relDir, entry.name), 'utf8'));
        }
      }
    };
    collectText('src');
    collectText('scripts');
    collectText('android', new Set(['build', '.gradle']));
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
    const walkSrc = (relDir: string) => {
      const abs = path.join(ROOT, relDir);
      if (!fs.existsSync(abs)) return;
      for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
        const rel = `${relDir}/${entry.name}`;
        if (entry.isDirectory()) walkSrc(rel);
        else if (/\.tsx?$/.test(entry.name) && !rel.startsWith('src/i18n/')) {
          const lines = fs.readFileSync(path.join(ROOT, rel), 'utf8').split(/\r?\n/).length;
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
      }
    };
    walkSrc('src');

    for (const rel of Object.keys(CEILINGS)) {
      expect(lineCounts[rel] ?? 0, `Stale file-size allowlist entry (<= ${MAX_LINES} lines): ${rel}`).toBeGreaterThan(MAX_LINES);
    }
  });

  it('keeps wipeStorage() synced with every persisted localStorage key', () => {
    const repoSrc = fs.readFileSync(path.join(ROOT, 'src/storage/repository.ts'), 'utf8');
    const wipeMatch = repoSrc.match(/export async function wipeStorage\(\)[\s\S]*?\n\}/);
    expect(wipeMatch, 'wipeStorage() not found in src/storage/repository.ts').not.toBeNull();
    const wipeBody = wipeMatch![0];

    const bootSrc = fs.readFileSync(path.join(ROOT, 'src/storage/bootCache.ts'), 'utf8');
    const uiSrc = fs.readFileSync(path.join(ROOT, 'src/storage/uiState.ts'), 'utf8');
    const focusSrc = fs.readFileSync(path.join(ROOT, 'src/storage/focusSession.ts'), 'utf8');

    const clearsViaBootHelper =
      wipeBody.includes('clearBootCache()') &&
      bootSrc.includes("'kohei_boot'") &&
      bootSrc.includes("'kohei_state_fallback'") &&
      bootSrc.includes('localStorage.removeItem(BOOT_KEY)') &&
      bootSrc.includes('localStorage.removeItem(FALLBACK_KEY)');
    expect(clearsViaBootHelper || (wipeBody.includes('kohei_boot') && wipeBody.includes('kohei_state_fallback'))).toBe(true);

    const clearsViaUiHelper =
      wipeBody.includes('clearUiState()') && uiSrc.includes("'kohei_ui_state'") && uiSrc.includes('localStorage.removeItem(UI_STATE_KEY)');
    expect(clearsViaUiHelper || wipeBody.includes('kohei_ui_state')).toBe(true);

    const clearsViaFocusHelper =
      wipeBody.includes('clearFocusSession()') &&
      focusSrc.includes("'kohei_focus_session'") &&
      focusSrc.includes('localStorage.removeItem(FOCUS_SESSION_KEY)');
    expect(clearsViaFocusHelper || wipeBody.includes('kohei_focus_session')).toBe(true);

    const clearsViaCoachWidgetsHelper =
      wipeBody.includes('clearPersistedCoachWidgets()') &&
      focusSrc.includes("'kohei_coach_widgets'") &&
      focusSrc.includes('localStorage.removeItem(COACH_WIDGETS_KEY)');
    expect(clearsViaCoachWidgetsHelper || wipeBody.includes('kohei_coach_widgets')).toBe(true);
  });

  it('forbids src/components/common/ from importing coach/, focus/, or modals/', () => {
    const ALLOWLIST = new Set<string>();
    const forbiddenRe = /(?:from\s+['"]\.\.\/(?:coach|focus|modals)(?:\/|['"])|import\(\s*['"]\.\.\/(?:coach|focus|modals)(?:\/|['"]))/;
    const offenders: string[] = [];
    const walkCommon = (relDir: string) => {
      const abs = path.join(ROOT, relDir);
      if (!fs.existsSync(abs)) return;
      for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
        const rel = `${relDir}/${entry.name}`;
        if (entry.isDirectory()) walkCommon(rel);
        else if (/\.tsx?$/.test(entry.name)) {
          const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
          if (forbiddenRe.test(src)) offenders.push(rel);
        }
      }
    };
    walkCommon('src/components/common');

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
    const walkSrc = (relDir: string) => {
      const abs = path.join(ROOT, relDir);
      if (!fs.existsSync(abs)) return;
      for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
        const rel = `${relDir}/${entry.name}`;
        if (entry.isDirectory()) walkSrc(rel);
        else if (/\.tsx?$/.test(entry.name) && rel !== 'src/utils/spring.ts') {
          const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
          if (matchRe.test(src)) offenders.push(rel);
        }
      }
    };
    walkSrc('src');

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
    const walkComponents = (relDir: string) => {
      const abs = path.join(ROOT, relDir);
      if (!fs.existsSync(abs)) return;
      for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
        const rel = `${relDir}/${entry.name}`;
        if (entry.isDirectory()) walkComponents(rel);
        else if (entry.name.endsWith('.tsx')) {
          const src = fs
            .readFileSync(path.join(ROOT, rel), 'utf8')
            .replace(/\/\*[\s\S]*?\*\//g, '')
            .replace(/(?:^|\s)\/\/.*$/gm, '');
          if (forbiddenRe.test(src)) offenders.push(rel);
        }
      }
    };
    walkComponents('src/components');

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
    const walkStyles = (relDir: string) => {
      const abs = path.join(ROOT, relDir);
      if (!fs.existsSync(abs)) return;
      for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
        const rel = `${relDir}/${entry.name}`;
        if (entry.isDirectory()) walkStyles(rel);
        else if (entry.name.endsWith('.css') && rel !== 'src/styles/motion.css') {
          const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
          if (/prefers-reduced-motion/.test(src)) offenders.push(rel);
        }
      }
    };
    walkStyles('src/styles');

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
    const walk = (relDir: string, extRe: RegExp) => {
      const abs = path.join(ROOT, relDir);
      if (!fs.existsSync(abs)) return;
      for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
        const rel = `${relDir}/${entry.name}`;
        if (entry.isDirectory()) walk(rel, extRe);
        else if (extRe.test(entry.name)) {
          const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
          if (legacyRe.test(src)) offenders.push(rel);
        }
      }
    };
    walk('src/styles', /\.css$/);
    walk('src/components', /\.tsx$/);

    for (const rel of offenders) {
      expect(ALLOWLIST.has(rel), `Unlisted legacy CSS class or native selector in ${rel}`).toBe(true);
    }
    for (const rel of ALLOWLIST) {
      expect(offenders.includes(rel), `Stale legacy CSS allowlist entry: ${rel}`).toBe(true);
    }
  });

  it('enforces a single Coach ? tour trigger (CoachInfoButton)', () => {
    const ALLOWED = new Set<string>([
      'src/components/common/Header.tsx',
      'src/components/coach/CoachSpotlightTour.tsx',
      'src/components/coach/coachTabs.ts',
      'src/App.tsx',
    ]);
    const offenders: string[] = [];
    const checkFile = (rel: string) => {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      if (/<CoachInfoButton\b/.test(src) && !ALLOWED.has(rel)) offenders.push(rel);
    };
    checkFile('src/App.tsx');
    const walkComponents = (relDir: string) => {
      const abs = path.join(ROOT, relDir);
      if (!fs.existsSync(abs)) return;
      for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
        const rel = `${relDir}/${entry.name}`;
        if (entry.isDirectory()) walkComponents(rel);
        else if (entry.name.endsWith('.tsx')) checkFile(rel);
      }
    };
    walkComponents('src/components');

    expect(offenders, 'Unexpected <CoachInfoButton rendering outside allowed files').toEqual([]);
  });

  it('forbids -rotate-90 disclosure chevron anti-pattern in src/components/', () => {
    const ALLOWLIST = new Set<string>();
    const offenders: string[] = [];
    const walkComponents = (relDir: string) => {
      const abs = path.join(ROOT, relDir);
      if (!fs.existsSync(abs)) return;
      for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
        const rel = `${relDir}/${entry.name}`;
        if (entry.isDirectory()) walkComponents(rel);
        else if (entry.name.endsWith('.tsx')) {
          const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
          if (/-rotate-90\b/.test(src)) offenders.push(rel);
        }
      }
    };
    walkComponents('src/components');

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
    const walkSrc = (relDir: string) => {
      const abs = path.join(ROOT, relDir);
      if (!fs.existsSync(abs)) return;
      for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
        const rel = `${relDir}/${entry.name}`;
        if (entry.isDirectory()) walkSrc(rel);
        else if (/\.tsx?$/.test(entry.name) && rel !== 'src/utils/spring.ts') {
          const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
          if (swipeRe.test(src)) offenders.push(rel);
        }
      }
    };
    walkSrc('src');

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
    const walkComponents = (relDir: string) => {
      const abs = path.join(ROOT, relDir);
      if (!fs.existsSync(abs)) return;
      for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
        const rel = `${relDir}/${entry.name}`;
        if (entry.isDirectory()) walkComponents(rel);
        else if (/\.tsx?$/.test(entry.name)) {
          const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
          if (/Intl\.DateTimeFormat/.test(src)) offenders.push(rel);
        }
      }
    };
    walkComponents('src/components');

    for (const rel of offenders) {
      expect(ALLOWLIST.has(rel), `Unlisted Intl.DateTimeFormat usage in ${rel}`).toBe(true);
    }
    for (const rel of ALLOWLIST) {
      expect(offenders.includes(rel), `Stale Intl.DateTimeFormat allowlist entry: ${rel}`).toBe(true);
    }
  });
});
