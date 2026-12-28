import type {
  AppState,
  CoachAthlete,
  CoachAthleteDayPlan,
  CoachAthleteDiary,
  CoachAthleteRecurringPlan,
  CoachAttendanceRecord,
  CoachCategory,
  CoachCompetition,
  CoachCompetitionParticipant,
  CoachDayPlan,
  CoachGroup,
  CoachInjury,
  CoachMusicAssignment,
  CoachMusicFolder,
  CoachMusicTrack,
  CoachNote,
  CoachPerson,
  CoachPlace,
  CoachRecurringPlan,
  WeekdayKey,
} from '../types';
import { weekdayKeyOf } from '../utils/planning';

const appendIfMissing = <T extends { id: string }>(list: T[], item: T): T[] =>
  list.some((entry) => entry.id === item.id) ? list : [...list, item];

export function restoreCoachInjury(state: AppState, injury: CoachInjury): AppState {
  return { ...state, coachInjuries: appendIfMissing(state.coachInjuries, injury) };
}

export interface CoachAthleteDeleteSnapshot {
  athlete: CoachAthlete;
  injuries: CoachInjury[];
  attendance: CoachAttendanceRecord[];
  notes: CoachNote[];
  athleteRecurringPlans: CoachAthleteRecurringPlan[];
  athleteDayPlans: CoachAthleteDayPlan[];
  diary?: CoachAthleteDiary;
  musicAssignments: CoachMusicAssignment[];
  orphanedTracks: CoachMusicTrack[];
  competitionParticipants: Array<{ competitionId: string; participant: CoachCompetitionParticipant }>;
}

export function snapshotCoachAthleteDelete(state: AppState, athleteId: string): CoachAthleteDeleteSnapshot | null {
  const athlete = state.coachAthletes.find((a) => a.id === athleteId);
  if (!athlete) return null;
  const musicAssignments = state.coachMusicAssignments.filter(
    (a) => a.targetType === 'GYMNAST' && a.targetId === athleteId,
  );
  const remainingTrackIds = new Set(
    state.coachMusicAssignments
      .filter((a) => !(a.targetType === 'GYMNAST' && a.targetId === athleteId))
      .map((a) => a.trackId),
  );
  const orphanedTracks = state.coachMusicTracks.filter((t) => !remainingTrackIds.has(t.id));
  return {
    athlete,
    injuries: state.coachInjuries.filter((i) => i.athleteId === athleteId),
    attendance: state.coachAttendance.filter((a) => a.athleteId === athleteId),
    notes: state.coachNotes.filter((n) => n.athleteId === athleteId),
    athleteRecurringPlans: state.coachAthleteRecurringPlans.filter((rp) => rp.athleteId === athleteId),
    athleteDayPlans: state.coachAthleteDayPlans.filter((dp) => dp.athleteId === athleteId),
    diary: state.coachAthleteDiaries.find((d) => d.id === athleteId || d.athleteId === athleteId),
    musicAssignments,
    orphanedTracks,
    competitionParticipants: state.coachCompetitions.flatMap((c) =>
      c.participants
        .filter((p) => p.athleteId === athleteId)
        .map((participant) => ({ competitionId: c.id, participant })),
    ),
  };
}

export function restoreCoachAthleteBundle(state: AppState, snap: CoachAthleteDeleteSnapshot): AppState {
  const coachCompetitions =
    snap.competitionParticipants.length > 0
      ? state.coachCompetitions.map((c) => {
          const toRestore = snap.competitionParticipants.filter((entry) => entry.competitionId === c.id);
          if (toRestore.length === 0) return c;
          let participants = c.participants;
          for (const { participant } of toRestore) {
            if (!participants.some((p) => p.athleteId === participant.athleteId)) {
              participants = [...participants, participant];
            }
          }
          return participants === c.participants ? c : { ...c, participants };
        })
      : state.coachCompetitions;
  return {
    ...state,
    coachAthletes: appendIfMissing(state.coachAthletes, snap.athlete),
    coachInjuries: snap.injuries.reduce((acc, item) => appendIfMissing(acc, item), state.coachInjuries),
    coachAttendance: snap.attendance.reduce((acc, item) => appendIfMissing(acc, item), state.coachAttendance),
    coachNotes: snap.notes.reduce((acc, item) => appendIfMissing(acc, item), state.coachNotes),
    coachAthleteRecurringPlans: snap.athleteRecurringPlans.reduce(
      (acc, item) => appendIfMissing(acc, item),
      state.coachAthleteRecurringPlans,
    ),
    coachAthleteDayPlans: snap.athleteDayPlans.reduce(
      (acc, item) => appendIfMissing(acc, item),
      state.coachAthleteDayPlans,
    ),
    coachAthleteDiaries: snap.diary ? appendIfMissing(state.coachAthleteDiaries, snap.diary) : state.coachAthleteDiaries,
    coachMusicTracks: snap.orphanedTracks.reduce((acc, item) => appendIfMissing(acc, item), state.coachMusicTracks),
    coachMusicAssignments: snap.musicAssignments.reduce(
      (acc, item) => appendIfMissing(acc, item),
      state.coachMusicAssignments,
    ),
    coachCompetitions,
  };
}

