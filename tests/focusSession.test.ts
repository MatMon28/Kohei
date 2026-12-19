// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { emptyState } from '../src/context/appStorage';
import {
  COACH_WIDGETS_KEY,
  createDefaultFocusSession,
  FOCUS_SESSION_KEY,
  normalizeTabataConfig,
  readFocusSession,
  readPersistedCoachWidgets,
  sanitizeTabataConfig,
  writeFocusSession,
  writePersistedCoachWidgets,
} from '../src/storage/focusSession';
import { readUiState } from '../src/storage/uiState';
import {
  clearTrainingTilesExpanded,
  resetExpandedTiles,
  setTileExpanded,
  setTilesExpandedMany,
} from '../src/utils/expandedStore';
import {
  addCountdownPresetState,
  deleteTabataPresetWithUndo,
  removeCountdownPresetWithUndo,
  saveTabataPresetState,
} from '../src/utils/focusPresetActions';
import { getRemovals, undoRemoval } from '../src/utils/undoRemoval';

describe('focusSession & Coach widgets localStorage persistence and reload reconciliation', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('sanitizes and normalizes Tabata configs and rejects invalid inputs', () => {
    expect(normalizeTabataConfig(null)).toBeUndefined();
    expect(normalizeTabataConfig({ workSeconds: Number.NaN, rounds: 4 })).toBeUndefined();
    expect(normalizeTabataConfig({ workSeconds: 0, restSeconds: -5, rounds: 0, prepSeconds: -2, earlyStartSeconds: 99 })).toEqual({
      workSeconds: 1,
      restSeconds: 0,
      rounds: 1,
      prepSeconds: 0,
      earlyStartSeconds: 5,
    });
    expect(sanitizeTabataConfig({ workSeconds: 30.6, restSeconds: 15.2, rounds: 5, prepSeconds: 10, earlyStartSeconds: 3 })).toEqual({
      workSeconds: 31,
      restSeconds: 15,
      rounds: 5,
      prepSeconds: 10,
      earlyStartSeconds: 3,
    });
  });

  it('removes key when inactive, reconciles running countdown on reload, and drops modal-scoped flexTabata while preserving persisted flexTabata', () => {
    const inactive = createDefaultFocusSession('2026-06-15');
    localStorage.setItem(FOCUS_SESSION_KEY, JSON.stringify({ ...inactive, active: true }));
    writeFocusSession(inactive); // active: false -> removes storage key
    expect(localStorage.getItem(FOCUS_SESSION_KEY)).toBeNull();
    expect(readFocusSession('2026-06-15')).toBeNull();

    const now = Date.now();
    const active = createDefaultFocusSession('2026-06-15');
    active.active = true;
    active.toolOpen.timer = true;
    active.timer.mode = 'COUNTDOWN';
    active.timer.cdDurationMs = 60_000;
    active.timer.cdRemainingMs = 15_000;
    active.timer.cdEndAt = now - 5_000; // expired while tab was closed
    // Modal-scoped flexTabata (no logId / blockTarget) must be dropped on reload
    const modalFlex = {
      sourceKey: 'modal:flex-1',
      steps: [{ exerciseIndex: 0, setIndex: 0, exerciseName: 'Plank', workSeconds: 30, restSeconds: 10 }],
      stepIndex: 0,
      phase: 'WORK' as const,
      remainingMs: 30_000,
      endAt: null,
      prepSeconds: 0,
      hasFollowingReps: false,
    };
    active.timer.flexTabata = modalFlex;
    active.counter = { mode: 'SUM', count: 0, entries: [{ id: 'e1', value: 12 }], note: 'clean' };

    writeFocusSession(active);
    const restored = readFocusSession('2026-06-15');
    expect(restored).not.toBeNull();
    // Expired countdown clears cdEndAt and resets cdRemainingMs to cdDurationMs for 1-tap repeat
    expect(restored?.timer.cdEndAt).toBeNull();
    expect(restored?.timer.cdRemainingMs).toBe(60_000);
    expect(restored?.timer.flexTabata).toBeNull();
    expect(restored?.counter).toEqual({ mode: 'SUM', count: 0, entries: [{ id: 'e1', value: 12 }], note: 'clean' });

    // Persisted flexTabata (with logId) survives reload
    active.timer.flexTabata = { ...modalFlex, logId: 'prep-log-1' };
    writeFocusSession(active);
    const restoredWithLog = readFocusSession('2026-06-15');
    expect(restoredWithLog?.timer.flexTabata?.logId).toBe('prep-log-1');

    // Corrupt JSON returns null gracefully
    localStorage.setItem(FOCUS_SESSION_KEY, '{corrupt');
    expect(readFocusSession('2026-06-15')).toBeNull();
  });

  it('readPersistedCoachWidgets reapplies lastTabataConfig only when IDLE/DONE without clobbering active WORK timers', () => {
    const defaults = readPersistedCoachWidgets();
    const activeTimer1 = {
      ...defaults.timer1,
      mode: 'TABATA' as const,
      tabataPhase: 'WORK' as const,
      tabataEndAt: null,
      tabataConfig: { workSeconds: 20, restSeconds: 10, rounds: 4, prepSeconds: 5 },
      tabataRemainingMs: 12_000,
    };
    const idleTimer2 = {
      ...defaults.timer2,
      mode: 'TABATA' as const,
      tabataPhase: 'IDLE' as const,
      tabataConfig: { workSeconds: 20, restSeconds: 10, rounds: 4, prepSeconds: 5 },
      tabataRemainingMs: 5_000,
    };
    writePersistedCoachWidgets({ ...defaults, timer1: activeTimer1, timer2: idleTimer2 });
    expect(localStorage.getItem(COACH_WIDGETS_KEY)).not.toBeNull();

    const latestConfig = { workSeconds: 45, restSeconds: 15, rounds: 6, prepSeconds: 10 };
    const restored = readPersistedCoachWidgets(undefined, latestConfig);
    expect(restored.timer1.tabataConfig.workSeconds).toBe(20); // active WORK preserved
    expect(restored.timer2.tabataConfig.workSeconds).toBe(45); // IDLE updated to latestConfig
  });
});

