import { DISCIPLINE_APPARATUS } from '../data/apparatus';
import { ALL_COACH_WIDGETS, BUILTIN_COACH_CATEGORIES, DEFAULT_COACH_SETTINGS } from '../data/coachDefaults';
import { BUILTIN_PREP_CATEGORIES, sortPrepCategories } from '../data/prepCategories';
import { SCHEMA_VERSION } from '../storage/migrations';
import { normalizeTabataConfig } from '../storage/focusSession';
import { createEmptyEntityArrays } from '../storage/storeRegistry';
import type { BootCache } from '../storage/bootCache';
import { isValidCoachPin, isValidCoachSecretHash } from '../utils/coachPin';
import { weekdayKeyOf } from '../utils/dates';
import { PREP_PLAN_MODES } from '../utils/prep';
import { DEFAULT_MONO_HUE, normalizeMonoHue, normalizeTheme } from '../utils/themes';
import type { Apparatus, AppState, CoachGroupModeSettings, CoachSettings, CoachWidgetId, Discipline, DockButton, FocusModeSettings, FocusWidgetId, GymnastProfile, PrepPlanMode, Settings } from '../types';

export const MAX_DOCK_BUTTONS = 6;
const DEFAULT_SESSION_MINUTES = 120;
const DEFAULT_APPARATUS_MINUTES = 30;
const DEFAULT_VISIBLE_PREP_CATEGORIES = ['conditioning'];
export const DEFAULT_FOCUS_TIMER_PRESETS = [30, 60, 120, 300];
export const DEFAULT_FOCUS_WIDGETS: FocusWidgetId[] = ['timer', 'counter', 'challenge'];

const VALID_FOCUS_WIDGETS = new Set<FocusWidgetId>(DEFAULT_FOCUS_WIDGETS);

export function normalizeFocusModeSettings(stored?: Partial<FocusModeSettings>): FocusModeSettings {
  const enabledWidgets = Array.isArray(stored?.enabledWidgets)
    ? [...new Set(stored.enabledWidgets.filter((w): w is FocusWidgetId => VALID_FOCUS_WIDGETS.has(w)))]
    : [...DEFAULT_FOCUS_WIDGETS];
  return {
    enabledWidgets,
    hideDockInFull: stored?.hideDockInFull ?? true,
    androidPinScreen: Boolean(stored?.androidPinScreen),
    androidDnd: Boolean(stored?.androidDnd),
  };
}

export function isGoldAllieveProfile(
  profile?: Pick<GymnastProfile, 'discipline' | 'category' | 'track' | 'goldProgram'> | null,
): boolean {
  return Boolean(
    profile &&
    profile.discipline === 'WAG' &&
    (profile.track ?? 'GOLD') === 'GOLD' &&
    profile.category === 'ALLIEVE' &&
    (profile.goldProgram === 'BASE' || profile.goldProgram === 'AVANZATO'),
  );
}

export function isGamGoldAllieviProfile(
  profile?: Pick<GymnastProfile, 'discipline' | 'category' | 'track' | 'gamGoldLevel'> | null,
): boolean {
  return Boolean(
    profile &&
    profile.discipline === 'MAG' &&
    (profile.track ?? 'GOLD') === 'GOLD' &&
    profile.category === 'ALLIEVE' &&
    Boolean(profile.gamGoldLevel),
  );
}

export function isGamSilverProfile(
  profile?: Pick<GymnastProfile, 'discipline' | 'track' | 'gamSilverLevel'> | null,
): boolean {
  return Boolean(
    profile &&
    profile.discipline === 'MAG' &&
    profile.track === 'SILVER' &&
    Boolean(profile.gamSilverLevel),
  );
}

