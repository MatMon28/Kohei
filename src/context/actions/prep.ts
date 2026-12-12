import type { AppState, DockButton, LastPrepExerciseDefaults, PlannedBlock, PrepCategory, PrepExerciseItem, PrepLog, PrepPlan, PrepPlanMode, PrepSet, Settings } from '../../types';
import { buildUniformPrepSets, stripPrepSetExecution } from '../../utils/prep';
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

/** Saves the last non-empty exercise's parameters for `mode` into `settings.lastPrepExerciseDefaults`. */
export function recordPrepExerciseDefaults(settings: Settings, mode: PrepPlanMode, items: PrepExerciseItem[]): Settings {
  const nonEmpty = items.filter((item) => item.name.trim().length > 0);
  const last = nonEmpty[nonEmpty.length - 1];
  if (!last) return settings;

  const prev = settings.lastPrepExerciseDefaults ?? {};
  let patch: Partial<LastPrepExerciseDefaults> | null = null;

  if (mode === 'TIMED') {
    patch = {
      TIMED: {
        ...(last.durationSeconds !== undefined ? { durationSeconds: last.durationSeconds } : {}),
        ...(last.restSeconds !== undefined ? { restSeconds: last.restSeconds } : {}),
      },
    };
  } else if (mode === 'CIRCUIT') {
    patch = {
      CIRCUIT: {
        ...(last.reps !== undefined ? { reps: last.reps } : {}),
        ...(last.durationSeconds !== undefined ? { durationSeconds: last.durationSeconds } : {}),
        ...(last.restSeconds !== undefined ? { restSeconds: last.restSeconds } : {}),
      },
    };
  } else if (mode === 'SIMPLE') {
    patch = {
      SIMPLE: {
        ...(last.reps !== undefined ? { reps: last.reps } : {}),
        ...(last.durationSeconds !== undefined ? { durationSeconds: last.durationSeconds } : {}),
      },
    };
  } else if (mode === 'SETS_REPS') {
    const firstSet = last.sets?.[0];
    patch = {
      SETS_REPS: {
        ...(last.sets?.length ? { setsCount: last.sets.length } : {}),
        ...(firstSet?.reps !== undefined ? { reps: firstSet.reps } : {}),
        ...(firstSet?.holdSeconds !== undefined ? { holdSeconds: firstSet.holdSeconds } : {}),
        ...(firstSet?.weightKg !== undefined ? { weightKg: firstSet.weightKg } : {}),
        ...(firstSet?.restSeconds !== undefined ? { restSeconds: firstSet.restSeconds } : {}),
        ...(last.restAfterExerciseSeconds !== undefined ? { restAfterExerciseSeconds: last.restAfterExerciseSeconds } : {}),
      },
    };
  }

  if (!patch) return settings;
  return {
    ...settings,
    lastPrepExerciseDefaults: { ...prev, ...patch },
  };
}

/** Creates the first blank exercise for `mode`, pre-filled from `lastDefaults` if available. */
export function createDefaultPrepItem(
  mode: PrepPlanMode,
  lastDefaults: LastPrepExerciseDefaults | undefined,
  id: string,
  name = '',
): PrepExerciseItem {
  if (mode === 'TIMED') {
    const d = lastDefaults?.TIMED;
    return {
      id,
      name,
      ...(d?.durationSeconds !== undefined ? { durationSeconds: d.durationSeconds } : {}),
      ...(d?.restSeconds !== undefined ? { restSeconds: d.restSeconds } : {}),
    };
  }
  if (mode === 'CIRCUIT') {
    const d = lastDefaults?.CIRCUIT;
    return {
      id,
      name,
      ...(d?.reps !== undefined ? { reps: d.reps } : {}),
      ...(d?.durationSeconds !== undefined ? { durationSeconds: d.durationSeconds } : {}),
      ...(d?.restSeconds !== undefined ? { restSeconds: d.restSeconds } : {}),
    };
  }
  if (mode === 'SIMPLE') {
    const d = lastDefaults?.SIMPLE;
    return {
      id,
      name,
      ...(d?.reps !== undefined ? { reps: d.reps } : {}),
      ...(d?.durationSeconds !== undefined ? { durationSeconds: d.durationSeconds } : {}),
    };
  }
  if (mode === 'SETS_REPS') {
    const d = lastDefaults?.SETS_REPS;
    if (d) {
      const template: PrepSet = {
        ...(d.reps !== undefined ? { reps: d.reps } : {}),
        ...(d.holdSeconds !== undefined ? { holdSeconds: d.holdSeconds } : {}),
        ...(d.weightKg !== undefined ? { weightKg: d.weightKg } : {}),
        ...(d.restSeconds !== undefined ? { restSeconds: d.restSeconds } : {}),
      };
      return {
        id,
        name,
        sets: buildUniformPrepSets(d.setsCount ?? 1, template),
        ...(d.restAfterExerciseSeconds !== undefined ? { restAfterExerciseSeconds: d.restAfterExerciseSeconds } : {}),
      };
    }
    return { id, name, sets: [{}] };
  }
  return { id, name };
}

