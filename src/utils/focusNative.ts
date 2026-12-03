import { registerPlugin } from '@capacitor/core';
import { isAndroidApp } from './android';

interface FocusModeNativePlugin {
  startPinning: () => Promise<{ pinned: boolean }>;
  stopPinning: () => Promise<{ pinned: boolean }>;
  isPinned: () => Promise<{ pinned: boolean }>;
  hasDndAccess: () => Promise<{ granted: boolean }>;
  requestDndAccess: () => Promise<void>;
  enableDnd: () => Promise<{ enabled: boolean; needsPermission?: boolean }>;
  disableDnd: () => Promise<{ restored: boolean }>;
}

const FocusModeNative = registerPlugin<FocusModeNativePlugin>('FocusMode');

export async function startFocusPinning(): Promise<{ pinned: boolean }> {
  if (!isAndroidApp()) return { pinned: false };
  try {
    return await FocusModeNative.startPinning();
  } catch {
    return { pinned: false };
  }
}

export async function stopFocusPinning(): Promise<{ pinned: boolean }> {
  if (!isAndroidApp()) return { pinned: false };
  try {
    return await FocusModeNative.stopPinning();
  } catch {
    return { pinned: false };
  }
}

export async function isFocusPinned(): Promise<{ pinned: boolean }> {
  if (!isAndroidApp()) return { pinned: false };
  try {
    return await FocusModeNative.isPinned();
  } catch {
    return { pinned: false };
  }
}

export async function hasFocusDndAccess(): Promise<{ granted: boolean }> {
  if (!isAndroidApp()) return { granted: false };
  try {
    return await FocusModeNative.hasDndAccess();
  } catch {
    return { granted: false };
  }
}

export async function requestFocusDndAccess(): Promise<void> {
  if (!isAndroidApp()) return;
  try {
    await FocusModeNative.requestDndAccess();
  } catch {
    /* ignore unavailable settings intent */
  }
}

export async function enableFocusDnd(): Promise<{ enabled: boolean; needsPermission?: boolean }> {
  if (!isAndroidApp()) return { enabled: false };
  try {
    return await FocusModeNative.enableDnd();
  } catch {
    return { enabled: false };
  }
}

export async function disableFocusDnd(): Promise<{ restored: boolean }> {
  if (!isAndroidApp()) return { restored: false };
  try {
    return await FocusModeNative.disableDnd();
  } catch {
    return { restored: false };
  }
}
