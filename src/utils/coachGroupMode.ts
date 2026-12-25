import { defaultDock, defaultSettings } from '../context/appStorage';
import { ALL_APPARATUS, DISCIPLINE_APPARATUS, apparatusForCoachDiscipline } from '../data/apparatus';
import { createDefaultCounterState, sanitizeCounterState } from '../storage/focusSession';
import { SCHEMA_VERSION } from '../storage/migrations';
import { createEmptyEntityArrays } from '../storage/storeRegistry';
import type {
  Apparatus,
  AppState,
  Category,
  CoachAthlete,
  CoachAthleteDiary,
  CoachAttendanceRecord,
  CoachGroup,
  CoachInjury,
  CoachPlannedBlock,
  CoachPlannedSession,
  CoachSubgroup,
  DayPlan,
  FocusCounterState,
  GroupCoachBlockMeta,
  LearningSkill,
  PlannedBlock,
  PrepLog,
  PrepPlan,
  Skill,
} from '../types';
import { unifiedAttempts, type UAttempt } from './attempts';
import { parseTimeMinutes, resolveEffectiveGroupDay } from './coachSchedule';
import { getBlockSubgroupLanes } from './coachScheduleSplit';
import { weekDaysOf, weekStartOf } from './planning';
import { computePrepCompletionPct } from './prep';

export interface GroupRosterSection {
  id: string;
  subgroup?: CoachSubgroup;
  label: string;
  short: string;
  athletes: CoachAthlete[];
}

export interface SortedGroupRoster {
  sections: GroupRosterSection[];
  absent: CoachAthlete[];
  presentAthletes: CoachAthlete[];
  allOrdered: CoachAthlete[];
  attendanceByAthleteId: Map<string, 'PRESENT' | 'ABSENT' | 'LATE'>;
}

const nameCompare = (a: CoachAthlete, b: CoachAthlete) => a.name.localeCompare(b.name);

/**
 * Fixed predictable subgroup-divided roster for a group on a given date (no MRU shuffling).
 * `ABSENT` gymnasts are removed from subgroup sections and returned separately so UI can render
 * them dimmed immediately at the bottom of the list without any empty gap.
 */
export function sortGroupAthletesForRoster(
  group: CoachGroup,
  athletes: CoachAthlete[],
  attendance: CoachAttendanceRecord[],
  date: string,
): SortedGroupRoster {
  const attendanceByAthleteId = new Map<string, 'PRESENT' | 'ABSENT' | 'LATE'>();
  for (const rec of attendance) {
    if (rec.date === date && rec.groupId === group.id) {
      attendanceByAthleteId.set(rec.athleteId, rec.status);
    }
  }

  const groupAthletes = athletes.filter((a) => a.groupIds.includes(group.id));
  const absent: CoachAthlete[] = [];
  const present: CoachAthlete[] = [];
  for (const athlete of groupAthletes) {
    const status = attendanceByAthleteId.get(athlete.id) ?? 'PRESENT';
    if (status === 'ABSENT') absent.push(athlete);
    else present.push(athlete);
  }
  absent.sort(nameCompare);

  const validSubgroupIds = new Set(group.subgroups.map((sg) => sg.id));
  const sections: GroupRosterSection[] = [];

  if (group.subgroups.length > 0) {
    for (const sg of group.subgroups) {
      const members = present
        .filter((a) => a.subgroupByGroup[group.id] === sg.id)
        .sort(nameCompare);
      if (members.length > 0) {
        sections.push({
          id: sg.id,
          subgroup: sg,
          label: sg.name,
          short: sg.short,
          athletes: members,
        });
      }
    }
    const unassigned = present
      .filter((a) => {
        const sgId = a.subgroupByGroup[group.id];
        return !sgId || !validSubgroupIds.has(sgId);
      })
      .sort(nameCompare);
    if (unassigned.length > 0) {
      sections.push({
        id: '__unassigned__',
        label: '',
        short: '',
        athletes: unassigned,
      });
    }
  } else if (present.length > 0) {
    sections.push({
      id: '__all__',
      label: '',
      short: '',
      athletes: [...present].sort(nameCompare),
    });
  }

  const presentAthletes = sections.flatMap((s) => s.athletes);
  const allOrdered = [...presentAthletes, ...absent];
  return { sections, absent, presentAthletes, allOrdered, attendanceByAthleteId };
}