/** Clones `prev`'s mode-specific parameters onto a new exercise item with `id` and `name`. */
export function clonePrepItemParameters(
  mode: PrepPlanMode,
  prev: PrepExerciseItem,
  id: string,
  name = '',
): PrepExerciseItem {
  if (mode === 'TIMED') {
    return {
      id,
      name,
      ...(prev.durationSeconds !== undefined ? { durationSeconds: prev.durationSeconds } : {}),
      ...(prev.restSeconds !== undefined ? { restSeconds: prev.restSeconds } : {}),
    };
  }
  if (mode === 'CIRCUIT') {
    return {
      id,
      name,
      ...(prev.reps !== undefined ? { reps: prev.reps } : {}),
      ...(prev.durationSeconds !== undefined ? { durationSeconds: prev.durationSeconds } : {}),
      ...(prev.restSeconds !== undefined ? { restSeconds: prev.restSeconds } : {}),
    };
  }
  if (mode === 'SIMPLE') {
    return {
      id,
      name,
      ...(prev.reps !== undefined ? { reps: prev.reps } : {}),
      ...(prev.durationSeconds !== undefined ? { durationSeconds: prev.durationSeconds } : {}),
    };
  }
  if (mode === 'SETS_REPS') {
    return {
      id,
      name,
      sets: prev.sets?.length ? prev.sets.map(stripPrepSetExecution) : [{}],
      ...(prev.restAfterExerciseSeconds !== undefined ? { restAfterExerciseSeconds: prev.restAfterExerciseSeconds } : {}),
    };
  }
  return { id, name };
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

export interface PrepCategoryDeleteSnapshot {
  category: PrepCategory;
  planIds: string[];
  logIds: string[];
  visibleInTraining: boolean;
  trainingDockIndex: number;
  prepDockIndex: number;
  hiddenInPrep: boolean;
  recentIndex: number;
}

export function snapshotPrepCategoryDelete(state: AppState, categoryId: string): PrepCategoryDeleteSnapshot | null {
  const category = state.prepCategories.find((c) => c.id === categoryId && !c.isBuiltin);
  if (!category) return null;
  return {
    category,
    planIds: state.prepPlans.filter((p) => p.categoryId === categoryId).map((p) => p.id),
    logIds: state.prepLogs.filter((l) => l.categoryId === categoryId).map((l) => l.id),
    visibleInTraining: state.settings.visiblePrepCategories.includes(categoryId),
    trainingDockIndex: state.settings.trainingDockButtons.indexOf(`PREP:${categoryId}`),
    prepDockIndex: (state.settings.prepDockButtons ?? []).indexOf(categoryId),
    hiddenInPrep: (state.settings.hiddenPrepCategories ?? []).includes(categoryId),
    recentIndex: (state.settings.recentPrepCategories ?? []).indexOf(categoryId),
  };
}

const insertAtIfMissing = <T>(list: T[], item: T, index: number): T[] => {
  if (index < 0 || list.includes(item)) return list;
  const next = [...list];
  next.splice(Math.min(index, next.length), 0, item);
  return next;
};

export function restorePrepCategoryBundle(state: AppState, snapshot: PrepCategoryDeleteSnapshot): AppState {
  const catId = snapshot.category.id;
  const planSet = new Set(snapshot.planIds);
  const logSet = new Set(snapshot.logIds);
  const { settings } = state;

  const visiblePrepCategories =
    snapshot.visibleInTraining && !settings.visiblePrepCategories.includes(catId)
      ? [...settings.visiblePrepCategories, catId]
      : settings.visiblePrepCategories;
  const trainingDockButtons = insertAtIfMissing(
    settings.trainingDockButtons,
    `PREP:${catId}` as DockButton,
    snapshot.trainingDockIndex,
  );
  const prepDockButtons =
    snapshot.prepDockIndex >= 0
      ? insertAtIfMissing(settings.prepDockButtons ?? [], catId, snapshot.prepDockIndex)
      : settings.prepDockButtons;
  const hiddenPrepCategories =
    snapshot.hiddenInPrep && !(settings.hiddenPrepCategories ?? []).includes(catId)
      ? [...(settings.hiddenPrepCategories ?? []), catId]
      : settings.hiddenPrepCategories;
  const recentPrepCategories =
    snapshot.recentIndex >= 0
      ? insertAtIfMissing(settings.recentPrepCategories ?? [], catId, snapshot.recentIndex)
      : settings.recentPrepCategories;

  return {
    ...state,
    prepCategories: appendIfMissing(state.prepCategories, snapshot.category).sort((a, b) => a.order - b.order),
    prepPlans: state.prepPlans.map((p) => (planSet.has(p.id) && p.categoryId === 'other' ? { ...p, categoryId: catId } : p)),
    prepLogs: state.prepLogs.map((l) => (logSet.has(l.id) && l.categoryId === 'other' ? { ...l, categoryId: catId } : l)),
    settings: {
      ...settings,
      visiblePrepCategories,
      trainingDockButtons,
      prepDockButtons,
      hiddenPrepCategories,
      recentPrepCategories,
    },
  };
}

export function upsertPrepCategory(state: AppState, category: PrepCategory): AppState {
  return { ...state, prepCategories: upsert(state.prepCategories, category).sort((a, b) => a.order - b.order) };
}