export interface CoachGroupDeleteSnapshot {
  group: CoachGroup;
  athleteLinks: Array<{ athleteId: string; subgroupId?: string }>;
  recurringPlans: CoachRecurringPlan[];
  dayPlans: CoachDayPlan[];
  athleteRecurringPlans: CoachAthleteRecurringPlan[];
  athleteDayPlans: CoachAthleteDayPlan[];
  competitions: CoachCompetition[];
  prepPlanIds: string[];
  musicOrder?: string[];
}

export function snapshotCoachGroupDelete(state: AppState, groupId: string): CoachGroupDeleteSnapshot | null {
  const group = state.coachGroups.find((g) => g.id === groupId);
  if (!group) return null;
  return {
    group,
    athleteLinks: state.coachAthletes
      .filter((a) => a.groupIds.includes(groupId))
      .map((a) => ({ athleteId: a.id, subgroupId: a.subgroupByGroup[groupId] })),
    recurringPlans: state.coachRecurringPlans.filter((rp) => rp.groupId === groupId),
    dayPlans: state.coachDayPlans.filter((dp) => dp.groupId === groupId),
    athleteRecurringPlans: state.coachAthleteRecurringPlans.filter((rp) => rp.groupId === groupId),
    athleteDayPlans: state.coachAthleteDayPlans.filter((dp) => dp.groupId === groupId),
    competitions: state.coachCompetitions.filter((c) => c.groupId === groupId),
    prepPlanIds: state.prepPlans.filter((p) => p.groupIds?.includes(groupId)).map((p) => p.id),
    musicOrder: state.settings.coachGymnastMusicOrder?.[groupId],
  };
}

export function restoreCoachGroupBundle(state: AppState, snap: CoachGroupDeleteSnapshot): AppState {
  const groupId = snap.group.id;
  const linkByAthlete = new Map(snap.athleteLinks.map((l) => [l.athleteId, l]));
  const prepIds = new Set(snap.prepPlanIds);
  const nextSettings = snap.musicOrder
    ? {
        ...state.settings,
        coachGymnastMusicOrder: {
          ...(state.settings.coachGymnastMusicOrder ?? {}),
          [groupId]: snap.musicOrder,
        },
      }
    : state.settings;

  return {
    ...state,
    settings: nextSettings,
    coachGroups: appendIfMissing(state.coachGroups, snap.group),
    coachAthletes: state.coachAthletes.map((a) => {
      const link = linkByAthlete.get(a.id);
      if (!link) return a;
      const nextGroupIds = a.groupIds.includes(groupId) ? a.groupIds : [...a.groupIds, groupId];
      const nextSub = link.subgroupId ? { ...a.subgroupByGroup, [groupId]: link.subgroupId } : a.subgroupByGroup;
      return { ...a, groupIds: nextGroupIds, subgroupByGroup: nextSub };
    }),
    coachRecurringPlans: snap.recurringPlans.reduce((acc, item) => appendIfMissing(acc, item), state.coachRecurringPlans),
    coachDayPlans: snap.dayPlans.reduce((acc, item) => appendIfMissing(acc, item), state.coachDayPlans),
    coachAthleteRecurringPlans: snap.athleteRecurringPlans.reduce(
      (acc, item) => appendIfMissing(acc, item),
      state.coachAthleteRecurringPlans,
    ),
    coachAthleteDayPlans: snap.athleteDayPlans.reduce(
      (acc, item) => appendIfMissing(acc, item),
      state.coachAthleteDayPlans,
    ),
    coachCompetitions: snap.competitions.reduce(
      (acc, item) => appendIfMissing(acc, item),
      state.coachCompetitions,
    ),
    prepPlans: state.prepPlans.map((p) =>
      prepIds.has(p.id) && !p.groupIds?.includes(groupId)
        ? { ...p, groupIds: [...(p.groupIds ?? []), groupId] }
        : p,
    ),
  };
}