export interface GroupBlockActivityIcon {
  laneId: string;
  laneShort?: string;
  kind: 'APPARATUS' | 'PREP';
  activity: string;
}

export interface GroupResolvedLiveRotation {
  session?: CoachPlannedSession;
  nowBlock?: CoachPlannedBlock;
  nextBlock?: CoachPlannedBlock;
  nowActivities: GroupBlockActivityIcon[];
  nextActivities: GroupBlockActivityIcon[];
  /** Current (or upcoming if before session) activity per subgroup id for subgroup section headers. */
  activityBySubgroupId: Map<string, GroupBlockActivityIcon>;
  sessions: CoachPlannedSession[];
  isRest: boolean;
}

export function extractBlockActivityIcons(
  block: CoachPlannedBlock | undefined,
  group: CoachGroup,
): GroupBlockActivityIcon[] {
  if (!block) return [];
  if (!block.splitBySubgroup) {
    return [{ laneId: 'all', kind: block.kind, activity: block.activity }];
  }
  const lanes = getBlockSubgroupLanes(block, group);
  if (lanes.length === 0) {
    return [{ laneId: 'all', kind: block.kind, activity: block.activity }];
  }
  return lanes.map((lane) => ({
    laneId: lane.id,
    laneShort: lane.short,
    kind: lane.detail?.kind ?? block.kind,
    activity: lane.detail?.activity ?? block.activity,
  }));
}

/**
 * Resolves NOW and NEXT rotation blocks for a group on `date` at `nowMinutes`,
 * returning icon-only activity lists (side-by-side lanes when split by subgroup)
 * plus a per-subgroup current activity map for sidebar subgroup headers.
 */
export function resolveGroupLiveBlocks(
  state: Pick<AppState, 'coachRecurringPlans' | 'coachDayPlans'>,
  group: CoachGroup,
  date: string,
  nowMinutes: number,
): GroupResolvedLiveRotation {
  const effective = resolveEffectiveGroupDay(state, group, date);
  const sessions = effective.isRest ? [] : effective.sessions;
  const allBlocks: Array<{ session: CoachPlannedSession; block: CoachPlannedBlock; startMin: number; endMin: number }> = [];
  for (const session of sessions) {
    for (const block of session.blocks) {
      allBlocks.push({
        session,
        block,
        startMin: parseTimeMinutes(block.startTime),
        endMin: parseTimeMinutes(block.endTime),
      });
    }
  }
  allBlocks.sort((a, b) => a.startMin - b.startMin);

  let nowIdx = allBlocks.findIndex((entry) => nowMinutes >= entry.startMin && nowMinutes < entry.endMin);
  let nextIdx = -1;

  if (nowIdx >= 0) {
    nextIdx = nowIdx + 1 < allBlocks.length ? nowIdx + 1 : -1;
  } else {
    const upcomingIdx = allBlocks.findIndex((entry) => entry.startMin > nowMinutes);
    if (upcomingIdx >= 0) {
      nextIdx = upcomingIdx;
    } else if (allBlocks.length > 0 && sessions.length > 0) {
      // Session already finished: no active NOW/NEXT block.
      nowIdx = -1;
      nextIdx = -1;
    }
  }

  const nowEntry = nowIdx >= 0 ? allBlocks[nowIdx] : undefined;
  const nextEntry = nextIdx >= 0 ? allBlocks[nextIdx] : undefined;
  const nowActivities = extractBlockActivityIcons(nowEntry?.block, group);
  const nextActivities = extractBlockActivityIcons(nextEntry?.block, group);

  const activityBySubgroupId = new Map<string, GroupBlockActivityIcon>();
  const refBlock = nowEntry?.block ?? nextEntry?.block;
  if (refBlock) {
    if (refBlock.splitBySubgroup) {
      for (const lane of extractBlockActivityIcons(refBlock, group)) {
        activityBySubgroupId.set(lane.laneId, lane);
      }
    } else {
      const single: GroupBlockActivityIcon = { laneId: 'all', kind: refBlock.kind, activity: refBlock.activity };
      for (const sg of group.subgroups) activityBySubgroupId.set(sg.id, single);
    }
  }

  return {
    session: nowEntry?.session ?? nextEntry?.session ?? sessions[0],
    nowBlock: nowEntry?.block,
    nextBlock: nextEntry?.block,
    nowActivities,
    nextActivities,
    activityBySubgroupId,
    sessions,
    isRest: effective.isRest,
  };
}

