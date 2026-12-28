import type { CoachCompetition, CoachCompetitionStatus } from '../types';
import { getCompetitionCountdown } from './itemStats';
import { fmt } from './search';

export interface CoachCompetitionCountdownLabels {
  today: string;
  daysLeftOne: string;
  daysLeft: string;
  weeksShort: string;
  weeksDaysShort: string;
}

const NEXT_STATUS: Record<CoachCompetitionStatus, CoachCompetitionStatus> = {
  COMPETING: 'MAYBE',
  MAYBE: 'RESERVE',
  RESERVE: 'COMPETING',
};

export function nextCoachCompetitionStatus(status: CoachCompetitionStatus): CoachCompetitionStatus {
  return NEXT_STATUS[status];
}

export function getGroupCompetitionsForDate(
  competitions: readonly CoachCompetition[] | undefined,
  groupId: string,
  date: string,
): CoachCompetition[] {
  if (!competitions || competitions.length === 0) return [];
  return competitions
    .filter((c) => c.groupId === groupId && c.date === date)
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

export function hasCompetitionCancellingTraining(
  competitions: readonly CoachCompetition[] | undefined,
  groupId: string,
  date: string,
): boolean {
  return Boolean(
    competitions?.some((c) => c.groupId === groupId && c.date === date && Boolean(c.cancelGroupTraining)),
  );
}

export function partitionCoachCompetitions(
  competitions: readonly CoachCompetition[],
  groupId: string,
  referenceDate: string,
): { upcoming: CoachCompetition[]; past: CoachCompetition[] } {
  const upcoming: CoachCompetition[] = [];
  const past: CoachCompetition[] = [];
  for (const competition of competitions) {
    if (competition.groupId !== groupId) continue;
    if (competition.date >= referenceDate) {
      upcoming.push(competition);
    } else {
      past.push(competition);
    }
  }
  upcoming.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
  past.sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));
  return { upcoming, past };
}

/**
 * Plain countdown text relative to `referenceDate` (no "in" prefix).
 * Returns `labels.today` on competition day, `"1 day"` / `"{n} days"` (plus `" · {w}w"` / `" · {w}w {d}d"` when weeks > 0) for future dates, or `null` for past dates.
 */
export function formatCoachCompetitionCountdown(
  meetDate: string,
  referenceDate: string,
  labels: CoachCompetitionCountdownLabels,
): string | null {
  const { phase, daysLeft, weeks, remDays } = getCompetitionCountdown(meetDate, referenceDate);
  if (phase === 'TODAY') return labels.today;
  if (phase === 'PAST') return null;

  const daysText = daysLeft === 1 ? labels.daysLeftOne : fmt(labels.daysLeft, { n: daysLeft });
  if (weeks > 0) {
    const weeksText = remDays > 0
      ? fmt(labels.weeksDaysShort, { w: weeks, d: remDays })
      : fmt(labels.weeksShort, { w: weeks });
    return `${daysText} · ${weeksText}`;
  }
  return daysText;
}
