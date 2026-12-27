import type {
  AppState, AttendanceStatus, CoachAthlete, CoachAthleteDiary, CoachCategory, CoachCompetition,
  CoachGroup, CoachGroupModeSettings, CoachInjury, CoachNote, CoachPerson, CoachPlace,
} from '../../types';
import { normalizeCoachGroupModeSettings, normalizeCoachSettings } from '../appStorage';
import { nextCoachCompetitionStatus } from '../../utils/coachCompetitions';
import { todayKey } from '../../utils/dates';
import { uid } from '../../utils/ids';
import { pruneOrphanedMusicTracks } from './music';
import { appendIfMissing, removeById, upsert } from './shared';

const NEXT_ATTENDANCE: Record<AttendanceStatus, AttendanceStatus> = {
  PRESENT: 'ABSENT',
  ABSENT: 'LATE',
  LATE: 'PRESENT',
};

/** 1 tap: PRESENT -> ABSENT -> LATE -> PRESENT (removes record when back to default PRESENT). */
export function cycleCoachAttendance(state: AppState, date: string, groupId: string, athleteId: string): AppState {
  const id = `${date}:${groupId}:${athleteId}`;
  const current = state.coachAttendance.find((r) => r.id === id)?.status ?? 'PRESENT';
  const nextStatus = NEXT_ATTENDANCE[current];
  const rest = state.coachAttendance.filter((r) => r.id !== id);
  if (nextStatus === 'PRESENT') {
    return { ...state, coachAttendance: rest };
  }
  return {
    ...state,
    coachAttendance: [
      ...rest,
      { id, date, groupId, athleteId, status: nextStatus, updatedAt: new Date().toISOString() },
    ],
  };
}

export function isInjuryActiveOnDate(injury: CoachInjury, date: string): boolean {
  if (date < injury.fromDate) return false;
  if (injury.archived) {
    return Boolean(injury.toDate && date < injury.toDate);
  }
  return !injury.toDate || date <= injury.toDate;
}

export function formatInjuryLabel(injury: CoachInjury, areaLabels: Record<string, string>): string {
  const trimmed = injury.title.trim();
  if (trimmed) return trimmed;
  return (injury.bodyParts ?? []).map((p) => areaLabels[p] ?? p).join(', ');
}

export function upsertCoachInjury(state: AppState, injury: CoachInjury): AppState {
  return { ...state, coachInjuries: upsert(state.coachInjuries, injury) };
}

export function archiveCoachInjury(state: AppState, injuryId: string, today: string = todayKey()): AppState {
  return {
    ...state,
    coachInjuries: state.coachInjuries.map((inj) =>
      inj.id === injuryId
        ? { ...inj, archived: true, toDate: today, updatedAt: new Date().toISOString() }
        : inj,
    ),
  };
}

export function unarchiveCoachInjury(state: AppState, injuryId: string): AppState {
  return {
    ...state,
    coachInjuries: state.coachInjuries.map((inj) =>
      inj.id === injuryId ? { ...inj, archived: false, updatedAt: new Date().toISOString() } : inj,
    ),
  };
}

export function deleteCoachInjury(state: AppState, injuryId: string): AppState {
  return { ...state, coachInjuries: removeById(state.coachInjuries, injuryId) };
}

export function addCoachNote(state: AppState, note: CoachNote): AppState {
  return { ...state, coachNotes: [note, ...state.coachNotes] };
}

export function updateCoachNote(state: AppState, noteId: string, text: string): AppState {
  const trimmed = text.trim();
  if (!trimmed) return state;
  const now = new Date().toISOString();
  return {
    ...state,
    coachNotes: state.coachNotes.map((n) =>
      n.id === noteId ? { ...n, text: trimmed, updatedAt: now } : n,
    ),
  };
}

export function toggleCoachNotePinned(state: AppState, noteId: string): AppState {
  const now = new Date().toISOString();
  return {
    ...state,
    coachNotes: state.coachNotes.map((n) =>
      n.id === noteId ? { ...n, pinned: !n.pinned, updatedAt: now } : n,
    ),
  };
}

export function deleteCoachNote(state: AppState, noteId: string): AppState {
  return { ...state, coachNotes: removeById(state.coachNotes, noteId) };
}

export function restoreCoachNote(state: AppState, note: CoachNote): AppState {
  return { ...state, coachNotes: appendIfMissing(state.coachNotes, note) };
}

export function upsertCoachGroup(state: AppState, group: CoachGroup): AppState {
  return { ...state, coachGroups: upsert(state.coachGroups, group) };
}

