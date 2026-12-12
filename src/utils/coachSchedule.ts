import type {
  AppState,
  CoachDayPlan,
  CoachGroup,
  CoachPlannedBlock,
  CoachPlannedSession,
  CoachPlanTemplate,
  CoachRecurringPlan,
  WeekdayKey,
} from '../types';
import { shiftDay } from './dates';
import { uid } from './ids';
import { weekDaysOf, weekdayKeyOf } from './planning';
import { getBlockSubgroupLanes } from './coachScheduleSplit';

export { getBlockSubgroupLanes };

export function parseTimeMinutes(hhmm: string): number {
  const [hStr, mStr] = (hhmm || '').split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return Math.max(0, Math.min(24 * 60, h * 60 + m));
}

export function formatTimeMinutes(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function computeBlockMinutes(startTime: string, endTime: string): number {
  const diff = parseTimeMinutes(endTime) - parseTimeMinutes(startTime);
  return Math.max(5, diff);
}

export function addMinutesToTime(hhmm: string, deltaMinutes: number): string {
  return formatTimeMinutes(parseTimeMinutes(hhmm) + deltaMinutes);
}

export function nowMinutesOf(date: Date = new Date()): number {
  return date.getHours() * 60 + date.getMinutes();
}

export interface EffectiveGroupDay {
  source: 'OVERRIDE' | 'RECURRING' | 'PREVIOUS_WEEK' | 'GROUP_DEFAULT' | 'NONE';
  isRest: boolean;
  sessions: CoachPlannedSession[];
}

function cloneCoachBlockWithNewIds(block: CoachPlannedBlock): CoachPlannedBlock {
  return {
    ...block,
    id: uid(),
    bySubgroup: block.bySubgroup
      ? Object.fromEntries(Object.entries(block.bySubgroup).map(([k, v]) => [k, { ...v }]))
      : undefined,
  };
}

function cloneCoachSessionWithNewIds(session: CoachPlannedSession): CoachPlannedSession {
  return {
    ...session,
    id: uid(),
    blocks: session.blocks.map(cloneCoachBlockWithNewIds),
  };
}

export function cloneCoachSessionsForNewDate(sessions: CoachPlannedSession[]): CoachPlannedSession[] {
  return sessions.map(cloneCoachSessionWithNewIds);
}

export function computeCoachSessionEndTime(
  session: Pick<CoachPlannedSession, 'startTime' | 'endTime' | 'isDurationManual' | 'blocks'>,
): string {
  if (session.isDurationManual) {
    return addMinutesToTime(session.startTime, computeBlockMinutes(session.startTime, session.endTime));
  }
  if (session.blocks.length > 0) {
    return session.blocks[session.blocks.length - 1].endTime;
  }
  return session.endTime;
}

interface CoachScheduleIndex {
  dayPlanMap: Map<string, CoachDayPlan>;
  recurringPlanMap: Map<string, CoachRecurringPlan>;
  groupsWithRecurring: Set<string>;
  dayPlansByGroupWeekday: Map<string, CoachDayPlan[]>;
}

interface CachedCoachScheduleIndex {
  coachDayPlans: AppState['coachDayPlans'];
  coachRecurringPlans: AppState['coachRecurringPlans'];
  index: CoachScheduleIndex;
}

let lastScheduleIndex: CachedCoachScheduleIndex | null = null;

function getCoachScheduleIndex(
  state: Pick<AppState, 'coachRecurringPlans' | 'coachDayPlans'>,
): CoachScheduleIndex {
  if (
    lastScheduleIndex &&
    lastScheduleIndex.coachDayPlans === state.coachDayPlans &&
    lastScheduleIndex.coachRecurringPlans === state.coachRecurringPlans
  ) {
    return lastScheduleIndex.index;
  }

  const dayPlanMap = new Map<string, CoachDayPlan>();
  const dayPlansByGroupWeekday = new Map<string, CoachDayPlan[]>();
  for (const dp of state.coachDayPlans) {
    const compositeKey = `${dp.date}:${dp.groupId}`;
    if (!dayPlanMap.has(compositeKey)) {
      dayPlanMap.set(compositeKey, dp);
    }
    if (dp.id && dp.id !== compositeKey && !dayPlanMap.has(dp.id)) {
      dayPlanMap.set(dp.id, dp);
    }
    const gwKey = `${dp.groupId}:${weekdayKeyOf(dp.date)}`;
    const list = dayPlansByGroupWeekday.get(gwKey);
    if (list) {
      list.push(dp);
    } else {
      dayPlansByGroupWeekday.set(gwKey, [dp]);
    }
  }
  for (const list of dayPlansByGroupWeekday.values()) {
    list.sort((a, b) => a.date.localeCompare(b.date));
  }

  const recurringPlanMap = new Map<string, CoachRecurringPlan>();
  const groupsWithRecurring = new Set<string>();
  for (const rp of state.coachRecurringPlans) {
    groupsWithRecurring.add(rp.groupId);
    const compositeKey = `${rp.groupId}:${rp.weekday}`;
    if (!recurringPlanMap.has(compositeKey)) {
      recurringPlanMap.set(compositeKey, rp);
    }
    if (rp.id && rp.id !== compositeKey && !recurringPlanMap.has(rp.id)) {
      recurringPlanMap.set(rp.id, rp);
    }
  }

  const index: CoachScheduleIndex = {
    dayPlanMap,
    recurringPlanMap,
    groupsWithRecurring,
    dayPlansByGroupWeekday,
  };
  lastScheduleIndex = {
    coachDayPlans: state.coachDayPlans,
    coachRecurringPlans: state.coachRecurringPlans,
    index,
  };
  return index;
}

/**
 * Single source of truth resolver for Schedule, Plan, Training, and Hours:
 * 1. Date override (`coachDayPlans`: `${date}:${groupId}`)
 * 2. Recurring weekly base (`coachRecurringPlans`: `${groupId}:${weekday}`)
 * 3. Group default trainingDays skeleton (if weekday is in `group.trainingDays`)
 */
export function resolveEffectiveGroupDay(
  state: Pick<AppState, 'coachRecurringPlans' | 'coachDayPlans'>,
  group: CoachGroup,
  date: string,
): EffectiveGroupDay {
  const {
    dayPlanMap,
    recurringPlanMap,
    groupsWithRecurring,
    dayPlansByGroupWeekday,
  } = getCoachScheduleIndex(state);
  const dayId = `${date}:${group.id}`;
  const override = dayPlanMap.get(dayId);
  if (override) {
    return {
      source: 'OVERRIDE',
      isRest: override.isRest,
      sessions: override.isRest ? [] : override.sessions,
    };
  }

  const weekday = weekdayKeyOf(date);
  const recId = `${group.id}:${weekday}`;
  const recurring = recurringPlanMap.get(recId);
  if (recurring) {
    return {
      source: 'RECURRING',
      isRest: recurring.isRest,
      sessions: recurring.isRest ? [] : recurring.sessions,
    };
  }

  if (!groupsWithRecurring.has(group.id)) {
    const candidates = dayPlansByGroupWeekday.get(`${group.id}:${weekday}`);
    if (candidates) {
      for (let i = candidates.length - 1; i >= 0; i -= 1) {
        const prev = candidates[i];
        if (prev.date < date) {
          return {
            source: 'PREVIOUS_WEEK',
            isRest: prev.isRest,
            sessions: prev.isRest ? [] : prev.sessions,
          };
        }
      }
    }
  }

  if (group.trainingDays.includes(weekday)) {
    return {
      source: 'GROUP_DEFAULT',
      isRest: false,
      sessions: [
        {
          id: `default:${group.id}:${weekday}`,
          groupId: group.id,
          placeId: group.defaultPlaceId,
          startTime: group.startTime,
          endTime: group.endTime,
          name: group.name,
          isRest: false,
          blocks: [],
        },
      ],
    };
  }

  return { source: 'NONE', isRest: true, sessions: [] };
}

export function saveCoachDayOverride(
  state: AppState,
  groupId: string,
  date: string,
  isRest: boolean,
  sessions: CoachPlannedSession[],
): AppState {
  const id = `${date}:${groupId}`;
  const entry: CoachDayPlan = {
    id,
    date,
    groupId,
    isRest,
    sessions: isRest ? [] : sessions,
    updatedAt: new Date().toISOString(),
  };
  const rest = state.coachDayPlans.filter((dp) => dp.id !== id && !(dp.date === date && dp.groupId === groupId));
  return { ...state, coachDayPlans: [...rest, entry] };
}

export function clearCoachDayOverride(state: AppState, groupId: string, date: string): AppState {
  const id = `${date}:${groupId}`;
  return {
    ...state,
    coachDayPlans: state.coachDayPlans.filter((dp) => dp.id !== id && !(dp.date === date && dp.groupId === groupId)),
  };
}

export function saveCoachRecurringDay(
  state: AppState,
  groupId: string,
  weekday: WeekdayKey,
  isRest: boolean,
  sessions: CoachPlannedSession[],
  clearOverrideDate?: string,
): AppState {
  const id = `${groupId}:${weekday}`;
  const entry: CoachRecurringPlan = {
    id,
    groupId,
    weekday,
    isRest,
    sessions: isRest ? [] : sessions.map((s) => ({ ...s, isRest: false })),
    updatedAt: new Date().toISOString(),
  };
  const nextRec = [...state.coachRecurringPlans.filter((rp) => rp.id !== id && !(rp.groupId === groupId && rp.weekday === weekday)), entry];
  let next: AppState = { ...state, coachRecurringPlans: nextRec };
  if (clearOverrideDate) {
    next = clearCoachDayOverride(next, groupId, clearOverrideDate);
  }
  return next;
}

function normalizeSessionBounds(session: CoachPlannedSession): CoachPlannedSession {
  const sorted = [...session.blocks].sort((a, b) => parseTimeMinutes(a.startTime) - parseTimeMinutes(b.startTime));
  if (sorted.length === 0) return { ...session, blocks: sorted };
  let minStart = parseTimeMinutes(session.startTime);
  let maxEnd = parseTimeMinutes(session.endTime);
  for (const b of sorted) {
    const bs = parseTimeMinutes(b.startTime);
    const be = parseTimeMinutes(b.endTime);
    if (bs < minStart) minStart = bs;
    if (be > maxEnd) maxEnd = be;
  }
  if (session.isDurationManual) {
    const manualEnd = parseTimeMinutes(session.endTime);
    if (manualEnd >= maxEnd) {
      maxEnd = manualEnd;
    }
  }
  return {
    ...session,
    startTime: formatTimeMinutes(minStart),
    endTime: formatTimeMinutes(maxEnd),
    blocks: sorted,
  };
}

/**
 * Inserts or updates a block in either the specific day override (`DAY`) or the recurring weekly plan (`RECURRING`).
 * Used by both Schedule and Plan modals — maintaining a single source of truth.
 */
export function upsertCoachBlockInDay(
  state: AppState,
  group: CoachGroup,
  date: string,
  sessionId: string | undefined,
  block: CoachPlannedBlock,
  scope: 'DAY' | 'RECURRING',
): AppState {
  const weekday = weekdayKeyOf(date);
  const resolved = resolveEffectiveGroupDay(state, group, date);
  let sessions = resolved.sessions.map((s) => ({
    ...s,
    blocks: s.blocks.map((b) => ({ ...b })),
  }));

  if (sessions.length === 0) {
    sessions = [
      {
        id: uid(),
        groupId: group.id,
        placeId: block.placeId ?? group.defaultPlaceId,
        startTime: block.startTime || group.startTime,
        endTime: block.endTime || group.endTime,
        name: group.name,
        isRest: false,
        blocks: [block],
      },
    ];
  } else {
    const targetIdx = sessionId ? sessions.findIndex((s) => s.id === sessionId) : 0;
    const idx = targetIdx >= 0 ? targetIdx : 0;
    const target = sessions[idx];
    const exists = target.blocks.some((b) => b.id === block.id);
    const nextBlocks = exists
      ? target.blocks.map((b) => (b.id === block.id ? block : b))
      : [...target.blocks, block];
    sessions[idx] = normalizeSessionBounds({
      ...target,
      isRest: false,
      blocks: nextBlocks,
    });
  }

  if (scope === 'RECURRING') {
    return saveCoachRecurringDay(state, group.id, weekday, false, sessions, date);
  }
  return saveCoachDayOverride(state, group.id, date, false, sessions);
}

/**
 * Batch-appends multiple blocks sequentially into a single session in `DAY` or `RECURRING` scope.
 */
export function upsertCoachBlocksBatchInDay(
  state: AppState,
  group: CoachGroup,
  date: string,
  sessionId: string | undefined,
  blocks: CoachPlannedBlock[],
  scope: 'DAY' | 'RECURRING',
): AppState {
  if (blocks.length === 0) return state;
  const weekday = weekdayKeyOf(date);
  const resolved = resolveEffectiveGroupDay(state, group, date);
  let sessions = resolved.sessions.map((s) => ({
    ...s,
    blocks: s.blocks.map((b) => ({ ...b })),
  }));

  if (sessions.length === 0) {
    sessions = [
      normalizeSessionBounds({
        id: uid(),
        groupId: group.id,
        placeId: blocks[0].placeId ?? group.defaultPlaceId,
        startTime: blocks[0].startTime || group.startTime,
        endTime: blocks[blocks.length - 1].endTime || group.endTime,
        name: group.name,
        isRest: false,
        blocks,
      }),
    ];
  } else {
    const targetIdx = sessionId ? sessions.findIndex((s) => s.id === sessionId) : 0;
    const idx = targetIdx >= 0 ? targetIdx : 0;
    const target = sessions[idx];
    sessions[idx] = normalizeSessionBounds({
      ...target,
      isRest: false,
      blocks: [...target.blocks, ...blocks],
    });
  }

  if (scope === 'RECURRING') {
    return saveCoachRecurringDay(state, group.id, weekday, false, sessions, date);
  }
  return saveCoachDayOverride(state, group.id, date, false, sessions);
}

/**
 * Reorders blocks within a session and recalculates sequential `startTime` / `endTime`
 * anchored at the earliest start time, strictly preserving each block's `minutes` duration.
 */
export function reorderCoachSessionBlocks(
  blocks: CoachPlannedBlock[],
  fromIndex: number,
  toIndex: number,
): CoachPlannedBlock[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= blocks.length ||
    toIndex >= blocks.length
  ) {
    return blocks;
  }
  const anchorStart = Math.min(...blocks.map((b) => parseTimeMinutes(b.startTime)));
  const reordered = [...blocks];
  const [moved] = reordered.splice(fromIndex, 1);
  reordered.splice(toIndex, 0, moved);

  let cursor = anchorStart;
  return reordered.map((b) => {
    const dur = Math.max(5, b.minutes || computeBlockMinutes(b.startTime, b.endTime));
    const startTime = formatTimeMinutes(cursor);
    const endTime = formatTimeMinutes(cursor + dur);
    cursor += dur;
    return {
      ...b,
      minutes: dur,
      startTime,
      endTime,
    };
  });
}

