import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyUiPreferences,
  clearUiState,
  collectUiPreferences,
  patchCoachFilters,
  patchUiState,
  readUiState,
  sanitizeStatsUi,
  UI_STATE_KEY,
  writeUiState,
} from '../src/storage/uiState';
import { dismissRemoval, getRemovals, offerRemovalUndo, UNDO_REMOVAL_MS, undoRemoval } from '../src/utils/undoRemoval';

describe('uiState persistence', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('round-trips and patches UI & Stats state cleanly', () => {
    expect(readUiState()).toEqual({});
    writeUiState({ activeTab: 'stats', expandedTiles: ['routines:FX'] });
    expect(readUiState()).toEqual({ activeTab: 'stats', expandedTiles: ['routines:FX'] });

    patchUiState({
      stats: {
        timeframe: 'month',
        custom: { from: '2026-10-01', to: '2026-10-31' },
        apparatus: 'FX',
        filters: { lengths: ['FULL'], skillIds: [], context: 'ALL' },
      },
    });
    const loaded = readUiState();
    expect(loaded.activeTab).toBe('stats');
    expect(loaded.stats?.timeframe).toBe('month');
    expect(loaded.stats?.apparatus).toBe('FX');

    patchCoachFilters('athletes', { query: 'Marco', groupFilterId: 'g1' });
    const withCoach = readUiState();
    expect(withCoach.coachFilters?.athletes).toEqual({ query: 'Marco', groupFilterId: 'g1' });

    const prefs = collectUiPreferences();
    expect(prefs.stats?.timeframe).toBe('month');
    expect(prefs.coachFilters?.athletes).toEqual({ query: 'Marco', groupFilterId: 'g1' });

    localStorage.clear();
    expect(applyUiPreferences({ ...prefs, stats: { ...prefs.stats, apparatus: 'INVALID' } })).toBe(true);
    const restored = readUiState();
    expect(restored.stats?.apparatus).toBeUndefined();
    expect(restored.coachFilters?.athletes).toEqual({ query: 'Marco', groupFilterId: 'g1' });

    clearUiState();
    expect(readUiState()).toEqual({});
  });

  it('handles corrupt JSON gracefully, migrates legacy tabs, enforces UI prefs size cap, and sanitizes Stats UI', () => {
    localStorage.setItem(UI_STATE_KEY, '{not-valid');
    expect(readUiState()).toEqual({});

    localStorage.setItem(UI_STATE_KEY, JSON.stringify({ activeTab: 'skills' }));
    expect(readUiState().activeTab).toBe('routines');
    localStorage.setItem(UI_STATE_KEY, JSON.stringify({ activeTab: 'conditioning' }));
    expect(readUiState().activeTab).toBe('prep');

    // Reject oversized untrusted UI preference payloads (> 20k chars)
    expect(applyUiPreferences({ expandedTiles: ['x'.repeat(25_000)] })).toBe(false);

    // seenPageTips keeps valid gymnast and coach:<tab> entries only
    expect(applyUiPreferences({ seenPageTips: ['training', 'coach:music', 'coach:bogus', 'bogus'] })).toBe(true);
    expect(readUiState().seenPageTips).toEqual(['training', 'coach:music']);

    // sanitizeStatsUi strips invalid dates/apparatus/lengths and preserves valid sections
    expect(sanitizeStatsUi(null)).toBeUndefined();
    const sanitized = sanitizeStatsUi({
      timeframe: 'custom',
      custom: { from: '2026-10-01', to: 'bad-date' },
      selectedApparatus: ['FX', 'INVALID', 'FX'],
      visibleSections: { routines: false, skills: true },
      filters: { lengths: ['FULL', 'BOGUS'], skillIds: ['sk1', 123], context: 'TEAM' },
    });
    expect(sanitized).toEqual({
      timeframe: 'custom',
      custom: { from: '2026-10-01', to: '' },
      selectedApparatus: ['FX'],
      visibleSections: { routines: false, skills: true, prep: true, wellness: true, time: true },
      filters: { lengths: ['FULL'], skillIds: ['sk1'], context: 'TEAM' },
    });
  });
});

describe('undoRemoval queue', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    for (const item of getRemovals()) dismissRemoval(item.id);
  });

  afterEach(() => {
    for (const item of getRemovals()) dismissRemoval(item.id);
    vi.useRealTimers();
  });

  it('invokes undo callback before 2s expiry and auto-expires after UNDO_REMOVAL_MS', () => {
    const onUndo = vi.fn();
    const id = offerRemovalUndo(onUndo, { label: 'Deleted' });
    expect(getRemovals().length).toBe(1);

    undoRemoval(id);
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(getRemovals().length).toBe(0);

    const onUndo2 = vi.fn();
    offerRemovalUndo(onUndo2, { label: 'Deleted' });
    expect(getRemovals().length).toBe(1);
    vi.advanceTimersByTime(UNDO_REMOVAL_MS);
    expect(getRemovals().length).toBe(0);
    expect(onUndo2).not.toHaveBeenCalled();
  });

  it('dismisses immediately when swiped away', () => {
    const onUndo = vi.fn();
    const id = offerRemovalUndo(onUndo, { label: 'Deleted' });
    dismissRemoval(id);
    expect(getRemovals().length).toBe(0);
    expect(onUndo).not.toHaveBeenCalled();
  });
});
