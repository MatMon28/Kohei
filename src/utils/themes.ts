import type { ColorMode, Language, ResolvedMode, ThemeId } from '../types';

/**
 * Central theme registry. Nine styles x three modes (docs/styles-guide.md).
 * A style is a `html[data-theme="<id>"]` token block in src/styles/theme-*.css; components never change.
 * `canvas` mirrors `--bg-canvas` per mode and is mirrored again by the pre-paint script in index.html,
 * the PWA `theme-color` meta tag and (for Android) `res/values-night/colors.xml`.
 */
export interface ThemeDefinition {
  id: ThemeId;
  /** English name (kept for tests and logs). */
  label: string;
  name: Record<Language, string>;
  tag: Record<Language, string>;
  /** Three preview colours for the Settings picker: canvas, first accent, second accent. */
  swatches: [string, string, string];
  /** `--bg-canvas` per resolved mode (opaque `#rrggbb`, required by the pre-paint / splash colour mirrors). */
  canvas: Record<ResolvedMode, string>;
}

export interface MonoHueOption {
  id: string;
  hex: string;
  label: Record<Language, string>;
}

export const THEMES: Record<ThemeId, ThemeDefinition> = {
  classic: {
    id: 'classic', label: 'Classic', name: { en: 'Classic', it: 'Classic' },
    tag: { en: 'Warm oat · Soft pastels', it: 'Avena calda · Pastelli' },
    swatches: ['#EFE9DD', '#C9EFD3', '#F6D0D0'],
    canvas: { light: '#EFE9DD', 'lite-dark': '#272A33', dark: '#13151A' },
  },
  angular: {
    id: 'angular', label: 'Angular', name: { en: 'Angular', it: 'Angular' },
    tag: { en: 'Chamfered · Tactical', it: 'Smussato · Tattico' },
    swatches: ['#0b1019', '#ff551a', '#7dd3fc'],
    canvas: { light: '#cfd8e3', 'lite-dark': '#202836', dark: '#0b1019' },
  },
  aurora: {
    id: 'aurora', label: 'Aurora', name: { en: 'Aurora', it: 'Aurora' },
    tag: { en: 'Glass · Mint & Coral', it: 'Vetro · Menta e Corallo' },
    swatches: ['#16112b', '#34d399', '#fb7185'],
    canvas: { light: '#ede9fe', 'lite-dark': '#292744', dark: '#131024' },
  },
  pop: {
    id: 'pop', label: 'Pop', name: { en: 'Pop', it: 'Pop' },
    tag: { en: 'Neo-Brutalist · Bold', it: 'Neo-Brutalista · Deciso' },
    swatches: ['#fae043', '#7ef29d', '#ff7a7a'],
    canvas: { light: '#fae043', 'lite-dark': '#201d2b', dark: '#120f18' },
  },
  playful: {
    id: 'playful', label: 'Playful', name: { en: 'Playful', it: 'Playful' },
    tag: { en: 'Bubbly · Soft Pastel', it: 'Morbido · Pastello' },
    swatches: ['#312e81', '#34d399', '#fb7185'],
    canvas: { light: '#ebe0fa', 'lite-dark': '#252154', dark: '#1e1b4b' },
  },
  minimal: {
    id: 'minimal', label: 'Minimal', name: { en: 'Minimal', it: 'Minimal' },
    tag: { en: 'Hairline · Crisp Slate', it: 'Essenziale · Ardesia' },
    swatches: ['#060911', '#3b82f6', '#e2e8f0'],
    canvas: { light: '#eef2f6', 'lite-dark': '#182232', dark: '#060911' },
  },
  mono: {
    id: 'mono', label: 'Mono', name: { en: 'Mono', it: 'Mono' },
    tag: { en: 'Single-Hue Tonal', it: 'Monocromatico Tonale' },
    swatches: ['#1e293b', '#64748b', '#cbd5e1'],
    // Default (slate) hue; the live canvas follows the chosen hue via getMonoVariables().
    canvas: { light: '#e3e7ec', 'lite-dark': '#2a3241', dark: '#181d29' },
  },
  glass: {
    id: 'glass', label: 'Glass', name: { en: 'Glass', it: 'Glass' },
    tag: { en: 'Frosted · Pearl White Blur', it: 'Smerigliato · Bianco Perla' },
    swatches: ['#eef2fa', '#8fdcc2', '#f4a6bd'],
    canvas: { light: '#eef2fa', 'lite-dark': '#2a2652', dark: '#14102b' },
  },
  material: {
    id: 'material', label: 'Material', name: { en: 'Material', it: 'Material' },
    tag: { en: 'Tonal · Material You', it: 'Tonale · Material You' },
    swatches: ['#fff7ff', '#cde8d2', '#f0d4d6'],
    canvas: { light: '#fff7ff', 'lite-dark': '#2b2930', dark: '#141218' },
  },
};

export const THEME_LIST: ThemeDefinition[] = Object.values(THEMES);
export const THEME_IDS: ThemeId[] = THEME_LIST.map((theme) => theme.id);