export function deleteCoachBlockFromDay(
  state: AppState,
  group: CoachGroup,
  date: string,
  sessionId: string,
  blockId: string,
  scope: 'DAY' | 'RECURRING',
): AppState {
  const weekday = weekdayKeyOf(date);
  const resolved = resolveEffectiveGroupDay(state, group, date);
  const sessions = resolved.sessions.map((s) =>
    s.id === sessionId ? { ...s, blocks: s.blocks.filter((b) => b.id !== blockId) } : s,
  );
  if (scope === 'RECURRING') {
    return saveCoachRecurringDay(state, group.id, weekday, false, sessions, date);
  }
  return saveCoachDayOverride(state, group.id, date, false, sessions);
}

export function saveCoachWeekAsTemplate(
  state: AppState,
  group: CoachGroup,
  weekStart: string,
  name: string,
  existingTemplateId?: string,
): CoachPlanTemplate {
  const days = weekDaysOf(weekStart).map((date) => {
    const resolved = resolveEffectiveGroupDay(state, group, date);
    return {
      weekIndex: 0,
      weekday: weekdayKeyOf(date),
      isRest: resolved.isRest,
      sessions: resolved.sessions.map(cloneCoachSessionWithNewIds),
    };
  });
  return {
    id: existingTemplateId || uid(),
    name: name.trim(),
    groupId: group.id,
    sourceWeekStart: weekStart,
    weeksCount: 1,
    days,
    updatedAt: new Date().toISOString(),
  };
}

