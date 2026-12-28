import type {
  Apparatus, AppState, DailyNote, EnvironmentTag, FocusChallengeLog, FocusCounterLog, Landing, LogKind,
  Rating, RoutineType, TrainingDayMeta,
} from '../../types';
import type { AttemptKind } from '../../utils/attempts';
import { LEGACY_DAILY_NOTE_ID } from '../../utils/notes';
import { appendIfMissing, removeById, upsert } from './shared';

export interface NewAttempt {
  id: string;
  kind: AttemptKind;
  apparatus: Apparatus;
  targetId: string;
  date: string;
  loggedAt: string;
  nailed: boolean;
  routineType?: RoutineType;
  environmentTag?: EnvironmentTag;
}

export function addAttempt(state: AppState, a: NewAttempt): AppState {
  const base = { id: a.id, date: a.date, loggedAt: a.loggedAt, nailed: a.nailed, environmentTag: a.environmentTag };
  if (a.kind === 'routine') {
    return { ...state, routineAttempts: [...state.routineAttempts, { ...base, apparatus: a.apparatus, routineId: a.targetId, routineType: a.routineType ?? 'FULL' }] };
  }
  if (a.kind === 'vault') {
    const vault = state.routines.find((routine) => routine.id === a.targetId);
    return { ...state, vaultAttempts: [...state.vaultAttempts, { ...base, vaultRoutineId: a.targetId, vaultName: vault?.name, vaultGroup: vault?.vaultGroup, dValue: vault?.manualDScore }] };
  }
  const learningStatus = state.learningSkills.find((entry) => entry.skillId === a.targetId)?.status;
  return { ...state, skillAttempts: [...state.skillAttempts, { ...base, apparatus: a.apparatus, skillId: a.targetId, ...(learningStatus ? { learningStatus } : {}) }] };
}

export interface AttemptPatch {
  nailed?: boolean;
  date?: string;
  loggedAt?: string;
  routineType?: RoutineType;
  landing?: Landing | undefined;
  execution?: Rating | undefined;
  environmentTag?: EnvironmentTag | undefined;
  notes?: string | undefined;
}

export function patchAttempt(state: AppState, kind: AttemptKind, id: string, patch: AttemptPatch): AppState {
  const apply = <T extends { id: string }>(list: T[]): T[] => list.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry));
  if (kind === 'routine') return { ...state, routineAttempts: apply(state.routineAttempts) };
  const { routineType: _routineType, ...rest } = patch;
  if (kind === 'vault') return { ...state, vaultAttempts: state.vaultAttempts.map((entry) => (entry.id === id ? { ...entry, ...rest } : entry)) };
  return { ...state, skillAttempts: state.skillAttempts.map((entry) => (entry.id === id ? { ...entry, ...rest } : entry)) };
}

export function deleteAttempt(state: AppState, kind: AttemptKind, id: string): AppState {
  if (kind === 'routine') return { ...state, routineAttempts: removeById(state.routineAttempts, id) };
  if (kind === 'vault') return { ...state, vaultAttempts: removeById(state.vaultAttempts, id) };
  return { ...state, skillAttempts: removeById(state.skillAttempts, id) };
}

/** Remembers the last mode / target per apparatus and the last length / environment per target. */
export function rememberLog(
  state: AppState, apparatus: Apparatus, kind: LogKind, targetId: string | undefined,
  extra?: { routineType?: RoutineType; environmentTag?: EnvironmentTag | null },
): AppState {
  const prefs = state.settings.lastLogPreferences;
  const byTarget = { ...prefs.byTarget };
  if (targetId && extra) {
    const current = { ...byTarget[targetId] };
    if (extra.routineType) current.routineType = extra.routineType;
    if (extra.environmentTag === null) delete current.environmentTag;
    else if (extra.environmentTag) current.environmentTag = extra.environmentTag;
    byTarget[targetId] = current;
  }
  return {
    ...state,
    settings: {
      ...state.settings,
      lastLogPreferences: {
        ...prefs,
        byApparatus: { ...prefs.byApparatus, [apparatus]: { kind, targetId } },
        byTarget,
      },
    },
  };
}

const isEmptyMeta = (meta: TrainingDayMeta): boolean =>
  meta.totalDurationMinutes === undefined && !Object.keys(meta.apparatusDurations ?? {}).length &&
  meta.energyBefore === undefined && meta.satisfaction === undefined && meta.soreness === undefined &&
  !(meta.sorenessAreas?.length) && !meta.dayNotes && !(meta.notes?.length);

/** Patches the daily log of one day. A log with nothing left in it is removed. */
export function patchDayMeta(state: AppState, date: string, patch: Partial<TrainingDayMeta>): AppState {
  const current = state.dayMeta.find((entry) => entry.date === date) ?? { date };
  const next: TrainingDayMeta = { ...current, ...patch, date };
  if (next.soreness === undefined) next.sorenessAreas = undefined;
  const rest = state.dayMeta.filter((entry) => entry.date !== date);
  return { ...state, dayMeta: isEmptyMeta(next) ? rest : [...rest, next] };
}

export const deleteDayMeta = (state: AppState, date: string): AppState =>
  ({ ...state, dayMeta: state.dayMeta.filter((entry) => entry.date !== date) });

export function restoreDayMeta(state: AppState, meta: TrainingDayMeta): AppState {
  const rest = state.dayMeta.filter((entry) => entry.date !== meta.date);
  return { ...state, dayMeta: [...rest, meta] };
}

