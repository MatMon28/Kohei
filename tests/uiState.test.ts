import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearUiState, patchUiState, readUiState, UI_STATE_KEY, writeUiState } from '../src/storage/uiState';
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
        filters: { scoreMin4: true, stuckOnly: false, lengths: ['FULL'], skillIds: [], context: 'ALL' },
      },
    });
    const loaded = readUiState();
    expect(loaded.activeTab).toBe('stats');
    expect(loaded.stats?.timeframe).toBe('month');
    expect(loaded.stats?.apparatus).toBe('FX');

    clearUiState();
    expect(readUiState()).toEqual({});
  });

  it('handles corrupt JSON gracefully', () => {
    localStorage.setItem(UI_STATE_KEY, '{not-valid');
    expect(readUiState()).toEqual({});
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
