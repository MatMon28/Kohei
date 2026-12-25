import type { AnimationStyle, AppState, ColorMode, Discipline, DockButton, Language, ProfileRole, ThemeId } from '../types';
import { isPreviewMode } from '../utils/previewMode';
import { canvasFor, resolveMode } from '../utils/themes';

/**
 * Lightweight localStorage bootstrap cache. IndexedDB is the source of truth; this copy only exists so the very
 * first paint already has the right colour mode, language and dock (read by the inline script in index.html
 * and by the provider before IndexedDB answers). It never holds training data.
 */
export const BOOT_KEY = 'kohei_boot';
/** Whole-state fallback, used only where IndexedDB is unavailable (private mode, very old WebViews). */
export const FALLBACK_KEY = 'kohei_state_fallback';

export interface BootCache {
  theme?: ThemeId;
  monoHue?: string;
  colorMode?: ColorMode;
  animationStyle?: AnimationStyle;
  canvas?: string;
  language?: Language;
  trainingDockButtons?: DockButton[];
  profile?: { id: string; role?: ProfileRole; name: string; discipline: Discipline; onboardingCompleted: boolean };
}

export function readBootCache(): BootCache {
  try {
    return JSON.parse(localStorage.getItem(BOOT_KEY) || '{}') as BootCache;
  } catch {
    return {};
  }
}

export function writeBootCache(state: AppState): void {
  if (isPreviewMode()) return;
  try {
    const cache: BootCache = {
      theme: state.settings.theme,
      monoHue: state.settings.monoHue,
      colorMode: state.settings.colorMode,
      animationStyle: state.settings.animationStyle,
      canvas: canvasFor(state.settings.theme, resolveMode(state.settings.colorMode), state.settings.monoHue),
      language: state.profile?.language,
      trainingDockButtons: state.settings.trainingDockButtons,
      profile: state.profile
        ? { id: state.profile.id, role: state.profile.role, name: state.profile.name, discipline: state.profile.discipline, onboardingCompleted: state.profile.onboardingCompleted }
        : undefined,
    };
    localStorage.setItem(BOOT_KEY, JSON.stringify(cache));
  } catch { /* storage full or blocked: the app still works, only the first paint loses its hint */ }
}

export function clearBootCache(): void {
  if (isPreviewMode()) return;
  try {
    localStorage.removeItem(BOOT_KEY);
    localStorage.removeItem(FALLBACK_KEY);
  } catch { /* nothing to clear */ }
}
