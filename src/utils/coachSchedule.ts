import type {
  AppState,
  CoachGroup,
  CoachPlannedBlock,
  CoachPlannedSession,
  CoachPlanTemplate,
} from '../types';
import { shiftDay } from './dates';
import { uid } from './ids';
import { weekDaysOf, weekdayKeyOf } from './planning';
import { getBlockSubgroupLanes } from './coachScheduleSplit';
import { cloneCoachPlanItems, coachItemsEqual } from './planItems';
import {
  addMinutesToTime,
  athleteHasWeekOverride,
  blockMatchesCoachFilter,
  blockMatchesPlaceFilter,
  clearCoachAthleteDayOverride,
  clearCoachDayOverride,
  computeBlockMinutes,
  computeCoachSessionEndTime,
  deleteCoachBlockFromDay,
  formatTimeMinutes,
  hasUnderlyingGroupTraining,
  isBlockActiveNow,
  normalizeSessionBounds,
  nowMinutesOf,
  parseTimeMinutes,
  reorderCoachSessionBlocks,
  resetCoachAthleteDayToGroup,
  resolveEffectiveAthleteDay,
  resolveEffectiveGroupDay,
  resolveLiveCoachRotations,
  resolveScheduleDayForGroup,
  saveCoachAthleteDayOverride,
  saveCoachAthleteRecurringDay,
  saveCoachDayOverride,
  saveCoachRecurringDay,
  upsertCoachBlockInDay,
  upsertCoachBlocksBatchInDay,
  type AthleteScheduleStateSlice,
  type EffectiveAthleteDay,
  type EffectiveGroupDay,
  type LiveCoachRotation,
  type ScheduleDisplaySession,
} from './coachScheduleCore';

export {
  addMinutesToTime,
  athleteHasWeekOverride,
  blockMatchesCoachFilter,
  blockMatchesPlaceFilter,
  clearCoachAthleteDayOverride,
  clearCoachDayOverride,
  computeBlockMinutes,
  computeCoachSessionEndTime,
  deleteCoachBlockFromDay,
  formatTimeMinutes,
  getBlockSubgroupLanes,
  hasUnderlyingGroupTraining,
  isBlockActiveNow,
  nowMinutesOf,
  parseTimeMinutes,
  reorderCoachSessionBlocks,
  resetCoachAthleteDayToGroup,
  resolveEffectiveAthleteDay,
  resolveEffectiveGroupDay,
  resolveLiveCoachRotations,
  resolveScheduleDayForGroup,
  saveCoachAthleteDayOverride,
  saveCoachAthleteRecurringDay,
  saveCoachDayOverride,
  saveCoachRecurringDay,
  upsertCoachBlockInDay,
  upsertCoachBlocksBatchInDay,
  type AthleteScheduleStateSlice,
  type EffectiveAthleteDay,
  type EffectiveGroupDay,
  type LiveCoachRotation,
  type ScheduleDisplaySession,
};

