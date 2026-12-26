import { ALL_APPARATUS, COACH_TABS, GYMNAST_TABS } from '../data/apparatus';
import type { Apparatus, CoachTabId, RoutineType, TabId } from '../types';
import { isPreviewMode } from '../utils/previewMode';
import type { StatsFilters, Timeframe } from '../utils/stats';

export const UI_STATE_KEY = 'kohei_ui_state';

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

export type GymnastTourStepId =
  | 'welcome-date'
  | 'welcome-tiles'
  | 'go-to-routines'
  | 'routines-tap-add-skill'
  | 'routines-pick-skill'
  | 'back-to-training'
  | 'log-tap-dock'
  | 'log-select-target'
  | 'log-tap-nailed'
  | 'log-tap-missed'
  | 'log-see-strip'
  | 'stats-filters'
  | 'stats-card'
  | 'ready';

export type GymnastPageTourId = 'plan' | 'prep' | 'competition' | 'focus';

export type CoachTourStepId =
  | 'coach-welcome'
  | 'coach-go-to-groups'
  | 'coach-groups-tap-add'
  | 'coach-groups-fill'
  | 'coach-go-to-plan'
  | 'coach-plan-days'
  | 'coach-go-to-training'
  | 'coach-training-rotations'
  | 'coach-training-attendance'
  | 'coach-training-dock'
  | 'coach-ready';

export interface CoachTourState {
  phase: 'INTRO' | 'DONE';
  step: CoachTourStepId;
}

export interface GymnastTourAttemptRef {
  kind: 'routine' | 'vault' | 'skill';
  id: string;
}

export interface GymnastTourState {
  phase: 'INTRO' | 'CHECKLIST' | 'DONE';
  step: GymnastTourStepId;
  trialAttempts: GymnastTourAttemptRef[];
  loggedNailed?: boolean;
  loggedMissed?: boolean;
  pickedApparatus?: Apparatus;
  checklistDone: string[];
  checklistDismissed?: boolean;
  pagesPromptAnswered?: boolean;
}

export interface PersistedUiState {
  activeTab?: TabId;
  expandedTiles?: string[];
  stats?: PersistedStatsUi;
  coachFilters?: PersistedCoachFilters;
  coachQuickStartDismissed?: boolean;
  seenCoachTours?: CoachTabId[];
  coachTour?: CoachTourState;
  logDetailsExpanded?: boolean;
  seenPageTips?: string[];
  installGuideSeen?: boolean;
  gymnastTour?: GymnastTourState;
  seenGymnastPageTours?: GymnastPageTourId[];
}

let previewUiState: PersistedUiState | null = null;
function getPreviewUiState(): PersistedUiState {
  if (!previewUiState) {
    previewUiState = {
      installGuideSeen: true,
      coachQuickStartDismissed: true,
      seenCoachTours: ['training', 'schedule', 'plan', 'prep', 'groups', 'music', 'stats'],
      seenGymnastPageTours: ['plan', 'prep', 'competition', 'focus'],
    };
  }
  return previewUiState;
}

