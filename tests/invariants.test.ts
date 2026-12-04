import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { emptyState } from '../src/context/appStorage';
import { translations } from '../src/i18n/translations';
import { ENTITY_STORES } from '../src/storage/idb';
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

  it('keeps raw palette colours and hardcoded fonts out of components', () => {
    const files: string[] = [];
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

    const exportManifest = fs.readFileSync(path.join(ROOT, 'scripts/export-agent-context.mjs'), 'utf8');
    const registered = new Set([...exportManifest.matchAll(/'([a-zA-Z0-9_.-]+(?:\/[a-zA-Z0-9_.-]+)+)'/g)].map((m) => m[1]));
    const uncategorized = srcFiles.filter((rel) => {
      if (/\.(png|jpg|jpeg|webp|svg|ico|bin|woff2?|ttf|jar|apk|aab|patch)$/i.test(rel)) return false;
      return !registered.has(rel);
    });
    expect(uncategorized, `File(s) missing from scripts/export-agent-context.mjs`).toEqual([]);

    const readme = fs.readFileSync(path.join(ROOT, 'docs/README.md'), 'utf8');
    const docsNotIndexed = fs
      .readdirSync(path.join(ROOT, 'docs'))
      .filter((f) => f.endsWith('.md') && f !== 'README.md' && f !== 'changes-patch.md')
      .filter((f) => !readme.includes(f));
    expect(docsNotIndexed, `Doc file(s) missing from docs/README.md`).toEqual([]);
  });
});