export interface CoachPersonDeleteSnapshot {
  person: CoachPerson;
  groupLinks: Array<{ groupId: string; hadCoachId: boolean; subgroupIds: string[] }>;
}

export function snapshotCoachPersonDelete(state: AppState, personId: string): CoachPersonDeleteSnapshot | null {
  const person = state.coachPeople.find((p) => p.id === personId);
  if (!person) return null;
  const groupLinks = state.coachGroups
    .map((g) => ({
      groupId: g.id,
      hadCoachId: g.coachIds.includes(personId),
      subgroupIds: g.subgroups.filter((sg) => sg.defaultCoachId === personId).map((sg) => sg.id),
    }))
    .filter((l) => l.hadCoachId || l.subgroupIds.length > 0);
  return { person, groupLinks };
}

export function restoreCoachPersonBundle(state: AppState, snap: CoachPersonDeleteSnapshot): AppState {
  const personId = snap.person.id;
  const linkByGroup = new Map(snap.groupLinks.map((l) => [l.groupId, l]));
  return {
    ...state,
    coachPeople: appendIfMissing(state.coachPeople, snap.person),
    coachGroups: state.coachGroups.map((g) => {
      const link = linkByGroup.get(g.id);
      if (!link) return g;
      const sgSet = new Set(link.subgroupIds);
      return {
        ...g,
        coachIds: link.hadCoachId && !g.coachIds.includes(personId) ? [...g.coachIds, personId] : g.coachIds,
        subgroups: g.subgroups.map((sg) =>
          sgSet.has(sg.id) && !sg.defaultCoachId ? { ...sg, defaultCoachId: personId } : sg,
        ),
      };
    }),
  };
}

export interface MusicAssignmentDeleteSnapshot {
  assignment: CoachMusicAssignment;
  orphanedTracks: CoachMusicTrack[];
  demotedFallbackId?: string;
}

export function snapshotMusicAssignmentDelete(
  state: AppState,
  assignmentId: string,
  orphanedTracks: CoachMusicTrack[],
): MusicAssignmentDeleteSnapshot | null {
  const assignment = state.coachMusicAssignments.find((a) => a.id === assignmentId);
  if (!assignment) return null;
  let demotedFallbackId: string | undefined;
  if (assignment.targetType === 'GYMNAST' && assignment.isPrimary) {
    const fallback = state.coachMusicAssignments.find(
      (a) => a.id !== assignmentId && a.targetType === 'GYMNAST' && a.targetId === assignment.targetId && !a.archived,
    );
    if (fallback) demotedFallbackId = fallback.id;
  }
  return { assignment, orphanedTracks, demotedFallbackId };
}

export function restoreMusicAssignmentBundle(state: AppState, snap: MusicAssignmentDeleteSnapshot): AppState {
  const assignments = snap.demotedFallbackId
    ? state.coachMusicAssignments.map((a) => (a.id === snap.demotedFallbackId ? { ...a, isPrimary: false } : a))
    : state.coachMusicAssignments;
  return {
    ...state,
    coachMusicTracks: snap.orphanedTracks.reduce((acc, t) => appendIfMissing(acc, t), state.coachMusicTracks),
    coachMusicAssignments: appendIfMissing(assignments, snap.assignment),
  };
}

export interface MusicFolderDeleteSnapshot {
  folder: CoachMusicFolder;
  assignments: CoachMusicAssignment[];
  orphanedTracks: CoachMusicTrack[];
}

export function snapshotMusicFolderDelete(
  state: AppState,
  folderId: string,
  orphanedTracks: CoachMusicTrack[],
): MusicFolderDeleteSnapshot | null {
  const folder = state.coachMusicFolders.find((f) => f.id === folderId);
  if (!folder) return null;
  return {
    folder,
    assignments: state.coachMusicAssignments.filter((a) => a.targetType === 'FOLDER' && a.targetId === folderId),
    orphanedTracks,
  };
}

export function restoreMusicFolderBundle(state: AppState, snap: MusicFolderDeleteSnapshot): AppState {
  return {
    ...state,
    coachMusicFolders: appendIfMissing(state.coachMusicFolders, snap.folder),
    coachMusicAssignments: snap.assignments.reduce((acc, a) => appendIfMissing(acc, a), state.coachMusicAssignments),
    coachMusicTracks: snap.orphanedTracks.reduce((acc, t) => appendIfMissing(acc, t), state.coachMusicTracks),
  };
}

