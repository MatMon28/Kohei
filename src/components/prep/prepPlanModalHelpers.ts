import type { PrepExerciseItem, PrepLog, PrepPlan, PrepPlanMode } from '../../types';
import { nowOn } from '../../utils/dates';
import { uid } from '../../utils/ids';

export function buildPrepPlanRecord(params: {
  id: string;
  categoryId: string;
  name: string;
  mode: PrepPlanMode;
  cleanItems: PrepExerciseItem[];
  tabataWork: number;
  tabataRest: number;
  tabataRounds: number;
  tabataBetween?: number;
  circuitRounds: number;
  circuitBetween?: number;
  durationMinutes?: number;
  autoMinutes: number;
  notes: string;
  groupIds: string[];
  isArchived: boolean;
}): PrepPlan {
  const {
    id, categoryId, name, mode, cleanItems, tabataWork, tabataRest, tabataRounds, tabataBetween,
    circuitRounds, circuitBetween, durationMinutes, autoMinutes, notes, groupIds, isArchived,
  } = params;
  return {
    id,
    categoryId,
    name,
    mode,
    items: mode === 'DURATION_FOCUS' ? [] : cleanItems,
    tabata: mode === 'TABATA'
      ? { workSeconds: tabataWork, restSeconds: tabataRest, rounds: tabataRounds, ...(tabataBetween ? { restBetweenRoundsSeconds: tabataBetween } : {}) }
      : undefined,
    circuit: mode === 'CIRCUIT'
      ? { rounds: circuitRounds, ...(circuitBetween ? { restBetweenRoundsSeconds: circuitBetween } : {}) }
      : undefined,
    durationMinutes: mode === 'DURATION_FOCUS' ? (durationMinutes ?? 0) : (durationMinutes ?? (autoMinutes || undefined)),
    notes: notes.trim() || undefined,
    ...(groupIds.length > 0 ? { groupIds } : {}),
    isArchived,
    updatedAt: new Date().toISOString(),
  };
}

export function buildTodayPrepLog(params: {
  logId?: string;
  date: string;
  existingLoggedAt?: string;
  categoryId: string;
  planId?: string;
  name: string;
  mode: PrepPlanMode;
  items: Array<PrepExerciseItem & { done?: boolean }>;
  tabataWork: number;
  tabataRest: number;
  tabataRounds: number;
  tabataBetween?: number;
  circuitRounds: number;
  circuitBetween?: number;
  durationMinutes?: number;
  autoMinutes: number;
  notes: string;
}): PrepLog {
  const {
    logId, date, existingLoggedAt, categoryId, planId, name, mode, items,
    tabataWork, tabataRest, tabataRounds, tabataBetween,
    circuitRounds, circuitBetween, durationMinutes, autoMinutes, notes,
  } = params;
  const liveItems = items
    .map((item) => ({
      ...item,
      name: item.name.trim(),
      restAfterExerciseSeconds: mode === 'SETS_REPS' && item.restAfterExerciseSeconds && item.restAfterExerciseSeconds > 0
        ? item.restAfterExerciseSeconds
        : undefined,
      sets: mode === 'SETS_REPS'
        ? (item.sets?.length ? item.sets : [{}])
        : undefined,
    }))
    .filter((item) => item.name.length > 0);
  return {
    id: logId ?? uid(),
    date,
    loggedAt: existingLoggedAt ?? nowOn(date),
    categoryId,
    planId,
    title: name,
    mode,
    items: mode === 'DURATION_FOCUS' ? [] : liveItems,
    tabata: mode === 'TABATA'
      ? { workSeconds: tabataWork, restSeconds: tabataRest, rounds: tabataRounds, ...(tabataBetween ? { restBetweenRoundsSeconds: tabataBetween } : {}) }
      : undefined,
    circuit: mode === 'CIRCUIT'
      ? { rounds: circuitRounds, ...(circuitBetween ? { restBetweenRoundsSeconds: circuitBetween } : {}) }
      : undefined,
    durationMinutes: mode === 'DURATION_FOCUS' ? (durationMinutes ?? 0) : (durationMinutes ?? (autoMinutes || undefined)),
    notes: notes.trim() || undefined,
  };
}
