import type {
  AppState,
  CoachGroup,
  CoachPerson,
  CoachPlace,
  CoachPlannedBlock,
  CoachPlannedSession,
  CoachPlanTemplate,
  CoachPlanTemplateDay,
  CoachSubgroupBlockDetail,
  PrepCategory,
  PrepPlan,
  SharedPlanBundle,
  SharedPlanEntityMapping,
  SharedPlanImportDefaults,
  SharedPlanImportOptions,
  SharedPlanImportResult,
  WeekdayKey,
} from '../types';
import { saveCoachDayOverride, saveCoachRecurringDay } from './coachSchedule';
import { uid } from './ids';
import { weekDaysOf, weekdayKeyOf } from './planning';
import { initialsOf, matches, normalize } from './search';

function norm(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function wordTokens(value: string): string[] {
  return Array.from(
    new Set(
      normalize(value)
        .split(/[\s()[\],.;:/_-]+/)
        .filter(Boolean),
    ),
  );
}

function similarityScore(query: string, candidate: string): number {
  const qNorm = norm(query);
  const cNorm = norm(candidate);
  if (!qNorm || !cNorm) return 0;
  if (qNorm === cNorm) return 1000;
  if (cNorm.startsWith(qNorm) || qNorm.startsWith(cNorm)) {
    const ratio = Math.min(qNorm.length, cNorm.length) / Math.max(qNorm.length, cNorm.length);
    return 500 + ratio * 100;
  }
  if (cNorm.includes(qNorm) || qNorm.includes(cNorm) || matches(query, candidate) || matches(candidate, query)) {
    const ratio = Math.min(qNorm.length, cNorm.length) / Math.max(qNorm.length, cNorm.length);
    return 250 + ratio * 100;
  }
  const qTokens = wordTokens(query);
  const cTokens = new Set(wordTokens(candidate));
  let shared = 0;
  for (const tok of qTokens) {
    if (cTokens.has(tok)) shared += 1;
  }
  if (shared === 0) return 0;
  const maxLen = Math.max(qTokens.length, cTokens.size);
  return shared * 50 + (shared / maxLen) * 40;
}

function findHighSimilarityMatch<T extends { id: string; name: string }>(
  targetName: string,
  candidates: readonly T[],
): T | undefined {
  const tNorm = norm(targetName);
  if (!tNorm) return undefined;

  const exact = candidates.find((c) => norm(c.name) === tNorm);
  if (exact) return exact;

  if (tNorm.length < 3) return undefined;
  let best: { item: T; score: number } | undefined;
  for (const candidate of candidates) {
    const cNorm = norm(candidate.name);
    if (cNorm.length < 3) continue;
    if (!matches(targetName, candidate.name) && !matches(candidate.name, targetName)) continue;
    const score = similarityScore(targetName, candidate.name);
    if (!best || score > best.score) {
      best = { item: candidate, score };
    }
  }
  return best?.item;
}

function buildDefaultEntityMappings<T extends { id: string; name: string }>(
  sourceItems: ReadonlyArray<{ id: string; name: string }>,
  existingItems: readonly T[],
): Record<string, SharedPlanEntityMapping> {
  const mappings: Record<string, SharedPlanEntityMapping> = {};
  for (const item of sourceItems) {
    const match = findHighSimilarityMatch(item.name, existingItems);
    mappings[item.id] = match ? { mode: 'EXISTING', id: match.id } : { mode: 'NEW' };
  }
  return mappings;
}

export function computeSharedPlanImportDefaults(
  state: AppState,
  bundle: SharedPlanBundle,
  _targetWeekStart: string,
): SharedPlanImportDefaults {
  const savedGroups = state.coachGroups.filter((g) => !g.isTemporary);
  const bundleGroupNorm = norm(bundle.group.name);
  const exactMatch = savedGroups.find((g) => norm(g.name) === bundleGroupNorm);

  const rankedGroupIds = [...savedGroups]
    .map((group) => ({ group, score: similarityScore(bundle.group.name, group.name) }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.group.name.localeCompare(b.group.name);
    })
    .map((entry) => entry.group.id);

  const dayAssignments: Partial<Record<WeekdayKey, number | null>> = {};
  bundle.days.forEach((day, index) => {
    if (dayAssignments[day.weekday] === undefined) {
      dayAssignments[day.weekday] = index;
    }
  });

  return {
    targetGroup: exactMatch ? { mode: 'EXISTING', groupId: exactMatch.id } : { mode: 'TEMPORARY' },
    ...(exactMatch ? { exactGroupMatchId: exactMatch.id } : {}),
    rankedGroupIds,
    applyMode: 'OVERRIDE',
    saveAsTemplate: false,
    savePrepPlanIds: [],
    placeMappings: buildDefaultEntityMappings(bundle.places, state.coachPlaces),
    coachMappings: buildDefaultEntityMappings(bundle.coaches, state.coachPeople),
    dayAssignments,
  };
}

function clonePrepPlan(
  plan: PrepPlan,
  id: string,
  categoryId: string,
  updatedAt: string,
  groupIds?: string[],
): PrepPlan {
  const { groupIds: _oldGroups, ...rest } = plan;
  return {
    ...rest,
    id,
    categoryId,
    items: plan.items.map((item) => ({
      ...item,
      ...(item.sets ? { sets: item.sets.map((s) => ({ ...s })) } : {}),
    })),
    ...(plan.tabata ? { tabata: { ...plan.tabata } } : {}),
    ...(plan.circuit ? { circuit: { ...plan.circuit } } : {}),
    ...(groupIds && groupIds.length > 0 ? { groupIds: [...groupIds] } : {}),
    isArchived: false,
    updatedAt,
  };
}

function orderSubgroupEntries(
  bySubgroup: Record<string, CoachSubgroupBlockDetail>,
  sourceSubgroupOrder: string[],
): Array<[string, CoachSubgroupBlockDetail]> {
  const seen = new Set<string>();
  const ordered: Array<[string, CoachSubgroupBlockDetail]> = [];
  for (const id of sourceSubgroupOrder) {
    const detail = bySubgroup[id];
    if (detail !== undefined) {
      ordered.push([id, detail]);
      seen.add(id);
    }
  }
  for (const [key, detail] of Object.entries(bySubgroup)) {
    if (!seen.has(key)) {
      ordered.push([key, detail]);
    }
  }
  return ordered;
}

export function applySharedPlanImport(
  state: AppState,
  bundle: SharedPlanBundle,
  options: SharedPlanImportOptions,
): SharedPlanImportResult {
  const nowIso = new Date().toISOString();
  let nextState: AppState = state;

  let targetGroup: CoachGroup;
  let isTempTarget: boolean;

  if (options.targetGroup.mode === 'TEMPORARY') {
    const bundleNameNorm = norm(bundle.group.name);
    const existingTemp = nextState.coachGroups.find(
      (g) =>
        g.isTemporary === true &&
        g.discipline === bundle.group.discipline &&
        norm(g.name) === bundleNameNorm,
    );
    if (existingTemp) {
      targetGroup = existingTemp;
    } else {
      targetGroup = {
        id: uid(),
        name: bundle.group.name,
        discipline: bundle.group.discipline,
        categoryIds: [],
        tone: bundle.group.tone,
        coachIds: [],
        trainingDays: [],
        startTime: bundle.group.startTime,
        endTime: bundle.group.endTime,
        subgroups: bundle.group.subgroups.map((s) => ({
          id: uid(),
          name: s.name,
          short: s.short,
        })),
        isTemporary: true,
        updatedAt: nowIso,
      };
      nextState = { ...nextState, coachGroups: [...nextState.coachGroups, targetGroup] };
    }
    isTempTarget = true;
  } else {
    const groupId = options.targetGroup.groupId;
    const found = nextState.coachGroups.find((g) => g.id === groupId);
    if (!found) {
      throw new Error('Target group not found.');
    }
    targetGroup = found;
    isTempTarget = Boolean(found.isTemporary);
  }

  const effectiveApplyMode: 'OVERRIDE' | 'RECURRING' = isTempTarget
    ? 'OVERRIDE'
    : options.applyMode;

  const placeIdMap = new Map<string, string | undefined>();
  const newPlaces: CoachPlace[] = [];
  let nextPlaceOrder =
    nextState.coachPlaces.reduce((max, p) => Math.max(max, p.order), -1) + 1;
  for (const place of bundle.places) {
    const mapping = options.placeMappings[place.id] ?? { mode: 'NEW' };
    if (mapping.mode === 'EXISTING') {
      placeIdMap.set(place.id, mapping.id);
    } else if (mapping.mode === 'NONE') {
      placeIdMap.set(place.id, undefined);
    } else {
      const created: CoachPlace = {
        id: uid(),
        name: place.name,
        ...(place.tone !== undefined ? { tone: place.tone } : {}),
        order: nextPlaceOrder,
        updatedAt: nowIso,
      };
      nextPlaceOrder += 1;
      newPlaces.push(created);
      placeIdMap.set(place.id, created.id);
    }
  }
  if (newPlaces.length > 0) {
    nextState = { ...nextState, coachPlaces: [...nextState.coachPlaces, ...newPlaces] };
  }

  const coachIdMap = new Map<string, string | undefined>();
  const newCoaches: CoachPerson[] = [];
  for (const coach of bundle.coaches) {
    const mapping = options.coachMappings[coach.id] ?? { mode: 'NEW' };
    if (mapping.mode === 'EXISTING') {
      coachIdMap.set(coach.id, mapping.id);
    } else if (mapping.mode === 'NONE') {
      coachIdMap.set(coach.id, undefined);
    } else {
      const created: CoachPerson = {
        id: uid(),
        name: coach.name,
        initials: coach.initials || initialsOf(coach.name),
        role: coach.role || 'Coach',
        tone: coach.tone,
        isMe: false,
        updatedAt: nowIso,
      };
      newCoaches.push(created);
      coachIdMap.set(coach.id, created.id);
    }
  }
  if (newCoaches.length > 0) {
    nextState = { ...nextState, coachPeople: [...nextState.coachPeople, ...newCoaches] };
  }

  const categoryIdMap = new Map<string, string>();
  const newCategories: PrepCategory[] = [];
  let nextCatOrder =
    nextState.prepCategories.reduce((max, c) => Math.max(max, c.order), -1) + 1;
  for (const cat of bundle.prepCategories) {
    const catNameNorm = norm(cat.nameEn);
    const existing = nextState.prepCategories.find(
      (c) => c.id === cat.id || norm(c.nameEn) === catNameNorm,
    );
    if (existing) {
      categoryIdMap.set(cat.id, existing.id);
    } else {
      const created: PrepCategory = {
        ...cat,
        isBuiltin: false,
        order: nextCatOrder,
      };
      nextCatOrder += 1;
      newCategories.push(created);
      categoryIdMap.set(cat.id, created.id);
    }
  }
  if (newCategories.length > 0) {
    nextState = {
      ...nextState,
      prepCategories: [...nextState.prepCategories, ...newCategories],
    };
  }

  const bundlePlanMap = new Map(bundle.prepPlans.map((p) => [p.id, p]));
  const savePlanIds = new Set(options.savePrepPlanIds);
  const savedPlanIdMap = new Map<string, string>();
  const newPrepPlans: PrepPlan[] = [];
  for (const plan of bundle.prepPlans) {
    if (!savePlanIds.has(plan.id)) continue;
    const existing = nextState.prepPlans.find((p) => p.id === plan.id && !p.isArchived);
    if (existing) {
      savedPlanIdMap.set(plan.id, existing.id);
    } else {
      const newId = uid();
      const mappedCatId = categoryIdMap.get(plan.categoryId) ?? plan.categoryId;
      const cloned = clonePrepPlan(
        plan,
        newId,
        mappedCatId,
        nowIso,
        isTempTarget ? undefined : [targetGroup.id],
      );
      newPrepPlans.push(cloned);
      savedPlanIdMap.set(plan.id, newId);
    }
  }
  if (newPrepPlans.length > 0) {
    nextState = { ...nextState, prepPlans: [...nextState.prepPlans, ...newPrepPlans] };
  }

  const resolvePrepLink = (
    prepPlanId: string | undefined,
    existingInline: PrepPlan | undefined,
  ): { prepPlanId?: string; inlinePrepPlan?: PrepPlan } => {
    const sourcePlan =
      (prepPlanId ? bundlePlanMap.get(prepPlanId) : undefined) ?? existingInline;
    if (!sourcePlan) return {};
    if (savePlanIds.has(sourcePlan.id)) {
      const mappedId = savedPlanIdMap.get(sourcePlan.id);
      if (mappedId) return { prepPlanId: mappedId };
    }
    const mappedCatId = categoryIdMap.get(sourcePlan.categoryId) ?? sourcePlan.categoryId;
    return { inlinePrepPlan: clonePrepPlan(sourcePlan, sourcePlan.id, mappedCatId, nowIso) };
  };

  const sourceSubgroupOrder = bundle.group.subgroups.map((s) => s.id);
  const sourceSubgroupIdxById = new Map(sourceSubgroupOrder.map((id, i) => [id, i]));

  const mapSubgroupDetail = (detail: CoachSubgroupBlockDetail): CoachSubgroupBlockDetail => {
    const {
      prepPlanId: rawPlanId,
      inlinePrepPlan: rawInline,
      coachIdOverride: rawCoachId,
      ...rest
    } = detail;
    const mappedCoachId = rawCoachId ? coachIdMap.get(rawCoachId) : undefined;
    const prepLink = resolvePrepLink(rawPlanId, rawInline);
    return {
      ...rest,
      activity:
        detail.kind === 'PREP'
          ? (categoryIdMap.get(detail.activity) ?? detail.activity)
          : detail.activity,
      ...(mappedCoachId !== undefined ? { coachIdOverride: mappedCoachId } : {}),
      ...prepLink,
    };
  };

  const mapBySubgroup = (
    bySubgroup: Record<string, CoachSubgroupBlockDetail> | undefined,
  ): Record<string, CoachSubgroupBlockDetail> | undefined => {
    if (!bySubgroup) return undefined;
    const ordered = orderSubgroupEntries(bySubgroup, sourceSubgroupOrder);
    const out: Record<string, CoachSubgroupBlockDetail> = {};

    if (!isTempTarget && targetGroup.subgroups.length >= 2) {
      ordered.forEach(([, detail], idx) => {
        const mappedKey =
          idx < targetGroup.subgroups.length
            ? targetGroup.subgroups[idx].id
            : uid();
        out[mappedKey] = mapSubgroupDetail(detail);
      });
      return out;
    }

    if (isTempTarget && targetGroup.subgroups.length >= 2) {
      for (const [key, detail] of ordered) {
        const pos = sourceSubgroupIdxById.get(key);
        const mappedKey =
          pos !== undefined && pos < targetGroup.subgroups.length
            ? targetGroup.subgroups[pos].id
            : out[key] === undefined
              ? key
              : uid();
        out[mappedKey] = mapSubgroupDetail(detail);
      }
      return out;
    }

    for (const [key, detail] of ordered) {
      out[key] = mapSubgroupDetail(detail);
    }
    return out;
  };

  const mapBlock = (block: CoachPlannedBlock): CoachPlannedBlock => {
    const {
      placeId: rawPlaceId,
      coachIdOverride: rawCoachId,
      prepPlanId: rawPlanId,
      inlinePrepPlan: rawInline,
      bySubgroup: rawBySubgroup,
      ...rest
    } = block;
    const mappedPlaceId = rawPlaceId ? placeIdMap.get(rawPlaceId) : undefined;
    const mappedCoachId = rawCoachId ? coachIdMap.get(rawCoachId) : undefined;
    const prepLink = resolvePrepLink(rawPlanId, rawInline);
    const mappedBySubgroup = mapBySubgroup(rawBySubgroup);

    return {
      ...rest,
      id: uid(),
      activity:
        block.kind === 'PREP'
          ? (categoryIdMap.get(block.activity) ?? block.activity)
          : block.activity,
      ...(mappedPlaceId !== undefined ? { placeId: mappedPlaceId } : {}),
      ...(mappedCoachId !== undefined ? { coachIdOverride: mappedCoachId } : {}),
      ...prepLink,
      ...(mappedBySubgroup !== undefined ? { bySubgroup: mappedBySubgroup } : {}),
    };
  };

  const mapSession = (session: CoachPlannedSession): CoachPlannedSession => {
    const { placeId: rawPlaceId, ...rest } = session;
    const mappedPlaceId = rawPlaceId ? placeIdMap.get(rawPlaceId) : undefined;
    return {
      ...rest,
      id: uid(),
      groupId: targetGroup.id,
      ...(mappedPlaceId !== undefined ? { placeId: mappedPlaceId } : {}),
      blocks: session.blocks.map(mapBlock),
    };
  };

  const cloneSessionFreshIds = (session: CoachPlannedSession): CoachPlannedSession => ({
    ...session,
    id: uid(),
    blocks: session.blocks.map((b) => ({
      ...b,
      id: uid(),
      ...(b.items ? { items: b.items.map((item) => ({ ...item, id: uid() })) } : {}),
      ...(b.bySubgroup
        ? {
            bySubgroup: Object.fromEntries(
              Object.entries(b.bySubgroup).map(([k, v]) => [
                k,
                {
                  ...v,
                  ...(v.items ? { items: v.items.map((item) => ({ ...item, id: uid() })) } : {}),
                  ...(v.inlinePrepPlan ? { inlinePrepPlan: { ...v.inlinePrepPlan } } : {}),
                },
              ]),
            ),
          }
        : {}),
      ...(b.inlinePrepPlan ? { inlinePrepPlan: { ...b.inlinePrepPlan } } : {}),
    })),
  });

  const weekDates = weekDaysOf(options.targetWeekStart);
  const assignedDates: string[] = [];
  const templateDays: CoachPlanTemplateDay[] = [];

  for (const targetDate of weekDates) {
    const weekday = weekdayKeyOf(targetDate);
    const sourceIdx = options.dayAssignments[weekday];
    if (sourceIdx === null || sourceIdx === undefined) continue;
    const sourceDay = bundle.days[sourceIdx];
    if (!sourceDay) continue;

    const mappedSessions = sourceDay.isRest ? [] : sourceDay.sessions.map(mapSession);
    if (effectiveApplyMode === 'RECURRING') {
      nextState = saveCoachRecurringDay(
        nextState,
        targetGroup.id,
        weekday,
        sourceDay.isRest,
        mappedSessions,
        targetDate,
      );
    } else {
      nextState = saveCoachDayOverride(
        nextState,
        targetGroup.id,
        targetDate,
        sourceDay.isRest,
        mappedSessions,
      );
    }
    assignedDates.push(targetDate);
    if (options.saveAsTemplate) {
      templateDays.push({
        weekIndex: 0,
        weekday,
        isRest: sourceDay.isRest,
        sessions: mappedSessions.map(cloneSessionFreshIds),
      });
    }
  }

  if (options.saveAsTemplate) {
    const template: CoachPlanTemplate = {
      id: uid(),
      name: options.templateName?.trim() || bundle.group.name,
      ...(isTempTarget ? {} : { groupId: targetGroup.id }),
      sourceWeekStart: options.targetWeekStart,
      weeksCount: 1,
      days: templateDays,
      updatedAt: nowIso,
    };
    nextState = {
      ...nextState,
      coachPlanTemplates: [...nextState.coachPlanTemplates, template],
    };
  }

  return {
    state: nextState,
    targetGroupId: targetGroup.id,
    focusDate: assignedDates[0] ?? options.targetWeekStart,
  };
}
