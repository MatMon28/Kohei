import type {
  AppState, DayPlan, PlannedBlock, PrepCircuitConfig, PrepExerciseItem, PrepLog, PrepPlan, PrepPlanMode, PrepSet, PrepSetStatus,
  PrepTabataConfig,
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
      return sum + setsSec + Math.max(0, item.restAfterExerciseSeconds ?? 0);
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
    items: plan.items.map((item) => ({ ...item, sets: item.sets ? item.sets.map(stripPrepSetExecution) : undefined })),
    tabata: plan.tabata ? { ...plan.tabata } : undefined,
    circuit: plan.circuit ? { ...plan.circuit } : undefined,
    durationMinutes: computePrepDurationMinutes(plan) || undefined,
    notes: plan.notes,
  };
}

// ---------------------------------------------------------------------------
// Per-set execution helpers (Gymnast Mode set runner, Flexible Tabata, history, stats, export)
// ---------------------------------------------------------------------------

export interface PrepSetRef {
  exerciseIndex: number;
  setIndex: number;
}

export type PrepRunnerItem = PrepExerciseItem & { done?: boolean };

/** A set is time-only when it has a hold/work time and no reps target. */
export function isTimeOnlySet(set: PrepSet): boolean {
  return (set.holdSeconds ?? 0) > 0 && !(set.reps && set.reps > 0);
}

/** Target amount for a set: seconds for time-only sets, otherwise reps (0 when neither is set). */
export function prepSetTarget(set: PrepSet): number {
  if (isTimeOnlySet(set)) return Math.max(0, set.holdSeconds ?? 0);
  return Math.max(0, set.reps ?? 0);
}

/** Achieved amount (seconds for time-only sets, otherwise reps), or undefined when not recorded. */
export function prepSetAchieved(set: PrepSet): number | undefined {
  return isTimeOnlySet(set) ? set.achievedHoldSeconds : set.achievedReps;
}

export function isPrepSetMarked(set: PrepSet): boolean {
  return set.status === 'DONE' || set.status === 'FAILED' || set.status === 'SKIPPED';
}

/** Removes execution-only fields (used when copying a saved PrepPlan into a fresh log/block). */
export function stripPrepSetExecution(set: PrepSet): PrepSet {
  const copy: PrepSet = { ...set };
  delete copy.status;
  delete copy.achievedReps;
  delete copy.achievedHoldSeconds;
  delete copy.actualWeightKg;
  delete copy.note;
  return copy;
}

function withAchieved(set: PrepSet, achieved: number): PrepSet {
  const clean = Math.max(0, Math.round(achieved));
  if (isTimeOnlySet(set)) {
    const next: PrepSet = { ...set, achievedHoldSeconds: clean };
    delete next.achievedReps;
    return next;
  }
  const next: PrepSet = { ...set, achievedReps: clean };
  delete next.achievedHoldSeconds;
  return next;
}

/**
 * 1-tap marking: `DONE` fills achieved = target, `FAILED` pre-fills achieved = target − 1 (clamped ≥ 0),
 * `SKIPPED` sets achieved to 0.
 */
export function markPrepSet(set: PrepSet, status: PrepSetStatus): PrepSet {
  const target = prepSetTarget(set);
  const achieved = status === 'DONE' ? target : status === 'FAILED' ? Math.max(0, target - 1) : 0;
  return withAchieved({ ...set, status }, achieved);
}

/** Stepper edit: may go to 0 or above target. Status follows the value (≥ target → DONE, else FAILED). */
export function setPrepSetAchieved(set: PrepSet, achieved: number): PrepSet {
  const target = prepSetTarget(set);
  const clean = Math.max(0, Math.round(achieved));
  const status: PrepSetStatus = target === 0 || clean >= target ? 'DONE' : 'FAILED';
  return withAchieved({ ...set, status }, clean);
}

/** Clears the outcome (status + achieved) but keeps per-set note and weight override. */
export function clearPrepSetResult(set: PrepSet): PrepSet {
  const next: PrepSet = { ...set };
  delete next.status;
  delete next.achievedReps;
  delete next.achievedHoldSeconds;
  return next;
}

