import { COACH_TABS, GYMNAST_TABS } from '../data/apparatus';
import type { Apparatus, CoachTabId, TabId } from '../types';
import type { StatsFilters, Timeframe } from '../utils/stats';

export const UI_STATE_KEY = 'kohei_ui_state';

// Session-only filter state: reset whenever the app is closed and reopened.
let sessionStatsUi: PersistedStatsUi | undefined;
let sessionCoachFilters: PersistedCoachFilters | undefined;

export type StatsSectionId = 'routines' | 'skills' | 'prep' | 'wellness' | 'time';

export interface PersistedStatsUi {
  timeframe: Timeframe;
  custom: { from: string; to: string };
  /** Legacy single-apparatus field (keep optional for migration fallback). */
  apparatus?: Apparatus | 'ALL';
  /** Multi-selected apparatus turned ON in the top bar. */
  selectedApparatus?: Apparatus[];
  /** Hidden-on-Training apparatus explicitly enabled via the Stats filter drawer. */
  includedHiddenApparatus?: Apparatus[];
  /** Which of the 5 stat sections are visible. */
  visibleSections?: Record<StatsSectionId, boolean>;
  filters: StatsFilters;
}

export interface PersistedCoachFilters {
  schedule?: {
    scope?: 'MY' | 'ALL';
    groupFilterId?: string;
    placeFilterId?: string;
    selectedGroupIds?: string[];
    placeIds?: string[];
    coachIds?: string[];
    viewMode?: 'DAY' | 'WEEK';
    layoutMode?: 'TIMELINE' | 'CARDS';
  };
  athletes?: { query?: string; groupFilterId?: string };
  prep?: { groupFilterId?: string; selectedGroupIds?: string[] };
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
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    const state: PersistedUiState = parsed && typeof parsed === 'object' ? { ...(parsed as PersistedUiState) } : {};
    delete state.stats;
    delete state.coachFilters;
    const legacyTab = (state as { activeTab?: string }).activeTab;
    if (legacyTab === 'skills') state.activeTab = 'routines';
    if (legacyTab === 'conditioning') state.activeTab = 'prep';
    if (sessionStatsUi) state.stats = sessionStatsUi;
    if (sessionCoachFilters) state.coachFilters = sessionCoachFilters;
    return state;
  } catch {
    return {
      ...(sessionStatsUi ? { stats: sessionStatsUi } : {}),
      ...(sessionCoachFilters ? { coachFilters: sessionCoachFilters } : {}),
    };
  }
}

export function writeUiState(next: PersistedUiState): void {
  sessionStatsUi = next.stats;
  sessionCoachFilters = next.coachFilters;
  const { stats: _stats, coachFilters: _coachFilters, ...persisted } = next;
  try {
    localStorage.setItem(UI_STATE_KEY, JSON.stringify(persisted));
  } catch { /* storage full or blocked */ }
}

export function patchUiState(patch: Partial<PersistedUiState>): void {
  writeUiState({ ...readUiState(), ...patch });
}

export function patchCoachFilters<K extends keyof PersistedCoachFilters>(
  slice: K,
  value: PersistedCoachFilters[K],
): void {
  const sanitized = sanitizeCoachFilters({ ...(sessionCoachFilters ?? {}), [slice]: value });
  sessionCoachFilters = sanitized;
}

export function clearUiState(): void {
  sessionStatsUi = undefined;
  sessionCoachFilters = undefined;
  try {
    localStorage.removeItem(UI_STATE_KEY);
  } catch { /* nothing to clear */ }
}

const trimStr = (v: unknown, max = 200): string | undefined =>
  typeof v === 'string' ? v.slice(0, max) : undefined;

