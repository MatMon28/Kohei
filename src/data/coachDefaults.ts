import type { CoachCategory, CoachPlace, CoachSettings, CoachWidgetId, Language, PrepTone } from '../types';

export const BUILTIN_COACH_CATEGORIES: CoachCategory[] = [
  { id: 'senior', name: 'Senior', isBuiltin: true, order: 0 },
  { id: 'junior', name: 'Junior', isBuiltin: true, order: 1 },
];

export const COACH_TONES: PrepTone[] = ['FX', 'PH', 'SR', 'VT', 'PB', 'HB', 'COND', 'DAILY', 'CORAL', 'INDIGO', 'LIME', 'MAGENTA', 'NEUTRAL'];

export const ALL_COACH_WIDGETS: CoachWidgetId[] = ['timer1', 'timer2', 'counter', 'challenge'];

export const DEFAULT_COACH_SETTINGS: CoachSettings = {
  enabledWidgets: [...ALL_COACH_WIDGETS],
  defaultBlockMinutes: 30,
};

export function ensureBuiltinCoachCategories(list?: CoachCategory[]): CoachCategory[] {
  const existing = Array.isArray(list) ? list : [];
  const byId = new Map(existing.map((c) => [c.id, c]));
  for (const builtin of BUILTIN_COACH_CATEGORIES) {
    if (!byId.has(builtin.id)) {
      byId.set(builtin.id, { ...builtin });
    }
  }
  return [...byId.values()].sort((a, b) => a.order - b.order);
}

export function defaultCoachPlaces(lang: Language): CoachPlace[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'place_main',
      name: lang === 'it' ? 'Palestra Principale' : 'Main Gym',
      tone: 'FX',
      order: 0,
      updatedAt: now,
    },
    {
      id: 'place_pit',
      name: lang === 'it' ? 'Zona Buca' : 'Pit Area',
      tone: 'VT',
      order: 1,
      updatedAt: now,
    },
  ];
}