function isCoachInjuryActiveOnDate(injury: CoachInjury, date: string): boolean {
  if (date < injury.fromDate) return false;
  if (injury.archived) {
    return Boolean(injury.toDate && date < injury.toDate);
  }
  return !injury.toDate || date <= injury.toDate;
}

export function getActiveInjuriesForAthlete(
  injuries: CoachInjury[],
  athleteId: string,
  date: string,
): CoachInjury[] {
  return injuries.filter((inj) => inj.athleteId === athleteId && isCoachInjuryActiveOnDate(inj, date));
}

function resolveAthleteBlockActivity(
  block: CoachPlannedBlock,
  group: CoachGroup,
  subgroupId: string | undefined,
): {
  kind: 'APPARATUS' | 'PREP';
  activity: string;
  prepPlanId?: string;
  inlinePrepPlan?: PrepPlan;
  title?: string;
  notes?: string;
} {
  if (!block.splitBySubgroup) {
    return {
      kind: block.kind,
      activity: block.activity,
      prepPlanId: block.prepPlanId,
      inlinePrepPlan: block.inlinePrepPlan,
      title: block.title,
      notes: block.notes,
    };
  }
  const lanes = getBlockSubgroupLanes(block, group);
  const matched = (subgroupId ? lanes.find((l) => l.id === subgroupId) : undefined) ?? lanes[0];
  if (!matched || !matched.detail) {
    return {
      kind: block.kind,
      activity: block.activity,
      prepPlanId: block.prepPlanId,
      inlinePrepPlan: block.inlinePrepPlan,
      title: block.title,
      notes: block.notes,
    };
  }
  return {
    kind: matched.detail.kind,
    activity: matched.detail.activity,
    prepPlanId: matched.detail.prepPlanId,
    inlinePrepPlan: matched.detail.inlinePrepPlan,
    title: matched.detail.title ?? block.title,
    notes: matched.detail.notes ?? block.notes,
  };
}

export interface AthleteAdaptedDayPlan {
  dayPlan: DayPlan | null;
  inlinePrepPlans: PrepPlan[];
  blockMeta: Record<string, GroupCoachBlockMeta>;
}

/**
 * Adapts today's Coach planned blocks (`resolveEffectiveGroupDay`) for a specific athlete & subgroup
 * into a read-only Gymnast `DayPlan` so `TrainingView`, `TrainingPlanSummaryCard`, `ApparatusDayTile`,
 * and `PrepCategoryDayTile` reuse their exact plan rendering logic.
 */