function normalizedSubgroupEntriesEqual(
  a: CoachPlannedBlock['bySubgroup'],
  b: CoachPlannedBlock['bySubgroup'],
): boolean {
  const entriesA = Object.entries(a ?? {})
    .filter(([, v]) => v !== undefined)
    .sort(([ka], [kb]) => ka.localeCompare(kb));
  const entriesB = Object.entries(b ?? {})
    .filter(([, v]) => v !== undefined)
    .sort(([ka], [kb]) => ka.localeCompare(kb));
  if (entriesA.length !== entriesB.length) return false;
  for (let i = 0; i < entriesA.length; i += 1) {
    const [keyA, valA] = entriesA[i];
    const [keyB, valB] = entriesB[i];
    if (keyA !== keyB) return false;
    if (
      valA.kind !== valB.kind ||
      (valA.activity || '') !== (valB.activity || '') ||
      (valA.prepPlanId || '') !== (valB.prepPlanId || '') ||
      (valA.title || '') !== (valB.title || '') ||
      (valA.notes || '') !== (valB.notes || '') ||
      (valA.coachIdOverride || '') !== (valB.coachIdOverride || '') ||
      (valA.laneName || '') !== (valB.laneName || '')
    ) {
      return false;
    }
  }
  return true;
}

function plannedBlocksMatch(a: CoachPlannedBlock, b: CoachPlannedBlock): boolean {
  return (
    a.kind === b.kind &&
    (a.startTime || '') === (b.startTime || '') &&
    (a.endTime || '') === (b.endTime || '') &&
    a.minutes === b.minutes &&
    (a.placeId || '') === (b.placeId || '') &&
    (a.coachIdOverride || '') === (b.coachIdOverride || '') &&
    Boolean(a.splitBySubgroup) === Boolean(b.splitBySubgroup) &&
    (a.activity || '') === (b.activity || '') &&
    (a.prepPlanId || '') === (b.prepPlanId || '') &&
    (a.title || '') === (b.title || '') &&
    (a.notes || '') === (b.notes || '') &&
    normalizedSubgroupEntriesEqual(a.bySubgroup, b.bySubgroup)
  );
}

