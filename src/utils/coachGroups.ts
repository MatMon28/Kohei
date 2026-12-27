import type {
  AppState,
  CoachAthlete,
  CoachGroup,
  CoachGroupDaySession,
  CoachPlannedSession,
  CoachRecurringPlan,
  CoachSubgroup,
  WeekdayKey,
} from '../types';
import { uid } from './ids';
import { orderedWeekdays, WEEKDAYS_MON_FIRST } from './planning';
import {
  addMinutesToTime,
  computeBlockMinutes,
  parseTimeMinutes,
  recalculateCoachSessionBlocks,
} from './coachSchedule';

export interface GroupRosterBucket {
  id: string; // subgroup.id, '__unassigned__', or '__all__'
  subgroup?: CoachSubgroup;
  athletes: CoachAthlete[];
}

export function isGroupArchived(group: Pick<CoachGroup, 'archived'>): boolean {
  return Boolean(group.archived);
}

export function isGroupActiveOnDate(
  group: Pick<CoachGroup, 'archived' | 'archivedAt'>,
  date: string,
): boolean {
  if (!group.archived) return true;
  if (group.archivedAt) return date < group.archivedAt;
  return false;
}

export function getGroupDaySessionSlots(
  group: Pick<CoachGroup, 'trainingDays' | 'startTime' | 'endTime' | 'daySchedules'>,
  weekday: WeekdayKey,
): CoachGroupDaySession[] {
  if (!group.trainingDays.includes(weekday)) return [];
  const custom = group.daySchedules?.[weekday];
  if (custom && custom.length > 0) return custom;
  return [{ id: 'default', startTime: group.startTime, endTime: group.endTime }];
}

export function resolveGroupDefaultSessions(
  group: CoachGroup,
  weekday: WeekdayKey,
): CoachPlannedSession[] {
  const slots = getGroupDaySessionSlots(group, weekday);
  if (slots.length === 0) return [];
  const hasCustom = Boolean(group.daySchedules?.[weekday]?.length);
  return slots.map((slot, idx) => ({
    id:
      !hasCustom && slots.length === 1
        ? `default:${group.id}:${weekday}`
        : `default:${group.id}:${weekday}:${slot.id || idx}`,
    groupId: group.id,
    placeId: group.defaultPlaceId,
    startTime: slot.startTime,
    endTime: slot.endTime,
    name: slot.name?.trim() || (slots.length > 1 ? '' : group.name),
    isRest: false,
    blocks: [],
  }));
}

function normalizedSortedDays(days: WeekdayKey[]): WeekdayKey[] {
  return [...new Set(days)].sort();
}

export function groupScheduleChanged(
  prev: Pick<CoachGroup, 'trainingDays' | 'startTime' | 'endTime' | 'daySchedules'>,
  next: Pick<CoachGroup, 'trainingDays' | 'startTime' | 'endTime' | 'daySchedules'>,
): boolean {
  if (prev.startTime !== next.startTime || prev.endTime !== next.endTime) {
    return true;
  }
  const prevDays = normalizedSortedDays(prev.trainingDays);
  const nextDays = normalizedSortedDays(next.trainingDays);
  if (prevDays.length !== nextDays.length) return true;
  for (let i = 0; i < prevDays.length; i += 1) {
    if (prevDays[i] !== nextDays[i]) return true;
  }
  for (const wd of nextDays) {
    const prevSlots = getGroupDaySessionSlots(prev, wd);
    const nextSlots = getGroupDaySessionSlots(next, wd);
    if (prevSlots.length !== nextSlots.length) return true;
    for (let i = 0; i < prevSlots.length; i += 1) {
      const a = prevSlots[i];
      const b = nextSlots[i];
      if (
        a.startTime !== b.startTime ||
        a.endTime !== b.endTime ||
        (a.name ?? '').trim() !== (b.name ?? '').trim()
      ) {
        return true;
      }
    }
  }
  return false;
}

function buildEmptySessionFromSlot(
  group: CoachGroup,
  slot: CoachGroupDaySession,
  slotCount: number,
): CoachPlannedSession {
  return {
    id: uid(),
    groupId: group.id,
    placeId: group.defaultPlaceId,
    startTime: slot.startTime,
    endTime: slot.endTime,
    name: slot.name?.trim() || (slotCount > 1 ? '' : group.name),
    isRest: false,
    blocks: [],
  };
}