export function buildAthleteDayPlanFromCoach(
  state: Pick<AppState, 'coachRecurringPlans' | 'coachDayPlans' | 'prepPlans'>,
  group: CoachGroup,
  athlete: CoachAthlete,
  date: string,
): AthleteAdaptedDayPlan {
  const effective = resolveEffectiveGroupDay(state, group, date);
  const inlinePrepPlans: PrepPlan[] = [];
  const blockMeta: Record<string, GroupCoachBlockMeta> = {};

  if (effective.source === 'NONE') {
    return { dayPlan: null, inlinePrepPlans, blockMeta };
  }
  if (effective.isRest) {
    return {
      dayPlan: { date, isRest: true, sessions: [] },
      inlinePrepPlans,
      blockMeta,
    };
  }

  const subgroupId = athlete.subgroupByGroup[group.id];
  const validApparatus = new Set<string>(DISCIPLINE_APPARATUS[athlete.discipline]);
  const prepPlanById = new Map(state.prepPlans.map((p) => [p.id, p]));

  const sessions = effective.sessions
    .map((sess) => {
      const blocks: PlannedBlock[] = [];
      for (const blk of sess.blocks) {
        const resolved = resolveAthleteBlockActivity(blk, group, subgroupId);
        blockMeta[blk.id] = {
          startTime: blk.startTime,
          endTime: blk.endTime,
          title: resolved.title,
          notes: resolved.notes,
        };
        if (resolved.kind === 'APPARATUS') {
          if (!validApparatus.has(resolved.activity)) continue;
          blocks.push({
            id: blk.id,
            kind: 'APPARATUS',
            apparatus: resolved.activity as Apparatus,
            minutes: blk.minutes,
            routines: [],
            skills: [],
          });
        } else {
          const linkedPlan =
            resolved.inlinePrepPlan ??
            (resolved.prepPlanId ? prepPlanById.get(resolved.prepPlanId) : undefined);
          if (resolved.inlinePrepPlan) inlinePrepPlans.push(resolved.inlinePrepPlan);
          blocks.push({
            id: blk.id,
            kind: 'PREP',
            categoryId: resolved.activity,
            planId: linkedPlan?.id ?? resolved.prepPlanId,
            title: resolved.title ?? linkedPlan?.name ?? '',
            mode: linkedPlan?.mode ?? 'SIMPLE',
            items: linkedPlan?.items.map((i) => ({ ...i, sets: i.sets?.map((s) => ({ ...s })) })) ?? [],
            tabata: linkedPlan?.tabata,
            circuit: linkedPlan?.circuit,
            durationMinutes: blk.minutes,
          });
        }
      }
      const totalMins = blocks.reduce(
        (sum, b) => sum + (b.kind === 'APPARATUS' ? b.minutes : (b.durationMinutes ?? 0)),
        0,
      );
      return {
        id: sess.id,
        name: sess.name || group.name,
        durationMinutes: totalMins > 0 ? totalMins : Math.max(30, parseTimeMinutes(sess.endTime) - parseTimeMinutes(sess.startTime)),
        blocks,
      };
    })
    .filter((s) => s.blocks.length > 0);

  if (sessions.length === 0) {
    return { dayPlan: null, inlinePrepPlans, blockMeta };
  }

  return {
    dayPlan: { date, isRest: false, sessions },
    inlinePrepPlans,
    blockMeta,
  };
}

export function createEmptyAthleteDiary(athleteId: string, nowIso = new Date().toISOString()): CoachAthleteDiary {
  return {
    id: athleteId,
    athleteId,
    skills: [],
    learningSkills: [],
    routines: [],
    routineAttempts: [],
    vaultAttempts: [],
    skillAttempts: [],
    prepLogs: [],
    dayMeta: [],
    counter: createDefaultCounterState(),
    lastLogPreferences: { byApparatus: {}, byTarget: {} },
    updatedAt: nowIso,
  };
}

/**
 * Ensures any skills recorded by the Coach on `athlete.skillsToLearn` are available in the
 * athlete's diary (`skills` + `learningSkills`) using deterministic `coach-skill:<id>` ids so
 * they are never duplicated across sessions.
 */
