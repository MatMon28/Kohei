import { DISCIPLINE_APPARATUS } from '../data/apparatus';
import { SCHEMA_VERSION } from '../storage/migrations';
import type { BootCache } from '../storage/bootCache';
import { parseDay } from '../utils/dates';
import { DEFAULT_MONO_HUE, normalizeMonoHue, normalizeTheme } from '../utils/themes';
import type { Apparatus, AppState, Discipline, DockButton, Settings, WeekdayKey } from '../types';

export const MAX_DOCK_BUTTONS = 6;
export const DEFAULT_SESSION_MINUTES = 120;
export const DEFAULT_APPARATUS_MINUTES = 30;

/** MAG: one button per apparatus (6). WAG: one per apparatus (4). */
export const defaultDock = (discipline: Discipline): DockButton[] => [...DISCIPLINE_APPARATUS[discipline]];

export function defaultSettings(discipline: Discipline): Settings {
  return {
    theme: 'classic',
    monoHue: DEFAULT_MONO_HUE,
    colorMode: 'system',
    weekStartsOnMonday: true,
    trainingDockButtons: defaultDock(discipline),
    defaultSessionDurationMinutes: DEFAULT_SESSION_MINUTES,
    defaultApparatusDurationMinutes: {},
    lastLogPreferences: { byApparatus: {}, byTarget: {} },
  };
}

/** Dock buttons valid for the discipline, de-duplicated, at most 6. Falls back to the default when empty. */
export function normalizeDock(buttons: DockButton[] | undefined, discipline: Discipline): DockButton[] {
  const allowed = new Set<DockButton>([...DISCIPLINE_APPARATUS[discipline], 'DAILY_LOG', 'CONDITIONING']);
  const clean = [...new Set(buttons ?? [])].filter((button) => allowed.has(button)).slice(0, MAX_DOCK_BUTTONS);
  return clean.length ? clean : defaultDock(discipline);
}

/** Fills anything a stored (older or partial) settings object is missing. */
export function normalizeSettings(stored: Partial<Settings>, discipline: Discipline): Settings {
  const base = defaultSettings(discipline);
  const colorMode =
    stored.colorMode === 'light' || stored.colorMode === 'lite-dark' || stored.colorMode === 'dark' || stored.colorMode === 'system'
      ? stored.colorMode
      : base.colorMode;
  return {
    ...base,
    ...stored,
    theme: normalizeTheme(stored.theme),
    monoHue: normalizeMonoHue(stored.monoHue),
    colorMode,
    trainingDockButtons: normalizeDock(stored.trainingDockButtons, discipline),
    defaultApparatusDurationMinutes: stored.defaultApparatusDurationMinutes ?? {},
    weekdayScheduleDefaults: stored.weekdayScheduleDefaults ?? {},
    sessionNameDefaults: stored.sessionNameDefaults,
    lastLogPreferences: {
      byApparatus: stored.lastLogPreferences?.byApparatus ?? {},
      byTarget: stored.lastLogPreferences?.byTarget ?? {},
    },
  };
}

const JS_DAY_TO_WEEKDAY: WeekdayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export const weekdayKeyOf = (date: string): WeekdayKey => JS_DAY_TO_WEEKDAY[parseDay(date).getDay()];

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
  if (boot.colorMode) settings.colorMode = boot.colorMode;
  if (boot.theme) settings.theme = normalizeTheme(boot.theme);
  if (boot.monoHue) settings.monoHue = normalizeMonoHue(boot.monoHue);
  return {
    schemaVersion: SCHEMA_VERSION,
    profile: null,
    settings,
    skills: [],
    learningSkills: [],
    routines: [],
    routineAttempts: [],
    vaultAttempts: [],
    skillAttempts: [],
    conditioningLogs: [],
    dayMeta: [],
    competitions: [],
    dayPlans: [],
    weekPlans: [],
    planTemplates: [],
  };
}
