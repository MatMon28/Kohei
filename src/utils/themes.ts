import type { ColorMode, ResolvedMode, ThemeId } from '../types';

/**
 * Central theme registry. v1 ships only `classic`; a new theme adds an entry here and a
 * `html[data-theme="<id>"]` token block in src/styles/theme-tokens.css. Components never change.
 */
export interface ThemeDefinition {
  id: ThemeId;
  label: string;
  /** `--bg-canvas` per resolved mode, mirrored by the pre-paint script in index.html and the PWA theme colour. */
  canvas: Record<ResolvedMode, string>;
}

export const THEMES: Record<ThemeId, ThemeDefinition> = {
  classic: { id: 'classic', label: 'Classic', canvas: { light: '#EFE9DD', 'lite-dark': '#272A33', dark: '#13151A' } },
};

export const THEME_LIST: ThemeDefinition[] = Object.values(THEMES);

export function resolveMode(mode: ColorMode): ResolvedMode {
  if (mode !== 'system') return mode;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Writes `data-theme` / `data-mode` on <html> and keeps the browser chrome colour in step. */
export function applyTheme(theme: ThemeId, mode: ColorMode): void {
  const resolved = resolveMode(mode);
  const definition = THEMES[theme] ?? THEMES.classic;
  const root = document.documentElement;
  root.dataset.theme = definition.id;
  root.dataset.mode = resolved;
  root.style.backgroundColor = definition.canvas[resolved];
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', definition.canvas[resolved]);
}
