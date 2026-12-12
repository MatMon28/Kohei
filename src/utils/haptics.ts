import { registerPlugin } from '@capacitor/core';
import { isAndroidApp } from './android';

export type HapticPattern = 'light' | 'medium' | 'success' | 'warning';

interface KoheiHapticsNativePlugin {
  impact: (options: { pattern: HapticPattern }) => Promise<void>;
}

const KoheiHapticsNative = registerPlugin<KoheiHapticsNativePlugin>('KoheiHaptics');

const PATTERN_MS: Record<HapticPattern, number | number[]> = {
  light: 18,
  medium: 28,
  success: 35,
  warning: [20, 45, 25],
};

let hapticsEnabled = true;

/** Enables or disables haptic feedback globally based on user settings. */
export function setHapticsEnabled(enabled: boolean): void {
  hapticsEnabled = enabled;
}

function vibrateWeb(pattern: HapticPattern): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(PATTERN_MS[pattern]);
    }
  } catch {
    /* unsupported */
  }
}

/** Triggers tactile feedback on native Android (via `KoheiHaptics`) or Web/PWA (`navigator.vibrate`). */
export function haptic(pattern: HapticPattern = 'light'): void {
  if (!hapticsEnabled) return;
  if (typeof window !== 'undefined' && isAndroidApp()) {
    void KoheiHapticsNative.impact({ pattern }).catch(() => {
      vibrateWeb(pattern);
    });
    return;
  }
  vibrateWeb(pattern);
}
