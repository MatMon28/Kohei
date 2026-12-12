import type { Language, WeekdayKey } from '../types';

const JS_DAY_TO_WEEKDAY: WeekdayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

const pad = (n: number) => String(n).padStart(2, '0');

/** Local `YYYY-MM-DD` day key. */
export const dayKey = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayKey = (): string => dayKey(new Date());

export function parseDay(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export const weekdayKeyOf = (date: string): WeekdayKey => JS_DAY_TO_WEEKDAY[parseDay(date).getDay()];

export function shiftDay(key: string, days: number): string {
  const d = parseDay(key);
  d.setDate(d.getDate() + days);
  return dayKey(d);
}

/** Inclusive list of day keys. */
export function rangeDays(from: string, to: string): string[] {
  const out: string[] = [];
  for (let k = from, guard = 0; k <= to && guard < 800; k = shiftDay(k, 1), guard += 1) out.push(k);
  return out;
}

const locale = (lang: Language) => (lang === 'it' ? 'it-IT' : 'en-GB');

export function formatDay(key: string, lang: Language, style: 'long' | 'short' | 'tiny' = 'long'): string {
  const d = parseDay(key);
  const opts: Intl.DateTimeFormatOptions = style === 'long'
    ? { weekday: 'short', day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }
    : style === 'short' ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'numeric' };
  return new Intl.DateTimeFormat(locale(lang), opts).format(d);
}

export function formatMonth(year: number, month: number, lang: Language): string {
  return new Intl.DateTimeFormat(locale(lang), { month: 'long', year: 'numeric' }).format(new Date(year, month, 1));
}

/** Narrow weekday initials starting on Monday or Sunday. */
export function weekdayLabels(lang: Language, mondayFirst: boolean): string[] {
  const base = new Date(2024, 0, mondayFirst ? 1 : 7); // 1 Jan 2024 is a Monday
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    return new Intl.DateTimeFormat(locale(lang), { weekday: 'narrow' }).format(d);
  });
}

/** `HH:mm` of an ISO timestamp, in local time. */
export function timeOf(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '--:--' : `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** ISO timestamp for a local day key + `HH:mm`. */
export function isoAt(day: string, time: string): string {
  const d = parseDay(day);
  const [h, m] = time.split(':').map(Number);
  d.setHours(h || 0, m || 0, 0, 0);
  return d.toISOString();
}

/** "Now" placed on the given diary day (so logging on a past day keeps a sensible clock time). */
export function nowOn(day: string): string {
  const now = new Date();
  if (dayKey(now) === day) return now.toISOString();
  const d = parseDay(day);
  d.setHours(now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds());
  return d.toISOString();
}

export interface DateRange {
  from?: string;
  to?: string;
}

export function normalizeDateRange(range?: DateRange): DateRange | undefined {
  if (!range) return undefined;
  const from = range.from?.trim() || undefined;
  const to = range.to?.trim() || undefined;
  if (!from && !to) return undefined;
  if (from && to && from > to) return { from: to, to: from };
  return { ...(from ? { from } : {}), ...(to ? { to } : {}) };
}

export function isDateInRange(date: string, range?: DateRange): boolean {
  const norm = normalizeDateRange(range);
  if (!norm) return true;
  if (norm.from && date < norm.from) return false;
  if (norm.to && date > norm.to) return false;
  return true;
}

export function formatDateTime(iso: string, lang: Language): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat(locale(lang), { dateStyle: 'medium', timeStyle: 'short' }).format(parsed);
}

export function formatMinutes(total: number, minLabel = 'min'): string {
  const safe = Math.max(0, Math.round(total));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (!h) return `${m} ${minLabel}`;
  return m > 0 ? `${h}h ${pad(m)} ${minLabel}` : `${h}h`;
}