/** Completion ratio (0..1) of one set; exceeding the target caps at 1, skipped / unmarked count 0. */
function prepSetCompletionRatio(set: PrepSet): number {
  if (set.status !== 'DONE' && set.status !== 'FAILED') return 0;
  const target = prepSetTarget(set);
  const achieved = prepSetAchieved(set);
  if (target <= 0) return set.status === 'DONE' ? 1 : 0;
  if (achieved === undefined) return set.status === 'DONE' ? 1 : 0;
  return Math.max(0, Math.min(1, achieved / target));
}

/**
 * Set-level completion % (0..100, rounded) across every set of every exercise.
 * Returns undefined when no set carries per-set tracking.
 */
export function computePrepCompletionPct(items: Array<Pick<PrepExerciseItem, 'sets'>>): number | undefined {
  const sets = items.flatMap((item) => item.sets ?? []);
  if (!sets.some(isPrepSetMarked)) return undefined;
  const total = sets.reduce((sum, set) => sum + prepSetCompletionRatio(set), 0);
  return Math.round((Math.round(total * 1e6) / 1e4) / sets.length);
}

export interface PrepExecutionStep extends PrepSetRef {
  exerciseName: string;
  set: PrepSet;
  isLastOfExercise: boolean;
  isLastOfPlan: boolean;
}

/** Flat ordered execution sequence of every set across exercises (used for auto-advance and Flexible Tabata). */
function buildPrepExecutionSequence(items: PrepExerciseItem[]): PrepExecutionStep[] {
  const out: PrepExecutionStep[] = [];
  items.forEach((item, exerciseIndex) => {
    const sets = item.sets ?? [];
    sets.forEach((set, setIndex) => {
      out.push({
        exerciseIndex,
        setIndex,
        exerciseName: item.name,
        set,
        isLastOfExercise: setIndex === sets.length - 1,
        isLastOfPlan: false,
      });
    });
  });
  if (out.length) out[out.length - 1].isLastOfPlan = true;
  return out;
}

/** First set (in execution order) without an outcome. */
export function nextPendingPrepSet(items: PrepExerciseItem[]): PrepSetRef | undefined {
  const step = buildPrepExecutionSequence(items).find((s) => !isPrepSetMarked(s.set));
  return step ? { exerciseIndex: step.exerciseIndex, setIndex: step.setIndex } : undefined;
}

/** Rest after finishing a set: `set.restSeconds` between sets, `item.restAfterExerciseSeconds ?? set.restSeconds`
 * after the final set of an exercise. Undefined when nothing is configured (> 0).
 */
export function prepRestAfterSet(item: PrepExerciseItem, setIndex: number): number | undefined {
  const sets = item.sets ?? [];
  const set = sets[setIndex];
  if (!set) return undefined;
  const isLast = setIndex === sets.length - 1;
  const rest = isLast ? (item.restAfterExerciseSeconds ?? set.restSeconds) : set.restSeconds;
  return rest !== undefined && rest > 0 ? Math.round(rest) : undefined;
}

export interface FlexibleTabataStep {
  exerciseIndex: number;
  setIndex: number;
  exerciseName: string;
  workSeconds: number;
  restSeconds: number;
}

export type FlexibleTabataPlanAnalysis =
  | { kind: 'TIME_RUN'; steps: FlexibleTabataStep[]; hasFollowingReps: boolean }
  | { kind: 'WAIT_REPS'; nextTimeStep?: PrepSetRef }
  | { kind: 'COMPLETE' };

/** True if at least one unmarked set in the plan (or specific exercise) is time-only (`holdSeconds > 0` and no `reps`). */
export function hasPendingTimeOnlySets(items: PrepExerciseItem[], exerciseIndex?: number): boolean {
  return buildPrepExecutionSequence(items).some(
    (step) => (exerciseIndex === undefined || step.exerciseIndex === exerciseIndex) && !isPrepSetMarked(step.set) && isTimeOnlySet(step.set),
  );
}

/**
 * Analyzes remaining unmarked sets from the current cursor in execution order
 * (or starting from `startExerciseIndex`'s first pending time-only set when provided):
 * - `TIME_RUN`: contiguous run of unmarked time-only sets (with `hasFollowingReps` if other pending sets remain).
 * - `WAIT_REPS`: a rep-based set must be finished first before the next time-only set (`nextTimeStep`).
 * - `COMPLETE`: every set in the plan already has a status (or no matching pending time-only set exists).
 */
