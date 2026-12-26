import { defaultDock, defaultSettings } from '../context/appStorage';
import { DISCIPLINE_APPARATUS } from '../data/apparatus';
import { createDefaultCounterState, sanitizeCounterState } from '../storage/focusSession';
import { SCHEMA_VERSION } from '../storage/migrations';
import { createEmptyEntityArrays } from '../storage/storeRegistry';
import type {
  Apparatus,
  AppState,
  Category,
  CoachAthlete,
  CoachAthleteDiary,
  CoachGroup,
  CoachPlanItem,
  CoachPlannedBlock,
  DayPlan,
  FocusCounterState,
  GroupCoachBlockMeta,
  LearningSkill,
  PlannedBlock,
  PlannedRoutineTarget,
  PlannedSkillTarget,
  PrepPlan,
  Skill,
} from '../types';
import { parseTimeMinutes, resolveEffectiveAthleteDay, type AthleteScheduleStateSlice } from './coachSchedule';
import { getBlockSubgroupLanes } from './coachScheduleSplit';
import { clampPlanTarget, extractCoachNoteLinesOnly, sortPlanItems } from './planItems';

export function resolveAthleteBlockActivity(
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
  items?: CoachPlanItem[];
} {
  if (!block.splitBySubgroup) {
    return {
      kind: block.kind,
      activity: block.activity,
      prepPlanId: block.prepPlanId,
      inlinePrepPlan: block.inlinePrepPlan,
      title: block.title,
      notes: block.notes,
      items: block.items,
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
      items: block.items,
    };
  }
  const hasLaneItems = matched.detail.items !== undefined;
  const hasLaneNotes = Boolean(matched.detail.notes?.trim());
  return {
    kind: matched.detail.kind,
    activity: matched.detail.activity,
    prepPlanId: matched.detail.prepPlanId,
    inlinePrepPlan: matched.detail.inlinePrepPlan,
    title: matched.detail.title?.trim() ? matched.detail.title : block.title,
    notes: hasLaneItems || hasLaneNotes ? matched.detail.notes : block.notes,
    items: hasLaneItems ? matched.detail.items : hasLaneNotes ? undefined : block.items,
  };
}

export interface AthleteAdaptedDayPlan {
  dayPlan: DayPlan | null;
  inlinePrepPlans: PrepPlan[];
  blockMeta: Record<string, GroupCoachBlockMeta>;
}

function matchDiaryRoutineId(
  apparatus: Apparatus,
  item: CoachPlanItem,
  diary: CoachAthleteDiary | undefined,
): string | undefined {
  if (!diary) return undefined;
  const active = diary.routines.filter((r) => r.apparatus === apparatus && !r.isArchived);
  if (item.routineId && active.some((r) => r.id === item.routineId)) return item.routineId;
  const needle = item.text.trim().toLowerCase();
  return active.find((r) => r.name.trim().toLowerCase() === needle)?.id;
}

function matchDiarySkillId(
  apparatus: Apparatus,
  item: CoachPlanItem,
  athlete: CoachAthlete,
  diary: CoachAthleteDiary | undefined,
): string | undefined {
  const diarySkills = (diary?.skills ?? []).filter((s) => s.apparatus === apparatus);
  if (item.skillId) {
    if (diarySkills.some((s) => s.id === item.skillId)) return item.skillId;
    if (athlete.skillsToLearn.some((cs) => cs.apparatus === apparatus && `coach-skill:${cs.id}` === item.skillId)) {
      return item.skillId;
    }
  }
  const needle = item.text.trim().toLowerCase();
  const matchedDiary = diarySkills.find(
    (s) => s.nameEn.trim().toLowerCase() === needle || (s.nameIt?.trim().toLowerCase() === needle),
  );
  if (matchedDiary) return matchedDiary.id;
  const matchedCoachSkill = athlete.skillsToLearn.find(
    (cs) => cs.apparatus === apparatus && cs.name.trim().toLowerCase() === needle,
  );
  return matchedCoachSkill ? `coach-skill:${matchedCoachSkill.id}` : undefined;
}

