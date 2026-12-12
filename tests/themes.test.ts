import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { emptyState, normalizeSettings } from '../src/context/appStorage';
import { readBootCache, writeBootCache } from '../src/storage/bootCache';
import {
  applyTheme, canvasFor, getBestContrastText, getContrastRatio, getMonoVariables, MONO_HUES, normalizeMonoHue, normalizeTheme, resolveMode, THEME_IDS, THEME_LIST, THEMES,
} from '../src/utils/themes';

// jsdom replaces URL, so paths are resolved from the project root (where `vitest run` is started).
const read = (file: string) => readFileSync(resolve(process.cwd(), file), 'utf8');
const styles = (file: string) => read(`src/styles/${file}`);
const MODES = ['light', 'lite-dark', 'dark'] as const;
const PALETTES = ['green', 'rose', 'sky', 'peach', 'gold', 'lavender', 'teal', 'sand', 'coral', 'indigo', 'lime', 'magenta'] as const;
const TONES = ['FX', 'PH', 'SR', 'VT', 'PB', 'HB', 'UB', 'SB', 'BB', 'MT', 'COND', 'DAILY', 'CORAL', 'INDIGO', 'LIME', 'MAGENTA', 'OK', 'FAIL', 'NEUTRAL'] as const;
const STYLE_FILES: Record<string, string> = {
  angular: 'theme-angular.css', aurora: 'theme-aurora.css', pop: 'theme-pop.css', playful: 'theme-playful.css',
  minimal: 'theme-minimal-mono.css', mono: 'theme-minimal-mono.css', glass: 'theme-glass.css', material: 'theme-material.css',
};
const TRANSLUCENT = ['aurora', 'glass'];

type Rgba = [number, number, number, number];
function parseColour(value: string): Rgba {
  const v = value.trim();
  const hex = v.match(/^#([0-9a-f]{6})$/i);
  if (hex) { const n = parseInt(hex[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1]; }
  const rgb = v.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)$/i);
  if (rgb) return [+rgb[1], +rgb[2], +rgb[3], rgb[4] === undefined ? 1 : +rgb[4]];
  throw new Error(`Unsupported colour: ${value}`);
}
/** Flattens a (possibly translucent) colour over an opaque `#rrggbb` backdrop. */
function flatten(value: string, over: string): string {
  const [r, g, b, a] = parseColour(value);
  const [or, og, ob] = parseColour(over);
  const to = (x: number) => Math.round(x).toString(16).padStart(2, '0');
  return `#${to(r * a + or * (1 - a))}${to(g * a + og * (1 - a))}${to(b * a + ob * (1 - a))}`;
}
function extractVars(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}
function modeBlock(css: string, style: string, mode: string): Record<string, string> {
  const re = style === 'classic' && mode === 'light'
    ? /html\[data-theme="classic"\],\s*html\[data-theme="classic"\]\[data-mode="light"\]\s*\{([^}]*)\}/
    : new RegExp(`^html\\[data-theme="${style}"\\]\\[data-mode="${mode}"\\]\\s*\\{([^}]*)\\}`, 'm');
  const match = css.match(re);
  expect(match, `${style} ${mode} block`).not.toBeNull();
  return extractVars(match![1]);
}

