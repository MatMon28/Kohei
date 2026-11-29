/** Case- and accent-insensitive key, so "Rondata" matches "rondàta" and EN / IT names share one search. */
export function normalize(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/** True when every word of the query appears in at least one of the candidate texts. */
export function matches(query: string, ...texts: Array<string | undefined>): boolean {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = texts.filter(Boolean).map((text) => normalize(text!)).join(' \u0000 ');
  return words.every((word) => hay.includes(word));
}

export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? ''));
}

/** Parses "13,45" and "13.45"; empty or invalid -> undefined. */
export function parseNum(text: string): number | undefined {
  const cleaned = text.replace(',', '.').trim();
  if (!cleaned || cleaned === '-' || cleaned === '+') return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : undefined;
}

export const round3 = (n: number): number => Math.round(n * 1000) / 1000;

/**
 * D-scores and values trim trailing zeros to at least one decimal (4.6, 13.466).
 * `fixed` forces that many decimals: competition scores are always shown with three (12.400).
 */
export function formatScore(n: number | undefined, lang: 'en' | 'it' = 'en', fixed?: number): string {
  if (n === undefined || Number.isNaN(n)) return '–';
  const text = fixed !== undefined ? round3(n).toFixed(fixed) : round3(n).toFixed(3).replace(/0{1,2}$/, '');
  return lang === 'it' ? text.replace('.', ',') : text;
}
