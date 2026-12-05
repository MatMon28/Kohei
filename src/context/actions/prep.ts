import type { AppState, PlannedBlock, PrepCategory, PrepLog, PrepPlan, PrepPlanMode, Settings } from '../../types';
import { appendIfMissing, removeById, upsert } from './shared';

/** Remembers the last-used Prep plan for a Prep category. */
export function rememberPrepLog(state: AppState, categoryId: string, planId: string | undefined): AppState {
  const prefs = state.settings.lastLogPreferences;
  return {
    ...state,
    settings: {
      ...state.settings,
      lastLogPreferences: {
        ...prefs,
        byPrepCategory: { ...(prefs.byPrepCategory ?? {}), [categoryId]: { planId } },
      },
    },
  };
}

export function restorePrepLog(state: AppState, log: PrepLog): AppState {
  return { ...state, prepLogs: appendIfMissing(state.prepLogs, log) };
}

/**
 * Upserts a live PrepLog and synchronizes any linked (or matching unlogged) planned PREP block on `record.date`.
 * Keeps `block.loggedId`, `block.items`, and `block.done` in sync without creating duplicate records.
 */
export function upsertLivePrepLog(
  state: AppState,
  record: PrepLog,
  options?: {
    blockTarget?: { sessionId: string; blockId: string };
    done?: boolean;
  },
): AppState {
  let next: AppState = { ...state, prepLogs: upsert(state.prepLogs, record) };
  const dayPlan = next.dayPlans.find((dp) => dp.date === record.date);
  if (!dayPlan) return next;

  let targetRef: { sessionId: string; blockId: string } | undefined = options?.blockTarget;
  if (!targetRef) {
    for (const sess of dayPlan.sessions) {
      const linked = sess.blocks.find((b) => b.kind === 'PREP' && b.loggedId === record.id);
      if (linked) {
        targetRef = { sessionId: sess.id, blockId: linked.id };
        break;
      }
    }
  }
  if (!targetRef) {
    const unlogged = dayPlan.sessions.flatMap((sess) =>
      sess.blocks
        .filter((b): b is Extract<PlannedBlock, { kind: 'PREP' }> => b.kind === 'PREP' && !b.loggedId && !b.done)
        .map((b) => ({ sessionId: sess.id, block: b })),
    );
    if (record.planId) {
      const match = unlogged.find((u) => u.block.planId === record.planId);
      if (match) targetRef = { sessionId: match.sessionId, blockId: match.block.id };
    }
    if (!targetRef) {
      const catMatches = unlogged.filter((u) => u.block.categoryId === record.categoryId);
      if (catMatches.length === 1) {
        targetRef = { sessionId: catMatches[0].sessionId, blockId: catMatches[0].block.id };
      }
    }
  }

  if (!targetRef) return next;

  const computeDone = (b: Extract<PlannedBlock, { kind: 'PREP' }>): boolean => {
    if (options?.done !== undefined) return options.done;
    if (record.mode === 'SETS_REPS') {
      const sets = record.items.flatMap((it) => it.sets ?? []);
      if (sets.length > 0) return sets.every((s) => s.status === 'DONE' || s.status === 'FAILED' || s.status === 'SKIPPED');
    }
    if (record.mode === 'DURATION_FOCUS' || record.items.length === 0) return true;
    if (record.items.some((it) => it.done !== undefined)) {
      return record.items.every((it) => Boolean(it.done));
    }
    return Boolean(b.done);
  };

  next = {
    ...next,
    dayPlans: next.dayPlans.map((dp) => (
      dp.date !== record.date ? dp : {
        ...dp,
        sessions: dp.sessions.map((sess) => (
          sess.id !== targetRef!.sessionId ? sess : {
            ...sess,
            blocks: sess.blocks.map((b) => (
              b.id === targetRef!.blockId && b.kind === 'PREP'
                ? { ...b, loggedId: record.id, items: record.items, done: computeDone(b) }
                : b
            )),
          }
        )),
      }
    )),
  };
  return next;
}

/** Deletes a PrepLog and cleanly detaches `loggedId` / resets `done` on any linked planned PREP block. */
export function deleteLivePrepLog(state: AppState, logId: string): AppState {
  return {
    ...state,
    prepLogs: removeById(state.prepLogs, logId),
    dayPlans: state.dayPlans.map((dp) => ({
      ...dp,
      sessions: dp.sessions.map((sess) => ({
        ...sess,
        blocks: sess.blocks.map((b) => (
          b.kind === 'PREP' && b.loggedId === logId
            ? { ...b, loggedId: undefined, done: false }
            : b
        )),
      })),
    })),
  };
}

export function restorePrepPlan(state: AppState, plan: PrepPlan): AppState {
  return { ...state, prepPlans: appendIfMissing(state.prepPlans, plan) };
}

export function recordPrepMru(settings: Settings, categoryId?: string, mode?: PrepPlanMode): Settings {
  const recentPrepCategories = categoryId
    ? [categoryId, ...(settings.recentPrepCategories ?? []).filter((id) => id !== categoryId)].slice(0, 10)
    : settings.recentPrepCategories;
  const recentPrepModes = mode
    ? [mode, ...(settings.recentPrepModes ?? []).filter((m) => m !== mode)].slice(0, 10)
    : settings.recentPrepModes;
  return {
    ...settings,
    recentPrepCategories,
    recentPrepModes,
  };
}

export function deletePrepCategory(state: AppState, categoryId: string): AppState {
  const cat = state.prepCategories.find((c) => c.id === categoryId);
  if (!cat || cat.isBuiltin) return state;
  return {
    ...state,
    prepCategories: state.prepCategories.filter((c) => c.id !== categoryId),
    prepPlans: state.prepPlans.map((p) => (p.categoryId === categoryId ? { ...p, categoryId: 'other' } : p)),
    prepLogs: state.prepLogs.map((l) => (l.categoryId === categoryId ? { ...l, categoryId: 'other' } : l)),
    settings: {
      ...state.settings,
      visiblePrepCategories: state.settings.visiblePrepCategories.filter((id) => id !== categoryId),
      trainingDockButtons: state.settings.trainingDockButtons.filter((b) => b !== `PREP:${categoryId}`),
      prepDockButtons: (state.settings.prepDockButtons ?? []).filter((id) => id !== categoryId),
      hiddenPrepCategories: (state.settings.hiddenPrepCategories ?? []).filter((id) => id !== categoryId),
      recentPrepCategories: (state.settings.recentPrepCategories ?? []).filter((id) => id !== categoryId),
    },
  };
}

export function upsertPrepCategory(state: AppState, category: PrepCategory): AppState {
  return { ...state, prepCategories: upsert(state.prepCategories, category).sort((a, b) => a.order - b.order) };
}