export function shouldShowMiniTrampoline(
  profile?: Pick<GymnastProfile, 'discipline' | 'track' | 'gamSilverLevel'> | null,
): boolean {
  return Boolean(
    profile &&
    profile.discipline === 'MAG' &&
    profile.track === 'SILVER' &&
    (profile.gamSilverLevel === 'LA' || profile.gamSilverLevel === 'LB' || profile.gamSilverLevel === 'LC'),
  );
}

/**
 * MAG: 6 apparatus (excl. SB and MT by default; when `showMiniTrampoline` is true for Silver LA-LC, includes MT instead of SR).
 * WAG: 4 apparatus (excl. SB).
 */
export const defaultDock = (discipline: Discipline, showMiniTrampoline = false): DockButton[] => {
  if (discipline === 'MAG' && showMiniTrampoline) {
    return DISCIPLINE_APPARATUS.MAG.filter((ap) => ap !== 'SB' && ap !== 'SR');
  }
  return DISCIPLINE_APPARATUS[discipline].filter((ap) => ap !== 'SB' && ap !== 'MT');
};

const defaultPrepDock = (validCategoryIds?: string[]): string[] => {
  if (validCategoryIds && validCategoryIds.length > 0) {
    return validCategoryIds.slice(0, MAX_DOCK_BUTTONS);
  }
  return sortPrepCategories(BUILTIN_PREP_CATEGORIES).slice(0, MAX_DOCK_BUTTONS).map((c) => c.id);
};

function normalizePrepDock(buttons: string[] | undefined, validCategoryIds?: string[]): string[] {
  const validCats = new Set<string>(validCategoryIds ?? BUILTIN_PREP_CATEGORIES.map((c) => c.id));
  const clean = [...new Set((buttons ?? []).filter((id) => validCats.has(id)))].slice(0, MAX_DOCK_BUTTONS);
  return clean.length ? clean : defaultPrepDock(validCategoryIds);
}

const VALID_COACH_WIDGETS = new Set<CoachWidgetId>(ALL_COACH_WIDGETS);

export function normalizeCoachGroupModeSettings(stored?: Partial<CoachGroupModeSettings>): CoachGroupModeSettings {
  const pinHash =
    typeof stored?.pinHash === 'string' && isValidCoachSecretHash(stored.pinHash)
      ? stored.pinHash
      : undefined;
  const legacyPin =
    !pinHash && typeof stored?.pin === 'string' && isValidCoachPin(stored.pin)
      ? stored.pin
      : undefined;
  const recoveryQuestion =
    typeof stored?.recoveryQuestion === 'string' ? stored.recoveryQuestion.trim().slice(0, 160) : '';
  const recoveryAnswerHash =
    typeof stored?.recoveryAnswerHash === 'string' && isValidCoachSecretHash(stored.recoveryAnswerHash)
      ? stored.recoveryAnswerHash
      : undefined;
  const hasRecovery = Boolean(recoveryQuestion && recoveryAnswerHash);
  const lastGroupId = typeof stored?.lastGroupId === 'string' && stored.lastGroupId ? stored.lastGroupId : undefined;
  return {
    ...(pinHash ? { pinHash } : legacyPin ? { pin: legacyPin } : {}),
    ...(hasRecovery ? { recoveryQuestion, recoveryAnswerHash } : {}),
    lockApparatusTab: stored?.lockApparatusTab ?? true,
    ...(stored?.hideApparatusTab ? { hideApparatusTab: true } : {}),
    ...(stored?.hideStatsTab ? { hideStatsTab: true } : {}),
    keepScreenAwake: stored?.keepScreenAwake ?? true,
    androidPinScreen: Boolean(stored?.androidPinScreen),
    ...(lastGroupId ? { lastGroupId } : {}),
  };
}