/** Validates and whitelists `PersistedCoachFilters` from untrusted backup JSON or storage. */
function sanitizeCoachFilters(raw: unknown): PersistedCoachFilters | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const src = raw as Record<string, unknown>;
  const out: PersistedCoachFilters = {};
  const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  const sanitizeStrArray = (v: unknown): string[] | undefined =>
    Array.isArray(v)
      ? v
          .filter((item): item is string => typeof item === 'string')
          .slice(0, 100)
          .map((item) => item.slice(0, 200))
      : undefined;

  if (isObj(src.schedule)) {
    const scope = src.schedule.scope === 'MY' || src.schedule.scope === 'ALL' ? src.schedule.scope : undefined;
    const groupFilterId = trimStr(src.schedule.groupFilterId);
    const placeFilterId = trimStr(src.schedule.placeFilterId);
    const selectedGroupIds = sanitizeStrArray(src.schedule.selectedGroupIds);
    const placeIds = sanitizeStrArray(src.schedule.placeIds);
    const coachIds = sanitizeStrArray(src.schedule.coachIds);
    const viewMode =
      src.schedule.viewMode === 'DAY' || src.schedule.viewMode === 'WEEK'
        ? src.schedule.viewMode
        : undefined;
    const layoutMode =
      src.schedule.layoutMode === 'TIMELINE' || src.schedule.layoutMode === 'CARDS'
        ? src.schedule.layoutMode
        : undefined;
    out.schedule = {
      ...(scope ? { scope } : {}),
      ...(groupFilterId !== undefined ? { groupFilterId } : {}),
      ...(placeFilterId !== undefined ? { placeFilterId } : {}),
      ...(selectedGroupIds !== undefined ? { selectedGroupIds } : {}),
      ...(placeIds !== undefined ? { placeIds } : {}),
      ...(coachIds !== undefined ? { coachIds } : {}),
      ...(viewMode ? { viewMode } : {}),
      ...(layoutMode ? { layoutMode } : {}),
    };
  }
  if (isObj(src.athletes)) {
    const query = trimStr(src.athletes.query);
    const groupFilterId = trimStr(src.athletes.groupFilterId);
    out.athletes = { ...(query !== undefined ? { query } : {}), ...(groupFilterId !== undefined ? { groupFilterId } : {}) };
  }
  if (isObj(src.prep)) {
    const groupFilterId = trimStr(src.prep.groupFilterId);
    const selectedGroupIds = sanitizeStrArray(src.prep.selectedGroupIds);
    out.prep = {
      ...(groupFilterId !== undefined ? { groupFilterId } : {}),
      ...(selectedGroupIds !== undefined ? { selectedGroupIds } : {}),
    };
  }
  if (isObj(src.music)) {
    const query = trimStr(src.music.query);
    const section = trimStr(src.music.section);
    const groupFilter = trimStr(src.music.groupFilter);
    const showArchived = typeof src.music.showArchived === 'boolean' ? src.music.showArchived : undefined;
    out.music = { ...(query !== undefined ? { query } : {}), ...(section !== undefined ? { section } : {}), ...(groupFilter !== undefined ? { groupFilter } : {}), ...(showArchived !== undefined ? { showArchived } : {}) };
  }
  if (isObj(src.musicStrip)) {
    const query = trimStr(src.musicStrip.query);
    const facet = trimStr(src.musicStrip.facet);
    const groupFilter = trimStr(src.musicStrip.groupFilter);
    out.musicStrip = { ...(query !== undefined ? { query } : {}), ...(facet !== undefined ? { facet } : {}), ...(groupFilter !== undefined ? { groupFilter } : {}) };
  }
  if (isObj(src.stats)) {
    const timeframe = trimStr(src.stats.timeframe);
    const groupFilterId = trimStr(src.stats.groupFilterId);
    const athleteFilterId = trimStr(src.stats.athleteFilterId);
    out.stats = { ...(timeframe !== undefined ? { timeframe } : {}), ...(groupFilterId !== undefined ? { groupFilterId } : {}), ...(athleteFilterId !== undefined ? { athleteFilterId } : {}) };
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

const VALID_TABS = new Set<string>([...GYMNAST_TABS, ...COACH_TABS]);
const COACH_TAB_SET = new Set<string>(COACH_TABS);
const MAX_UI_PREF_CHARS = 20_000;

/** Reads whitelisted UI preference keys from `kohei_ui_state`. */
export function collectUiPreferences(): PersistedUiState {
  const raw = readUiState();
  const out: PersistedUiState = {};
  if (typeof raw.activeTab === 'string' && VALID_TABS.has(raw.activeTab)) {
    out.activeTab = raw.activeTab as TabId;
  }
  if (Array.isArray(raw.expandedTiles)) {
    out.expandedTiles = raw.expandedTiles.filter((item): item is string => typeof item === 'string').slice(0, 200);
  }
  const coachFilters = sanitizeCoachFilters(raw.coachFilters);
  if (coachFilters) out.coachFilters = coachFilters;
  if (typeof raw.coachQuickStartDismissed === 'boolean') {
    out.coachQuickStartDismissed = raw.coachQuickStartDismissed;
  }
  if (Array.isArray(raw.seenCoachTours)) {
    out.seenCoachTours = raw.seenCoachTours.filter((t): t is CoachTabId => typeof t === 'string' && COACH_TAB_SET.has(t));
  }
  if (typeof raw.logDetailsExpanded === 'boolean') {
    out.logDetailsExpanded = raw.logDetailsExpanded;
  }
  if (Array.isArray(raw.seenPageTips)) {
    out.seenPageTips = raw.seenPageTips.filter(
      (tab): tab is string =>
        typeof tab === 'string' && (VALID_TABS.has(tab) || (tab.startsWith('coach:') && VALID_TABS.has(tab.slice(6)))),
    );
  }
  if (typeof raw.installGuideSeen === 'boolean') {
    out.installGuideSeen = raw.installGuideSeen;
  }
  return out;
}

/** Validates and writes whitelisted UI preference keys to `kohei_ui_state`. */
export function applyUiPreferences(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  try {
    if (JSON.stringify(raw).length > MAX_UI_PREF_CHARS) return false;
  } catch {
    return false;
  }
  const src = raw as Partial<PersistedUiState>;
  const next: PersistedUiState = {};
  if (typeof src.activeTab === 'string' && VALID_TABS.has(src.activeTab)) {
    next.activeTab = src.activeTab;
  }
  if (Array.isArray(src.expandedTiles)) {
    next.expandedTiles = src.expandedTiles.filter((item): item is string => typeof item === 'string').slice(0, 200);
  }
  const coachFilters = sanitizeCoachFilters(src.coachFilters);
  if (coachFilters) next.coachFilters = coachFilters;
  if (typeof src.coachQuickStartDismissed === 'boolean') {
    next.coachQuickStartDismissed = src.coachQuickStartDismissed;
  }
  if (Array.isArray(src.seenCoachTours)) {
    next.seenCoachTours = src.seenCoachTours.filter((t): t is CoachTabId => typeof t === 'string' && COACH_TAB_SET.has(t));
  }
  if (typeof src.logDetailsExpanded === 'boolean') {
    next.logDetailsExpanded = src.logDetailsExpanded;
  }
  if (Array.isArray(src.seenPageTips)) {
    next.seenPageTips = src.seenPageTips.filter(
      (tab): tab is string =>
        typeof tab === 'string' && (VALID_TABS.has(tab) || (tab.startsWith('coach:') && VALID_TABS.has(tab.slice(6)))),
    );
  }
  if (typeof src.installGuideSeen === 'boolean') {
    next.installGuideSeen = src.installGuideSeen;
  }
  writeUiState(next);
  return true;
}