describe('focusPresetActions & expandedStore', () => {
  beforeEach(() => {
    localStorage.clear();
    resetExpandedTiles();
  });

  it('adds, sorts, deduplicates, and removes countdown & Tabata presets with position-preserving Undo', () => {
    let state = emptyState();
    state.settings.focusTimerPresets = [30, 120];
    state = addCountdownPresetState(state, 60);
    state = addCountdownPresetState(state, 60); // duplicate ignored
    expect(state.settings.focusTimerPresets).toEqual([30, 60, 120]);

    const stateRef = { current: state };
    const mutate = (fn: (s: typeof state) => typeof state) => {
      state = fn(state);
      stateRef.current = state;
    };

    removeCountdownPresetWithUndo(stateRef, mutate, 60);
    expect(state.settings.focusTimerPresets).toEqual([30, 120]);
    undoRemoval(getRemovals()[0].id);
    expect(state.settings.focusTimerPresets).toEqual([30, 60, 120]);

    // Blank Tabata preset name is rejected
    expect(saveTabataPresetState(state, '   ', { workSeconds: 30, restSeconds: 15, rounds: 4, prepSeconds: 5 }, 'p0')).toBe(state);
    state = saveTabataPresetState(state, '  A  ', { workSeconds: 30, restSeconds: 15, rounds: 4, prepSeconds: 5 }, 'p1');
    state = saveTabataPresetState(state, 'B', { workSeconds: 40, restSeconds: 20, rounds: 6, prepSeconds: 5 }, 'p2');
    stateRef.current = state;

    deleteTabataPresetWithUndo(stateRef, mutate, 'p1');
    expect(state.settings.focusTabataPresets?.map((p) => p.id)).toEqual(['p2']);
    undoRemoval(getRemovals()[0].id);
    expect(state.settings.focusTabataPresets?.map((p) => p.id)).toEqual(['p1', 'p2']);
  });

  it('keeps training: tile expansion in memory only while persisting other expanded keys to uiState', () => {
    setTileExpanded('training:FX', true);
    setTileExpanded('routines:FX', true);
    expect(readUiState().expandedTiles).toEqual(['routines:FX']);

    setTilesExpandedMany([['training:PH', true], ['prep:conditioning', true]]);
    expect(readUiState().expandedTiles?.sort()).toEqual(['prep:conditioning', 'routines:FX']);

    clearTrainingTilesExpanded();
    expect(readUiState().expandedTiles?.sort()).toEqual(['prep:conditioning', 'routines:FX']);
  });
});