export function archiveCoachGroup(
  state: AppState,
  groupId: string,
  today: string = todayKey(),
): AppState {
  const now = new Date().toISOString();
  return {
    ...state,
    coachGroups: state.coachGroups.map((g) =>
      g.id === groupId ? { ...g, archived: true, archivedAt: today, updatedAt: now } : g,
    ),
  };
}

export function unarchiveCoachGroup(state: AppState, groupId: string): AppState {
  const now = new Date().toISOString();
  return {
    ...state,
    coachGroups: state.coachGroups.map((g) =>
      g.id === groupId ? { ...g, archived: false, archivedAt: undefined, updatedAt: now } : g,
    ),
  };
}

export function reorderCoachGroupAthletes(
  state: AppState,
  groupId: string,
  nextOrder: string[],
): AppState {
  const now = new Date().toISOString();
  let nextSettings = state.settings;
  if (state.settings.coachGymnastMusicOrder && groupId in state.settings.coachGymnastMusicOrder) {
    const nextMusicOrder = { ...state.settings.coachGymnastMusicOrder };
    delete nextMusicOrder[groupId];
    nextSettings = { ...state.settings, coachGymnastMusicOrder: nextMusicOrder };
  }
  return {
    ...state,
    settings: nextSettings,
    coachGroups: state.coachGroups.map((g) =>
      g.id === groupId ? { ...g, athleteOrder: nextOrder, updatedAt: now } : g,
    ),
  };
}

export function moveCoachGroupAthlete(
  state: AppState,
  groupId: string,
  athleteId: string,
  subgroupId: string | undefined,
  nextOrder: string[],
): AppState {
  const now = new Date().toISOString();
  let nextSettings = state.settings;
  if (state.settings.coachGymnastMusicOrder && groupId in state.settings.coachGymnastMusicOrder) {
    const nextMusicOrder = { ...state.settings.coachGymnastMusicOrder };
    delete nextMusicOrder[groupId];
    nextSettings = { ...state.settings, coachGymnastMusicOrder: nextMusicOrder };
  }

  const nextAthletes = state.coachAthletes.map((a) => {
    if (a.id !== athleteId) return a;
    const currentSub = a.subgroupByGroup[groupId];
    if (currentSub === subgroupId && (!subgroupId || groupId in a.subgroupByGroup)) {
      return a;
    }
    const nextSub = { ...a.subgroupByGroup };
    if (subgroupId) {
      nextSub[groupId] = subgroupId;
    } else {
      delete nextSub[groupId];
    }
    return { ...a, subgroupByGroup: nextSub, updatedAt: now };
  });

  return {
    ...state,
    settings: nextSettings,
    coachAthletes: nextAthletes,
    coachGroups: state.coachGroups.map((g) =>
      g.id === groupId ? { ...g, athleteOrder: nextOrder, updatedAt: now } : g,
    ),
  };
}

export function addAthleteToCoachGroup(
  state: AppState,
  groupId: string,
  athlete: { existingAthleteId?: string; name?: string; subgroupId?: string },
): AppState {
  const group = state.coachGroups.find((g) => g.id === groupId);
  if (!group) return state;

  const now = new Date().toISOString();
  const subgroupId = athlete.subgroupId || undefined;
  let nextAthletes: CoachAthlete[];
  let targetAthleteId: string;

  if (athlete.existingAthleteId) {
    const existing = state.coachAthletes.find((a) => a.id === athlete.existingAthleteId);
    if (!existing) return state;
    targetAthleteId = existing.id;
    nextAthletes = state.coachAthletes.map((a) => {
      if (a.id !== existing.id) return a;
      const nextGroupIds = a.groupIds.includes(groupId) ? a.groupIds : [...a.groupIds, groupId];
      return {
        ...a,
        groupIds: nextGroupIds,
        subgroupByGroup: { ...a.subgroupByGroup, [groupId]: subgroupId },
        updatedAt: now,
      };
    });
  } else {
    const trimmedName = athlete.name?.trim();
    if (!trimmedName) return state;
    const newAthlete: CoachAthlete = {
      id: uid(),
      name: trimmedName,
      discipline: group.discipline === 'BOTH' ? 'MAG' : group.discipline,
      groupIds: [groupId],
      subgroupByGroup: subgroupId ? { [groupId]: subgroupId } : {},
      skillsToLearn: [],
      notes: '',
      updatedAt: now,
    };
    targetAthleteId = newAthlete.id;
    nextAthletes = [...state.coachAthletes, newAthlete];
  }

  const currentOrder = group.athleteOrder;
  const nextGroups =
    currentOrder !== undefined && !currentOrder.includes(targetAthleteId)
      ? state.coachGroups.map((g) =>
          g.id === groupId
            ? { ...g, athleteOrder: [...currentOrder, targetAthleteId], updatedAt: now }
            : g,
        )
      : state.coachGroups;

  return {
    ...state,
    coachGroups: nextGroups,
    coachAthletes: nextAthletes,
  };
}

