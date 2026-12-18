import { useEffect, useState } from 'react';
import { getCachedLocale, hasCachedLocale, loadLocale } from '../i18n/loader';
import type { Translations } from '../i18n/translations';
import type { Language } from '../types';

/** Reactive access to a lazily loaded locale dictionary (returns cached/fallback synchronously). */
export function useLocale(language: Language): Translations {
  const [, setVersion] = useState(0);

  useEffect(() => {
    if (hasCachedLocale(language)) return;
    let cancelled = false;
    void loadLocale(language).then(() => {
      if (!cancelled) setVersion((v) => v + 1);
    });
    return () => {
      cancelled = true;
    };
  }, [language]);

  return getCachedLocale(language);
}