export function syncGroupScheduleToRecurringPlans(
  state: AppState,
  prevGroup: CoachGroup,
  nextGroup: CoachGroup,
): AppState {
  const now = new Date().toISOString();
  const prevDaySet = new Set(prevGroup.trainingDays);
  const nextDaySet = new Set(nextGroup.trainingDays);
  const existingByWeekday = new Map<WeekdayKey, CoachRecurringPlan>();

  for (const rp of state.coachRecurringPlans) {
    if (rp.groupId === nextGroup.id && !existingByWeekday.has(rp.weekday)) {
      existingByWeekday.set(rp.weekday, rp);
    }
  }

  const updatedByWeekday = new Map<WeekdayKey, CoachRecurringPlan>();

  for (const wd of WEEKDAYS_MON_FIRST) {
    const existing = existingByWeekday.get(wd);
    if (!nextDaySet.has(wd)) {
      if (prevDaySet.has(wd) && existing) {
        updatedByWeekday.set(wd, {
          ...existing,
          isRest: true,
          sessions: [],
          updatedAt: now,
        });
      }
      continue;
    }

    const slots = getGroupDaySessionSlots(nextGroup, wd);
    if (!existing || existing.isRest) {
      updatedByWeekday.set(wd, {
        id: existing?.id ?? `${nextGroup.id}:${wd}`,
        groupId: nextGroup.id,
        weekday: wd,
        isRest: false,
        sessions: slots.map((slot) => buildEmptySessionFromSlot(nextGroup, slot, slots.length)),
        updatedAt: now,
      });
      continue;
    }

    const nextSessions: CoachPlannedSession[] = [];
    for (let i = 0; i < slots.length; i += 1) {
      const slot = slots[i];
      const existingSession = existing.sessions[i];
      if (!existingSession) {
        nextSessions.push(buildEmptySessionFromSlot(nextGroup, slot, slots.length));
        continue;
      }

      const slotName = slot.name?.trim();
      const nextName = slotName
        ? slotName
        : existingSession.name === prevGroup.name
          ? (slots.length > 1 ? '' : nextGroup.name)
          : existingSession.name;

      const startChanged = existingSession.startTime !== slot.startTime;
      let nextBlocks = existingSession.blocks;
      let nextEndTime = existingSession.endTime;

      if (existingSession.blocks.length > 0) {
        if (startChanged) {
          nextBlocks = recalculateCoachSessionBlocks(
            existingSession.blocks,
            parseTimeMinutes(slot.startTime),
          );
        }
        if (existingSession.isDurationManual) {
          const manualMinutes = computeBlockMinutes(
            existingSession.startTime,
            existingSession.endTime,
          );
          nextEndTime = addMinutesToTime(slot.startTime, manualMinutes);
        } else {
          nextEndTime = nextBlocks[nextBlocks.length - 1]?.endTime ?? slot.endTime;
        }
      } else {
        nextEndTime = slot.endTime;
      }

      nextSessions.push({
        ...existingSession,
        startTime: slot.startTime,
        endTime: nextEndTime,
        name: nextName,
        isRest: false,
        blocks: nextBlocks,
      });
    }

    // Preserve extra trailing sessions that still contain planned rotations.
    for (let i = slots.length; i < existing.sessions.length; i += 1) {
      if (existing.sessions[i].blocks.length > 0) {
        nextSessions.push(existing.sessions[i]);
      }
    }

    updatedByWeekday.set(wd, {
      ...existing,
      isRest: false,
      sessions: nextSessions,
      updatedAt: now,
    });
  }

  let changed = false;
  const replacedWeekdays = new Set<WeekdayKey>();
  const nextPlans = state.coachRecurringPlans.map((rp) => {
    if (rp.groupId !== nextGroup.id) return rp;
    const replacement = updatedByWeekday.get(rp.weekday);
    if (!replacement) return rp;
    replacedWeekdays.add(rp.weekday);
    changed = true;
    return replacement;
  });

  for (const [wd, rp] of updatedByWeekday) {
    if (!replacedWeekdays.has(wd)) {
      nextPlans.push(rp);
      changed = true;
    }
  }

  if (!changed) return state;
  return { ...state, coachRecurringPlans: nextPlans };
}

export function compareAthletesInGroup(
  group: Pick<CoachGroup, 'athleteOrder'>,
): (a: CoachAthlete, b: CoachAthlete) => number {
  const rank = new Map<string, number>();
  (group.athleteOrder ?? []).forEach((id, idx) => {
    if (!rank.has(id)) rank.set(id, idx);
  });
  return (a, b) => {
    const ra = rank.get(a.id);
    const rb = rank.get(b.id);
    if (ra !== undefined && rb !== undefined) return ra - rb;
    if (ra !== undefined) return -1;
    if (rb !== undefined) return 1;
    return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
  };
}