export function syncCoachSkillsIntoDiary(
  diary: CoachAthleteDiary,
  athlete: CoachAthlete,
  nowIso = new Date().toISOString(),
): CoachAthleteDiary {
  if (!athlete.skillsToLearn.length) return diary;
  const existingSkillIds = new Set(diary.skills.map((s) => s.id));
  const existingLearningIds = new Set(diary.learningSkills.map((ls) => ls.skillId));
  const addedSkills: Skill[] = [];
  const addedLearning: LearningSkill[] = [];

  for (const cs of athlete.skillsToLearn) {
    const skillId = `coach-skill:${cs.id}`;
    if (!existingSkillIds.has(skillId)) {
      addedSkills.push({
        id: skillId,
        source: 'CUSTOM',
        discipline: athlete.discipline,
        apparatus: cs.apparatus,
        nameEn: cs.name,
        hasLanding: cs.apparatus === 'VT',
        shorthandSvgPath: null,
        tags: [],
        createdAt: nowIso,
      });
    }
    if (!existingLearningIds.has(skillId)) {
      addedLearning.push({
        id: `coach-ls:${cs.id}`,
        skillId,
        status: cs.status,
        environmentTags: [],
        notes: cs.notes ?? '',
      });
    }
  }

  if (!addedSkills.length && !addedLearning.length) return diary;
  return {
    ...diary,
    skills: [...diary.skills, ...addedSkills],
    learningSkills: [...diary.learningSkills, ...addedLearning],
    updatedAt: nowIso,
  };
}

function inferGymnastCategory(coachState: AppState, athlete: CoachAthlete): Category {
  const cat = athlete.categoryId ? coachState.coachCategories.find((c) => c.id === athlete.categoryId) : undefined;
  const name = cat?.name.toLowerCase() ?? '';
  if (name.includes('alliev')) return 'ALLIEVE';
  if (name.includes('junior')) return 'JUNIOR';
  return 'SENIOR';
}

/**
 * Synthesizes an isolated Gymnast `AppState` for the selected athlete inside Group Mode,
 * keeping Coach Mode theme/motion/language/prep library coherent while completely isolating
 * athlete records from the user's standalone personal Gymnast profile.
 */
export function synthesizeAthleteAppState(
  coachState: AppState,
  athlete: CoachAthlete,
  diary: CoachAthleteDiary,
  injectedDayPlan: DayPlan | null,
  inlinePrepPlans: PrepPlan[],
): AppState {
  const baseSettings = defaultSettings(athlete.discipline);
  const prepPlans = inlinePrepPlans.length
    ? [
        ...coachState.prepPlans,
        ...inlinePrepPlans.filter((ip) => !coachState.prepPlans.some((p) => p.id === ip.id)),
      ]
    : coachState.prepPlans;

  return {
    schemaVersion: SCHEMA_VERSION,
    profile: {
      id: `group-athlete:${athlete.id}`,
      role: 'GYMNAST',
      name: athlete.name,
      discipline: athlete.discipline,
      category: inferGymnastCategory(coachState, athlete),
      language: coachState.profile?.language ?? 'en',
      onboardingCompleted: true,
    },
    settings: {
      ...baseSettings,
      theme: coachState.settings.theme,
      monoHue: coachState.settings.monoHue,
      colorMode: coachState.settings.colorMode,
      animationStyle: coachState.settings.animationStyle,
      hapticsEnabled: coachState.settings.hapticsEnabled,
      weekStartsOnMonday: coachState.settings.weekStartsOnMonday,
      trainingDockButtons: defaultDock(athlete.discipline),
      trainingTileLayout: 'LIST',
      showDailyLog: true,
      focusTimerPresets: coachState.settings.focusTimerPresets,
      focusTabataPresets: coachState.settings.focusTabataPresets,
      lastLogPreferences: diary.lastLogPreferences ?? { byApparatus: {}, byTarget: {} },
      sorenessAreas: coachState.settings.sorenessAreas,
      recentSorenessAreas: coachState.settings.recentSorenessAreas,
    },
    ...createEmptyEntityArrays(),
    skills: diary.skills,
    learningSkills: diary.learningSkills,
    routines: diary.routines,
    routineAttempts: diary.routineAttempts,
    vaultAttempts: diary.vaultAttempts,
    skillAttempts: diary.skillAttempts,
    prepCategories: coachState.prepCategories,
    prepPlans,
    prepLogs: diary.prepLogs,
    dayMeta: diary.dayMeta,
    dayPlans: injectedDayPlan ? [injectedDayPlan] : [],
  };
}

