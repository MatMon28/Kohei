import { BUILTIN_PREP_CATEGORIES } from '../../data/prepCategories';
import type { AppState } from '../../types';
import { defaultSettings } from '../appStorage';

export type DeleteDataCategory =
  | 'attempts'
  | 'dayMeta'
  | 'routines'
  | 'skills'
  | 'plans'
  | 'prepLogs'
  | 'prepPlansAndCategories'
  | 'focusHistory'
  | 'competitions'
  | 'coachRoster'
  | 'coachAttendance'
  | 'coachInjuries'
  | 'coachNotes'
  | 'music'
  | 'settings';

export type DeleteAccountScope = 'BOTH' | 'GYMNAST' | 'COACH';

const GYMNAST_DELETE_CATEGORIES: ReadonlySet<DeleteDataCategory> = new Set([
  'attempts',
  'dayMeta',
  'routines',
  'skills',
  'plans',
  'prepLogs',
  'prepPlansAndCategories',
  'focusHistory',
  'competitions',
  'settings',
]);

const COACH_DELETE_CATEGORIES: ReadonlySet<DeleteDataCategory> = new Set([
  'coachRoster',
  'coachAttendance',
  'coachInjuries',
  'coachNotes',
  'plans',
  'prepLogs',
  'prepPlansAndCategories',
  'focusHistory',
  'music',
  'settings',
]);

export function deleteCategoriesForRole(role: 'GYMNAST' | 'COACH'): ReadonlySet<DeleteDataCategory> {
  return role === 'COACH' ? COACH_DELETE_CATEGORIES : GYMNAST_DELETE_CATEGORIES;
}

export function isCategoryInAccountScope(cat: DeleteDataCategory, scope: DeleteAccountScope): boolean {
  if (scope === 'GYMNAST') return GYMNAST_DELETE_CATEGORIES.has(cat);
  if (scope === 'COACH') return COACH_DELETE_CATEGORIES.has(cat);
  return GYMNAST_DELETE_CATEGORIES.has(cat) || COACH_DELETE_CATEGORIES.has(cat);
}

export const DATED_DELETE_CATEGORIES: ReadonlySet<DeleteDataCategory> = new Set([
  'attempts',
  'dayMeta',
  'plans',
  'prepLogs',
  'focusHistory',
  'competitions',
  'coachAttendance',
  'coachInjuries',
  'coachNotes',
]);

export interface DeleteDateRange {
  from?: string;
  to?: string;
}

function normalizeDeleteRange(dateRange?: DeleteDateRange): DeleteDateRange | undefined {
  if (!dateRange || (!dateRange.from && !dateRange.to)) return undefined;
  const { from, to } = dateRange;
  if (from && to && from > to) return { from: to, to: from };
  return { from, to };
}

function inDeleteRange(date: string, range?: DeleteDateRange): boolean {
  if (!range) return true;
  if (range.from && date < range.from) return false;
  if (range.to && date > range.to) return false;
  return true;
}