export function deleteCoachGroup(state: AppState, groupId: string): AppState {
  let nextSettings = state.settings;
  if (state.settings.coachGymnastMusicOrder && groupId in state.settings.coachGymnastMusicOrder) {
    const nextOrder = { ...state.settings.coachGymnastMusicOrder };
    delete nextOrder[groupId];
    nextSettings = { ...state.settings, coachGymnastMusicOrder: nextOrder };
  }
  return {
    ...state,
    settings: nextSettings,
    coachGroups: removeById(state.coachGroups, groupId),
    coachAthletes: state.coachAthletes.map((a) => {
      if (!a.groupIds.includes(groupId)) return a;
      const nextSub = { ...a.subgroupByGroup };
      delete nextSub[groupId];
      return {
        ...a,
        groupIds: a.groupIds.filter((id) => id !== groupId),
        subgroupByGroup: nextSub,
        updatedAt: new Date().toISOString(),
      };
    }),
    coachRecurringPlans: state.coachRecurringPlans.filter((rp) => rp.groupId !== groupId),
    coachDayPlans: state.coachDayPlans.filter((dp) => dp.groupId !== groupId),
    coachAthleteRecurringPlans: state.coachAthleteRecurringPlans.filter((rp) => rp.groupId !== groupId),
    coachAthleteDayPlans: state.coachAthleteDayPlans.filter((dp) => dp.groupId !== groupId),
    coachCompetitions: state.coachCompetitions.filter((c) => c.groupId !== groupId),
    prepPlans: state.prepPlans.map((p) =>
      p.groupIds?.includes(groupId) ? { ...p, groupIds: p.groupIds.filter((id) => id !== groupId) } : p,
    ),
  };
}

export function upsertCoachAthlete(state: AppState, athlete: CoachAthlete): AppState {
  return { ...state, coachAthletes: upsert(state.coachAthletes, athlete) };
}

export function deleteCoachAthlete(state: AppState, athleteId: string): AppState {
  const next: AppState = {
    ...state,
    coachAthletes: removeById(state.coachAthletes, athleteId),
    coachInjuries: state.coachInjuries.filter((i) => i.athleteId !== athleteId),
    coachAttendance: state.coachAttendance.filter((a) => a.athleteId !== athleteId),
    coachNotes: state.coachNotes.filter((n) => n.athleteId !== athleteId),
    coachAthleteRecurringPlans: state.coachAthleteRecurringPlans.filter((rp) => rp.athleteId !== athleteId),
    coachAthleteDayPlans: state.coachAthleteDayPlans.filter((dp) => dp.athleteId !== athleteId),
    coachAthleteDiaries: state.coachAthleteDiaries.filter((d) => d.id !== athleteId && d.athleteId !== athleteId),
    coachMusicAssignments: state.coachMusicAssignments.filter(
      (a) => !(a.targetType === 'GYMNAST' && a.targetId === athleteId),
    ),
    coachCompetitions: state.coachCompetitions.map((c) => {
      if (!c.participants.some((p) => p.athleteId === athleteId)) return c;
      return { ...c, participants: c.participants.filter((p) => p.athleteId !== athleteId) };
    }),
  };
  return pruneOrphanedMusicTracks(next).state;
}

export function upsertCoachAthleteDiary(state: AppState, diary: CoachAthleteDiary): AppState {
  return { ...state, coachAthleteDiaries: upsert(state.coachAthleteDiaries, diary) };
}

export function patchCoachGroupModeSettings(
  state: AppState,
  patch: Partial<CoachGroupModeSettings>,
): AppState {
  const coach = normalizeCoachSettings(state.settings.coach);
  const nextGroupMode = normalizeCoachGroupModeSettings({ ...coach.groupMode, ...patch });
  return {
    ...state,
    settings: {
      ...state.settings,
      coach: { ...coach, groupMode: nextGroupMode },
    },
  };
}

export function upsertCoachPerson(state: AppState, person: CoachPerson): AppState {
  return { ...state, coachPeople: upsert(state.coachPeople, person) };
}

export function deleteCoachPerson(state: AppState, personId: string): AppState {
  return {
    ...state,
    coachPeople: removeById(state.coachPeople, personId),
    coachGroups: state.coachGroups.map((g) => ({
      ...g,
      coachIds: g.coachIds.filter((id) => id !== personId),
      subgroups: g.subgroups.map((sg) =>
        sg.defaultCoachId === personId ? { ...sg, defaultCoachId: undefined } : sg,
      ),
    })),
  };
}