describe('Theme registry', () => {
  it('registers the nine styles and normalises unknown ids to classic', () => {
    expect(THEME_IDS).toEqual(['classic', 'angular', 'aurora', 'pop', 'playful', 'minimal', 'mono', 'glass', 'material']);
    expect(THEME_LIST).toHaveLength(9);
    expect(THEMES.glass.name.it).toBe('Glass');
    expect(normalizeTheme('glass')).toBe('glass');
    expect(normalizeTheme('nonsense')).toBe('classic');
    expect(normalizeMonoHue('#ABCDEF')).toBe('#abcdef');
    expect(normalizeMonoHue('red')).toBe('#64748b');
  });

  it('applies data-theme, data-mode and the theme-color meta for every style and mode', () => {
    const meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    document.head.appendChild(meta);
    for (const id of THEME_IDS) {
      for (const mode of MODES) {
        applyTheme(id, mode);
        expect(document.documentElement.dataset.theme).toBe(id);
        expect(document.documentElement.dataset.mode).toBe(mode);
        expect(meta.getAttribute('content')).toBe(THEMES[id].canvas[mode]);
      }
    }
  });

  it('writes Mono tokens inline for the chosen hue and removes them when another style is applied', () => {
    applyTheme('mono', 'dark', '#2563eb');
    const root = document.documentElement;
    expect(root.style.getPropertyValue('--bg-canvas')).toBe(getMonoVariables('#2563eb', 'dark')['--bg-canvas']);
    expect(root.style.getPropertyValue('--pal-green-bg')).not.toBe('');
    applyTheme('classic', 'dark');
    expect(root.style.getPropertyValue('--bg-canvas')).toBe('');
    expect(root.style.getPropertyValue('--pal-green-bg')).toBe('');
  });

  it('clears a stale inline --bg-canvas set before mount when applying a non-mono theme', () => {
    const root = document.documentElement;
    root.style.setProperty('--bg-canvas', '#EFE9DD');
    applyTheme('classic', 'dark');
    expect(root.dataset.theme).toBe('classic');
    expect(root.dataset.mode).toBe('dark');
    expect(root.style.getPropertyValue('--bg-canvas')).toBe('');
    expect(root.style.backgroundColor).not.toBe('');
  });

  it('switches #kh-favicon between light and dark/lite-dark SVG icons', () => {
    const link = document.createElement('link');
    link.id = 'kh-favicon';
    link.rel = 'icon';
    document.head.appendChild(link);

    applyTheme('classic', 'light');
    expect(link.getAttribute('href')).toBe('./kohei-icon-light.svg');

    applyTheme('classic', 'lite-dark');
    expect(link.getAttribute('href')).toBe('./kohei-icon-dark.svg');

    applyTheme('classic', 'dark');
    expect(link.getAttribute('href')).toBe('./kohei-icon-dark.svg');
    link.remove();
  });

  it('persists exact canvas colour in BootCache (including custom Mono hues)', () => {
    const state = emptyState();
    state.settings.theme = 'mono';
    state.settings.colorMode = 'dark';
    state.settings.monoHue = '#2563eb';
    writeBootCache(state);
    const boot = readBootCache();
    expect(boot.canvas).toBe(canvasFor('mono', 'dark', '#2563eb'));
  });

  it('preserves "system" colorMode and resolves it from prefers-color-scheme', () => {
    const normalized = normalizeSettings({ colorMode: 'system' }, 'MAG');
    expect(normalized.colorMode).toBe('system');
    expect(emptyState({ colorMode: 'system' }).settings.colorMode).toBe('system');

    const origMatchMedia = window.matchMedia;
    try {
      window.matchMedia = ((query: string) => ({
        matches: query.includes('dark') && false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      })) as typeof window.matchMedia;
      expect(resolveMode('system')).toBe('light');

      window.matchMedia = ((query: string) => ({
        matches: query.includes('dark'),
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      })) as typeof window.matchMedia;
      expect(resolveMode('system')).toBe('dark');
    } finally {
      window.matchMedia = origMatchMedia;
    }
  });
});

