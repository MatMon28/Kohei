import type { Language, PrepCategory, PrepIconId, PrepTone } from '../types';

export const PREP_TONE_ORDER: PrepTone[] = ['FX', 'COND', 'SR', 'HB', 'PH', 'VT', 'PB', 'DAILY', 'CORAL', 'INDIGO', 'LIME', 'MAGENTA', 'NEUTRAL'];

export const BUILTIN_PREP_CATEGORIES: PrepCategory[] = [
  { id: 'warmup', nameEn: 'Warm-up', nameIt: 'Riscaldamento', icon: 'FLAME', tone: 'FX', isBuiltin: true, order: 0 },
  { id: 'conditioning', nameEn: 'Conditioning', nameIt: 'Preparazione fisica', icon: 'DUMBBELL', tone: 'COND', isBuiltin: true, order: 1 },
  { id: 'flexibility', nameEn: 'Flexibility', nameIt: 'Scioltezza', icon: 'STRETCH', tone: 'SR', isBuiltin: true, order: 2 },
  { id: 'artistic_choreo', nameEn: 'Artistic & Choreo', nameIt: 'Artistica e Coreografia', icon: 'MUSIC', tone: 'HB', isBuiltin: true, order: 3 },
  { id: 'rehab', nameEn: 'Rehab', nameIt: 'Riabilitazione', icon: 'HEART_PULSE', tone: 'PH', isBuiltin: true, order: 4 },
  { id: 'injury_prevention', nameEn: 'Injury Prevention', nameIt: 'Prevenzione infortuni', icon: 'SHIELD', tone: 'PB', isBuiltin: true, order: 5 },
  { id: 'other', nameEn: 'Other', nameIt: 'Altro', icon: 'LIST', tone: 'NEUTRAL', isBuiltin: true, order: 6 },
];

export const PREP_ICONS: PrepIconId[] = [
  'DUMBBELL', 'MUSIC', 'FLAME', 'STRETCH', 'SHIELD', 'HEART_PULSE', 'TIMER', 'ZAP', 'TARGET', 'LIST',
];

export const PREP_TONES: PrepTone[] = PREP_TONE_ORDER;

export function prepCategoryName(category: PrepCategory, lang: Language): string {
  return lang === 'it' && category.nameIt ? category.nameIt : category.nameEn;
}

/** Sorts Prep categories in canonical colour-spectrum order (`PREP_TONE_ORDER`), breaking ties by `order` and name. */
export function sortPrepCategories(categories: PrepCategory[]): PrepCategory[] {
  return [...categories].sort((a, b) => {
    const toneA = PREP_TONE_ORDER.indexOf(a.tone);
    const toneB = PREP_TONE_ORDER.indexOf(b.tone);
    const rankA = toneA === -1 ? PREP_TONE_ORDER.length : toneA;
    const rankB = toneB === -1 ? PREP_TONE_ORDER.length : toneB;
    if (rankA !== rankB) return rankA - rankB;
    if (a.order !== b.order) return a.order - b.order;
    return a.nameEn.localeCompare(b.nameEn);
  });
}

/** Ensures all built-in categories are present and returns the list sorted in canonical colour order. */
export function ensureBuiltinPrepCategories(categories: PrepCategory[] | undefined): PrepCategory[] {
  const existing = new Map((categories ?? []).map((c) => [c.id, c]));
  for (const builtin of BUILTIN_PREP_CATEGORIES) {
    if (!existing.has(builtin.id)) existing.set(builtin.id, { ...builtin });
  }
  return sortPrepCategories([...existing.values()]);
}