export function groupMembersBySubgroup(
  group: CoachGroup,
  members: CoachAthlete[],
  includeEmptySubgroups = false,
): GroupRosterBucket[] {
  const cmp = compareAthletesInGroup(group);
  if (group.subgroups.length === 0) {
    return members.length > 0
      ? [{ id: '__all__', athletes: [...members].sort(cmp) }]
      : [];
  }

  const subgroupIds = new Set(group.subgroups.map((sg) => sg.id));
  const bySubgroup = new Map<string, CoachAthlete[]>();
  const unassigned: CoachAthlete[] = [];

  for (const athlete of members) {
    const sgId = athlete.subgroupByGroup[group.id];
    if (sgId && subgroupIds.has(sgId)) {
      const list = bySubgroup.get(sgId);
      if (list) list.push(athlete);
      else bySubgroup.set(sgId, [athlete]);
    } else {
      unassigned.push(athlete);
    }
  }

  const buckets: GroupRosterBucket[] = [];
  for (const sg of group.subgroups) {
    const athletes = (bySubgroup.get(sg.id) ?? []).sort(cmp);
    if (includeEmptySubgroups || athletes.length > 0) {
      buckets.push({ id: sg.id, subgroup: sg, athletes });
    }
  }
  if (unassigned.length > 0) {
    buckets.push({ id: '__unassigned__', athletes: unassigned.sort(cmp) });
  }
  return buckets;
}

export function orderGroupAthletes(
  group: CoachGroup,
  members: CoachAthlete[],
): CoachAthlete[] {
  return groupMembersBySubgroup(group, members, false).flatMap((bucket) => bucket.athletes);
}

export function reorderGroupSubgroupAthletes(
  group: CoachGroup,
  members: CoachAthlete[],
  sectionId: string,
  fromIdx: number,
  toIdx: number,
): string[] {
  const buckets = groupMembersBySubgroup(group, members, false);
  const nextIds: string[] = [];
  for (const bucket of buckets) {
    const list = [...bucket.athletes];
    if (
      bucket.id === sectionId &&
      fromIdx !== toIdx &&
      fromIdx >= 0 &&
      toIdx >= 0 &&
      fromIdx < list.length &&
      toIdx < list.length
    ) {
      const [moved] = list.splice(fromIdx, 1);
      list.splice(toIdx, 0, moved);
    }
    for (const athlete of list) {
      nextIds.push(athlete.id);
    }
  }
  return nextIds;
}

export function moveGroupAthleteToSubgroup(
  group: CoachGroup,
  members: CoachAthlete[],
  athleteId: string,
  targetSectionId: string,
  targetIndex: number,
): { subgroupId: string | undefined; nextOrder: string[]; changed: boolean } {
  const buckets = groupMembersBySubgroup(group, members, true).map((b) => ({
    ...b,
    athletes: [...b.athletes],
  }));

  let fromSectionId: string | undefined;
  let fromIndex = -1;
  let moved: CoachAthlete | undefined;

  for (const bucket of buckets) {
    const idx = bucket.athletes.findIndex((a) => a.id === athleteId);
    if (idx !== -1) {
      fromSectionId = bucket.id;
      fromIndex = idx;
      [moved] = bucket.athletes.splice(idx, 1);
      break;
    }
  }

  const subgroupId =
    targetSectionId === '__unassigned__' || targetSectionId === '__all__'
      ? undefined
      : targetSectionId;

  if (!moved || !fromSectionId) {
    return {
      subgroupId,
      nextOrder: buckets.flatMap((b) => b.athletes.map((a) => a.id)),
      changed: false,
    };
  }

  let dest = buckets.find((b) => b.id === targetSectionId);
  if (!dest && targetSectionId === '__unassigned__') {
    dest = { id: '__unassigned__', athletes: [] };
    buckets.push(dest);
  }
  if (!dest) {
    return {
      subgroupId,
      nextOrder: orderGroupAthletes(group, members).map((a) => a.id),
      changed: false,
    };
  }

  const clampedIndex = Math.max(0, Math.min(targetIndex, dest.athletes.length));
  dest.athletes.splice(clampedIndex, 0, moved);

  const changed = fromSectionId !== targetSectionId || fromIndex !== clampedIndex;
  return {
    subgroupId,
    nextOrder: buckets.flatMap((b) => b.athletes.map((a) => a.id)),
    changed,
  };
}

export function formatGroupDaysShort(
  trainingDays: WeekdayKey[],
  weekdaysShort: Record<WeekdayKey, string>,
  weekStartsOnMonday: boolean,
): string {
  const active = new Set(trainingDays);
  return orderedWeekdays(weekStartsOnMonday)
    .filter((wd) => active.has(wd))
    .map((wd) => weekdaysShort[wd])
    .join(', ');
}
