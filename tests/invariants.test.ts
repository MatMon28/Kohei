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
    for (const part of ['./styles/fonts.css', './styles/theme-tokens.css', './styles/motion.css', './styles/chrome.css', './styles/cards.css']) {
      expect(idx(part), `missing ${part} in src/index.css`).toBeGreaterThan(-1);
    }
    expect(idx('./styles/theme-tokens.css')).toBeLessThan(idx('./styles/chrome.css'));
    expect(idx('./styles/theme-tokens.css')).toBeLessThan(idx('./styles/cards.css'));
  });

  it('keeps index.html pre-paint canvas colours aligned with THEMES.classic.canvas', () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    expect(html).toContain(THEMES.classic.canvas.light);
    expect(html).toContain(THEMES.classic.canvas['lite-dark']);
    expect(html).toContain(THEMES.classic.canvas.dark);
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
});