export function addDailyNote(state: AppState, date: string, note: DailyNote): AppState {
  const current = state.dayMeta.find((entry) => entry.date === date);
  return patchDayMeta(state, date, { notes: [note, ...(current?.notes ?? [])] });
}

export function updateDailyNote(
  state: AppState,
  date: string,
  noteId: string,
  text: string,
  nowIso: string,
  promotedId?: string,
): AppState {
  const trimmed = text.trim();
  if (!trimmed) return state;
  const current = state.dayMeta.find((entry) => entry.date === date);
  if (!current) return state;
  if (noteId === LEGACY_DAILY_NOTE_ID) {
    if (!current.dayNotes?.trim()) return state;
    const promoted: DailyNote = {
      id: promotedId ?? nowIso,
      date,
      loggedAt: nowIso,
      text: trimmed,
      pinned: false,
      updatedAt: nowIso,
    };
    return patchDayMeta(state, date, { notes: [promoted, ...(current.notes ?? [])], dayNotes: undefined });
  }
  if (!current.notes?.some((n) => n.id === noteId)) return state;
  const next = current.notes.map((n) => (n.id === noteId ? { ...n, text: trimmed, updatedAt: nowIso } : n));
  return patchDayMeta(state, date, { notes: next });
}

export function toggleDailyNotePinned(
  state: AppState,
  date: string,
  noteId: string,
  nowIso: string,
  promotedId?: string,
): AppState {
  const current = state.dayMeta.find((entry) => entry.date === date);
  if (!current) return state;
  if (noteId === LEGACY_DAILY_NOTE_ID) {
    const legacyText = current.dayNotes?.trim();
    if (!legacyText) return state;
    const promoted: DailyNote = {
      id: promotedId ?? nowIso,
      date,
      loggedAt: nowIso,
      text: legacyText,
      pinned: true,
      updatedAt: nowIso,
    };
    return patchDayMeta(state, date, { notes: [promoted, ...(current.notes ?? [])], dayNotes: undefined });
  }
  if (!current.notes?.some((n) => n.id === noteId)) return state;
  const next = current.notes.map((n) => (n.id === noteId ? { ...n, pinned: !n.pinned, updatedAt: nowIso } : n));
  return patchDayMeta(state, date, { notes: next });
}

export function deleteDailyNote(state: AppState, date: string, noteId: string): AppState {
  if (noteId === LEGACY_DAILY_NOTE_ID) {
    return patchDayMeta(state, date, { dayNotes: undefined });
  }
  const current = state.dayMeta.find((entry) => entry.date === date);
  if (!current?.notes?.length) return state;
  const next = current.notes.filter((n) => n.id !== noteId);
  if (next.length === current.notes.length) return state;
  return patchDayMeta(state, date, { notes: next.length ? next : undefined });
}

export function restoreDailyNote(state: AppState, date: string, note: DailyNote): AppState {
  if (note.id === LEGACY_DAILY_NOTE_ID) {
    return patchDayMeta(state, date, { dayNotes: note.text });
  }
  const current = state.dayMeta.find((entry) => entry.date === date);
  const existing = current?.notes ?? [];
  if (existing.some((n) => n.id === note.id)) return state;
  const next = [...existing, note].sort((a, b) => b.loggedAt.localeCompare(a.loggedAt));
  return patchDayMeta(state, date, { notes: next });
}

export function restoreAttemptRecord(
  state: AppState,
  kind: AttemptKind,
  record: AppState['routineAttempts'][number] | AppState['vaultAttempts'][number] | AppState['skillAttempts'][number],
): AppState {
  if (kind === 'routine') return { ...state, routineAttempts: appendIfMissing(state.routineAttempts, record as AppState['routineAttempts'][number]) };
  if (kind === 'vault') return { ...state, vaultAttempts: appendIfMissing(state.vaultAttempts, record as AppState['vaultAttempts'][number]) };
  return { ...state, skillAttempts: appendIfMissing(state.skillAttempts, record as AppState['skillAttempts'][number]) };
}

export function restoreCompetition(state: AppState, meet: AppState['competitions'][number]): AppState {
  return { ...state, competitions: appendIfMissing(state.competitions, meet) };
}

export function addFocusCounterLog(state: AppState, log: FocusCounterLog): AppState {
  return { ...state, focusCounterLogs: upsert(state.focusCounterLogs, log) };
}

export function deleteFocusCounterLog(state: AppState, id: string): AppState {
  return { ...state, focusCounterLogs: removeById(state.focusCounterLogs, id) };
}

export function restoreFocusCounterLog(state: AppState, log: FocusCounterLog): AppState {
  return { ...state, focusCounterLogs: appendIfMissing(state.focusCounterLogs, log) };
}

export function addFocusChallengeLog(state: AppState, log: FocusChallengeLog): AppState {
  return { ...state, focusChallengeLogs: upsert(state.focusChallengeLogs, log) };
}

export function deleteFocusChallengeLog(state: AppState, id: string): AppState {
  return { ...state, focusChallengeLogs: removeById(state.focusChallengeLogs, id) };
}

export function restoreFocusChallengeLog(state: AppState, log: FocusChallengeLog): AppState {
  return { ...state, focusChallengeLogs: appendIfMissing(state.focusChallengeLogs, log) };
}
