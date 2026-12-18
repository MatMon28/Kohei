import type { Language } from '../types';
import type { Translations } from './translations';

const localeCache: Partial<Record<Language, Translations>> = {};
const inFlight = new Map<Language, Promise<Translations>>();
let fallbackLocale: Translations | null = null;

/** Pre-populate a locale dictionary (used in tests and boot hydration). */
export function seedLocale(lang: Language, data: Translations): void {
  localeCache[lang] = data;
  fallbackLocale ??= data;
}

/** Whether `lang` is already available synchronously in memory. */
export function hasCachedLocale(lang: Language): boolean {
  return Boolean(localeCache[lang]);
}

/** Lazily loads the requested locale bundle and caches it. */
export function loadLocale(lang: Language): Promise<Translations> {
  const cached = localeCache[lang];
  if (cached) return Promise.resolve(cached);
  const existing = inFlight.get(lang);
  if (existing) return existing;
  const promise = (
    lang === 'it'
      ? import('./it').then((m) => m.it)
      : import('./en').then((m) => m.en)
  )
    .then((data) => {
      seedLocale(lang, data);
      return data;
    })
    .finally(() => {
      inFlight.delete(lang);
    });
  inFlight.set(lang, promise);
  return promise;
}

/** Returns the cached locale (or falls back to the loaded boot locale while another language loads). */
export function getCachedLocale(lang: Language): Translations {
  const hit = localeCache[lang] ?? localeCache.en ?? localeCache.it ?? fallbackLocale;
  if (!hit) {
    throw new Error(`Locale "${lang}" accessed before loadLocale() completed.`);
  }
  return hit;
}