function plannedSessionsMatch(a: CoachPlannedSession, b: CoachPlannedSession): boolean {
  if (
    (a.startTime || '') !== (b.startTime || '') ||
    (a.endTime || '') !== (b.endTime || '') ||
    (a.placeId || '') !== (b.placeId || '') ||
    (a.name || '') !== (b.name || '') ||
    Boolean(a.isRest) !== Boolean(b.isRest) ||
    Boolean(a.isDurationManual) !== Boolean(b.isDurationManual) ||
    a.blocks.length !== b.blocks.length
  ) {
    return false;
  }
  for (let i = 0; i < a.blocks.length; i += 1) {
    if (!plannedBlocksMatch(a.blocks[i], b.blocks[i])) return false;
  }
  return true;
}

export function coachWeekTemplateMatchesCurrent(
  state: Pick<AppState, 'coachRecurringPlans' | 'coachDayPlans'>,
  group: CoachGroup,
  weekStart: string,
  template: CoachPlanTemplate,
): boolean {
  for (const date of weekDaysOf(weekStart)) {
    const weekday = weekdayKeyOf(date);
    const tplDay =
      template.days.find((d) => d.weekIndex === 0 && d.weekday === weekday) ??
      template.days.find((d) => d.weekday === weekday);
    if (!tplDay) return false;
    const resolved = resolveEffectiveGroupDay(state, group, date);
    if (Boolean(resolved.isRest) !== Boolean(tplDay.isRest)) return false;
    if (resolved.isRest) continue;
    if (resolved.sessions.length !== tplDay.sessions.length) return false;
    for (let i = 0; i < resolved.sessions.length; i += 1) {
      if (!plannedSessionsMatch(resolved.sessions[i], tplDay.sessions[i])) return false;
    }
  }
  return true;
}