export function normalizeCoachSettings(stored?: Partial<CoachSettings>): CoachSettings {
  const enabledWidgets = Array.isArray(stored?.enabledWidgets)
    ? [...new Set(stored.enabledWidgets.filter((w): w is CoachWidgetId => VALID_COACH_WIDGETS.has(w)))]
    : [...DEFAULT_COACH_SETTINGS.enabledWidgets];
  const defaultBlockMinutes =
    typeof stored?.defaultBlockMinutes === 'number' && Number.isFinite(stored.defaultBlockMinutes) && stored.defaultBlockMinutes >= 5
      ? Math.round(stored.defaultBlockMinutes)
      : DEFAULT_COACH_SETTINGS.defaultBlockMinutes;
  const lastSplitCount =
    typeof stored?.lastSplitCount === 'number' && Number.isFinite(stored.lastSplitCount) && stored.lastSplitCount >= 2
      ? Math.round(stored.lastSplitCount)
      : undefined;
  const groupMode = stored?.groupMode ? normalizeCoachGroupModeSettings(stored.groupMode) : undefined;
  return {
    enabledWidgets,
    defaultBlockMinutes,
    ...(lastSplitCount !== undefined ? { lastSplitCount } : {}),
    ...(stored?.showAthleteNotesOnTile === false ? { showAthleteNotesOnTile: false } : {}),
    ...(groupMode ? { groupMode } : {}),
  };
}

export function defaultSettings(discipline: Discipline, showStrapBar = false, showMiniTrampoline = false): Settings {
  const hiddenApparatus: Apparatus[] = [];
  if (!showStrapBar) hiddenApparatus.push('SB');
  if (discipline === 'MAG' && !showMiniTrampoline) hiddenApparatus.push('MT');
  return {
    theme: 'classic',
    monoHue: DEFAULT_MONO_HUE,
    colorMode: 'light',
    animationStyle: 'normal',
    hapticsEnabled: true,
    weekStartsOnMonday: true,
    trainingDockButtons: defaultDock(discipline, showMiniTrampoline),
    prepDockButtons: defaultPrepDock(),
    hiddenPrepCategories: [],
    recentPrepCategories: [],
    recentPrepModes: [],
    visiblePrepCategories: [...DEFAULT_VISIBLE_PREP_CATEGORIES],
    hiddenApparatus,
    showDailyLog: true,
    trainingTileLayout: 'GRID',
    defaultSessionDurationMinutes: DEFAULT_SESSION_MINUTES,
    defaultApparatusDurationMinutes: {},
    lastLogPreferences: { byApparatus: {}, byTarget: {} },
    focusTimerPresets: [...DEFAULT_FOCUS_TIMER_PRESETS],
    focusTabataPresets: [],
    focusMode: normalizeFocusModeSettings(),
    coach: normalizeCoachSettings(),
    coachMusicPageEnabled: true,
    coachGymnastMusicOrder: {},
    planBlockTapBehavior: 'ADD',
  };
}

/** Dock buttons valid for the discipline, de-duplicated, at most 6. Falls back to the default when empty. */
export function normalizeDock(buttons: Array<DockButton | 'CONDITIONING'> | undefined, discipline: Discipline, validCategoryIds?: string[]): DockButton[] {
  const allowedApparatus = new Set<string>(DISCIPLINE_APPARATUS[discipline]);
  const validCats = new Set<string>(validCategoryIds ?? BUILTIN_PREP_CATEGORIES.map((c) => c.id));
  const mapped: DockButton[] = [];
  for (const raw of buttons ?? []) {
    const button = raw === 'CONDITIONING' ? 'PREP:conditioning' : raw;
    if (button === 'DAILY_LOG' || allowedApparatus.has(button)) {
      mapped.push(button as DockButton);
    } else if (button.startsWith('PREP:')) {
      const catId = button.slice(5);
      if (validCats.has(catId)) mapped.push(button);
    }
  }
  const clean = [...new Set(mapped)].slice(0, MAX_DOCK_BUTTONS);
  return clean.length ? clean : defaultDock(discipline);
}