export function extractNextFlexibleTabataRun(
  items: PrepExerciseItem[],
  startExerciseIndex?: number,
): FlexibleTabataPlanAnalysis {
  const pending = buildPrepExecutionSequence(items).filter((step) => !isPrepSetMarked(step.set));
  if (!pending.length) return { kind: 'COMPLETE' };

  let startIdx = 0;
  if (startExerciseIndex !== undefined) {
    const idx = pending.findIndex((step) => step.exerciseIndex === startExerciseIndex && isTimeOnlySet(step.set));
    if (idx === -1) return { kind: 'COMPLETE' };
    startIdx = idx;
  } else {
    const first = pending[0];
    if (!isTimeOnlySet(first.set)) {
      const nextTime = pending.find((step) => isTimeOnlySet(step.set));
      return {
        kind: 'WAIT_REPS',
        nextTimeStep: nextTime ? { exerciseIndex: nextTime.exerciseIndex, setIndex: nextTime.setIndex } : undefined,
      };
    }
  }

  const steps: FlexibleTabataStep[] = [];
  for (let i = startIdx; i < pending.length; i += 1) {
    const entry = pending[i];
    if (!isTimeOnlySet(entry.set)) break;
    const item = items[entry.exerciseIndex];
    steps.push({
      exerciseIndex: entry.exerciseIndex,
      setIndex: entry.setIndex,
      exerciseName: entry.exerciseName,
      workSeconds: Math.max(1, Math.round(entry.set.holdSeconds ?? 1)),
      restSeconds: prepRestAfterSet(item, entry.setIndex) ?? 0,
    });
  }

  return {
    kind: 'TIME_RUN',
    steps,
    hasFollowingReps: steps.length < pending.length,
  };
}

/** Rest duration configured on the set immediately preceding `nextStep` (for resuming Flexible Tabata after rep sets). */
export function restBeforePrepStep(items: PrepExerciseItem[], nextStep: PrepSetRef): number | undefined {
  const seq = buildPrepExecutionSequence(items);
  const idx = seq.findIndex((s) => s.exerciseIndex === nextStep.exerciseIndex && s.setIndex === nextStep.setIndex);
  if (idx <= 0) return undefined;
  const prev = seq[idx - 1];
  return prepRestAfterSet(items[prev.exerciseIndex], prev.setIndex);
}

const UNIFORM_KEYS = ['reps', 'holdSeconds', 'weightKg', 'restSeconds'] as const;

/** True when every set shares the same reps / hold / weight / rest (so the compact uniform editor fits). */
export function arePrepSetsUniform(sets: PrepSet[] | undefined): boolean {
  if (!sets || sets.length <= 1) return true;
  const [first, ...rest] = sets;
  return rest.every((set) => UNIFORM_KEYS.every((key) => set[key] === first[key]));
}

/** Generates `count` identical sets from a template (undefined fields dropped, count clamped 1..50). */
export function buildUniformPrepSets(count: number, template: PrepSet): PrepSet[] {
  const safeCount = Math.max(1, Math.min(50, Math.round(count || 1)));
  const clean: PrepSet = {};
  for (const key of UNIFORM_KEYS) {
    const value = template[key];
    if (value !== undefined && Number.isFinite(value)) clean[key] = value;
  }
  return Array.from({ length: safeCount }, () => ({ ...clean }));
}

/** `9/10`, `22s/30s`, `12/10` (or just the achieved amount when there is no target). Null when unmarked/skipped. */
export function formatPrepSetOutcome(set: PrepSet): string | null {
  if (set.status !== 'DONE' && set.status !== 'FAILED') return null;
  const timeOnly = isTimeOnlySet(set);
  const target = prepSetTarget(set);
  const achieved = prepSetAchieved(set) ?? (set.status === 'DONE' ? target : 0);
  const unit = timeOnly ? 's' : '';
  if (target <= 0) return achieved > 0 ? `${achieved}${unit}` : '';
  return `${achieved}${unit}/${target}${unit}`;
}

/** Immutable per-set patch; recomputes each exercise's `done` flag (all sets marked). */
export function applyPrepSetPatch<T extends PrepRunnerItem>(
  items: T[],
  ref: PrepSetRef,
  updater: (set: PrepSet) => PrepSet,
): T[] {
  return items.map((item, exerciseIndex) => {
    if (exerciseIndex !== ref.exerciseIndex || !item.sets?.[ref.setIndex]) return item;
    const sets = item.sets.map((set, setIndex) => (setIndex === ref.setIndex ? updater(set) : set));
    return { ...item, sets, done: sets.length > 0 && sets.every(isPrepSetMarked) };
  });
}