export function applyCoachPlanTemplate(
  state: AppState,
  group: CoachGroup,
  template: CoachPlanTemplate,
  startWeekStart: string,
  target: 'OVERRIDE' | 'RECURRING',
): AppState {
  let next = state;
  const weekDates = weekDaysOf(startWeekStart);

  for (const tplDay of template.days) {
    const clonedSessions = tplDay.sessions.map((s) => ({
      ...cloneCoachSessionWithNewIds(s),
      groupId: group.id,
    }));
    if (target === 'RECURRING') {
      const targetDate = weekDates.find((d) => weekdayKeyOf(d) === tplDay.weekday);
      next = saveCoachRecurringDay(next, group.id, tplDay.weekday, tplDay.isRest, clonedSessions, targetDate);
    } else {
      const baseWeek = shiftDay(startWeekStart, tplDay.weekIndex * 7);
      const targetDate = weekDaysOf(baseWeek).find((d) => weekdayKeyOf(d) === tplDay.weekday);
      if (targetDate) {
        next = saveCoachDayOverride(next, group.id, targetDate, tplDay.isRest, clonedSessions);
      }
    }
  }
  return next;
}

export function copyCoachWeekFromPast(
  state: AppState,
  group: CoachGroup,
  fromWeekStart: string,
  toWeekStart: string,
): AppState {
  const fromDates = weekDaysOf(fromWeekStart);
  const toDates = weekDaysOf(toWeekStart);
  let next = state;
  for (let i = 0; i < 7; i += 1) {
    const sourceResolved = resolveEffectiveGroupDay(state, group, fromDates[i]);
    const clonedSessions = sourceResolved.sessions.map((s) => ({
      ...cloneCoachSessionWithNewIds(s),
      groupId: group.id,
    }));
    next = saveCoachDayOverride(next, group.id, toDates[i], sourceResolved.isRest, clonedSessions);
  }
  return next;
}