export function countDeletableRecords(
  state: AppState,
  dateRange?: DeleteDateRange,
): Record<DeleteDataCategory, number> {
  const range = normalizeDeleteRange(dateRange);
  return {
    attempts:
      state.routineAttempts.filter((a) => inDeleteRange(a.date, range)).length +
      state.vaultAttempts.filter((a) => inDeleteRange(a.date, range)).length +
      state.skillAttempts.filter((a) => inDeleteRange(a.date, range)).length,
    dayMeta: state.dayMeta.filter((m) => inDeleteRange(m.date, range)).length,
    routines: range ? 0 : state.routines.length,
    skills: range ? 0 : new Set([...state.skills.map((s) => s.id), ...state.learningSkills.map((ls) => ls.skillId)]).size,
    plans:
      state.dayPlans.filter((dp) => inDeleteRange(dp.date, range)).length +
      state.weekPlans.filter((wp) => inDeleteRange(wp.weekStart, range)).length +
      state.coachDayPlans.filter((dp) => inDeleteRange(dp.date, range)).length +
      (range ? 0 : state.planTemplates.length + state.coachRecurringPlans.length + state.coachPlanTemplates.length),
    prepLogs: state.prepLogs.filter((l) => inDeleteRange(l.date, range)).length,
    prepPlansAndCategories: range
      ? 0
      : state.prepPlans.length + state.prepCategories.filter((c) => !c.isBuiltin).length,
    focusHistory:
      state.focusCounterLogs.filter((l) => inDeleteRange(l.date, range)).length +
      state.focusChallengeLogs.filter((l) => inDeleteRange(l.date, range)).length,
    competitions: state.competitions.filter((c) => inDeleteRange(c.date, range)).length,
    coachRoster: range
      ? 0
      : state.coachGroups.length +
        state.coachAthletes.length +
        state.coachPeople.length +
        state.coachPlaces.length +
        state.coachCategories.filter((c) => !c.isBuiltin).length,
    coachAttendance: state.coachAttendance.filter((r) => inDeleteRange(r.date, range)).length,
    coachInjuries: state.coachInjuries.filter((i) => inDeleteRange(i.fromDate, range)).length,
    coachNotes: state.coachNotes.filter((n) => inDeleteRange(n.date, range)).length,
    music: range
      ? 0
      : state.coachMusicTracks.length + state.coachMusicFolders.length + state.coachMusicAssignments.length,
    settings: range ? 0 : 1,
  };
}

/**
 * Pure selective data deletion across macro categories with optional date-range filtering.
 * Non-dated library categories (`routines`, `skills`, `prepPlansAndCategories`, `settings`)
 * and `planTemplates` are ignored when a date range is active.
 */