/** Fills anything a stored (older or partial) settings object is missing. */
export function normalizeSettings(stored: Partial<Settings>, discipline: Discipline, validCategoryIds?: string[]): Settings {
  const base = defaultSettings(discipline);
  const colorMode =
    stored.colorMode === 'lite-dark' || stored.colorMode === 'dark' || stored.colorMode === 'system'
      ? stored.colorMode
      : 'light';
  const allowedApparatus = new Set<string>(DISCIPLINE_APPARATUS[discipline]);
  const validCats = new Set<string>(validCategoryIds ?? BUILTIN_PREP_CATEGORIES.map((c) => c.id));
  const visiblePrepCategories = Array.isArray(stored.visiblePrepCategories)
    ? [...new Set(stored.visiblePrepCategories.filter((id) => validCats.has(id)))]
    : [...DEFAULT_VISIBLE_PREP_CATEGORIES];
  const hiddenApparatus = Array.isArray(stored.hiddenApparatus)
    ? [...new Set(stored.hiddenApparatus.filter((ap) => allowedApparatus.has(ap)))]
    : [...(base.hiddenApparatus ?? [])];
  const showDailyLog = stored.showDailyLog ?? true;
  const trainingTileLayout =
    stored.trainingTileLayout === 'LIST' || stored.trainingTileLayout === 'EXPANDED'
      ? stored.trainingTileLayout
      : 'GRID';
  const focusTimerPresets = Array.isArray(stored.focusTimerPresets)
    ? [...new Set(stored.focusTimerPresets.filter((n) => typeof n === 'number' && Number.isFinite(n) && n > 0).map((n) => Math.round(n)))]
    : [...DEFAULT_FOCUS_TIMER_PRESETS];
  const focusTabataPresets = Array.isArray(stored.focusTabataPresets)
    ? stored.focusTabataPresets.filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string')
    : [];
  const allowedModes = new Set<PrepPlanMode>(PREP_PLAN_MODES);
  const prepDockButtons = normalizePrepDock(stored.prepDockButtons, validCategoryIds);
  const hiddenPrepCategories = Array.isArray(stored.hiddenPrepCategories)
    ? [...new Set(stored.hiddenPrepCategories.filter((id) => validCats.has(id)))]
    : [];
  const recentPrepCategories = Array.isArray(stored.recentPrepCategories)
    ? [...new Set(stored.recentPrepCategories.filter((id) => validCats.has(id)))]
    : [];
  const recentPrepModes = Array.isArray(stored.recentPrepModes)
    ? [...new Set(stored.recentPrepModes.filter((m): m is PrepPlanMode => allowedModes.has(m)))]
    : [];
  const sorenessAreas = Array.isArray(stored.sorenessAreas)
    ? [...new Set(stored.sorenessAreas.filter((a): a is string => typeof a === 'string').map((a) => a.trim()).filter(Boolean))]
    : undefined;
  const recentSorenessAreas = Array.isArray(stored.recentSorenessAreas)
    ? [...new Set(stored.recentSorenessAreas.filter((a): a is string => typeof a === 'string').map((a) => a.trim()).filter(Boolean))]
    : [];
  return {
    ...base,
    ...stored,
    theme: normalizeTheme(stored.theme),
    monoHue: normalizeMonoHue(stored.monoHue),
    colorMode,
    animationStyle: stored.animationStyle === 'fast' ? 'fast' : 'normal',
    hapticsEnabled: stored.hapticsEnabled !== false,
    trainingDockButtons: normalizeDock(stored.trainingDockButtons, discipline, validCategoryIds),
    prepDockButtons,
    hiddenPrepCategories,
    recentPrepCategories,
    recentPrepModes,
    visiblePrepCategories,
    hiddenApparatus,
    showDailyLog,
    trainingTileLayout,
    sorenessAreas,
    recentSorenessAreas,
    defaultApparatusDurationMinutes: stored.defaultApparatusDurationMinutes ?? {},
    weekdayScheduleDefaults: stored.weekdayScheduleDefaults ?? {},
    sessionNameDefaults: stored.sessionNameDefaults,
    lastLogPreferences: {
      byApparatus: stored.lastLogPreferences?.byApparatus ?? {},
      byTarget: stored.lastLogPreferences?.byTarget ?? {},
      byPrepCategory: stored.lastLogPreferences?.byPrepCategory ?? {},
    },
    focusTimerPresets,
    focusTabataPresets,
    focusLastTabataConfig: normalizeTabataConfig(stored.focusLastTabataConfig),
    lastPrepExerciseDefaults:
      stored.lastPrepExerciseDefaults && typeof stored.lastPrepExerciseDefaults === 'object'
        ? stored.lastPrepExerciseDefaults
        : undefined,
    focusMode: normalizeFocusModeSettings(stored.focusMode),
    coach: normalizeCoachSettings(stored.coach),
    planBlockTapBehavior: stored.planBlockTapBehavior === 'TOGGLE' ? 'TOGGLE' : 'ADD',
    coachMusicPageEnabled: stored.coachMusicPageEnabled ?? true,
    pageOrder: Array.isArray(stored.pageOrder) ? stored.pageOrder : undefined,
    hiddenPages: (() => {
      const baseHidden = Array.isArray(stored.hiddenPages) ? [...stored.hiddenPages] : [];
      if (stored.coachMusicPageEnabled === false && !baseHidden.includes('music')) {
        baseHidden.push('music');
      }
      return baseHidden;
    })(),
    coachGymnastMusicOrder:
      stored.coachGymnastMusicOrder && typeof stored.coachGymnastMusicOrder === 'object'
        ? stored.coachGymnastMusicOrder
        : {},
    lastBackupAt: typeof stored.lastBackupAt === 'string' && stored.lastBackupAt ? stored.lastBackupAt : undefined,
    backupReminderDismissedAt: typeof stored.backupReminderDismissedAt === 'string' && stored.backupReminderDismissedAt ? stored.backupReminderDismissedAt : undefined,
  };
}