export interface LiveCoachRotation {
  group: CoachGroup;
  session: CoachPlannedSession;
  currentBlock?: CoachPlannedBlock;
  nextBlock?: CoachPlannedBlock;
}

/**
 * Finds active sessions whose start..end spans `nowMinutes` on `date`.
 * Paired subgroups stay together under their parent group.
 */
export function resolveLiveCoachRotations(
  state: Pick<AppState, 'coachGroups' | 'coachRecurringPlans' | 'coachDayPlans'>,
  date: string,
  nowMinutes: number,
  onlyCoachId?: string,
): LiveCoachRotation[] {
  const out: LiveCoachRotation[] = [];
  for (const group of state.coachGroups) {
    if (onlyCoachId && !group.coachIds.includes(onlyCoachId)) continue;
    const resolved = resolveEffectiveGroupDay(state, group, date);
    if (resolved.isRest) continue;
    for (const session of resolved.sessions) {
      if (session.isRest) continue;
      const blocks = [...session.blocks].sort((a, b) => parseTimeMinutes(a.startTime) - parseTimeMinutes(b.startTime));
      const sessStart = blocks.length ? Math.min(parseTimeMinutes(session.startTime), parseTimeMinutes(blocks[0].startTime)) : parseTimeMinutes(session.startTime);
      const sessEnd = blocks.length ? Math.max(parseTimeMinutes(session.endTime), parseTimeMinutes(blocks[blocks.length - 1].endTime)) : parseTimeMinutes(session.endTime);
      if (nowMinutes < sessStart || nowMinutes >= sessEnd) continue;

      const currentIdx = blocks.findIndex(
        (b) => nowMinutes >= parseTimeMinutes(b.startTime) && nowMinutes < parseTimeMinutes(b.endTime),
      );
      const currentBlock = currentIdx >= 0 ? blocks[currentIdx] : undefined;
      const nextBlock =
        currentIdx >= 0
          ? blocks[currentIdx + 1]
          : blocks.find((b) => parseTimeMinutes(b.startTime) > nowMinutes);

      out.push({ group, session, currentBlock, nextBlock });
    }
  }
  return out;
}

export interface MoveCoachBlockParams {
  date: string;
  fromGroup: CoachGroup;
  fromSessionId: string;
  blockId: string;
  toGroup: CoachGroup;
  toSessionId?: string;
  toIndex: number;
  scope?: 'DAY' | 'RECURRING';
}

export function recalculateCoachSessionBlocks(
  blocks: CoachPlannedBlock[],
  anchorStart: number,
): CoachPlannedBlock[] {
  let cursor = anchorStart;
  return blocks.map((b) => {
    const dur = Math.max(5, b.minutes || computeBlockMinutes(b.startTime, b.endTime));
    const startTime = formatTimeMinutes(cursor);
    const endTime = formatTimeMinutes(cursor + dur);
    cursor += dur;
    return {
      ...b,
      minutes: dur,
      startTime,
      endTime,
    };
  });
}

function adaptBlockForTargetGroup(
  block: CoachPlannedBlock,
  fromGroup: CoachGroup,
  toGroup: CoachGroup,
): CoachPlannedBlock {
  const minutes = Math.max(5, block.minutes || computeBlockMinutes(block.startTime, block.endTime));
  if (!block.splitBySubgroup) {
    return {
      ...block,
      id: uid(),
      minutes,
      bySubgroup: block.bySubgroup
        ? Object.fromEntries(Object.entries(block.bySubgroup).map(([k, v]) => [k, { ...v }]))
        : undefined,
    };
  }

  const sourceLanes = getBlockSubgroupLanes(block, fromGroup);
  if (toGroup.subgroups.length >= 2) {
    const nextBySubgroup: NonNullable<CoachPlannedBlock['bySubgroup']> = {};
    const count = Math.min(sourceLanes.length, toGroup.subgroups.length);
    for (let i = 0; i < count; i += 1) {
      const detail = sourceLanes[i]?.detail;
      if (detail) {
        nextBySubgroup[toGroup.subgroups[i].id] = { ...detail };
      }
    }
    return {
      ...block,
      id: uid(),
      minutes,
      splitBySubgroup: true,
      bySubgroup: nextBySubgroup,
    };
  }

  if (toGroup.subgroups.length === 0 && fromGroup.subgroups.length === 0) {
    return {
      ...block,
      id: uid(),
      minutes,
      splitBySubgroup: true,
      bySubgroup: block.bySubgroup
        ? Object.fromEntries(Object.entries(block.bySubgroup).map(([k, v]) => [k, { ...v }]))
        : undefined,
    };
  }

  const lane0 = sourceLanes[0]?.detail;
  const { bySubgroup: _omitted, ...rest } = block;
  return {
    ...rest,
    id: uid(),
    minutes,
    splitBySubgroup: false,
    kind: lane0 ? lane0.kind : block.kind,
    activity: lane0 ? lane0.activity : block.activity,
    prepPlanId: lane0 ? lane0.prepPlanId : block.prepPlanId,
    title: lane0 ? lane0.title : block.title,
    notes: lane0 ? lane0.notes : block.notes,
    coachIdOverride: lane0 ? lane0.coachIdOverride : block.coachIdOverride,
  };
}