export function setCoachHourOverride(
  state: AppState,
  personId: string,
  key: string,
  value: string | undefined,
): AppState {
  return {
    ...state,
    coachPeople: state.coachPeople.map((p) => {
      if (p.id !== personId) return p;
      const nextOverrides = { ...(p.hourOverrides ?? {}) };
      if (!value || !value.trim()) {
        delete nextOverrides[key];
      } else {
        nextOverrides[key] = value.trim();
      }
      return { ...p, hourOverrides: nextOverrides, updatedAt: new Date().toISOString() };
    }),
  };
}

export function upsertCoachCategory(state: AppState, category: CoachCategory): AppState {
  return {
    ...state,
    coachCategories: upsert(state.coachCategories, category).sort((a, b) => a.order - b.order),
  };
}

export function deleteCoachCategory(state: AppState, categoryId: string): AppState {
  const cat = state.coachCategories.find((c) => c.id === categoryId);
  if (!cat || cat.isBuiltin) return state;
  return {
    ...state,
    coachCategories: removeById(state.coachCategories, categoryId),
    coachGroups: state.coachGroups.map((g) => ({
      ...g,
      categoryIds: g.categoryIds.filter((id) => id !== categoryId),
    })),
    coachAthletes: state.coachAthletes.map((a) =>
      a.categoryId === categoryId ? { ...a, categoryId: undefined } : a,
    ),
  };
}

export function upsertCoachPlace(state: AppState, place: CoachPlace): AppState {
  return {
    ...state,
    coachPlaces: upsert(state.coachPlaces, place).sort((a, b) => a.order - b.order),
  };
}

export function deleteCoachPlace(state: AppState, placeId: string): AppState {
  return {
    ...state,
    coachPlaces: removeById(state.coachPlaces, placeId),
    coachGroups: state.coachGroups.map((g) =>
      g.defaultPlaceId === placeId ? { ...g, defaultPlaceId: undefined } : g,
    ),
  };
}

export function upsertCoachCompetition(state: AppState, competition: CoachCompetition): AppState {
  return { ...state, coachCompetitions: upsert(state.coachCompetitions, competition) };
}

export function deleteCoachCompetition(state: AppState, competitionId: string): AppState {
  return { ...state, coachCompetitions: removeById(state.coachCompetitions, competitionId) };
}

export function restoreCoachCompetition(state: AppState, competition: CoachCompetition): AppState {
  return { ...state, coachCompetitions: appendIfMissing(state.coachCompetitions, competition) };
}

export function cycleCoachCompetitionParticipantStatus(
  state: AppState,
  competitionId: string,
  athleteId: string,
): AppState {
  const competition = state.coachCompetitions.find((c) => c.id === competitionId);
  if (!competition || !competition.participants.some((p) => p.athleteId === athleteId)) {
    return state;
  }
  const now = new Date().toISOString();
  return {
    ...state,
    coachCompetitions: state.coachCompetitions.map((c) => {
      if (c.id !== competitionId) return c;
      return {
        ...c,
        participants: c.participants.map((p) =>
          p.athleteId === athleteId ? { ...p, status: nextCoachCompetitionStatus(p.status) } : p,
        ),
        updatedAt: now,
      };
    }),
  };
}

export function removeCoachCompetitionParticipant(
  state: AppState,
  competitionId: string,
  athleteId: string,
): AppState {
  const competition = state.coachCompetitions.find((c) => c.id === competitionId);
  if (!competition || !competition.participants.some((p) => p.athleteId === athleteId)) {
    return state;
  }
  const now = new Date().toISOString();
  return {
    ...state,
    coachCompetitions: state.coachCompetitions.map((c) => {
      if (c.id !== competitionId) return c;
      return {
        ...c,
        participants: c.participants.filter((p) => p.athleteId !== athleteId),
        updatedAt: now,
      };
    }),
  };
}

export function restoreGroupCompetitionsTraining(
  state: AppState,
  groupId: string,
  date: string,
): AppState {
  const hasMatch = state.coachCompetitions.some(
    (c) => c.groupId === groupId && c.date === date && Boolean(c.cancelGroupTraining),
  );
  if (!hasMatch) return state;
  const now = new Date().toISOString();
  return {
    ...state,
    coachCompetitions: state.coachCompetitions.map((c) =>
      c.groupId === groupId && c.date === date && c.cancelGroupTraining
        ? { ...c, cancelGroupTraining: false, updatedAt: now }
        : c,
    ),
  };
}