export function readUiState(): PersistedUiState {
  if (isPreviewMode()) return { ...getPreviewUiState() };
  try {
    const raw = localStorage.getItem(UI_STATE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    const state: PersistedUiState = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? { ...(parsed as PersistedUiState) }
      : {};
    const legacyTab = (state as { activeTab?: string }).activeTab;
    if (legacyTab === 'skills') state.activeTab = 'routines';
    if (legacyTab === 'conditioning') state.activeTab = 'prep';
    const stats = sanitizeStatsUi(state.stats);
    if (stats) state.stats = stats;
    else delete state.stats;
    const coachFilters = sanitizeCoachFilters(state.coachFilters);
    if (coachFilters) state.coachFilters = coachFilters;
    else delete state.coachFilters;
    return state;
  } catch {
    return {};
  }
}

export function writeUiState(next: PersistedUiState): void {
  if (isPreviewMode()) {
    previewUiState = { ...next };
    return;
  }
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
  const current = readUiState();
  const coachFilters = sanitizeCoachFilters({ ...(current.coachFilters ?? {}), [slice]: value });
  writeUiState({ ...current, coachFilters });
}

export function clearUiState(): void {
  if (isPreviewMode()) {
    previewUiState = null;
    return;
  }
  try {
    localStorage.removeItem(UI_STATE_KEY);
  } catch { /* nothing to clear */ }
}

const VALID_APPARATUS = new Set<string>(ALL_APPARATUS);
const STATS_SECTION_IDS: readonly StatsSectionId[] = ['routines', 'skills', 'prep', 'wellness', 'time'];
const ISO_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function sanitizeApparatusArray(v: unknown): Apparatus[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return [...new Set(v.filter((item): item is Apparatus => typeof item === 'string' && VALID_APPARATUS.has(item)))];
}

/** Validates and whitelists `PersistedStatsUi` from untrusted backup JSON or storage. */
export function sanitizeStatsUi(raw: unknown): PersistedStatsUi | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const src = raw as Record<string, unknown>;
  const timeframe: Timeframe =
    src.timeframe === 'month' || src.timeframe === 'custom' ? src.timeframe : 'week';
  const rawCustom = src.custom && typeof src.custom === 'object' && !Array.isArray(src.custom)
    ? (src.custom as Record<string, unknown>)
    : undefined;
  const custom = {
    from: typeof rawCustom?.from === 'string' && ISO_DAY_RE.test(rawCustom.from) ? rawCustom.from : '',
    to: typeof rawCustom?.to === 'string' && ISO_DAY_RE.test(rawCustom.to) ? rawCustom.to : '',
  };
  const apparatus =
    src.apparatus === 'ALL' || (typeof src.apparatus === 'string' && VALID_APPARATUS.has(src.apparatus))
      ? (src.apparatus as Apparatus | 'ALL')
      : undefined;
  const selectedApparatus = sanitizeApparatusArray(src.selectedApparatus);
  const includedHiddenApparatus = sanitizeApparatusArray(src.includedHiddenApparatus);

  let visibleSections: Record<StatsSectionId, boolean> | undefined;
  if (src.visibleSections && typeof src.visibleSections === 'object' && !Array.isArray(src.visibleSections)) {
    const rawSec = src.visibleSections as Record<string, unknown>;
    const hasAny = STATS_SECTION_IDS.some((id) => typeof rawSec[id] === 'boolean');
    if (hasAny) {
      visibleSections = {
        routines: typeof rawSec.routines === 'boolean' ? rawSec.routines : true,
        skills: typeof rawSec.skills === 'boolean' ? rawSec.skills : true,
        prep: typeof rawSec.prep === 'boolean' ? rawSec.prep : true,
        wellness: typeof rawSec.wellness === 'boolean' ? rawSec.wellness : true,
        time: typeof rawSec.time === 'boolean' ? rawSec.time : true,
      };
    }
  }

  const rawFilters = src.filters && typeof src.filters === 'object' && !Array.isArray(src.filters)
    ? (src.filters as Record<string, unknown>)
    : undefined;
  const lengths: RoutineType[] = Array.isArray(rawFilters?.lengths)
    ? [
        ...new Set(
          rawFilters.lengths.filter(
            (l): l is RoutineType =>
              l === 'FULL' || l === 'FIRST_HALF' || l === 'SECOND_HALF' || l === 'LONG' || l === 'HALF',
          ),
        ),
      ]
    : [];
  const skillIds = Array.isArray(rawFilters?.skillIds)
    ? [...new Set(rawFilters.skillIds.filter((s): s is string => typeof s === 'string').slice(0, 200).map((s) => s.slice(0, 200)))]
    : [];
  const context: StatsFilters['context'] =
    rawFilters?.context === 'INDIVIDUAL' || rawFilters?.context === 'TEAM' ? rawFilters.context : 'ALL';

  return {
    timeframe,
    custom,
    ...(apparatus !== undefined ? { apparatus } : {}),
    ...(selectedApparatus !== undefined ? { selectedApparatus } : {}),
    ...(includedHiddenApparatus !== undefined ? { includedHiddenApparatus } : {}),
    ...(visibleSections !== undefined ? { visibleSections } : {}),
    filters: { lengths, skillIds, context },
  };
}

const trimStr = (v: unknown, max = 200): string | undefined =>
  typeof v === 'string' ? v.slice(0, max) : undefined;

const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