/**
 * Adapts today's Coach planned blocks (`resolveEffectiveAthleteDay`) for a specific athlete & subgroup
 * into a read-only Gymnast `DayPlan` so `TrainingView`, `TrainingPlanSummaryCard`, `ApparatusDayTile`,
 * and `PrepCategoryDayTile` reuse their exact plan rendering logic.
 */
export function buildAthleteDayPlanFromCoach(
  state: AthleteScheduleStateSlice & Pick<AppState, 'prepPlans'>,
  group: CoachGroup,
  athlete: CoachAthlete,
  date: string,
  diary?: CoachAthleteDiary,
): AthleteAdaptedDayPlan {
  const effective = resolveEffectiveAthleteDay(state, group, athlete.id, date);
  const inlinePrepPlans: PrepPlan[] = [];
  const blockMeta: Record<string, GroupCoachBlockMeta> = {};

  if (effective.source === 'GROUP' && effective.groupSource === 'NONE') {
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
        if (resolved.kind === 'APPARATUS') {
          if (!validApparatus.has(resolved.activity)) continue;
          const apparatus = resolved.activity as Apparatus;
          const isVT = apparatus === 'VT';
          const routines: PlannedRoutineTarget[] = [];
          const skills: PlannedSkillTarget[] = [];

          if (resolved.items !== undefined) {
            for (const item of sortPlanItems(resolved.items)) {
              const label = item.text.trim();
              if (!label) continue;
              if (item.kind === 'ROUTINE') {
                const routineId = matchDiaryRoutineId(apparatus, item, diary);
                routines.push({
                  id: item.id,
                  ...(routineId ? { routineId } : {}),
                  label,
                  ...(!isVT && item.length ? { length: item.length } : {}),
                  target: clampPlanTarget(item.target, 1),
                  countMode: item.countMode === 'NAILED' ? 'NAILED' : 'ATTEMPTS',
                  isGeneric: !routineId,
                });
              } else if (item.kind === 'SKILL') {
                const skillId = matchDiarySkillId(apparatus, item, athlete, diary);
                skills.push({
                  id: item.id,
                  ...(skillId ? { skillId } : {}),
                  label,
                  ...(item.environmentTag ? { environmentTag: item.environmentTag } : {}),
                  target: clampPlanTarget(item.target, 3),
                  countMode: item.countMode === 'NAILED' ? 'NAILED' : 'ATTEMPTS',
                  isGeneric: !skillId,
                });
              }
            }
          }

          const readOnlyNotes = extractCoachNoteLinesOnly(resolved.items, resolved.notes);
          blockMeta[blk.id] = {
            startTime: blk.startTime,
            endTime: blk.endTime,
            title: resolved.title,
            notes: readOnlyNotes,
          };
          blocks.push({
            id: blk.id,
            kind: 'APPARATUS',
            apparatus,
            minutes: blk.minutes,
            routines,
            skills,
          });
        } else {
          const titleNeedle = !resolved.prepPlanId && !resolved.inlinePrepPlan
            ? resolved.title?.trim().toLowerCase()
            : undefined;
          const linkedPlan =
            resolved.inlinePrepPlan ??
            (resolved.prepPlanId ? prepPlanById.get(resolved.prepPlanId) : undefined) ??
            (titleNeedle
              ? state.prepPlans.find((p) => !p.isArchived && p.name.trim().toLowerCase() === titleNeedle)
              : undefined);
          if (resolved.inlinePrepPlan) inlinePrepPlans.push(resolved.inlinePrepPlan);
          blockMeta[blk.id] = {
            startTime: blk.startTime,
            endTime: blk.endTime,
            title: resolved.title ?? linkedPlan?.name,
            notes: resolved.notes,
          };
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
      trainingTileLayout: 'GRID',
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
