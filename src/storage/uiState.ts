import type { Apparatus, CoachTabId, TabId } from '../types';
import type { StatsFilters, Timeframe } from '../utils/stats';

export const UI_STATE_KEY = 'kohei_ui_state';

export interface PersistedStatsUi {
  timeframe: Timeframe;
  custom: { from: string; to: string };
  apparatus: Apparatus | 'ALL';
  filters: StatsFilters;
}

export interface PersistedCoachFilters {
  schedule?: { scope?: 'MY' | 'ALL'; groupFilterId?: string; placeFilterId?: string };
  athletes?: { query?: string; groupFilterId?: string };
  prep?: { groupFilterId?: string };
  music?: { query?: string; section?: string; groupFilter?: string; showArchived?: boolean };
  musicStrip?: { query?: string; facet?: string; groupFilter?: string };
  stats?: { timeframe?: string; groupFilterId?: string; athleteFilterId?: string };
}

export interface PersistedUiState {
  activeTab?: TabId;
  expandedTiles?: string[];
  stats?: PersistedStatsUi;
  coachFilters?: PersistedCoachFilters;
  coachQuickStartDismissed?: boolean;
  seenCoachTours?: CoachTabId[];
  logDetailsExpanded?: boolean;
  seenPageTips?: string[];
  installGuideSeen?: boolean;
}

export function readUiState(): PersistedUiState {
  try {
    const raw = localStorage.getItem(UI_STATE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const state = parsed as PersistedUiState;
    const legacyTab = (state as { activeTab?: string }).activeTab;
    if (legacyTab === 'skills') state.activeTab = 'routines';
    if (legacyTab === 'conditioning') state.activeTab = 'prep';
    return state;
  } catch {
    return {};
  }
}

export function writeUiState(next: PersistedUiState): void {
  try {
    localStorage.setItem(UI_STATE_KEY, JSON.stringify(next));
  } catch { /* storage full or blocked */ }
}

export function patchUiState(patch: Partial<PersistedUiState>): void {
  writeUiState({ ...readUiState(), ...patch });
}

export function patchCoachFilters<K extends keyof PersistedCoachFilters>(
  slice: K,
  value: PersistedCoachFilters[K],
): void {
  const prev = readUiState();
  writeUiState({
    ...prev,
    coachFilters: {
      ...(prev.coachFilters ?? {}),
      [slice]: value,
    },
  });
}

export function clearUiState(): void {
  try {
    localStorage.removeItem(UI_STATE_KEY);
  } catch { /* nothing to clear */ }
}