export function shiftCoachSessionTimes(
  state: AppState,
  group: CoachGroup,
  date: string,
  sessionId: string,
  deltaMinutes: number,
  scope: 'DAY' | 'RECURRING' = 'DAY',
): AppState {
  if (deltaMinutes === 0) return state;
  const resolved = resolveEffectiveGroupDay(state, group, date);
  if (resolved.sessions.length === 0) return state;

  const targetIdx = sessionId ? resolved.sessions.findIndex((s) => s.id === sessionId) : 0;
  const idx = targetIdx >= 0 ? targetIdx : 0;
  const target = resolved.sessions[idx];

  const minStart = Math.min(
    parseTimeMinutes(target.startTime),
    ...target.blocks.map((b) => parseTimeMinutes(b.startTime)),
  );
  const maxEnd = Math.max(
    parseTimeMinutes(target.endTime),
    ...target.blocks.map((b) => parseTimeMinutes(b.endTime)),
  );
  const effectiveDelta =
    deltaMinutes > 0
      ? Math.min(deltaMinutes, Math.max(0, 24 * 60 - maxEnd))
      : Math.max(deltaMinutes, -minStart);
  if (effectiveDelta === 0) return state;

  const nextSessions = resolved.sessions.map((s, sIdx) =>
    sIdx !== idx
      ? s
      : {
          ...s,
          isRest: false,
          startTime: addMinutesToTime(s.startTime, effectiveDelta),
          endTime: addMinutesToTime(s.endTime, effectiveDelta),
          blocks: s.blocks.map((b) => ({
            ...b,
            startTime: addMinutesToTime(b.startTime, effectiveDelta),
            endTime: addMinutesToTime(b.endTime, effectiveDelta),
          })),
        },
  );

  return scope === 'RECURRING'
    ? saveCoachRecurringDay(state, group.id, weekdayKeyOf(date), false, nextSessions, date)
    : saveCoachDayOverride(state, group.id, date, false, nextSessions);
}