export { weekdayKeyOf };

export function weekdayDefaultMinutes(settings: Settings, date: string): number {
  const entry = settings.weekdayScheduleDefaults?.[weekdayKeyOf(date)];
  if (entry?.mode === 'CUSTOM' && typeof entry.customMinutes === 'number' && entry.customMinutes > 0) {
    return entry.customMinutes;
  }
  return settings.defaultSessionDurationMinutes;
}

export function isWeekdayDefaultRest(settings: Settings, date: string): boolean {
  return Boolean(settings.weekdayScheduleDefaults?.[weekdayKeyOf(date)]?.isRest);
}

export const apparatusMinutes = (settings: Settings, apparatus: Apparatus): number =>
  settings.defaultApparatusDurationMinutes[apparatus] ?? DEFAULT_APPARATUS_MINUTES;

/** State before onboarding. The bootstrap cache only pre-selects the style, the Mono hue and the colour mode. */
export function emptyState(boot: BootCache = {}): AppState {
  const settings = defaultSettings('MAG');
  if (boot.colorMode === 'light' || boot.colorMode === 'lite-dark' || boot.colorMode === 'dark' || boot.colorMode === 'system') {
    settings.colorMode = boot.colorMode;
  }
  if (boot.theme) settings.theme = normalizeTheme(boot.theme);
  if (boot.monoHue) settings.monoHue = normalizeMonoHue(boot.monoHue);
  if (boot.animationStyle === 'fast' || boot.animationStyle === 'normal') {
    settings.animationStyle = boot.animationStyle;
  }
  return {
    schemaVersion: SCHEMA_VERSION,
    profile: null,
    settings,
    ...createEmptyEntityArrays(),
    prepCategories: BUILTIN_PREP_CATEGORIES.map((c) => ({ ...c })),
    coachCategories: BUILTIN_COACH_CATEGORIES.map((c) => ({ ...c })),
  };
}
