import type {
  PrepCircuitConfig, PrepExerciseItem, PrepLog, PrepPlan, PrepPlanMode, PrepSet, PrepTabataConfig,
} from '../types';

export const PREP_PLAN_MODES: PrepPlanMode[] = ['SIMPLE', 'TIMED', 'SETS_REPS', 'TABATA', 'CIRCUIT', 'DURATION_FOCUS'];

/** Computes total duration in minutes for a Prep plan, log, or block. */
export function computePrepDurationMinutes(input: {
  mode: PrepPlanMode;
  items: PrepExerciseItem[];
  tabata?: PrepTabataConfig;
  circuit?: PrepCircuitConfig;
  durationMinutes?: number;
}): number {
  const { mode, items, tabata, circuit, durationMinutes } = input;
  if (mode === 'DURATION_FOCUS') {
    return Math.max(0, Math.round(durationMinutes ?? 0));
  }
  if (mode === 'TABATA') {
    const rounds = Math.max(0, tabata?.rounds ?? 0);
    const work = Math.max(0, tabata?.workSeconds ?? 0);
    const rest = Math.max(0, tabata?.restSeconds ?? 0);
    const between = Math.max(0, tabata?.restBetweenRoundsSeconds ?? 0);
    const count = items.length;
    if (rounds === 0 || count === 0) return Math.max(0, Math.round(durationMinutes ?? 0));
    const totalSeconds = rounds * count * (work + rest) + Math.max(0, rounds - 1) * between;
    return totalSeconds > 0 ? Math.max(1, Math.round(totalSeconds / 60)) : 0;
  }
  if (mode === 'TIMED') {
    const totalSeconds = items.reduce((sum, item) => sum + Math.max(0, item.durationSeconds ?? 0) + Math.max(0, item.restSeconds ?? 0), 0);
    if (totalSeconds > 0) return Math.max(1, Math.round(totalSeconds / 60));
    return Math.max(0, Math.round(durationMinutes ?? 0));
  }
  if (mode === 'CIRCUIT') {
    const rounds = Math.max(1, circuit?.rounds ?? 1);
    const perRoundSec = items.reduce((sum, item) => sum + Math.max(0, item.durationSeconds ?? 0) + Math.max(0, item.restSeconds ?? 0), 0);
    const between = Math.max(0, circuit?.restBetweenRoundsSeconds ?? 0);
    const totalSeconds = rounds * perRoundSec + Math.max(0, rounds - 1) * between;
    if (totalSeconds > 0) return Math.max(1, Math.round(totalSeconds / 60));
    return Math.max(0, Math.round(durationMinutes ?? 0));
  }
  if (mode === 'SETS_REPS') {
    const totalSeconds = items.reduce((sum, item) => {
      const setsSec = (item.sets ?? []).reduce((s, set) => s + Math.max(0, set.holdSeconds ?? 0) + Math.max(0, set.restSeconds ?? 0), 0);
      return sum + setsSec;
    }, 0);
    if (durationMinutes !== undefined && durationMinutes > 0) return Math.round(durationMinutes);
    return totalSeconds > 0 ? Math.max(1, Math.round(totalSeconds / 60)) : 0;
  }
  // SIMPLE
  if (durationMinutes !== undefined && durationMinutes > 0) return Math.round(durationMinutes);
  const totalSeconds = items.reduce((sum, item) => sum + Math.max(0, item.durationSeconds ?? 0), 0);
  return totalSeconds > 0 ? Math.max(1, Math.round(totalSeconds / 60)) : 0;
}

/** Formats a single PrepSet cleanly (supports reps only, holdSeconds only, or both together, plus weight & rest). */
export function formatPrepSet(set: PrepSet): string {
  const parts: string[] = [];
  if (set.reps !== undefined && set.reps > 0) parts.push(`${set.reps}`);
  if (set.holdSeconds !== undefined && set.holdSeconds > 0) parts.push(`${set.holdSeconds}s`);
  const main = parts.length ? parts.join(' · ') : '—';
  const weight = set.weightKg !== undefined && set.weightKg !== 0 ? ` ${set.weightKg > 0 ? `+${set.weightKg}` : set.weightKg}kg` : '';
  const rest = set.restSeconds !== undefined && set.restSeconds > 0 ? ` (${set.restSeconds}s)` : '';
  return `${main}${weight}${rest}`;
}

export function formatPrepDurationSeconds(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}

export function prepPlanToLog(plan: PrepPlan, date: string, id: string, loggedAt: string): PrepLog {
  return {
    id,
    date,
    loggedAt,
    categoryId: plan.categoryId,
    planId: plan.id,
    title: plan.name,
    mode: plan.mode,
    items: plan.items.map((item) => ({ ...item, sets: item.sets ? item.sets.map((s) => ({ ...s })) : undefined })),
    tabata: plan.tabata ? { ...plan.tabata } : undefined,
    circuit: plan.circuit ? { ...plan.circuit } : undefined,
    durationMinutes: computePrepDurationMinutes(plan) || undefined,
    notes: plan.notes,
  };
}
