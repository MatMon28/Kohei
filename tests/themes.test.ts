import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyTheme, THEME_LIST, THEMES } from '../src/utils/themes';

const tokensCss = readFileSync(resolve(process.cwd(), 'src/styles/theme-tokens.css'), 'utf8');
const PALETTES = ['green', 'rose', 'sky', 'peach', 'gold', 'lavender', 'teal', 'sand'] as const;
const TONES = ['FX', 'PH', 'SR', 'VT', 'PB', 'HB', 'UB', 'BB', 'COND', 'DAILY', 'OK', 'FAIL', 'NEUTRAL'] as const;

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function relLum([r, g, b]: [number, number, number]): number {
  const f = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relLum(hexToRgb(hexA));
  const l2 = relLum(hexToRgb(hexB));
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function extractVars(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    out[m[1]] = m[2].trim();
  }
  return out;
}

describe('Theme registry and CSS tokens', () => {
  it('applies data-theme, data-mode, and theme-color meta via applyTheme()', () => {
    const meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    document.head.appendChild(meta);

    expect(THEME_LIST.some((t) => t.id === 'classic')).toBe(true);
    applyTheme('classic', 'light');
    expect(document.documentElement.dataset.theme).toBe('classic');
    expect(document.documentElement.dataset.mode).toBe('light');
    expect(meta.getAttribute('content')).toBe(THEMES.classic.canvas.light);

    applyTheme('classic', 'lite-dark');
    expect(document.documentElement.dataset.mode).toBe('lite-dark');
    expect(meta.getAttribute('content')).toBe(THEMES.classic.canvas['lite-dark']);

    applyTheme('classic', 'dark');
    expect(document.documentElement.dataset.mode).toBe('dark');
    expect(meta.getAttribute('content')).toBe(THEMES.classic.canvas.dark);
  });

  it('defines all [data-tone] rules in theme-tokens.css', () => {
    for (const tone of TONES) {
      expect(tokensCss, `missing [data-tone="${tone}"]`).toContain(`[data-tone="${tone}"]`);
    }
  });

  for (const mode of ['light', 'lite-dark', 'dark'] as const) {
    it(`defines all required tokens and WCAG AA contrast for classic ${mode}`, () => {
      const pattern = mode === 'light'
        ? /html\[data-theme="classic"\]\[data-mode="light"\]\s*\{([^}]*)\}/
        : mode === 'lite-dark'
          ? /html\[data-theme="classic"\]\[data-mode="lite-dark"\]\s*\{([^}]*)\}/
          : /html\[data-theme="classic"\]\[data-mode="dark"\]\s*\{([^}]*)\}/;
      const match = tokensCss.match(pattern);
      expect(match, `missing classic ${mode} block`).not.toBeNull();
      const vars = extractVars(match![1]);

      for (const token of ['--bg-canvas', '--bg-card', '--bg-inset', '--bg-hover', '--border-default', '--text-primary', '--text-muted', '--text-on-ink']) {
        expect(vars[token], `${mode} ${token}`).toMatch(/^#[0-9a-fA-F]{6}$/);
      }

      expect(contrastRatio(vars['--text-primary'], vars['--bg-canvas'])).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(vars['--text-primary'], vars['--bg-card'])).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(vars['--text-primary'], vars['--bg-inset'])).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(vars['--text-muted'], vars['--bg-canvas'])).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(vars['--text-muted'], vars['--bg-card'])).toBeGreaterThanOrEqual(4.5);

      for (const pal of PALETTES) {
        for (const suffix of ['bg', 'border', 'ink', 'soft', 'accent']) {
          expect(vars[`--pal-${pal}-${suffix}`], `${mode} --pal-${pal}-${suffix}`).toMatch(/^#[0-9a-fA-F]{6}$/);
        }
        expect(contrastRatio(vars[`--pal-${pal}-ink`], vars[`--pal-${pal}-bg`]), `${mode} ${pal} ink/bg`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(vars[`--pal-${pal}-ink`], vars[`--pal-${pal}-soft`]), `${mode} ${pal} ink/soft`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
});