export function moveCoachBlockBetweenGroups(
  state: AppState,
  params: MoveCoachBlockParams,
): AppState {
  const { date, fromGroup, fromSessionId, blockId, toGroup, toSessionId, toIndex } = params;
  const scope = params.scope ?? 'DAY';
  const weekday = weekdayKeyOf(date);

  if (fromGroup.id === toGroup.id) {
    const resolved = resolveEffectiveGroupDay(state, fromGroup, date);
    let sessionIdx = resolved.sessions.findIndex((s) => s.id === fromSessionId);
    if (sessionIdx < 0) {
      sessionIdx = resolved.sessions.findIndex((s) => s.blocks.some((b) => b.id === blockId));
    }
    if (sessionIdx < 0) return state;
    const session = resolved.sessions[sessionIdx];
    const fromIndex = session.blocks.findIndex((b) => b.id === blockId);
    if (fromIndex < 0) return state;

    const clampedTo = Math.max(0, Math.min(session.blocks.length - 1, toIndex));
    if (fromIndex === clampedTo) return state;

    const nextSessions = resolved.sessions.map((s, i) =>
      i === sessionIdx
        ? normalizeSessionBounds({
            ...s,
            isRest: false,
            blocks: reorderCoachSessionBlocks(s.blocks, fromIndex, clampedTo),
          })
        : s,
    );
    return scope === 'RECURRING'
      ? saveCoachRecurringDay(state, fromGroup.id, weekday, false, nextSessions, date)
      : saveCoachDayOverride(state, fromGroup.id, date, false, nextSessions);
  }

  const fromResolved = resolveEffectiveGroupDay(state, fromGroup, date);
  let fromSessionIdx = fromResolved.sessions.findIndex((s) => s.id === fromSessionId);
  if (fromSessionIdx < 0) {
    fromSessionIdx = fromResolved.sessions.findIndex((s) => s.blocks.some((b) => b.id === blockId));
  }
  if (fromSessionIdx < 0) return state;
  const fromSession = fromResolved.sessions[fromSessionIdx];
  const block = fromSession.blocks.find((b) => b.id === blockId);
  if (!block) return state;

  const remaining = fromSession.blocks.filter((b) => b.id !== blockId);
  const updatedFromBlocks =
    remaining.length > 0
      ? recalculateCoachSessionBlocks(
          remaining,
          Math.min(...fromSession.blocks.map((b) => parseTimeMinutes(b.startTime))),
        )
      : [];
  const updatedFromSession =
    updatedFromBlocks.length > 0
      ? normalizeSessionBounds({ ...fromSession, blocks: updatedFromBlocks })
      : { ...fromSession, blocks: [] };
  const nextFromSessions = fromResolved.sessions.map((s, i) =>
    i === fromSessionIdx ? updatedFromSession : s,
  );

  const adaptedBlock = adaptBlockForTargetGroup(block, fromGroup, toGroup);
  let nextState =
    scope === 'RECURRING'
      ? saveCoachRecurringDay(state, fromGroup.id, weekday, false, nextFromSessions, date)
      : saveCoachDayOverride(state, fromGroup.id, date, false, nextFromSessions);

  const toResolved = resolveEffectiveGroupDay(nextState, toGroup, date);
  const toSessions =
    toResolved.isRest || toResolved.sessions.length === 0
      ? [
          {
            id: uid(),
            groupId: toGroup.id,
            placeId: toGroup.defaultPlaceId,
            startTime: toGroup.startTime,
            endTime: toGroup.endTime,
            name: toGroup.name,
            isRest: false,
            blocks: [] as CoachPlannedBlock[],
          },
        ]
      : toResolved.sessions.map((s) => ({ ...s, blocks: [...s.blocks] }));

  const targetIdx = toSessionId ? toSessions.findIndex((s) => s.id === toSessionId) : 0;
  const resolvedTargetIdx = targetIdx >= 0 ? targetIdx : 0;
  const targetSession = toSessions[resolvedTargetIdx];
  const insertIdx = Math.max(0, Math.min(targetSession.blocks.length, toIndex));
  const anchorStart =
    targetSession.blocks.length > 0
      ? Math.min(...targetSession.blocks.map((b) => parseTimeMinutes(b.startTime)))
      : parseTimeMinutes(targetSession.startTime || toGroup.startTime);

  const insertedBlocks = [...targetSession.blocks];
  insertedBlocks.splice(insertIdx, 0, adaptedBlock);
  toSessions[resolvedTargetIdx] = normalizeSessionBounds({
    ...targetSession,
    isRest: false,
    blocks: recalculateCoachSessionBlocks(insertedBlocks, anchorStart),
  });

  nextState =
    scope === 'RECURRING'
      ? saveCoachRecurringDay(nextState, toGroup.id, weekday, false, toSessions, date)
      : saveCoachDayOverride(nextState, toGroup.id, date, false, toSessions);

  return nextState;
}

export function blockMatchesPlaceFilter(
  block: CoachPlannedBlock,
  session: CoachPlannedSession,
  group: CoachGroup,
  placeIds: string[],
): boolean {
  if (placeIds.length === 0) return true;
  const effectivePlace = block.placeId ?? session.placeId ?? group.defaultPlaceId;
  return Boolean(effectivePlace && placeIds.includes(effectivePlace));
}

export function blockMatchesCoachFilter(
  block: CoachPlannedBlock,
  group: CoachGroup,
  coachIds: string[],
): boolean {
  if (coachIds.length === 0) return true;
  let effectiveIds: string[];
  if (!block.splitBySubgroup) {
    effectiveIds = block.coachIdOverride ? [block.coachIdOverride] : group.coachIds;
  } else {
    const laneCoachIds = getBlockSubgroupLanes(block, group)
      .map((lane) => lane.detail?.coachIdOverride ?? block.coachIdOverride ?? lane.defaultCoachId)
      .filter((id): id is string => Boolean(id));
    effectiveIds = laneCoachIds.length > 0 ? laneCoachIds : group.coachIds;
  }
  return effectiveIds.some((id) => coachIds.includes(id));
}

export function isBlockActiveNow(
  block: CoachPlannedBlock,
  date: string,
  nowMinutes: number,
  todayDate: string,
): boolean {
  return (
    date === todayDate &&
    nowMinutes >= parseTimeMinutes(block.startTime) &&
    nowMinutes < parseTimeMinutes(block.endTime)
  );
}
