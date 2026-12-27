import type {
  AppState,
  CoachAthlete,
  CoachAthleteDayPlan,
  CoachAthleteRecurringPlan,
  CoachDayPlan,
  CoachGroup,
  CoachPlannedBlock,
  CoachPlannedSession,
  CoachRecurringPlan,
  WeekdayKey,
} from '../types';
import { uid } from './ids';
import { weekdayKeyOf } from './planning';
import {
  isGroupActiveOnDate,
  orderGroupAthletes,
  resolveGroupDefaultSessions,
} from './coachGroups';
import { getBlockSubgroupLanes } from './coachScheduleSplit';
import { hasCompetitionCancellingTraining } from './coachCompetitions';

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
  state: Pick<AppState, 'coachRecurringPlans' | 'coachDayPlans'> & {
    coachCompetitions?: AppState['coachCompetitions'];
  },
  group: CoachGroup,
  date: string,
): EffectiveGroupDay {
  if (!isGroupActiveOnDate(group, date)) {
    return { source: 'NONE', isRest: true, sessions: [] };
  }
  if (hasCompetitionCancellingTraining(state.coachCompetitions, group.id, date)) {
    return { source: 'NONE', isRest: true, sessions: [] };
  }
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
    const defaultSessions = resolveGroupDefaultSessions(group, weekday);
    if (defaultSessions.length > 0) {
      return {
        source: 'GROUP_DEFAULT',
        isRest: false,
        sessions: defaultSessions,
      };
    }
  }

  return { source: 'NONE', isRest: true, sessions: [] };
}

/**
 * Checks whether the group has a regular non-rest training session on `date`,
 * ignoring any competition `cancelGroupTraining` suppression.
 */