export interface PrepBlockTarget {
  date: string;
  sessionId: string;
  blockId: string;
}

type PrepPlannedBlock = Extract<PlannedBlock, { kind: 'PREP' }>;

function findPrepBlock(dayPlans: DayPlan[], target: PrepBlockTarget): PrepPlannedBlock | undefined {
  const block = dayPlans
    .find((dp) => dp.date === target.date)
    ?.sessions.find((s) => s.id === target.sessionId)
    ?.blocks.find((b) => b.id === target.blockId);
  return block && block.kind === 'PREP' ? block : undefined;
}

/** Persists live set progress on a planned PREP block of a DayPlan. */
export function updatePrepBlockItems(
  state: AppState,
  target: PrepBlockTarget,
  updater: (items: PrepPlannedBlock['items']) => PrepPlannedBlock['items'],
): AppState {
  if (!findPrepBlock(state.dayPlans, target)) return state;
  return {
    ...state,
    dayPlans: state.dayPlans.map((dp) => (dp.date !== target.date ? dp : {
      ...dp,
      sessions: dp.sessions.map((sess) => (sess.id !== target.sessionId ? sess : {
        ...sess,
        blocks: sess.blocks.map((b) => (b.id === target.blockId && b.kind === 'PREP' ? { ...b, items: updater(b.items) } : b)),
      })),
    })),
  };
}

/** True when a Prep plan/block/log is completely finished. */
export function isPrepPlanCompleted(entry: {
  mode: PrepPlanMode;
  items: PrepRunnerItem[];
  done?: boolean;
  isLogged?: boolean;
}): boolean {
  if (entry.mode === 'SETS_REPS') {
    const sets = entry.items.flatMap((item) => item.sets ?? []);
    if (sets.length > 0) return sets.every(isPrepSetMarked);
    return Boolean(entry.done) || (entry.items.length > 0 && entry.items.every((item) => item.done));
  }
  if (entry.mode === 'DURATION_FOCUS') {
    return Boolean(entry.done || entry.isLogged);
  }
  if (entry.items.length > 0) {
    if (entry.done) return true;
    const anyDoneFlag = entry.items.some((item) => item.done !== undefined);
    if (anyDoneFlag) return entry.items.every((item) => Boolean(item.done));
    return Boolean(entry.isLogged);
  }
  return Boolean(entry.done || entry.isLogged);
}

/** Marks every item as `done: true` (used for 1-tap completion on non-SETS_REPS plans). */
export function markAllPrepItemsDone<T extends PrepRunnerItem>(items: T[]): T[] {
  return items.map((item) => ({ ...item, done: true }));
}

/** Marks every item as `done: false` (used to undo 1-tap completion on non-SETS_REPS plans). */
export function unmarkAllPrepItemsDone<T extends PrepRunnerItem>(items: T[]): T[] {
  return items.map((item) => ({ ...item, done: false }));
}

/** Converts TIMED or CIRCUIT items into synthetic SETS_REPS items for Flexible Tabata playback. */
function buildTimedFlexItems(
  mode: PrepPlanMode,
  items: PrepExerciseItem[],
  circuit?: PrepCircuitConfig,
): PrepExerciseItem[] {
  const timed = items.filter((it) => (it.durationSeconds ?? 0) > 0);
  if (!timed.length) return [];
  const rounds = mode === 'CIRCUIT' ? Math.max(1, circuit?.rounds ?? 1) : 1;
  const between = mode === 'CIRCUIT' ? Math.max(0, circuit?.restBetweenRoundsSeconds ?? 0) : 0;
  return timed.map((it, idx) => {
    const isLast = idx === timed.length - 1;
    const sets: PrepSet[] = Array.from({ length: rounds }, (_, rIdx) => ({
      holdSeconds: it.durationSeconds,
      restSeconds: isLast && rIdx < rounds - 1 && between > 0 ? between : (it.restSeconds ?? 0),
    }));
    return { ...it, sets };
  });
}

export type PrepTimerLaunchInfo =
  | { kind: 'TABATA'; tabata: PrepTabataConfig }
  | { kind: 'FLEX_TABATA'; items: PrepExerciseItem[] }
  | { kind: 'COUNTDOWN'; restSeconds: number };