/** Extracts mutable athlete diary slices from a mutated synthesized `AppState`. */
export function extractDiaryFromAthleteAppState(
  prevDiary: CoachAthleteDiary,
  nextSynth: AppState,
  nowIso = new Date().toISOString(),
): CoachAthleteDiary {
  return {
    ...prevDiary,
    id: prevDiary.athleteId,
    skills: nextSynth.skills,
    learningSkills: nextSynth.learningSkills,
    routines: nextSynth.routines,
    routineAttempts: nextSynth.routineAttempts,
    vaultAttempts: nextSynth.vaultAttempts,
    skillAttempts: nextSynth.skillAttempts,
    prepLogs: nextSynth.prepLogs,
    dayMeta: nextSynth.dayMeta,
    lastLogPreferences: nextSynth.settings.lastLogPreferences,
    updatedAt: nowIso,
  };
}

export function getAthleteCounterState(diary: CoachAthleteDiary | undefined): FocusCounterState {
  return diary?.counter ? sanitizeCounterState(diary.counter) : createDefaultCounterState();
}

export type GroupRecapRangeMode = 'TODAY' | 'WEEK';

export interface GroupRecapApparatusCell {
  apparatus: Apparatus;
  nailed: number;
  total: number;
  pct: number | null;
  attempts: UAttempt[];
}

export interface GroupRecapPrepCell {
  loggedCount: number;
  plannedCount: number;
  pct: number | null;
  logs: PrepLog[];
}

export interface GroupRecapAthleteRow {
  athlete: CoachAthlete;
  absent: boolean;
  subgroupId?: string;
  cells: Partial<Record<Apparatus, GroupRecapApparatusCell>>;
  prep: GroupRecapPrepCell;
  totalNailed: number;
  totalAttempts: number;
  totalPct: number | null;
  allAttempts: UAttempt[];
}

export interface GroupRecapSection {
  id: string;
  label: string;
  short: string;
  rows: GroupRecapAthleteRow[];
}

export interface GroupRecapMatrix {
  dates: string[];
  apparatusColumns: Apparatus[];
  sections: GroupRecapSection[];
  absentRows: GroupRecapAthleteRow[];
  squadByApparatus: Record<Apparatus, { nailed: number; total: number; pct: number | null }>;
  squadPrep: { completed: number; expected: number; loggedCount: number; pct: number | null };
  squadTotal: { nailed: number; total: number; pct: number | null };
  hasAnyData: boolean;
}

const STANDARD_RECAP_APPARATUS: Record<'MAG' | 'WAG' | 'BOTH', readonly Apparatus[]> = {
  MAG: ['FX', 'PH', 'SR', 'VT', 'PB', 'HB'],
  WAG: ['VT', 'UB', 'BB', 'FX'],
  BOTH: ['FX', 'PH', 'SR', 'VT', 'UB', 'BB', 'PB', 'HB'],
};

function countPlannedPrepBlocksForAthlete(
  state: Pick<AppState, 'coachRecurringPlans' | 'coachDayPlans'>,
  group: CoachGroup,
  athlete: CoachAthlete,
  dates: string[],
): number {
  const subgroupId = athlete.subgroupByGroup[group.id];
  let count = 0;
  for (const d of dates) {
    const eff = resolveEffectiveGroupDay(state, group, d);
    if (eff.isRest) continue;
    for (const sess of eff.sessions) {
      for (const blk of sess.blocks) {
        const resolved = resolveAthleteBlockActivity(blk, group, subgroupId);
        if (resolved.kind === 'PREP') count += 1;
      }
    }
  }
  return count;
}