export function hasUnderlyingGroupTraining(
  state: Pick<AppState, 'coachRecurringPlans' | 'coachDayPlans'>,
  group: CoachGroup,
  date: string,
): boolean {
  const resolved = resolveEffectiveGroupDay(
    {
      coachRecurringPlans: state.coachRecurringPlans,
      coachDayPlans: state.coachDayPlans,
    },
    group,
    date,
  );
  return !resolved.isRest && resolved.sessions.length > 0;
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

export function normalizeSessionBounds(session: CoachPlannedSession): CoachPlannedSession {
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
  state: Pick<AppState, 'coachGroups' | 'coachRecurringPlans' | 'coachDayPlans'> & {
    coachCompetitions?: AppState['coachCompetitions'];
  },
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

export interface EffectiveAthleteDay {
  source: 'ATHLETE_OVERRIDE' | 'ATHLETE_RECURRING' | 'GROUP';
  groupSource: EffectiveGroupDay['source'];
  isRest: boolean;
  sessions: CoachPlannedSession[];
}

export type AthleteScheduleStateSlice = Pick<AppState, 'coachRecurringPlans' | 'coachDayPlans'> & {
  coachAthleteRecurringPlans?: AppState['coachAthleteRecurringPlans'];
  coachAthleteDayPlans?: AppState['coachAthleteDayPlans'];
  coachAthletes?: AppState['coachAthletes'];
  coachCompetitions?: AppState['coachCompetitions'];
};

interface CoachAthleteScheduleIndex {
  dayPlanMap: Map<string, CoachAthleteDayPlan>;
  recurringPlanMap: Map<string, CoachAthleteRecurringPlan>;
}

let lastAthleteScheduleIndex: {
  dayPlans: AppState['coachAthleteDayPlans'] | undefined;
  recurringPlans: AppState['coachAthleteRecurringPlans'] | undefined;
  index: CoachAthleteScheduleIndex;
} | null = null;

function getCoachAthleteScheduleIndex(
  state: Pick<AthleteScheduleStateSlice, 'coachAthleteDayPlans' | 'coachAthleteRecurringPlans'>,
): CoachAthleteScheduleIndex {
  if (
    lastAthleteScheduleIndex &&
    lastAthleteScheduleIndex.dayPlans === state.coachAthleteDayPlans &&
    lastAthleteScheduleIndex.recurringPlans === state.coachAthleteRecurringPlans
  ) {
    return lastAthleteScheduleIndex.index;
  }

  const dayPlanMap = new Map<string, CoachAthleteDayPlan>();
  for (const dp of state.coachAthleteDayPlans ?? []) {
    const compositeKey = `${dp.date}:${dp.groupId}:${dp.athleteId}`;
    if (!dayPlanMap.has(compositeKey)) dayPlanMap.set(compositeKey, dp);
    if (dp.id && dp.id !== compositeKey && !dayPlanMap.has(dp.id)) dayPlanMap.set(dp.id, dp);
  }

  const recurringPlanMap = new Map<string, CoachAthleteRecurringPlan>();
  for (const rp of state.coachAthleteRecurringPlans ?? []) {
    const compositeKey = `${rp.groupId}:${rp.athleteId}:${rp.weekday}`;
    if (!recurringPlanMap.has(compositeKey)) recurringPlanMap.set(compositeKey, rp);
    if (rp.id && rp.id !== compositeKey && !recurringPlanMap.has(rp.id)) recurringPlanMap.set(rp.id, rp);
  }

  const index: CoachAthleteScheduleIndex = { dayPlanMap, recurringPlanMap };
  lastAthleteScheduleIndex = {
    dayPlans: state.coachAthleteDayPlans,
    recurringPlans: state.coachAthleteRecurringPlans,
    index,
  };
  return index;
}

function flattenBlockForAthlete(
  block: CoachPlannedBlock,
  group: CoachGroup,
  subgroupId: string | undefined,
): CoachPlannedBlock {
  if (!block.splitBySubgroup) return block;
  const lanes = getBlockSubgroupLanes(block, group);
  const matched = (subgroupId ? lanes.find((l) => l.id === subgroupId) : undefined) ?? lanes[0];
  const detail = matched?.detail;
  const { bySubgroup: _omit, ...rest } = block;
  if (!detail) {
    return { ...rest, splitBySubgroup: false };
  }
  return {
    ...rest,
    splitBySubgroup: false,
    kind: detail.kind,
    activity: detail.activity,
    prepPlanId: detail.prepPlanId,
    inlinePrepPlan: detail.inlinePrepPlan,
    title: detail.title ?? block.title,
    notes: detail.notes ?? block.notes,
    coachIdOverride: detail.coachIdOverride ?? block.coachIdOverride,
  };
}

/**
 * Individual gymnast plan resolver with exact precedence:
 * 1. `coachAthleteDayPlans` override for `(date, groupId, athleteId)` (`source: 'ATHLETE_OVERRIDE'`)
 * 2. `coachAthleteRecurringPlans` for `(weekday, groupId, athleteId)` (`source: 'ATHLETE_RECURRING'`)
 * 3. Fallback to `resolveEffectiveGroupDay(state, group, date)` (`source: 'GROUP'`)
 */
export function resolveEffectiveAthleteDay(
  state: AthleteScheduleStateSlice,
  group: CoachGroup,
  athleteId: string,
  date: string,
): EffectiveAthleteDay {
  const { dayPlanMap, recurringPlanMap } = getCoachAthleteScheduleIndex(state);
  const dayOverride = dayPlanMap.get(`${date}:${group.id}:${athleteId}`);
  if (dayOverride) {
    return {
      source: 'ATHLETE_OVERRIDE',
      groupSource: 'NONE',
      isRest: dayOverride.isRest,
      sessions: dayOverride.isRest ? [] : dayOverride.sessions,
    };
  }

  const weekday = weekdayKeyOf(date);
  const recOverride = recurringPlanMap.get(`${group.id}:${athleteId}:${weekday}`);
  if (recOverride) {
    return {
      source: 'ATHLETE_RECURRING',
      groupSource: 'NONE',
      isRest: recOverride.isRest,
      sessions: recOverride.isRest ? [] : recOverride.sessions,
    };
  }

  const groupResolved = resolveEffectiveGroupDay(state, group, date);
  if (groupResolved.isRest) {
    return {
      source: 'GROUP',
      groupSource: groupResolved.source,
      isRest: true,
      sessions: [],
    };
  }

  const hasSplit = groupResolved.sessions.some((s) => s.blocks.some((b) => b.splitBySubgroup));
  const athlete: CoachAthlete | undefined = hasSplit
    ? state.coachAthletes?.find((a) => a.id === athleteId)
    : undefined;
  const sessions =
    hasSplit && athlete
      ? groupResolved.sessions.map((s) => ({
          ...s,
          blocks: s.blocks.map((b) => flattenBlockForAthlete(b, group, athlete.subgroupByGroup[group.id])),
        }))
      : groupResolved.sessions;

  return {
    source: 'GROUP',
    groupSource: groupResolved.source,
    isRest: false,
    sessions,
  };
}

export function saveCoachAthleteDayOverride(
  state: AppState,
  groupId: string,
  athleteId: string,
  date: string,
  isRest: boolean,
  sessions: CoachPlannedSession[],
): AppState {
  const id = `${date}:${groupId}:${athleteId}`;
  const entry: CoachAthleteDayPlan = {
    id,
    date,
    groupId,
    athleteId,
    isRest,
    sessions: isRest ? [] : sessions,
    updatedAt: new Date().toISOString(),
  };
  const rest = state.coachAthleteDayPlans.filter(
    (dp) => dp.id !== id && !(dp.date === date && dp.groupId === groupId && dp.athleteId === athleteId),
  );
  return { ...state, coachAthleteDayPlans: [...rest, entry] };
}

export function clearCoachAthleteDayOverride(
  state: AppState,
  groupId: string,
  athleteId: string,
  date: string,
): AppState {
  const id = `${date}:${groupId}:${athleteId}`;
  return {
    ...state,
    coachAthleteDayPlans: state.coachAthleteDayPlans.filter(
      (dp) => dp.id !== id && !(dp.date === date && dp.groupId === groupId && dp.athleteId === athleteId),
    ),
  };
}

export function saveCoachAthleteRecurringDay(
  state: AppState,
  groupId: string,
  athleteId: string,
  weekday: WeekdayKey,
  isRest: boolean,
  sessions: CoachPlannedSession[],
  clearOverrideDate?: string,
): AppState {
  const id = `${groupId}:${athleteId}:${weekday}`;
  const entry: CoachAthleteRecurringPlan = {
    id,
    groupId,
    athleteId,
    weekday,
    isRest,
    sessions: isRest ? [] : sessions.map((s) => ({ ...s, isRest: false })),
    updatedAt: new Date().toISOString(),
  };
  const nextRec = [
    ...state.coachAthleteRecurringPlans.filter(
      (rp) => rp.id !== id && !(rp.groupId === groupId && rp.athleteId === athleteId && rp.weekday === weekday),
    ),
    entry,
  ];
  let next: AppState = { ...state, coachAthleteRecurringPlans: nextRec };
  if (clearOverrideDate) {
    next = clearCoachAthleteDayOverride(next, groupId, athleteId, clearOverrideDate);
  }
  return next;
}

/** Clears both the per-date override and the per-weekday recurring override so the athlete falls back to the group plan. */
export function resetCoachAthleteDayToGroup(
  state: AppState,
  groupId: string,
  athleteId: string,
  date: string,
): AppState {
  const weekday = weekdayKeyOf(date);
  const dayId = `${date}:${groupId}:${athleteId}`;
  const recId = `${groupId}:${athleteId}:${weekday}`;
  return {
    ...state,
    coachAthleteDayPlans: state.coachAthleteDayPlans.filter(
      (dp) => dp.id !== dayId && !(dp.date === date && dp.groupId === groupId && dp.athleteId === athleteId),
    ),
    coachAthleteRecurringPlans: state.coachAthleteRecurringPlans.filter(
      (rp) => rp.id !== recId && !(rp.groupId === groupId && rp.athleteId === athleteId && rp.weekday === weekday),
    ),
  };
}

export function athleteHasWeekOverride(
  state: Pick<AthleteScheduleStateSlice, 'coachAthleteDayPlans' | 'coachAthleteRecurringPlans'>,
  groupId: string,
  athleteId: string,
  weekDates: readonly string[],
): boolean {
  const { dayPlanMap, recurringPlanMap } = getCoachAthleteScheduleIndex(state);
  for (const date of weekDates) {
    if (dayPlanMap.has(`${date}:${groupId}:${athleteId}`)) return true;
    if (recurringPlanMap.has(`${groupId}:${athleteId}:${weekdayKeyOf(date)}`)) return true;
  }
  return false;
}

export interface ScheduleDisplaySession {
  session: CoachPlannedSession;
  athleteId?: string;
  athleteName?: string;
}

/**
 * Resolves the Schedule display sessions for `(group, date)`:
 * 1. If the group has a non-rest plan with blocks: shows the group plan PLUS any non-overlapping
 *    individual athlete override blocks (alphabetically when multiple athletes collide).
 * 2. If the group has no plan (rest or empty): shows non-overlapping individual athlete override blocks
 *    (alphabetically first whenever two athletes overlap in time).
 */
export function resolveScheduleDayForGroup(
  state: AthleteScheduleStateSlice,
  group: CoachGroup,
  date: string,
): ScheduleDisplaySession[] {
  const groupResolved = resolveEffectiveGroupDay(state, group, date);
  const groupActiveSessions = groupResolved.isRest
    ? []
    : groupResolved.sessions.filter((s) => !s.isRest);
  const hasGroupBlocks = groupActiveSessions.some((s) => s.blocks.length > 0);

  const occupied: Array<{ start: number; end: number }> = [];
  const result: ScheduleDisplaySession[] = [];

  if (hasGroupBlocks) {
    for (const sess of groupActiveSessions) {
      result.push({ session: sess });
      for (const b of sess.blocks) {
        const start = parseTimeMinutes(b.startTime);
        const end = Math.max(start + 5, parseTimeMinutes(b.endTime));
        occupied.push({ start, end });
      }
    }
  }

  const overlapsOccupied = (start: number, end: number): boolean =>
    occupied.some((iv) => start < iv.end && iv.start < end);

  const groupAthletes = orderGroupAthletes(
    group,
    (state.coachAthletes ?? []).filter((a) => a.groupIds.includes(group.id)),
  );

  for (const athlete of groupAthletes) {
    const athResolved = resolveEffectiveAthleteDay(state, group, athlete.id, date);
    if (athResolved.source === 'GROUP' || athResolved.isRest) continue;

    for (const sess of athResolved.sessions) {
      if (sess.isRest || sess.blocks.length === 0) continue;
      const sortedBlocks = [...sess.blocks].sort(
        (a, b) => parseTimeMinutes(a.startTime) - parseTimeMinutes(b.startTime),
      );
      const acceptedBlocks: CoachPlannedBlock[] = [];
      for (const b of sortedBlocks) {
        const start = parseTimeMinutes(b.startTime);
        const end = Math.max(start + 5, parseTimeMinutes(b.endTime));
        if (!overlapsOccupied(start, end)) {
          acceptedBlocks.push(b);
          occupied.push({ start, end });
        }
      }
      if (acceptedBlocks.length > 0) {
        result.push({
          session: normalizeSessionBounds({ ...sess, blocks: acceptedBlocks }),
          athleteId: athlete.id,
          athleteName: athlete.name,
        });
      }
    }
  }

  if (result.length === 0 && !groupResolved.isRest && groupActiveSessions.length > 0) {
    return groupActiveSessions.map((session) => ({ session }));
  }

  return result;
}