/** Determines whether a Prep entry supports Tabata/Flexible Tabata or Countdown auto-rest in Training Mode. */
export function getPrepTimerLaunchInfo(entry: {
  mode: PrepPlanMode;
  items: PrepExerciseItem[];
  tabata?: PrepTabataConfig;
  circuit?: PrepCircuitConfig;
}): PrepTimerLaunchInfo | null {
  if (entry.mode === 'TABATA' && entry.tabata) {
    return { kind: 'TABATA', tabata: entry.tabata };
  }
  if (entry.mode === 'SETS_REPS') {
    const hasTimeWork = entry.items.some((it) => (it.sets ?? []).some(isTimeOnlySet));
    if (hasTimeWork) {
      return { kind: 'FLEX_TABATA', items: entry.items };
    }
  }
  if (entry.mode === 'TIMED' || entry.mode === 'CIRCUIT') {
    const flexItems = buildTimedFlexItems(entry.mode, entry.items, entry.circuit);
    if (flexItems.length > 0) {
      return { kind: 'FLEX_TABATA', items: flexItems };
    }
  }
  // Countdown / Auto-rest fallback for reps + rest (no work timer)
  for (const it of entry.items) {
    for (const s of it.sets ?? []) {
      if ((s.restSeconds ?? 0) > 0) return { kind: 'COUNTDOWN', restSeconds: s.restSeconds! };
    }
    if ((it.restSeconds ?? 0) > 0) return { kind: 'COUNTDOWN', restSeconds: it.restSeconds! };
    if ((it.restAfterExerciseSeconds ?? 0) > 0) return { kind: 'COUNTDOWN', restSeconds: it.restAfterExerciseSeconds! };
  }
  return null;
}

export interface UnifiedPrepEntry {
  key: string;
  planId?: string;
  title: string;
  mode: PrepPlanMode;
  durationMinutes?: number;
  items: PrepRunnerItem[];
  tabata?: PrepTabataConfig;
  circuit?: PrepCircuitConfig;
  notes?: string;
  done: boolean;
  loggedId?: string;
  log?: PrepLog;
  blockRef?: { sessionId: string; block: PrepPlannedBlock };
}

/**
 * Deduplicates planned PREP blocks and logged PrepLogs for one category on one date into
 * a single list of live plan entries (eliminating duplicate planned + logged cards).
 */
export function buildUnifiedPrepDayEntries(
  plannedBlocks: Array<{ sessionId: string; block: PrepPlannedBlock }>,
  logs: PrepLog[],
  fallbackTitle: string,
): UnifiedPrepEntry[] {
  const matchedLogIds = new Set<string>();
  const entries: UnifiedPrepEntry[] = [];

  for (const { sessionId, block } of plannedBlocks) {
    const matchedLog = block.loggedId ? logs.find((l) => l.id === block.loggedId) : undefined;
    if (matchedLog) matchedLogIds.add(matchedLog.id);

    const mode = matchedLog?.mode ?? block.mode;
    const items = matchedLog?.items ?? block.items;
    const done = isPrepPlanCompleted({
      mode,
      items,
      done: block.done,
      isLogged: block.done === false ? false : Boolean(matchedLog) && (mode === 'DURATION_FOCUS' || items.length === 0),
    });

    entries.push({
      key: `block:${sessionId}:${block.id}`,
      planId: matchedLog?.planId ?? block.planId,
      title: matchedLog?.title || block.title || fallbackTitle,
      mode,
      durationMinutes: matchedLog?.durationMinutes ?? (block.durationMinutes || undefined),
      items,
      tabata: matchedLog?.tabata ?? block.tabata,
      circuit: matchedLog?.circuit ?? block.circuit,
      notes: matchedLog?.notes,
      done,
      loggedId: matchedLog?.id ?? block.loggedId,
      log: matchedLog,
      blockRef: { sessionId, block },
    });
  }

  for (const log of logs) {
    if (matchedLogIds.has(log.id)) continue;
    const done = isPrepPlanCompleted({
      mode: log.mode,
      items: log.items,
      isLogged: true,
    });
    entries.push({
      key: `log:${log.id}`,
      planId: log.planId,
      title: log.title || fallbackTitle,
      mode: log.mode,
      durationMinutes: log.durationMinutes,
      items: log.items,
      tabata: log.tabata,
      circuit: log.circuit,
      notes: log.notes,
      done,
      loggedId: log.id,
      log,
    });
  }

  return entries;
}