function cloneCoachBlockWithNewIds(block: CoachPlannedBlock): CoachPlannedBlock {
  return {
    ...block,
    id: uid(),
    items: cloneCoachPlanItems(block.items, true),
    bySubgroup: block.bySubgroup
      ? Object.fromEntries(
          Object.entries(block.bySubgroup).map(([k, v]) => [
            k,
            { ...v, items: cloneCoachPlanItems(v.items, true) },
          ]),
        )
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
      !coachItemsEqual(valA.items, valB.items) ||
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
    coachItemsEqual(a.items, b.items) &&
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

export type CopyAthleteWeekSource =
  | { kind: 'PAST_WEEK'; fromWeekStart: string }
  | { kind: 'ATHLETE'; fromAthleteId: string; fromWeekStart?: string };

/**
 * Copies a week's effective plan onto an individual gymnast (`coachAthleteDayPlans`),
 * either from one of their own past weeks or from another gymnast in the same group.
 */
export function copyAthleteWeekPlan(
  state: AppState,
  group: CoachGroup,
  targetAthleteId: string,
  toWeekStart: string,
  source: CopyAthleteWeekSource,
): AppState {
  const toDates = weekDaysOf(toWeekStart);
  let next = state;

  if (source.kind === 'PAST_WEEK') {
    const fromDates = weekDaysOf(source.fromWeekStart);
    for (let i = 0; i < 7; i += 1) {
      const resolved = resolveEffectiveAthleteDay(state, group, targetAthleteId, fromDates[i]);
      const clonedSessions = resolved.sessions.map((s) => ({
        ...cloneCoachSessionWithNewIds(s),
        groupId: group.id,
      }));
      next = saveCoachAthleteDayOverride(next, group.id, targetAthleteId, toDates[i], resolved.isRest, clonedSessions);
    }
    return next;
  }

  const fromDates = weekDaysOf(source.fromWeekStart ?? toWeekStart);
  for (let i = 0; i < 7; i += 1) {
    const srcDate = fromDates[i];
    const dstDate = toDates[i];
    const srcResolved = resolveEffectiveAthleteDay(state, group, source.fromAthleteId, srcDate);
    if (srcResolved.source !== 'GROUP') {
      const clonedSessions = srcResolved.sessions.map((s) => ({
        ...cloneCoachSessionWithNewIds(s),
        groupId: group.id,
      }));
      next = saveCoachAthleteDayOverride(next, group.id, targetAthleteId, dstDate, srcResolved.isRest, clonedSessions);
    } else {
      const wd = weekdayKeyOf(dstDate);
      const targetHasRecurring = state.coachAthleteRecurringPlans.some(
        (rp) => rp.groupId === group.id && rp.athleteId === targetAthleteId && rp.weekday === wd,
      );
      if (targetHasRecurring) {
        const clonedSessions = srcResolved.sessions.map((s) => ({
          ...cloneCoachSessionWithNewIds(s),
          groupId: group.id,
        }));
        next = saveCoachAthleteDayOverride(next, group.id, targetAthleteId, dstDate, srcResolved.isRest, clonedSessions);
      } else {
        next = clearCoachAthleteDayOverride(next, group.id, targetAthleteId, dstDate);
      }
    }
  }
  return next;
}

export function upsertCoachAthleteBlockInDay(
  state: AppState,
  group: CoachGroup,
  athleteId: string,
  date: string,
  sessionId: string | undefined,
  block: CoachPlannedBlock,
  scope: 'DAY' | 'RECURRING',
): AppState {
  const weekday = weekdayKeyOf(date);
  const resolved = resolveEffectiveAthleteDay(state, group, athleteId, date);
  let sessions = resolved.sessions.map((s) => ({
    ...s,
    blocks: s.blocks.map((b) => ({ ...b })),
  }));
  const cleanBlock: CoachPlannedBlock = { ...block, splitBySubgroup: false, bySubgroup: undefined };

  if (sessions.length === 0) {
    sessions = [
      {
        id: uid(),
        groupId: group.id,
        placeId: cleanBlock.placeId ?? group.defaultPlaceId,
        startTime: cleanBlock.startTime || group.startTime,
        endTime: cleanBlock.endTime || group.endTime,
        name: group.name,
        isRest: false,
        blocks: [cleanBlock],
      },
    ];
  } else {
    const targetIdx = sessionId ? sessions.findIndex((s) => s.id === sessionId) : 0;
    const idx = targetIdx >= 0 ? targetIdx : 0;
    const target = sessions[idx];
    const exists = target.blocks.some((b) => b.id === cleanBlock.id);
    const nextBlocks = exists
      ? target.blocks.map((b) => (b.id === cleanBlock.id ? cleanBlock : b))
      : [...target.blocks, cleanBlock];
    sessions[idx] = normalizeSessionBounds({
      ...target,
      isRest: false,
      blocks: nextBlocks,
    });
  }

  if (scope === 'RECURRING') {
    return saveCoachAthleteRecurringDay(state, group.id, athleteId, weekday, false, sessions, date);
  }
  return saveCoachAthleteDayOverride(state, group.id, athleteId, date, false, sessions);
}

export function deleteCoachAthleteBlockFromDay(
  state: AppState,
  group: CoachGroup,
  athleteId: string,
  date: string,
  sessionId: string,
  blockId: string,
  scope: 'DAY' | 'RECURRING',
): AppState {
  const weekday = weekdayKeyOf(date);
  const resolved = resolveEffectiveAthleteDay(state, group, athleteId, date);
  const sessions = resolved.sessions.map((s) =>
    s.id === sessionId ? { ...s, blocks: s.blocks.filter((b) => b.id !== blockId) } : s,
  );
  if (scope === 'RECURRING') {
    return saveCoachAthleteRecurringDay(state, group.id, athleteId, weekday, false, sessions, date);
  }
  return saveCoachAthleteDayOverride(state, group.id, athleteId, date, false, sessions);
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
      items: cloneCoachPlanItems(block.items, true),
      bySubgroup: block.bySubgroup
        ? Object.fromEntries(
            Object.entries(block.bySubgroup).map(([k, v]) => [
              k,
              { ...v, items: cloneCoachPlanItems(v.items, true) },
            ]),
          )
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
        nextBySubgroup[toGroup.subgroups[i].id] = {
          ...detail,
          items: cloneCoachPlanItems(detail.items, true),
        };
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
    items: lane0 ? cloneCoachPlanItems(lane0.items, true) : cloneCoachPlanItems(block.items, true),
    coachIdOverride: lane0 ? lane0.coachIdOverride : block.coachIdOverride,
  };
}

function applyDeltaToSession(
  session: CoachPlannedSession,
  deltaMinutes: number,
): CoachPlannedSession {
  if (deltaMinutes === 0) return session;
  const minStart = Math.min(
    parseTimeMinutes(session.startTime),
    ...session.blocks.map((b) => parseTimeMinutes(b.startTime)),
  );
  const maxEnd = Math.max(
    parseTimeMinutes(session.endTime),
    ...session.blocks.map((b) => parseTimeMinutes(b.endTime)),
  );
  const effectiveDelta =
    deltaMinutes > 0
      ? Math.min(deltaMinutes, Math.max(0, 24 * 60 - maxEnd))
      : Math.max(deltaMinutes, -minStart);
  if (effectiveDelta === 0) return session;

  return {
    ...session,
    isRest: false,
    startTime: addMinutesToTime(session.startTime, effectiveDelta),
    endTime: addMinutesToTime(session.endTime, effectiveDelta),
    blocks: session.blocks.map((b) => ({
      ...b,
      startTime: addMinutesToTime(b.startTime, effectiveDelta),
      endTime: addMinutesToTime(b.endTime, effectiveDelta),
    })),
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
  const shifted = applyDeltaToSession(target, deltaMinutes);
  if (shifted === target) return state;

  const nextSessions = resolved.sessions.map((s, sIdx) => (sIdx !== idx ? s : shifted));

  return scope === 'RECURRING'
    ? saveCoachRecurringDay(state, group.id, weekdayKeyOf(date), false, nextSessions, date)
    : saveCoachDayOverride(state, group.id, date, false, nextSessions);
}

export function moveCoachSessionToDay(
  state: AppState,
  group: CoachGroup,
  fromDate: string,
  sessionId: string,
  toDate: string,
  deltaMinutes = 0,
  replaceTarget = true,
): AppState {
  if (!toDate || fromDate === toDate) return state;
  const fromResolved = resolveEffectiveGroupDay(state, group, fromDate);
  if (fromResolved.sessions.length === 0) return state;

  const targetIdx = sessionId ? fromResolved.sessions.findIndex((s) => s.id === sessionId) : 0;
  const idx = targetIdx >= 0 ? targetIdx : 0;
  const sourceSession = fromResolved.sessions[idx];

  const cloned = cloneCoachSessionWithNewIds(sourceSession);
  const shifted = deltaMinutes !== 0 ? applyDeltaToSession(cloned, deltaMinutes) : cloned;
  const movedSession: CoachPlannedSession = {
    ...shifted,
    isRest: false,
    groupId: group.id,
  };

  const remaining = fromResolved.sessions.filter((_, i) => i !== idx);
  const nextState =
    remaining.length === 0
      ? saveCoachDayOverride(state, group.id, fromDate, true, [])
      : saveCoachDayOverride(state, group.id, fromDate, false, remaining);

  if (replaceTarget) {
    return saveCoachDayOverride(nextState, group.id, toDate, false, [movedSession]);
  }
  const toResolved = resolveEffectiveGroupDay(nextState, group, toDate);
  const nextTargetSessions = toResolved.isRest
    ? [movedSession]
    : [...toResolved.sessions, movedSession];
  return saveCoachDayOverride(nextState, group.id, toDate, false, nextTargetSessions);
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