/**
 * Aggregates Multi-Gymnast (Group) Mode attempt & prep records into the simplified Group Recap Matrix
 * shown inside Coach Mode -> Stats, keeping fixed subgroup order and dimming Absent gymnasts at bottom.
 */
export function computeGroupRecapMatrix(
  state: AppState,
  group: CoachGroup,
  mode: GroupRecapRangeMode,
  referenceDate: string,
): GroupRecapMatrix {
  const dates = mode === 'TODAY'
    ? [referenceDate]
    : weekDaysOf(weekStartOf(referenceDate, state.settings.weekStartsOnMonday));
  const dateSet = new Set(dates);

  const roster = sortGroupAthletesForRoster(group, state.coachAthletes, state.coachAttendance, referenceDate);
  const diaryByAthleteId = new Map(state.coachAthleteDiaries.map((d) => [d.athleteId, d]));

  const baseCols = [...STANDARD_RECAP_APPARATUS[group.discipline]];
  const extraUsedApparatus = new Set<Apparatus>();
  const attemptsByAthlete = new Map<string, UAttempt[]>();
  const prepLogsByAthlete = new Map<string, PrepLog[]>();

  for (const athlete of roster.allOrdered) {
    const diary = diaryByAthleteId.get(athlete.id);
    if (!diary) {
      attemptsByAthlete.set(athlete.id, []);
      prepLogsByAthlete.set(athlete.id, []);
      continue;
    }
    const allAtt = unifiedAttempts({
      ...state,
      routineAttempts: diary.routineAttempts,
      vaultAttempts: diary.vaultAttempts,
      skillAttempts: diary.skillAttempts,
      skills: diary.skills,
    }).filter((a) => dateSet.has(a.date));
    for (const a of allAtt) {
      if (!baseCols.includes(a.apparatus)) extraUsedApparatus.add(a.apparatus);
    }
    attemptsByAthlete.set(athlete.id, allAtt);
    prepLogsByAthlete.set(athlete.id, diary.prepLogs.filter((l) => dateSet.has(l.date)));
  }

  const allowedForGroup = new Set(apparatusForCoachDiscipline(group.discipline));
  const apparatusColumns: Apparatus[] = [
    ...baseCols,
    ...ALL_APPARATUS.filter((ap) => extraUsedApparatus.has(ap) && allowedForGroup.has(ap) && !baseCols.includes(ap)),
  ];

  const squadTotalsMap = new Map<Apparatus, { nailed: number; total: number }>();
  for (const ap of apparatusColumns) squadTotalsMap.set(ap, { nailed: 0, total: 0 });
  let squadNailed = 0;
  let squadAttempts = 0;
  let squadPrepCompleted = 0;
  let squadPrepExpected = 0;
  let squadPrepLoggedTotal = 0;
  let hasAnyData = false;

  const buildRow = (athlete: CoachAthlete, absent: boolean): GroupRecapAthleteRow => {
    const athAttempts = attemptsByAthlete.get(athlete.id) ?? [];
    const athPrepLogs = prepLogsByAthlete.get(athlete.id) ?? [];
    const plannedPrepCount = countPlannedPrepBlocksForAthlete(state, group, athlete, dates);

    const cells: Partial<Record<Apparatus, GroupRecapApparatusCell>> = {};
    let rowNailed = 0;
    let rowTotal = 0;

    for (const ap of apparatusColumns) {
      const list = athAttempts.filter((a) => a.apparatus === ap);
      const nailed = list.filter((a) => a.nailed).length;
      const total = list.length;
      cells[ap] = {
        apparatus: ap,
        nailed,
        total,
        pct: total > 0 ? Math.round((nailed / total) * 100) : null,
        attempts: list,
      };
      if (total > 0) {
        hasAnyData = true;
        rowNailed += nailed;
        rowTotal += total;
        const agg = squadTotalsMap.get(ap)!;
        agg.nailed += nailed;
        agg.total += total;
      }
    }

    squadNailed += rowNailed;
    squadAttempts += rowTotal;

    if (athPrepLogs.length > 0) hasAnyData = true;
    squadPrepLoggedTotal += athPrepLogs.length;

    let prepPct: number | null = null;
    if (plannedPrepCount > 0) {
      prepPct = Math.min(100, Math.round((athPrepLogs.length / plannedPrepCount) * 100));
      if (!absent) {
        squadPrepExpected += plannedPrepCount;
        squadPrepCompleted += Math.min(plannedPrepCount, athPrepLogs.length);
      }
    } else if (athPrepLogs.length > 0) {
      const pcts = athPrepLogs.map((l) => computePrepCompletionPct(l.items) ?? 100);
      prepPct = Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length);
    }

    return {
      athlete,
      absent,
      subgroupId: athlete.subgroupByGroup[group.id],
      cells,
      prep: {
        loggedCount: athPrepLogs.length,
        plannedCount: plannedPrepCount,
        pct: prepPct,
        logs: athPrepLogs,
      },
      totalNailed: rowNailed,
      totalAttempts: rowTotal,
      totalPct: rowTotal > 0 ? Math.round((rowNailed / rowTotal) * 100) : null,
      allAttempts: athAttempts,
    };
  };

  const sections: GroupRecapSection[] = roster.sections.map((sec) => ({
    id: sec.id,
    label: sec.label,
    short: sec.short,
    rows: sec.athletes.map((a) => buildRow(a, false)),
  }));
  const absentRows = roster.absent.map((a) => buildRow(a, true));

  const squadByApparatus = {} as Record<Apparatus, { nailed: number; total: number; pct: number | null }>;
  for (const ap of ALL_APPARATUS) {
    const agg = squadTotalsMap.get(ap) ?? { nailed: 0, total: 0 };
    squadByApparatus[ap] = {
      nailed: agg.nailed,
      total: agg.total,
      pct: agg.total > 0 ? Math.round((agg.nailed / agg.total) * 100) : null,
    };
  }

  let squadPrepPct: number | null = null;
  if (squadPrepExpected > 0) {
    squadPrepPct = Math.min(100, Math.round((squadPrepCompleted / squadPrepExpected) * 100));
  } else if (squadPrepLoggedTotal > 0) {
    const presentWithPrep = sections.flatMap((s) => s.rows).filter((r) => r.prep.loggedCount > 0).length;
    const presentCount = roster.presentAthletes.length;
    squadPrepPct = presentCount > 0 ? Math.round((presentWithPrep / presentCount) * 100) : 100;
  }

  return {
    dates,
    apparatusColumns,
    sections,
    absentRows,
    squadByApparatus,
    squadPrep: {
      completed: squadPrepCompleted,
      expected: squadPrepExpected,
      loggedCount: squadPrepLoggedTotal,
      pct: squadPrepPct,
    },
    squadTotal: {
      nailed: squadNailed,
      total: squadAttempts,
      pct: squadAttempts > 0 ? Math.round((squadNailed / squadAttempts) * 100) : null,
    },
    hasAnyData,
  };
}

/** Returns true if any athlete in `groupId` (or any Coach group when omitted) has Group Mode logs. */
export function hasGroupRecapActivity(state: AppState, groupId?: string): boolean {
  const athleteIds = new Set(
    (groupId
      ? state.coachAthletes.filter((a) => a.groupIds.includes(groupId))
      : state.coachAthletes
    ).map((a) => a.id),
  );
  for (const d of state.coachAthleteDiaries) {
    if (!athleteIds.has(d.athleteId)) continue;
    if (
      d.routineAttempts.length > 0 ||
      d.vaultAttempts.length > 0 ||
      d.skillAttempts.length > 0 ||
      d.prepLogs.length > 0 ||
      d.dayMeta.length > 0
    ) {
      return true;
    }
  }
  return false;
}