/** Validates and whitelists `PersistedCoachFilters` from untrusted backup JSON or storage. */
function sanitizeCoachFilters(raw: unknown): PersistedCoachFilters | undefined {
  if (!isObj(raw)) return undefined;
  const src = raw;
  const out: PersistedCoachFilters = {};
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
const GYMNAST_TOUR_STEPS = new Set<string>([
  'welcome-date',
  'welcome-tiles',
  'go-to-routines',
  'routines-tap-add-skill',
  'routines-pick-skill',
  'back-to-training',
  'log-tap-dock',
  'log-select-target',
  'log-tap-nailed',
  'log-tap-missed',
  'log-see-strip',
  'stats-filters',
  'stats-card',
  'ready',
]);
const GYMNAST_TOUR_PHASES = new Set<string>(['INTRO', 'CHECKLIST', 'DONE']);
const COACH_TOUR_STEPS = new Set<string>([
  'coach-welcome',
  'coach-go-to-groups',
  'coach-groups-tap-add',
  'coach-groups-fill',
  'coach-go-to-plan',
  'coach-plan-days',
  'coach-go-to-training',
  'coach-training-rotations',
  'coach-training-attendance',
  'coach-training-dock',
  'coach-ready',
]);
const COACH_TOUR_PHASES = new Set<string>(['INTRO', 'DONE']);
const GYMNAST_PAGE_TOUR_IDS = new Set<string>(['plan', 'prep', 'competition', 'focus']);
const ATTEMPT_KINDS = new Set<string>(['routine', 'vault', 'skill']);
const MAX_UI_PREF_CHARS = 20_000;

function sanitizeCoachTour(raw: unknown): CoachTourState | undefined {
  if (!isObj(raw)) return undefined;
  const phase = typeof raw.phase === 'string' && COACH_TOUR_PHASES.has(raw.phase)
    ? (raw.phase as CoachTourState['phase'])
    : undefined;
  const step = typeof raw.step === 'string' && COACH_TOUR_STEPS.has(raw.step)
    ? (raw.step as CoachTourStepId)
    : undefined;
  if (!phase || !step) return undefined;
  return { phase, step };
}

function sanitizeGymnastTour(raw: unknown): GymnastTourState | undefined {
  if (!isObj(raw)) return undefined;
  const phase = typeof raw.phase === 'string' && GYMNAST_TOUR_PHASES.has(raw.phase)
    ? (raw.phase as GymnastTourState['phase'])
    : undefined;
  const step = typeof raw.step === 'string' && GYMNAST_TOUR_STEPS.has(raw.step)
    ? (raw.step as GymnastTourStepId)
    : undefined;
  if (!phase || !step) return undefined;
  const trialAttempts: GymnastTourAttemptRef[] = Array.isArray(raw.trialAttempts)
    ? raw.trialAttempts
      .filter((item): item is GymnastTourAttemptRef => (
        isObj(item) && typeof item.kind === 'string' && ATTEMPT_KINDS.has(item.kind) && typeof item.id === 'string'
      ))
      .slice(0, 50)
    : [];
  const checklistDone = Array.isArray(raw.checklistDone)
    ? raw.checklistDone.filter((item): item is string => typeof item === 'string').slice(0, 20)
    : [];
  const out: GymnastTourState = { phase, step, trialAttempts, checklistDone };
  if (typeof raw.loggedNailed === 'boolean') out.loggedNailed = raw.loggedNailed;
  if (typeof raw.loggedMissed === 'boolean') out.loggedMissed = raw.loggedMissed;
  if (typeof raw.pickedApparatus === 'string' && VALID_APPARATUS.has(raw.pickedApparatus)) {
    out.pickedApparatus = raw.pickedApparatus as Apparatus;
  }
  if (typeof raw.checklistDismissed === 'boolean') out.checklistDismissed = raw.checklistDismissed;
  if (typeof raw.pagesPromptAnswered === 'boolean') out.pagesPromptAnswered = raw.pagesPromptAnswered;
  return out;
}

function sanitizeUiPreferences(raw: unknown): PersistedUiState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const src = raw as Partial<PersistedUiState>;
  const out: PersistedUiState = {};
  if (typeof src.activeTab === 'string' && VALID_TABS.has(src.activeTab)) {
    out.activeTab = src.activeTab as TabId;
  }
  if (Array.isArray(src.expandedTiles)) {
    out.expandedTiles = src.expandedTiles.filter((item): item is string => typeof item === 'string').slice(0, 200);
  }
  const stats = sanitizeStatsUi(src.stats);
  if (stats) out.stats = stats;
  const coachFilters = sanitizeCoachFilters(src.coachFilters);
  if (coachFilters) out.coachFilters = coachFilters;
  if (typeof src.coachQuickStartDismissed === 'boolean') {
    out.coachQuickStartDismissed = src.coachQuickStartDismissed;
  }
  if (Array.isArray(src.seenCoachTours)) {
    out.seenCoachTours = src.seenCoachTours.filter((t): t is CoachTabId => typeof t === 'string' && COACH_TAB_SET.has(t));
  }
  const coachTour = sanitizeCoachTour(src.coachTour);
  if (coachTour) out.coachTour = coachTour;
  if (typeof src.logDetailsExpanded === 'boolean') {
    out.logDetailsExpanded = src.logDetailsExpanded;
  }
  if (Array.isArray(src.seenPageTips)) {
    out.seenPageTips = src.seenPageTips.filter(
      (tab): tab is string =>
        typeof tab === 'string' && (VALID_TABS.has(tab) || (tab.startsWith('coach:') && VALID_TABS.has(tab.slice(6)))),
    );
  }
  if (typeof src.installGuideSeen === 'boolean') {
    out.installGuideSeen = src.installGuideSeen;
  }
  const gymnastTour = sanitizeGymnastTour(src.gymnastTour);
  if (gymnastTour) out.gymnastTour = gymnastTour;
  if (Array.isArray(src.seenGymnastPageTours)) {
    out.seenGymnastPageTours = src.seenGymnastPageTours.filter(
      (id): id is GymnastPageTourId => typeof id === 'string' && GYMNAST_PAGE_TOUR_IDS.has(id),
    );
  }
  return out;
}

/** Reads whitelisted UI preference keys from `kohei_ui_state`. */
export function collectUiPreferences(): PersistedUiState {
  return sanitizeUiPreferences(readUiState());
}

/** Validates and writes whitelisted UI preference keys to `kohei_ui_state`. */
export function applyUiPreferences(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  try {
    if (JSON.stringify(raw).length > MAX_UI_PREF_CHARS) return false;
  } catch {
    return false;
  }
  writeUiState(sanitizeUiPreferences(raw));
  return true;
}
