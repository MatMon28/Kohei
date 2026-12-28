import type { CoachAthlete, CoachGroup, CoachNote, DailyNote, TrainingDayMeta } from '../types';
import { dayKey, isDateInRange } from './dates';

export const LEGACY_DAILY_NOTE_ID = '__legacy_day_note__';

export type NotesPeriodMode = 'ALL' | 'DAY' | 'MONTH' | 'CUSTOM';

export interface NotesPeriodFilterState {
  mode: NotesPeriodMode;
  dayDate: string;
  monthYear: number;
  monthIndex: number;
  customFrom: string;
  customTo: string;
}

export interface ResolvedCoachNoteTarget {
  kind: 'GROUP' | 'SUBGROUP' | 'ATHLETE';
  label: string;
  tone: string;
}

function comparePinnedThenDateLogged(a: DailyNote, b: DailyNote): number {
  const pinnedDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
  if (pinnedDiff !== 0) return pinnedDiff;
  return b.date.localeCompare(a.date) || b.loggedAt.localeCompare(a.loggedAt);
}

export function matchesNotesPeriod(date: string, filter: NotesPeriodFilterState): boolean {
  if (filter.mode === 'ALL') return true;
  if (filter.mode === 'DAY') return date === filter.dayDate;
  if (filter.mode === 'MONTH') {
    const first = dayKey(new Date(filter.monthYear, filter.monthIndex, 1));
    const last = dayKey(new Date(filter.monthYear, filter.monthIndex + 1, 0));
    return date >= first && date <= last;
  }
  return isDateInRange(date, { from: filter.customFrom, to: filter.customTo });
}

export function resolveCoachNoteTarget(
  note: CoachNote,
  group: CoachGroup | undefined,
  athleteMap: ReadonlyMap<string, CoachAthlete>,
  fallbackDeletedLabel: string,
): ResolvedCoachNoteTarget {
  if (note.athleteId) {
    return {
      kind: 'ATHLETE',
      label: athleteMap.get(note.athleteId)?.name ?? fallbackDeletedLabel,
      tone: 'SR',
    };
  }
  if (note.subgroupId && group) {
    const sg = group.subgroups.find((s) => s.id === note.subgroupId);
    if (sg) {
      return { kind: 'SUBGROUP', label: sg.name, tone: group.tone };
    }
    return { kind: 'GROUP', label: group.name, tone: group.tone };
  }
  return {
    kind: 'GROUP',
    label: group?.name ?? fallbackDeletedLabel,
    tone: group?.tone ?? 'NEUTRAL',
  };
}

export function getVisibleCoachNotesForDate(
  notes: CoachNote[],
  group: CoachGroup,
  groupAthleteIds: ReadonlySet<string>,
  selectedDate: string,
  showAthleteNotes: boolean,
): CoachNote[] {
  return notes
    .filter((n) => {
      const belongsToGroup =
        n.groupId === group.id || (!n.groupId && Boolean(n.athleteId && groupAthleteIds.has(n.athleteId)));
      if (!belongsToGroup) return false;
      if (!showAthleteNotes && Boolean(n.athleteId)) return false;
      return n.date === selectedDate || (Boolean(n.pinned) && n.date <= selectedDate);
    })
    .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.loggedAt.localeCompare(a.loggedAt));
}

export function countCoachTileNotes(
  visibleNotes: CoachNote[],
  selectedDate: string,
): { pinnedCount: number; dayOnlyCount: number; totalCount: number } {
  let pinnedCount = 0;
  let dayOnlyCount = 0;
  for (const note of visibleNotes) {
    if (note.pinned) {
      pinnedCount += 1;
    } else if (note.date === selectedDate) {
      dayOnlyCount += 1;
    }
  }
  return { pinnedCount, dayOnlyCount, totalCount: visibleNotes.length };
}

export function getDayOwnNotes(meta: TrainingDayMeta | undefined): DailyNote[] {
  if (!meta) return [];
  const legacyText = meta.dayNotes;
  const legacy: DailyNote[] =
    legacyText && legacyText.trim()
      ? [{ id: LEGACY_DAILY_NOTE_ID, date: meta.date, loggedAt: '', text: legacyText, pinned: false, updatedAt: '' }]
      : [];
  return [...(meta.notes ?? []), ...legacy];
}

export function getVisibleDailyNotesForDate(dayMeta: TrainingDayMeta[], date: string): DailyNote[] {
  const metaForDate = dayMeta.find((m) => m.date === date);
  const collected: DailyNote[] = [...getDayOwnNotes(metaForDate)];
  for (const m of dayMeta) {
    if (m.date >= date || !m.notes?.length) continue;
    for (const n of m.notes) {
      if (n.pinned) collected.push(n);
    }
  }
  return collected.sort(comparePinnedThenDateLogged);
}

export function getAllDailyNotes(dayMeta: TrainingDayMeta[]): DailyNote[] {
  const collected: DailyNote[] = [];
  for (const m of dayMeta) {
    collected.push(...getDayOwnNotes(m));
  }
  return collected.sort((a, b) => b.date.localeCompare(a.date) || b.loggedAt.localeCompare(a.loggedAt));
}

export function formatDailyMetaNotesForExport(meta: TrainingDayMeta): string | null {
  const parts: string[] = [];
  for (const n of meta.notes ?? []) {
    const trimmed = n.text.trim();
    if (trimmed) parts.push(trimmed);
  }
  const legacy = meta.dayNotes?.trim();
  if (legacy) parts.push(legacy);
  return parts.length ? parts.join(' | ') : null;
}