export interface CoachBlockDeleteSnapshot {
  groupId: string;
  date: string;
  weekday: WeekdayKey;
  scope: 'DAY' | 'RECURRING';
  prevDayPlan?: CoachDayPlan;
  prevRecurringPlan?: CoachRecurringPlan;
}

export function snapshotCoachBlockDelete(
  state: AppState,
  groupId: string,
  date: string,
  scope: 'DAY' | 'RECURRING',
): CoachBlockDeleteSnapshot {
  const weekday = weekdayKeyOf(date);
  const dayId = `${date}:${groupId}`;
  const recId = `${groupId}:${weekday}`;
  const prevDayPlan = state.coachDayPlans.find((dp) => dp.id === dayId || (dp.date === date && dp.groupId === groupId));
  const prevRecurringPlan =
    scope === 'RECURRING'
      ? state.coachRecurringPlans.find((rp) => rp.id === recId || (rp.groupId === groupId && rp.weekday === weekday))
      : undefined;
  return { groupId, date, weekday, scope, prevDayPlan, prevRecurringPlan };
}

export function restoreCoachBlockDelete(state: AppState, snap: CoachBlockDeleteSnapshot): AppState {
  const dayId = `${snap.date}:${snap.groupId}`;
  const recId = `${snap.groupId}:${snap.weekday}`;
  const restDays = state.coachDayPlans.filter(
    (dp) => dp.id !== dayId && !(dp.date === snap.date && dp.groupId === snap.groupId),
  );
  const nextDayPlans = snap.prevDayPlan ? [...restDays, snap.prevDayPlan] : restDays;

  if (snap.scope === 'DAY') {
    return { ...state, coachDayPlans: nextDayPlans };
  }

  const restRec = state.coachRecurringPlans.filter(
    (rp) => rp.id !== recId && !(rp.groupId === snap.groupId && rp.weekday === snap.weekday),
  );
  const nextRecPlans = snap.prevRecurringPlan ? [...restRec, snap.prevRecurringPlan] : restRec;
  return { ...state, coachDayPlans: nextDayPlans, coachRecurringPlans: nextRecPlans };
}

export interface CoachPlaceDeleteSnapshot {
  place: CoachPlace;
  groupIdsWithDefault: string[];
}

export function snapshotCoachPlaceDelete(state: AppState, placeId: string): CoachPlaceDeleteSnapshot | null {
  const place = state.coachPlaces.find((p) => p.id === placeId);
  if (!place) return null;
  return {
    place,
    groupIdsWithDefault: state.coachGroups
      .filter((g) => g.defaultPlaceId === placeId)
      .map((g) => g.id),
  };
}

export function restoreCoachPlaceBundle(state: AppState, snap: CoachPlaceDeleteSnapshot): AppState {
  const groupSet = new Set(snap.groupIdsWithDefault);
  return {
    ...state,
    coachPlaces: appendIfMissing(state.coachPlaces, snap.place).sort((a, b) => a.order - b.order),
    coachGroups: state.coachGroups.map((g) =>
      groupSet.has(g.id) && !g.defaultPlaceId ? { ...g, defaultPlaceId: snap.place.id } : g,
    ),
  };
}

export interface CoachCategoryDeleteSnapshot {
  category: CoachCategory;
  groupIds: string[];
  athleteIds: string[];
}

export function snapshotCoachCategoryDelete(state: AppState, categoryId: string): CoachCategoryDeleteSnapshot | null {
  const category = state.coachCategories.find((c) => c.id === categoryId && !c.isBuiltin);
  if (!category) return null;
  return {
    category,
    groupIds: state.coachGroups.filter((g) => g.categoryIds.includes(categoryId)).map((g) => g.id),
    athleteIds: state.coachAthletes.filter((a) => a.categoryId === categoryId).map((a) => a.id),
  };
}

export function restoreCoachCategoryBundle(state: AppState, snap: CoachCategoryDeleteSnapshot): AppState {
  const catId = snap.category.id;
  const groupSet = new Set(snap.groupIds);
  const athleteSet = new Set(snap.athleteIds);
  return {
    ...state,
    coachCategories: appendIfMissing(state.coachCategories, snap.category).sort((a, b) => a.order - b.order),
    coachGroups: state.coachGroups.map((g) =>
      groupSet.has(g.id) && !g.categoryIds.includes(catId)
        ? { ...g, categoryIds: [...g.categoryIds, catId] }
        : g,
    ),
    coachAthletes: state.coachAthletes.map((a) =>
      athleteSet.has(a.id) && !a.categoryId ? { ...a, categoryId: catId } : a,
    ),
  };
}
