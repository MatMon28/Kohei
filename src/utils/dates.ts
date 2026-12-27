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

const WEEKDAY_LABELS_CACHE = new Map<string, readonly string[]>();
const WEEKDAY_KEY_CACHE = new Map<string, WeekdayKey>();
const FORMATTER_CACHE = new Map<string, Intl.DateTimeFormat>();

function getFormatter(key: string, loc: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  let fmt = FORMATTER_CACHE.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(loc, options);
    FORMATTER_CACHE.set(key, fmt);
  }
  return fmt;
}

export function weekdayKeyOf(date: string): WeekdayKey {
  const cached = WEEKDAY_KEY_CACHE.get(date);
  if (cached) return cached;
  const wd = JS_DAY_TO_WEEKDAY[parseDay(date).getDay()];
  if (WEEKDAY_KEY_CACHE.size > 4000) WEEKDAY_KEY_CACHE.clear();
  WEEKDAY_KEY_CACHE.set(date, wd);
  return wd;
}

export function shiftDay(key: string, days: number): string {
  const d = parseDay(key);
  d.setDate(d.getDate() + days);
  return dayKey(d);
}

/** Signed calendar-day difference (`to - from`) in whole days, DST-safe via Date.UTC. */
export function diffDays(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  const fromUtc = Date.UTC(fy, (fm || 1) - 1, fd || 1);
  const toUtc = Date.UTC(ty, (tm || 1) - 1, td || 1);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

/** Inclusive list of day keys. */
export function rangeDays(from: string, to: string): string[] {
  if (from > to) return [];
  const out: string[] = [];
  const cursor = parseDay(from);
  for (let guard = 0; guard < 800; guard += 1) {
    const k = dayKey(cursor);
    if (k > to) break;
    out.push(k);
    cursor.setDate(cursor.getDate() + 1);
  }
  return out;
}

const locale = (lang: Language) => (lang === 'it' ? 'it-IT' : 'en-GB');

export function formatDay(key: string, lang: Language, style: 'long' | 'short' | 'tiny' = 'long'): string {
  const d = parseDay(key);
  const loc = locale(lang);
  if (style === 'long') {
    const sameYear = d.getFullYear() === new Date().getFullYear();
    const fmt = getFormatter(
      `${lang}:long:${sameYear ? 'cur' : 'yr'}`,
      loc,
      { weekday: 'short', day: 'numeric', month: 'short', year: sameYear ? undefined : 'numeric' },
    );
    return fmt.format(d);
  }
  if (style === 'short') {
    return getFormatter(`${lang}:short`, loc, { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
  }
  return getFormatter(`${lang}:tiny`, loc, { day: 'numeric', month: 'numeric' }).format(d);
}

export function formatMonth(year: number, month: number, lang: Language): string {
  return getFormatter(`${lang}:month`, locale(lang), { month: 'long', year: 'numeric' }).format(new Date(year, month, 1));
}

/** Formats a week range without the year (e.g. "15 Jun – 21 Jun" / "15 giu – 21 giu"). */
export function formatWeekRange(startKey: string, endKey: string, lang: Language): string {
  const fmt = getFormatter(`${lang}:dayMonth`, locale(lang), { day: 'numeric', month: 'short' });
  return `${fmt.format(parseDay(startKey))} – ${fmt.format(parseDay(endKey))}`;
}

export interface PlanDayCardDateParts {
  /** Day of month without leading zero, e.g. `"21"` or `"4"`. */
  dayNumber: string;
  /** Localized full weekday name with capitalized first letter, e.g. `"Monday"` / `"Mercoledì"`. */
  weekdayName: string;
}

/** Formats a day key for Plan day cards (`{ dayNumber, weekdayName }` without month). */
export function formatPlanDayCardDate(key: string, lang: Language): PlanDayCardDateParts {
  const d = parseDay(key);
  const loc = locale(lang);
  const rawWeekday = getFormatter(`${lang}:weekdayLong`, loc, { weekday: 'long' }).format(d);
  const weekdayName = rawWeekday ? rawWeekday.charAt(0).toLocaleUpperCase(loc) + rawWeekday.slice(1) : rawWeekday;
  return {
    dayNumber: String(d.getDate()),
    weekdayName,
  };
}

/** Narrow weekday initials starting on Monday or Sunday. */
export function weekdayLabels(lang: Language, mondayFirst: boolean): string[] {
  const cacheKey = `${lang}:${mondayFirst ? '1' : '0'}`;
  let cached = WEEKDAY_LABELS_CACHE.get(cacheKey);
  if (!cached) {
    const fmt = getFormatter(`${lang}:weekdayNarrow`, locale(lang), { weekday: 'narrow' });
    const base = new Date(2024, 0, mondayFirst ? 1 : 7); // 1 Jan 2024 is a Monday
    cached = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      return fmt.format(d);
    });
    WEEKDAY_LABELS_CACHE.set(cacheKey, cached);
  }
  return cached.slice();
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
