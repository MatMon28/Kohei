import { describe, expect, it } from 'vitest';
import { translations } from '../src/i18n/translations';
import { sorenessAreaLabel } from '../src/utils/stats';

describe('sorenessAreaLabel', () => {
  it('returns localized labels for built-in keys and falls back to raw text for custom body parts', () => {
    expect(sorenessAreaLabel('WRISTS', translations.en.areas)).toBe('Wrists');
    expect(sorenessAreaLabel('WRISTS', translations.it.areas)).toBe('Polsi');
    expect(sorenessAreaLabel('Left bicep', translations.en.areas)).toBe('Left bicep');
    expect(sorenessAreaLabel('Polpaccio sx', translations.it.areas)).toBe('Polpaccio sx');
  });
});