export function deleteDataSubsections(
  state: AppState,
  selection: Partial<Record<DeleteDataCategory, boolean>>,
  dateRange?: DeleteDateRange,
): AppState {
  const range = normalizeDeleteRange(dateRange);
  const keepOutside = <T>(list: T[], getDate: (item: T) => string): T[] =>
    (range ? list.filter((item) => !inDeleteRange(getDate(item), range)) : []);

  let next: AppState = { ...state };

  if (selection.attempts) {
    next = {
      ...next,
      routineAttempts: keepOutside(next.routineAttempts, (a) => a.date),
      vaultAttempts: keepOutside(next.vaultAttempts, (a) => a.date),
      skillAttempts: keepOutside(next.skillAttempts, (a) => a.date),
    };
  }

  if (selection.dayMeta) {
    next = {
      ...next,
      dayMeta: keepOutside(next.dayMeta, (m) => m.date),
    };
  }

  if (selection.routines && !range) {
    next = {
      ...next,
      routines: [],
      routineAttempts: next.routineAttempts.map((a) => (a.routineId ? { ...a, routineId: undefined } : a)),
      vaultAttempts: next.vaultAttempts.map((a) => (a.vaultRoutineId ? { ...a, vaultRoutineId: undefined } : a)),
      competitions: next.competitions.map((meet) => ({
        ...meet,
        events: meet.events.map((ev) => ({
          ...ev,
          ...(ev.routineId ? { routineId: undefined, routineMode: 'NONE' as const, skillOverrides: [] } : {}),
          vaults: ev.vaults?.map((v) => (v.vaultRoutineId ? { ...v, vaultRoutineId: undefined } : v)),
        })),
      })),
    };
  }

  if (selection.skills && !range) {
    next = {
      ...next,
      skills: [],
      learningSkills: [],
    };
  }

  if (selection.plans) {
    next = {
      ...next,
      dayPlans: keepOutside(next.dayPlans, (dp) => dp.date),
      weekPlans: keepOutside(next.weekPlans, (wp) => wp.weekStart),
      planTemplates: range ? next.planTemplates : [],
      coachDayPlans: keepOutside(next.coachDayPlans, (dp) => dp.date),
      coachRecurringPlans: range ? next.coachRecurringPlans : [],
      coachPlanTemplates: range ? next.coachPlanTemplates : [],
    };
  }

  if (selection.prepLogs) {
    next = {
      ...next,
      prepLogs: keepOutside(next.prepLogs, (l) => l.date),
    };
  }

  if (selection.prepPlansAndCategories && !range) {
    const removedCustomIds = new Set(
      next.prepCategories.filter((c) => !c.isBuiltin).map((c) => c.id),
    );
    const builtinSet = new Set(BUILTIN_PREP_CATEGORIES.map((c) => c.id));
    const remainingCategories = next.prepCategories.filter((c) => c.isBuiltin || builtinSet.has(c.id));
    const reassignBlock = <B extends AppState['dayPlans'][number]['sessions'][number]['blocks'][number]>(b: B): B =>
      (b.kind === 'PREP' && removedCustomIds.has(b.categoryId) ? { ...b, categoryId: 'other' } : b);

    next = {
      ...next,
      prepCategories: remainingCategories,
      prepPlans: [],
      prepLogs: next.prepLogs.map((l) => (removedCustomIds.has(l.categoryId) ? { ...l, categoryId: 'other' } : l)),
      dayPlans: next.dayPlans.map((dp) => ({
        ...dp,
        sessions: dp.sessions.map((s) => ({ ...s, blocks: s.blocks.map(reassignBlock) })),
      })),
      planTemplates: next.planTemplates.map((tpl) => ({
        ...tpl,
        days: tpl.days.map((d) => ({
          ...d,
          sessions: d.sessions.map((s) => ({ ...s, blocks: s.blocks.map(reassignBlock) })),
        })),
      })),
      settings: {
        ...next.settings,
        visiblePrepCategories: next.settings.visiblePrepCategories.filter((id) => !removedCustomIds.has(id)),
        trainingDockButtons: next.settings.trainingDockButtons.filter(
          (btn) => !btn.startsWith('PREP:') || !removedCustomIds.has(btn.slice(5)),
        ),
        prepDockButtons: (next.settings.prepDockButtons ?? []).filter((id) => !removedCustomIds.has(id)),
        hiddenPrepCategories: (next.settings.hiddenPrepCategories ?? []).filter((id) => !removedCustomIds.has(id)),
        recentPrepCategories: (next.settings.recentPrepCategories ?? []).filter((id) => !removedCustomIds.has(id)),
      },
    };
  }

  if (selection.focusHistory) {
    next = {
      ...next,
      focusCounterLogs: keepOutside(next.focusCounterLogs, (l) => l.date),
      focusChallengeLogs: keepOutside(next.focusChallengeLogs, (l) => l.date),
    };
  }

  if (selection.competitions) {
    next = {
      ...next,
      competitions: keepOutside(next.competitions, (c) => c.date),
    };
  }

  if (selection.coachRoster && !range) {
    next = {
      ...next,
      coachGroups: [],
      coachAthletes: [],
      coachPeople: [],
      coachPlaces: [],
      coachCategories: next.coachCategories.filter((c) => c.isBuiltin),
    };
  }

  if (selection.coachAttendance) {
    next = {
      ...next,
      coachAttendance: keepOutside(next.coachAttendance, (r) => r.date),
    };
  }

  if (selection.coachInjuries) {
    next = {
      ...next,
      coachInjuries: keepOutside(next.coachInjuries, (i) => i.fromDate),
    };
  }

  if (selection.coachNotes) {
    next = {
      ...next,
      coachNotes: keepOutside(next.coachNotes, (n) => n.date),
    };
  }

  if (selection.music && !range) {
    next = {
      ...next,
      coachMusicTracks: [],
      coachMusicFolders: [],
      coachMusicAssignments: [],
      settings: {
        ...next.settings,
        coachGymnastMusicOrder: {},
      },
    };
  }

  if (selection.settings && !range) {
    const discipline = next.profile?.discipline ?? 'MAG';
    next = {
      ...next,
      settings: defaultSettings(discipline),
    };
  }

  return next;
}