export const MONO_HUES: MonoHueOption[] = [
  { id: 'slate', hex: '#64748b', label: { en: 'Slate', it: 'Ardesia' } },
  { id: 'emerald', hex: '#059669', label: { en: 'Emerald', it: 'Smeraldo' } },
  { id: 'cobalt', hex: '#2563eb', label: { en: 'Cobalt', it: 'Cobalto' } },
  { id: 'crimson', hex: '#dc2626', label: { en: 'Crimson', it: 'Cremisi' } },
  { id: 'amber', hex: '#d97706', label: { en: 'Amber', it: 'Ambra' } },
  { id: 'violet', hex: '#7c3aed', label: { en: 'Violet', it: 'Viola' } },
  { id: 'teal', hex: '#0d9488', label: { en: 'Teal', it: 'Ottanio' } },
  { id: 'rose', hex: '#e11d48', label: { en: 'Rose', it: 'Rosa' } },
  { id: 'indigo', hex: '#4f46e5', label: { en: 'Indigo', it: 'Indaco' } },
  { id: 'olive', hex: '#65a30d', label: { en: 'Olive', it: 'Oliva' } },
];

export const DEFAULT_MONO_HUE = '#64748b';

export function normalizeTheme(value: unknown): ThemeId {
  return typeof value === 'string' && (THEME_IDS as string[]).includes(value) ? (value as ThemeId) : 'classic';
}

export function normalizeMonoHue(value: unknown): string {
  if (typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim())) return value.trim().toLowerCase();
  return DEFAULT_MONO_HUE;
}

/* ---- Colour maths (Mono is computed at runtime; the tests reuse these for the WCAG checks) ---- */

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [parseInt(clean.slice(0, 2), 16), parseInt(clean.slice(2, 4), 16), parseInt(clean.slice(4, 6), 16)];
}

function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

/** Linear mix of two `#rrggbb` colours; `weight` is the share of `hex2`. */
function mixHex(hex1: string, hex2: string, weight: number): string {
  const [r1, g1, b1] = hexToRgb(hex1);
  const [r2, g2, b2] = hexToRgb(hex2);
  return rgbToHex(r1 * (1 - weight) + r2 * weight, g1 * (1 - weight) + g2 * weight, b1 * (1 - weight) + b2 * weight);
}

function getRelativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Exact WCAG contrast ratio of two `#rrggbb` colours. */
export function getContrastRatio(hexA: string, hexB: string): number {
  const a = getRelativeLuminance(hexA);
  const b = getRelativeLuminance(hexB);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const INK_DARK = '#090e17';
const INK_LIGHT = '#ffffff';

/** Whichever of near-black / white has the higher exact contrast on `bgHex` (never a `0.42` luminance guess). */
export function getBestContrastText(bgHex: string): string {
  return getContrastRatio(INK_DARK, bgHex) >= getContrastRatio(INK_LIGHT, bgHex) ? INK_DARK : INK_LIGHT;
}

/** Moves `fg` towards black (or white when `towardLight`) until it reaches `min` contrast on every background. */
function ensureContrast(fg: string, backgrounds: string[], min: number, towardLight: boolean): string {
  let out = fg;
  for (let step = 0; step <= 20; step += 1) {
    if (backgrounds.every((bg) => getContrastRatio(out, bg) >= min)) return out;
    out = mixHex(fg, towardLight ? '#ffffff' : INK_DARK, (step + 1) * 0.05);
  }
  return out;
}

/** Palette order and Mono wash strength (share of the hue in the tile background). */
const MONO_WASH: Record<string, number> = { green: 0.3, rose: 0.22, sky: 0.38, peach: 0.16, gold: 0.26, lavender: 0.34, teal: 0.2, sand: 0.25, coral: 0.24, indigo: 0.36, lime: 0.28, magenta: 0.32 };
const PALETTE_IDS = ['green', 'rose', 'sky', 'peach', 'gold', 'lavender', 'teal', 'sand', 'coral', 'indigo', 'lime', 'magenta'] as const;

/**
 * Mono style: one hue, stepped tonal washes. Returns every Kohei token the active mode needs
 * (surfaces, inks, border and the twelve `--pal-*` families), all `#rrggbb` literals except the shadow / scrim.
 */
export function getMonoVariables(baseHex: string, mode: ResolvedMode): Record<string, string> {
  const hue = normalizeMonoHue(baseHex);
  const light = mode === 'light';
  const canvas = light ? mixHex('#f8fafc', hue, 0.14) : mode === 'lite-dark' ? mixHex('#181d29', hue, 0.24) : mixHex('#090d16', hue, 0.16);
  const card = light ? '#ffffff' : mode === 'lite-dark' ? mixHex('#242b3b', hue, 0.28) : mixHex('#131926', hue, 0.2);
  const inset = light ? mixHex('#f1f5f9', hue, 0.18) : mode === 'lite-dark' ? mixHex('#1c2230', hue, 0.26) : mixHex('#0e131f', hue, 0.18);
  const hover = light ? mixHex('#e2e8f0', hue, 0.24) : mode === 'lite-dark' ? mixHex('#2f384d', hue, 0.32) : mixHex('#1e2638', hue, 0.24);
  const border = light ? mixHex('#cbd5e1', hue, 0.35) : mode === 'lite-dark' ? mixHex('#64748b', hue, 0.45) : mixHex('#334155', hue, 0.35);
  const text = light ? '#090e17' : mode === 'lite-dark' ? '#ffffff' : '#f8fafc';
  const muted = light ? '#1e293b' : mode === 'lite-dark' ? '#e2e8f0' : '#cbd5e1';
  const onInk = light ? canvas : mode === 'lite-dark' ? '#181d29' : '#090d16';

  const vars: Record<string, string> = {
    '--bg-canvas': canvas,
    '--bg-card': card,
    '--bg-card-solid': card,
    '--bg-inset': inset,
    '--bg-hover': hover,
    '--border-default': border,
    '--text-primary': text,
    '--text-muted': muted,
    '--text-on-ink': onInk,
    '--shadow-float': light ? '0 10px 28px -12px rgb(9 14 23 / 0.28)' : '0 12px 32px -12px rgb(0 0 0 / 0.6)',
    '--scrim': light ? 'rgb(9 14 23 / 0.46)' : 'rgb(3 5 10 / 0.64)',
    '--card-border': `1.5px solid ${border}`,
    '--mono-accent': mixHex(hue, light ? INK_DARK : INK_LIGHT, light ? 0.22 : 0.34),
  };

  for (const name of PALETTE_IDS) {
    const wash = MONO_WASH[name];
    const base = light ? mixHex('#ffffff', hue, wash) : mode === 'lite-dark' ? mixHex('#262e40', hue, wash + 0.14) : mixHex('#151c2b', hue, wash + 0.1);
    const innerRaw = light ? mixHex('#ffffff', hue, Math.max(0.06, wash - 0.08)) : mode === 'lite-dark' ? mixHex('#313b52', hue, wash + 0.18) : mixHex('#1e273b', hue, wash + 0.14);
    const ink = getBestContrastText(base);
    // If the soft inner tone is too close to the ink, it moves away from it until the pair reaches AA.
    let soft = innerRaw;
    for (let step = 1; step <= 20 && getContrastRatio(ink, soft) < 4.5; step += 1) {
      soft = mixHex(innerRaw, ink === INK_LIGHT ? INK_DARK : INK_LIGHT, step * 0.05);
    }
    const accent = ensureContrast(
      mixHex(hue, light ? INK_DARK : INK_LIGHT, light ? 0.3 + wash * 0.2 : 0.5 + wash * 0.2),
      [card, inset],
      4.5,
      !light,
    );
    vars[`--pal-${name}-bg`] = base;
    vars[`--pal-${name}-border`] = mixHex(base, ink, 0.4);
    vars[`--pal-${name}-ink`] = ink;
    vars[`--pal-${name}-soft`] = soft;
    vars[`--pal-${name}-accent`] = accent;
  }
  return vars;
}

export function resolveMode(mode: ColorMode | string | undefined): ResolvedMode {
  if (mode === 'lite-dark' || mode === 'dark') return mode;
  if (mode === 'system') {
    return typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }
  return 'light';
}

/** Subscribes to OS `prefers-color-scheme` changes when `colorMode === 'system'`. */
export function subscribeSystemColorMode(onChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
  const mql = window.matchMedia('(prefers-color-scheme: dark)');
  if (typeof mql.addEventListener === 'function') {
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }
  mql.addListener(onChange);
  return () => mql.removeListener(onChange);
}

/** Inline custom properties written by the Mono style; removed again when another style is applied. */
let inlineVarNames: string[] = [];

/** Canvas colour that is live for the given style / mode / Mono hue. */
export function canvasFor(theme: ThemeId, mode: ResolvedMode, monoHue: string = DEFAULT_MONO_HUE): string {
  if (theme === 'mono') return getMonoVariables(monoHue, mode)['--bg-canvas'];
  return (THEMES[theme] ?? THEMES.classic).canvas[mode];
}

/** Writes `data-theme` / `data-mode` on <html> (plus Mono's computed tokens) and keeps the browser chrome colour in step. */
export function applyTheme(theme: ThemeId, mode: ColorMode, monoHue: string = DEFAULT_MONO_HUE): void {
  const resolved = resolveMode(mode);
  const definition = THEMES[theme] ?? THEMES.classic;
  const root = document.documentElement;
  root.style.removeProperty('--bg-canvas');
  for (const name of inlineVarNames) root.style.removeProperty(name);
  inlineVarNames = [];
  root.dataset.theme = definition.id;
  root.dataset.mode = resolved;
  if (definition.id === 'mono') {
    for (const [name, value] of Object.entries(getMonoVariables(monoHue, resolved))) {
      root.style.setProperty(name, value);
      inlineVarNames.push(name);
    }
  }
  const canvas = canvasFor(definition.id, resolved, monoHue);
  root.style.backgroundColor = canvas;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', canvas);
  const favicon = document.getElementById('kh-favicon');
  if (favicon) favicon.setAttribute('href', resolved === 'light' ? './kohei-icon-light.svg' : './kohei-icon-dark.svg');
}