describe('Classic tokens', () => {
  const tokensCss = styles('theme-tokens.css');
  it('defines all [data-tone] rules', () => {
    for (const tone of TONES) expect(tokensCss, `missing [data-tone="${tone}"]`).toContain(`[data-tone="${tone}"]`);
  });

  for (const mode of MODES) {
    it(`defines all required tokens with WCAG AA contrast for classic ${mode}`, () => {
      const vars = modeBlock(tokensCss, 'classic', mode);
      for (const token of ['--bg-canvas', '--bg-card', '--bg-inset', '--bg-hover', '--border-default', '--text-primary', '--text-muted', '--text-on-ink']) {
        expect(vars[token], `${mode} ${token}`).toMatch(/^#[0-9a-fA-F]{6}$/);
      }
      expect(vars['--bg-canvas']).toBe(THEMES.classic.canvas[mode]);
      for (const bg of ['--bg-canvas', '--bg-card', '--bg-inset']) expect(getContrastRatio(vars['--text-primary'], vars[bg])).toBeGreaterThanOrEqual(4.5);
      for (const bg of ['--bg-canvas', '--bg-card']) expect(getContrastRatio(vars['--text-muted'], vars[bg])).toBeGreaterThanOrEqual(4.5);
      for (const pal of PALETTES) {
        for (const suffix of ['bg', 'border', 'ink', 'soft', 'accent']) expect(vars[`--pal-${pal}-${suffix}`], `${mode} --pal-${pal}-${suffix}`).toMatch(/^#[0-9a-fA-F]{6}$/);
        expect(getContrastRatio(vars[`--pal-${pal}-ink`], vars[`--pal-${pal}-bg`]), `${mode} ${pal} ink/bg`).toBeGreaterThanOrEqual(4.5);
        expect(getContrastRatio(vars[`--pal-${pal}-ink`], vars[`--pal-${pal}-soft`]), `${mode} ${pal} ink/soft`).toBeGreaterThanOrEqual(4.5);
        // accents are used as text on cards, so they must read on the dark and light surfaces alike
        expect(getContrastRatio(vars[`--pal-${pal}-accent`], vars['--bg-card']), `${mode} ${pal} accent/card`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }

  it('keeps tiles pastel with dark ink in Lite Dark and Dark (same fills as Light)', () => {
    const light = modeBlock(tokensCss, 'classic', 'light');
    for (const mode of ['lite-dark', 'dark'] as const) {
      const vars = modeBlock(tokensCss, 'classic', mode);
      for (const pal of PALETTES) {
        expect(vars[`--pal-${pal}-bg`]).toBe(light[`--pal-${pal}-bg`]);
        expect(vars[`--pal-${pal}-ink`]).toBe(light[`--pal-${pal}-ink`]);
      }
    }
  });
});

describe('Style token blocks', () => {
  for (const [style, file] of Object.entries(STYLE_FILES)) {
    for (const mode of MODES) {
      it(`${style} defines ${mode} with an opaque --bg-canvas, surfaces, inks and every palette family`, () => {
        const vars = modeBlock(styles(file), style, mode);
        expect(vars['--bg-canvas']).toMatch(/^#[0-9a-fA-F]{6}$/);
        expect(vars['--bg-canvas']).toBe(THEMES[style as keyof typeof THEMES].canvas[mode]);
        for (const token of ['--bg-card', '--bg-card-solid', '--bg-inset', '--bg-hover', '--border-default', '--text-primary', '--text-muted', '--text-on-ink', '--shadow-float', '--scrim']) {
          expect(vars[token], `${style} ${mode} ${token}`).toBeDefined();
        }
        const canvas = vars['--bg-canvas'];
        const card = flatten(vars['--bg-card'], canvas);
        const inset = flatten(vars['--bg-inset'], canvas);
        expect(getContrastRatio(flatten(vars['--text-primary'], canvas), card)).toBeGreaterThanOrEqual(4.5);
        expect(getContrastRatio(flatten(vars['--text-muted'], canvas), card)).toBeGreaterThanOrEqual(4.5);
        for (const pal of PALETTES) {
          for (const suffix of ['bg', 'border', 'ink', 'soft', 'accent']) expect(vars[`--pal-${pal}-${suffix}`], `${style} ${mode} --pal-${pal}-${suffix}`).toBeDefined();
          const bg = flatten(vars[`--pal-${pal}-bg`], canvas);
          expect(getContrastRatio(flatten(vars[`--pal-${pal}-ink`], canvas), bg), `${style} ${mode} ${pal} ink/bg`).toBeGreaterThanOrEqual(4.5);
          expect(getContrastRatio(flatten(vars[`--pal-${pal}-ink`], canvas), flatten(vars[`--pal-${pal}-soft`], canvas)), `${style} ${mode} ${pal} ink/soft`).toBeGreaterThanOrEqual(4.5);
          expect(getContrastRatio(flatten(vars[`--pal-${pal}-accent`], canvas), card), `${style} ${mode} ${pal} accent/card`).toBeGreaterThanOrEqual(4.5);
          expect(getContrastRatio(flatten(vars[`--pal-${pal}-accent`], canvas), inset), `${style} ${mode} ${pal} accent/inset`).toBeGreaterThanOrEqual(4.5);
        }
      });
    }

    it(`${style} sets the shape tokens (font, radii) and never a 999px tile radius`, () => {
      const match = styles(file).match(new RegExp(`^html\\[data-theme="${style}"\\]\\s*\\{([^}]*)\\}`, 'm'));
      expect(match, `${style} shape block`).not.toBeNull();
      const vars = extractVars(match![1]);
      for (const token of ['--font-ui', '--card-radius', '--inner-radius', '--pill-radius', '--tile-border-width']) expect(vars[token], token).toBeDefined();
      expect(parseFloat(vars['--card-radius'])).toBeLessThanOrEqual(26);
    });
  }

  for (const style of TRANSLUCENT) {
    it(`${style} provides opaque prefers-reduced-transparency fallbacks for every translucent token`, () => {
      const css = styles(STYLE_FILES[style]);
      expect(css).toContain('@media (prefers-reduced-transparency: reduce)');
      const fallback = css.slice(css.indexOf('@media (prefers-reduced-transparency: reduce)'));
      for (const mode of MODES) {
        const block = fallback.match(new RegExp(`html\\[data-theme="${style}"\\]\\[data-mode="${mode}"\\]\\s*\\{([^}]*)\\}`));
        expect(block, `${style} ${mode} fallback`).not.toBeNull();
        const vars = extractVars(block![1]);
        for (const token of ['--bg-card', '--bg-inset', '--bg-hover', '--border-default']) expect(vars[token], `${style} ${mode} ${token}`).toMatch(/^#[0-9a-fA-F]{6}$/);
      }
    });
  }

  it('Minimal keeps fields neutral and defines AA --pal-*-accent glyph inks on both --bg-card and --bg-inset', () => {
    const css = styles('theme-minimal-mono.css');
    for (const mode of MODES) {
      const vars = modeBlock(css, 'minimal', mode);
      for (const pal of PALETTES) {
        expect(vars[`--pal-${pal}-bg`], `minimal ${mode} ${pal} field`).toBe(vars['--bg-card']);
        expect(getContrastRatio(vars[`--pal-${pal}-accent`], vars['--bg-card'])).toBeGreaterThanOrEqual(4.5);
        expect(getContrastRatio(vars[`--pal-${pal}-accent`], vars['--bg-inset'])).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('Mono keeps >= 4.5:1 ink/field and accent/surface contrast across all 10 hues and 3 modes', () => {
    expect(MONO_HUES).toHaveLength(10);
    for (const hue of MONO_HUES) {
      for (const mode of MODES) {
        const vars = getMonoVariables(hue.hex, mode);
        for (const pal of PALETTES) {
          const label = `${hue.id} ${mode} ${pal}`;
          expect(getContrastRatio(vars[`--pal-${pal}-ink`], vars[`--pal-${pal}-bg`]), `${label} ink/bg`).toBeGreaterThanOrEqual(4.5);
          expect(getContrastRatio(vars[`--pal-${pal}-ink`], vars[`--pal-${pal}-soft`]), `${label} ink/soft`).toBeGreaterThanOrEqual(4.5);
          expect(getContrastRatio(vars[`--pal-${pal}-accent`], vars['--bg-card']), `${label} accent/card`).toBeGreaterThanOrEqual(4.5);
          expect(getContrastRatio(vars[`--pal-${pal}-accent`], vars['--bg-inset']), `${label} accent/inset`).toBeGreaterThanOrEqual(4.5);
        }
        expect(getContrastRatio(vars['--text-primary'], vars['--bg-card'])).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('picks the best exact-contrast ink around L = 0.179 (never a 0.42 guess)', () => {
    expect(getBestContrastText('#ffffff')).toBe('#090e17');
    expect(getBestContrastText('#000000')).toBe('#ffffff');
    expect(getBestContrastText('#767676')).toBe('#ffffff');
    expect(getBestContrastText('#808080')).toBe('#090e17');
  });
});

describe('Component CSS parts', () => {
  it('imports the style parts in cascade order (tokens -> chrome/cards -> themed rules -> glass -> material)', () => {
    const index = read('src/index.css');
    const pos = (name: string) => index.indexOf(`./styles/${name}.css`);
    for (const name of ['theme-angular', 'theme-aurora', 'theme-pop', 'theme-playful', 'theme-minimal-mono', 'theme-glass', 'theme-material', 'themed-cards', 'themed-overrides', 'themed-tones', 'themed-glass', 'themed-material']) {
      expect(pos(name), name).toBeGreaterThan(-1);
    }
    expect(pos('theme-tokens')).toBeLessThan(pos('theme-angular'));
    expect(pos('theme-material')).toBeLessThan(pos('motion'));
    expect(pos('cards')).toBeLessThan(pos('themed-cards'));
    expect(pos('themed-tones')).toBeGreaterThan(pos('themed-overrides'));
    expect(pos('themed-glass')).toBeGreaterThan(pos('themed-tones'));
    expect(pos('themed-material')).toBeGreaterThan(pos('themed-glass'));
  });

  it('keeps themed rules in the components layer and free of raw hex colours', () => {
    for (const file of ['themed-cards.css', 'themed-overrides.css', 'themed-tones.css', 'themed-glass.css', 'themed-material.css']) {
      const css = styles(file);
      expect(css, file).toContain('@layer components');
      expect(css.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [], `${file} raw hex`).toEqual([]);
    }
  });

  it('wires the tab indicator, dock and tiles to the style tokens', () => {
    const chrome = styles('chrome.css');
    for (const token of ['--nav-radius', '--nav-pill-radius', '--dock-radius', '--dock-btn-radius', '--icon-btn-radius', '--dock-shadow', '--tile-border-width']) expect(chrome).toContain(`var(${token})`);
    const cards = styles('cards.css');
    for (const token of ['--pill-radius', '--card-border', '--bar-radius', '--tile-border-width']) expect(cards).toContain(`var(${token})`);
  });

  it('gives every style a rule family: Angular chamfers, Pop elevation, Minimal ink, Glass blur, Material squircles', () => {
    expect(styles('themed-overrides.css')).toContain('var(--clip-lg)');
    expect(styles('themed-overrides.css')).toContain('html[data-theme="pop"]');
    expect(styles('themed-tones.css')).toContain('html[data-theme="minimal"] [data-tone-ink]');
    expect(styles('themed-glass.css')).toContain('backdrop-filter');
    expect(styles('themed-glass.css')).toContain('prefers-reduced-transparency');
    expect(styles('themed-material.css')).toContain('corner-shape: squircle');
  });

  it('keeps .kh-tile-icon and .kh-tile-btn transparent across cards.css and all themed-*.css parts', () => {
    expect(styles('cards.css')).toMatch(/\.kh-tile-icon\s*\{[^}]*background:\s*transparent;/);
    expect(styles('cards.css')).toMatch(/\.kh-tile-btn\s*\{[^}]*background:\s*transparent;/);
    for (const file of ['themed-cards.css', 'themed-overrides.css', 'themed-tones.css', 'themed-glass.css', 'themed-material.css']) {
      expect(styles(file), file).not.toMatch(/\.kh-tile-(?:icon|btn)\b[^}]*background(?:-color)?\s*:/);
    }
  });

  it('keeps the pre-paint BG_MAP in index.html aligned with THEMES canvas colours', () => {
    const html = read('index.html');
    for (const id of THEME_IDS) for (const mode of MODES) expect(html, `${id} ${mode}`).toContain(THEMES[id].canvas[mode]);
  });

  it('consolidates reduced-motion transition overrides in motion.css', () => {
    const motion = styles('motion.css');
    const reducedBlock = motion.slice(motion.indexOf('@media (prefers-reduced-motion: reduce)'));
    for (const sel of ['.kh-switch', '.kh-bar-fill', '.kh-swipe-tabs-rail', '.kh-schedule-tile-shift']) {
      expect(reducedBlock, sel).toContain(sel);
    }
    expect(reducedBlock).toContain('transition: none !important;');
  });
});
