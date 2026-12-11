import type { RefObject } from 'react';
import { DEFAULT_FOCUS_TIMER_PRESETS } from '../context/appStorage';
import { sanitizeTabataConfig } from '../storage/focusSession';
import type { AppState, FocusTabataConfig, FocusTabataPreset } from '../types';
import { offerRemovalUndo } from './undoRemoval';

export function addCountdownPresetState(state: AppState, seconds: number): AppState {
  const clean = Math.max(1, Math.round(seconds));
  const current = state.settings.focusTimerPresets ?? DEFAULT_FOCUS_TIMER_PRESETS;
  if (current.includes(clean)) return state;
  return {
    ...state,
    settings: {
      ...state.settings,
      focusTimerPresets: [...current, clean].sort((a, b) => a - b),
    },
  };
}

export function removeCountdownPresetWithUndo(
  stateRef: RefObject<AppState>,
  mutate: (fn: (s: AppState) => AppState) => void,
  seconds: number,
): void {
  const current = stateRef.current.settings.focusTimerPresets ?? DEFAULT_FOCUS_TIMER_PRESETS;
  if (!current.includes(seconds)) return;
  mutate((s) => {
    const cur = s.settings.focusTimerPresets ?? DEFAULT_FOCUS_TIMER_PRESETS;
    return {
      ...s,
      settings: {
        ...s.settings,
        focusTimerPresets: cur.filter((v) => v !== seconds),
      },
    };
  });
  offerRemovalUndo(() => {
    mutate((s) => addCountdownPresetState(s, seconds));
  });
}

export function saveTabataPresetState(
  state: AppState,
  name: string,
  config: FocusTabataConfig,
  id: string,
): AppState {
  const trimmed = name.trim();
  if (!trimmed) return state;
  const preset: FocusTabataPreset = { id, name: trimmed, ...sanitizeTabataConfig(config) };
  return {
    ...state,
    settings: {
      ...state.settings,
      focusTabataPresets: [...(state.settings.focusTabataPresets ?? []), preset],
    },
  };
}

export function deleteTabataPresetWithUndo(
  stateRef: RefObject<AppState>,
  mutate: (fn: (s: AppState) => AppState) => void,
  id: string,
): void {
  const current = stateRef.current.settings.focusTabataPresets ?? [];
  const idx = current.findIndex((p) => p.id === id);
  if (idx < 0) return;
  const removed = current[idx];
  mutate((s) => ({
    ...s,
    settings: {
      ...s.settings,
      focusTabataPresets: (s.settings.focusTabataPresets ?? []).filter((p) => p.id !== id),
    },
  }));
  offerRemovalUndo(() => {
    mutate((s) => {
      const cur = s.settings.focusTabataPresets ?? [];
      if (cur.some((p) => p.id === removed.id)) return s;
      const next = [...cur];
      next.splice(Math.min(idx, next.length), 0, removed);
      return { ...s, settings: { ...s.settings, focusTabataPresets: next } };
    });
  });
}
