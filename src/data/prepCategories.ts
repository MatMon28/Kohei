import type { Language, PrepCategory, PrepIconId, PrepTone } from '../types';

export const BUILTIN_PREP_CATEGORIES: PrepCategory[] = [
  { id: 'conditioning', nameEn: 'Conditioning', nameIt: 'Preparazione fisica', icon: 'DUMBBELL', tone: 'COND', isBuiltin: true, order: 0 },
  { id: 'artistic_choreo', nameEn: 'Artistic & Choreo', nameIt: 'Artistica e Coreografia', icon: 'MUSIC', tone: 'HB', isBuiltin: true, order: 1 },
  { id: 'warmup', nameEn: 'Warm-up', nameIt: 'Riscaldamento', icon: 'FLAME', tone: 'DAILY', isBuiltin: true, order: 2 },
  { id: 'flexibility', nameEn: 'Flexibility', nameIt: 'Scioltezza', icon: 'STRETCH', tone: 'SR', isBuiltin: true, order: 3 },
  { id: 'injury_prevention', nameEn: 'Injury Prevention', nameIt: 'Prevenzione infortuni', icon: 'SHIELD', tone: 'PB', isBuiltin: true, order: 4 },
  { id: 'rehab', nameEn: 'Rehab', nameIt: 'Riabilitazione', icon: 'HEART_PULSE', tone: 'FX', isBuiltin: true, order: 5 },
  { id: 'other', nameEn: 'Other', nameIt: 'Altro', icon: 'LIST', tone: 'NEUTRAL', isBuiltin: true, order: 6 },
];

export const PREP_ICONS: PrepIconId[] = [
  'DUMBBELL', 'MUSIC', 'FLAME', 'STRETCH', 'SHIELD', 'HEART_PULSE', 'TIMER', 'ZAP', 'TARGET', 'LIST',
];

export const PREP_TONES: PrepTone[] = ['COND', 'FX', 'PH', 'SR', 'VT', 'PB', 'HB', 'DAILY', 'NEUTRAL'];

export function prepCategoryName(category: PrepCategory, lang: Language): string {
  return lang === 'it' && category.nameIt ? category.nameIt : category.nameEn;
}

/** Ensures all built-in categories are present and returns the list sorted by `order`. */
export function ensureBuiltinPrepCategories(categories: PrepCategory[] | undefined): PrepCategory[] {
  const existing = new Map((categories ?? []).map((c) => [c.id, c]));
  for (const builtin of BUILTIN_PREP_CATEGORIES) {
    if (!existing.has(builtin.id)) existing.set(builtin.id, { ...builtin });
  }
  return [...existing.values()].sort((a, b) => a.order - b.order);
}
