import { APPARATUS } from '../data/apparatus';
import { prepCategoryName } from '../data/prepCategories';
import type { Translations } from '../i18n/translations';
import type {
  Apparatus,
  AppState,
  CoachGroup,
  CoachPerson,
  CoachPlannedBlock,
  CoachPlannedSession,
  Language,
  PrepCategory,
  PrepCircuitConfig,
  PrepExerciseItem,
  PrepIconId,
  PrepPlan,
  PrepPlanMode,
  PrepTabataConfig,
  WeekdayKey,
} from '../types';
import {
  computeBlockMinutes,
  formatTimeMinutes,
  parseTimeMinutes,
  resolveEffectiveGroupDay,
} from './coachSchedule';
import { getBlockSubgroupLanes, parseNoteLines } from './coachScheduleSplit';
import { formatDay, weekdayKeyOf } from './dates';
import { weekDaysOf, weekStartOf } from './planning';
import { computePrepDurationMinutes } from './prep';

export interface CoachPdfExportOptions {
  mode: 'DAY' | 'WEEK';
  /** YYYY-MM-DD (in WEEK mode, normalized via weekStartOf). */
  date: string;
  groupIds: string[];
  hideDate: boolean;
  separateTimetablePerGroup: boolean;
  showRestDays: boolean;
  includeLocation: boolean;
  includeCoach: boolean;
}

export interface CoachPdfLinkedPrepPlan {
  name: string;
  mode: PrepPlanMode;
  durationMinutes: number;
  tabata?: PrepTabataConfig;
  circuit?: PrepCircuitConfig;
  items: PrepExerciseItem[];
  notes?: string;
}

export interface CoachPdfPlanCard {
  id: string;
  timetablePageIndex: number;
  date: string;
  weekday: WeekdayKey;
  groupId: string;
  groupName: string;
  groupTone: string;
  subgroupLabel?: string;
  startTime: string;
  endTime: string;
  minutes: number;
  kind: 'APPARATUS' | 'PREP';
  activity: string;
  activityTitle: string;
  customLabel?: string;
  tone: string;
  prepIcon: PrepIconId;
  placeName?: string;
  placeTone?: string;
  coaches: Array<{ name: string; tone: string }>;
  noteLines: string[];
  prepPlan?: CoachPdfLinkedPrepPlan;
}

export interface CoachPdfTileLane {
  id: string;
  shortLabel?: string;
  kind: 'APPARATUS' | 'PREP';
  activity: string;
  tone: string;
  prepIcon: PrepIconId;
  /** Present ONLY when this lane has connected notes or a linked PrepPlan. */
  planCardId?: string;
  isEmpty?: boolean;
}

export interface CoachPdfTimetableTile {
  id: string;
  groupId: string;
  groupName: string;
  groupTone: string;
  startMin: number;
  endMin: number;
  startTime: string;
  endTime: string;
  minutes: number;
  /** Sub-column lane index (0 or 1) within a day column when multiple groups share a page. */
  laneIndex: number;
  /** Total concurrent sub-columns for this tile's column/day (1 or 2). */
  laneCount: number;
  /** True when tile should display a compact group tag (when >2 groups share <=2 lanes). */
  showGroupTag: boolean;
  isSplit: boolean;
  kind: 'APPARATUS' | 'PREP';
  activity: string;
  tone: string;
  prepIcon: PrepIconId;
  /** Present ONLY on non-split blocks that have connected notes or a linked PrepPlan. */
  planCardId?: string;
  lanes: CoachPdfTileLane[];
}

export interface CoachPdfDayColumn {
  key: string;
  date: string;
  weekday: WeekdayKey;
  /** Column header label (group name in DAY mode, localized day/weekday in WEEK mode). */
  headerLabel: string;
  isRest: boolean;
  /** Sub-column labels shown directly below column header (subgroups in DAY/single-group WEEK, or group names in 2-group WEEK). */
  subHeaders: Array<{ label: string; tone?: string }>;
  tiles: CoachPdfTimetableTile[];
}

export interface CoachPdfTimetablePage {
  pageIndex: number;
  groups: Array<{ id: string; name: string; tone: string }>;
  /** True when 3+ groups are packed into <=2 concurrent lanes on this shared weekly page. */
  isOverlapPacked: boolean;
  minMin: number;
  maxMin: number;
  columns: CoachPdfDayColumn[];
}

export interface CoachPdfDocumentModel {
  mode: 'DAY' | 'WEEK';
  date: string;
  weekStart: string;
  weekEnd: string;
  hideDate: boolean;
  totalRotations: number;
  totalLinkedPlans: number;
  timetablePages: CoachPdfTimetablePage[];
  /** Strictly ordered Day -> Group -> Time -> Subgroup lane. */
  planCards: CoachPdfPlanCard[];
}

const DAY_GROUPS_PER_PAGE = 6;
const DEFAULT_MIN_MIN = 8 * 60;
const DEFAULT_MAX_MIN = 12 * 60;

interface ResolvedBlockEntry {
  group: CoachGroup;
  date: string;
  weekday: WeekdayKey;
  session: CoachPlannedSession;
  block: CoachPlannedBlock;
  startMin: number;
  endMin: number;
  minutes: number;
}

interface SortablePlanCard {
  card: CoachPdfPlanCard;
  groupOrder: number;
  startMin: number;
  endMin: number;
  laneOrder: number;
}

interface ResolvedActivityInfo {
  title: string;
  customLabel?: string;
  tone: string;
  prepIcon: PrepIconId;
}

function resolveActivity(
  kind: 'APPARATUS' | 'PREP',
  activity: string,
  customTitle: string | undefined,
  groupTone: string,
  lang: Language,
  prepCatMap: Map<string, PrepCategory>,
): ResolvedActivityInfo {
  if (kind === 'APPARATUS') {
    const app = activity as Apparatus;
    const title = APPARATUS[app]?.name[lang] ?? activity;
    const trimmed = customTitle?.trim();
    return {
      title,
      customLabel: trimmed && trimmed !== title ? trimmed : undefined,
      tone: activity,
      prepIcon: 'DUMBBELL',
    };
  }
  const prepCat = prepCatMap.get(activity);
  const trimmed = customTitle?.trim();
  const title = prepCat ? prepCategoryName(prepCat, lang) : trimmed || activity;
  const rawTone = prepCat?.tone ?? groupTone;
  // Separate warm-up visually from adjacent Floor (FX) green blocks inside the PDF timetable.
  const tone = prepCat?.id === 'warmup' && rawTone === 'FX' ? 'CORAL' : rawTone;
  return {
    title,
    customLabel: trimmed && trimmed !== title ? trimmed : undefined,
    tone,
    prepIcon: prepCat?.icon ?? 'DUMBBELL',
  };
}

function resolveLinkedPrepPlan(
  prepPlanMap: Map<string, PrepPlan>,
  prepPlans: PrepPlan[],
  kind: 'APPARATUS' | 'PREP',
  prepPlanId?: string,
  title?: string,
): PrepPlan | undefined {
  if (prepPlanId) {
    const byId = prepPlanMap.get(prepPlanId);
    if (byId) return byId;
  }
  if (kind === 'PREP' && !prepPlanId) {
    const needle = title?.trim().toLowerCase();
    if (needle) {
      return prepPlans.find(
        (p) => !p.isArchived && p.name.trim().toLowerCase() === needle,
      );
    }
  }
  return undefined;
}

function toLinkedPrepPlan(plan: PrepPlan): CoachPdfLinkedPrepPlan {
  return {
    name: plan.name,
    mode: plan.mode,
    durationMinutes: computePrepDurationMinutes(plan),
    tabata: plan.tabata,
    circuit: plan.circuit,
    items: plan.items,
    notes: plan.notes,
  };
}

function resolveCoaches(
  overrideId: string | undefined,
  group: CoachGroup,
  personMap: Map<string, CoachPerson>,
  includeCoach: boolean,
): Array<{ name: string; tone: string }> {
  if (!includeCoach) return [];
  if (overrideId) {
    const overridden = personMap.get(overrideId);
    if (overridden) return [{ name: overridden.name, tone: overridden.tone }];
  }
  return group.coachIds
    .map((id) => personMap.get(id))
    .filter((p): p is CoachPerson => Boolean(p))
    .map((p) => ({ name: p.name, tone: p.tone }));
}

function collectDayBlockEntries(
  state: AppState,
  group: CoachGroup,
  date: string,
): ResolvedBlockEntry[] {
  const effective = resolveEffectiveGroupDay(state, group, date);
  if (effective.isRest) return [];
  const weekday = weekdayKeyOf(date);
  const out: ResolvedBlockEntry[] = [];
  for (const session of effective.sessions) {
    if (session.isRest) continue;
    for (const block of session.blocks) {
      const startMin = parseTimeMinutes(block.startTime);
      const minutes = computeBlockMinutes(block.startTime, block.endTime);
      const rawEndMin = parseTimeMinutes(block.endTime);
      const endMin = rawEndMin > startMin ? rawEndMin : Math.min(24 * 60, startMin + minutes);
      out.push({
        group,
        date,
        weekday,
        session,
        block,
        startMin,
        endMin,
        minutes,
      });
    }
  }
  out.sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
  return out;
}

function computeDayMaxConcurrentGroups(entries: readonly ResolvedBlockEntry[]): number {
  if (entries.length === 0) return 0;
  const events: Array<{ time: number; delta: number; groupId: string }> = [];
  for (const entry of entries) {
    if (entry.endMin <= entry.startMin) continue;
    events.push({ time: entry.startMin, delta: 1, groupId: entry.group.id });
    events.push({ time: entry.endMin, delta: -1, groupId: entry.group.id });
  }
  // End events precede start events at equal timestamps so back-to-back blocks do not overlap.
  events.sort((a, b) => a.time - b.time || a.delta - b.delta);

  const activeCounts = new Map<string, number>();
  let maxConcurrent = 0;
  for (const ev of events) {
    const prev = activeCounts.get(ev.groupId) ?? 0;
    const next = prev + ev.delta;
    if (next <= 0) {
      activeCounts.delete(ev.groupId);
    } else {
      activeCounts.set(ev.groupId, next);
    }
    if (activeCounts.size > maxConcurrent) {
      maxConcurrent = activeCounts.size;
    }
  }
  return maxConcurrent;
}

function computeMaxConcurrentGroups(
  groups: readonly CoachGroup[],
  weekDates: readonly string[],
  blockCache: Map<string, ResolvedBlockEntry[]>,
): number {
  let maxConcurrent = 0;
  for (const date of weekDates) {
    const dayEntries: ResolvedBlockEntry[] = [];
    for (const g of groups) {
      const list = blockCache.get(`${date}:${g.id}`);
      if (list && list.length > 0) {
        dayEntries.push(...list);
      }
    }
    const count = computeDayMaxConcurrentGroups(dayEntries);
    if (count > maxConcurrent) maxConcurrent = count;
  }
  return maxConcurrent;
}

function partitionWeekGroups(
  groups: CoachGroup[],
  weekDates: readonly string[],
  blockCache: Map<string, ResolvedBlockEntry[]>,
  separateTimetablePerGroup: boolean,
): Array<{ groups: CoachGroup[]; isOverlapPacked: boolean }> {
  if (separateTimetablePerGroup || groups.length <= 1) {
    return groups.map((g) => ({ groups: [g], isOverlapPacked: false }));
  }
  if (groups.length === 2) {
    return [{ groups, isOverlapPacked: false }];
  }
  if (computeMaxConcurrentGroups(groups, weekDates, blockCache) <= 2) {
    return [{ groups, isOverlapPacked: true }];
  }

  const clusters: CoachGroup[][] = [];
  for (const group of groups) {
    let placed = false;
    for (const cluster of clusters) {
      if (computeMaxConcurrentGroups([...cluster, group], weekDates, blockCache) <= 2) {
        cluster.push(group);
        placed = true;
        break;
      }
    }
    if (!placed) {
      clusters.push([group]);
    }
  }
  return clusters.map((cluster) => ({
    groups: cluster,
    isOverlapPacked: cluster.length >= 3,
  }));
}

function computeTimeBounds(columns: readonly CoachPdfDayColumn[]): { minMin: number; maxMin: number } {
  let minStart = Infinity;
  let maxEnd = -Infinity;
  for (const col of columns) {
    for (const tile of col.tiles) {
      if (tile.startMin < minStart) minStart = tile.startMin;
      if (tile.endMin > maxEnd) maxEnd = tile.endMin;
    }
  }
  if (!Number.isFinite(minStart) || !Number.isFinite(maxEnd)) {
    return { minMin: DEFAULT_MIN_MIN, maxMin: DEFAULT_MAX_MIN };
  }
  const minMin = Math.floor(minStart / 30) * 30;
  let maxMin = Math.ceil(maxEnd / 30) * 30;
  if (maxMin <= minMin) maxMin = minMin + 30;
  return { minMin, maxMin };
}

function assignPackedLanes(
  entries: readonly ResolvedBlockEntry[],
  groupOrderMap: Map<string, number>,
): Map<string, { laneIndex: number; laneCount: number }> {
  const ordered = [...entries].sort(
    (a, b) =>
      a.startMin - b.startMin ||
      a.endMin - b.endMin ||
      (groupOrderMap.get(a.group.id) ?? 0) - (groupOrderMap.get(b.group.id) ?? 0),
  );
  const result = new Map<string, { laneIndex: number; laneCount: number }>();
  const laneEnd: [number, number] = [-Infinity, -Infinity];

  for (const entry of ordered) {
    const key = `${entry.date}:${entry.group.id}:${entry.block.id}`;
    const hasCrossGroupOverlap = ordered.some(
      (other) =>
        other.group.id !== entry.group.id &&
        other.startMin < entry.endMin &&
        entry.startMin < other.endMin,
    );

    if (!hasCrossGroupOverlap) {
      result.set(key, { laneIndex: 0, laneCount: 1 });
      continue;
    }

    let laneIndex = 0;
    if (entry.startMin >= laneEnd[0]) {
      laneIndex = 0;
    } else if (entry.startMin >= laneEnd[1]) {
      laneIndex = 1;
    } else {
      laneIndex = laneEnd[0] <= laneEnd[1] ? 0 : 1;
    }
    laneEnd[laneIndex] = Math.max(laneEnd[laneIndex], entry.endMin);
    result.set(key, { laneIndex, laneCount: 2 });
  }
  return result;
}

export function buildCoachPdfModel(
  state: AppState,
  lang: Language,
  t: Translations,
  options: CoachPdfExportOptions,
): CoachPdfDocumentModel {
  const selectedIdSet = new Set(options.groupIds);
  const groupOrderMap = new Map<string, number>();
  state.coachGroups.forEach((g, idx) => groupOrderMap.set(g.id, idx));

  const selectedGroups = state.coachGroups.filter((g) => selectedIdSet.has(g.id));
  const prepCatMap = new Map(state.prepCategories.map((c) => [c.id, c]));
  const prepPlanMap = new Map(state.prepPlans.map((p) => [p.id, p]));
  const personMap = new Map(state.coachPeople.map((p) => [p.id, p]));
  const placeMap = new Map(state.coachPlaces.map((p) => [p.id, p]));

  const weekStart = weekStartOf(options.date, state.settings.weekStartsOnMonday);
  const weekDates = weekDaysOf(weekStart);
  const weekEnd = weekDates[weekDates.length - 1] ?? weekStart;
  const effectiveDate = options.mode === 'WEEK' ? weekStart : options.date;

  const sortablePlanCards: SortablePlanCard[] = [];
  let totalRotations = 0;

  const buildTileFromEntry = (
    entry: ResolvedBlockEntry,
    timetablePageIndex: number,
    laneIndex: number,
    laneCount: number,
    showGroupTag: boolean,
  ): CoachPdfTimetableTile => {
    totalRotations += 1;
    const { group, date, weekday, session, block, startMin, endMin, minutes } = entry;
    const startTime = formatTimeMinutes(startMin);
    const endTime = formatTimeMinutes(endMin);
    const groupOrder = groupOrderMap.get(group.id) ?? 0;

    const placeId = options.includeLocation
      ? block.placeId ?? session.placeId ?? group.defaultPlaceId
      : undefined;
    const place = placeId ? placeMap.get(placeId) : undefined;
    const placeName = place?.name;
    const placeTone = place ? place.tone ?? group.tone : undefined;

    const resolvedLanes = block.splitBySubgroup ? getBlockSubgroupLanes(block, group) : [];
    const isSplit = block.splitBySubgroup && resolvedLanes.length > 0;
    const baseInfo = resolveActivity(
      block.kind,
      block.activity,
      block.title,
      group.tone,
      lang,
      prepCatMap,
    );

    if (isSplit) {
      const tileLanes: CoachPdfTileLane[] = resolvedLanes.map((lane, laneOrder) => {
        if (!lane.detail) {
          return {
            id: lane.id,
            shortLabel: lane.short,
            kind: block.kind,
            activity: block.activity,
            tone: baseInfo.tone,
            prepIcon: baseInfo.prepIcon,
            isEmpty: true,
          };
        }

        const laneInfo = resolveActivity(
          lane.detail.kind,
          lane.detail.activity,
          lane.detail.title,
          group.tone,
          lang,
          prepCatMap,
        );
        const noteLines = parseNoteLines(lane.detail.notes);
        const linkedPlan = resolveLinkedPrepPlan(
          prepPlanMap,
          state.prepPlans,
          lane.detail.kind,
          lane.detail.prepPlanId,
          lane.detail.title,
        );
        const isConnected = noteLines.length > 0 || Boolean(linkedPlan);
        let planCardId: string | undefined;

        if (isConnected) {
          const customLabel =
            linkedPlan &&
            laneInfo.customLabel &&
            laneInfo.customLabel.trim().toLowerCase() === linkedPlan.name.trim().toLowerCase()
              ? undefined
              : laneInfo.customLabel;
          planCardId = `plan:${date}:${group.id}:${block.id}:${lane.id}`;
          sortablePlanCards.push({
            card: {
              id: planCardId,
              timetablePageIndex,
              date,
              weekday,
              groupId: group.id,
              groupName: group.name,
              groupTone: group.tone,
              subgroupLabel: lane.label,
              startTime,
              endTime,
              minutes,
              kind: lane.detail.kind,
              activity: lane.detail.activity,
              activityTitle: laneInfo.title,
              customLabel,
              tone: laneInfo.tone,
              prepIcon: laneInfo.prepIcon,
              placeName,
              placeTone,
              coaches: resolveCoaches(
                lane.detail.coachIdOverride ?? block.coachIdOverride ?? lane.defaultCoachId,
                group,
                personMap,
                options.includeCoach,
              ),
              noteLines,
              prepPlan: linkedPlan ? toLinkedPrepPlan(linkedPlan) : undefined,
            },
            groupOrder,
            startMin,
            endMin,
            laneOrder,
          });
        }

        return {
          id: lane.id,
          shortLabel: lane.short,
          kind: lane.detail.kind,
          activity: lane.detail.activity,
          tone: laneInfo.tone,
          prepIcon: laneInfo.prepIcon,
          planCardId,
        };
      });

      return {
        id: `${date}:${group.id}:${block.id}`,
        groupId: group.id,
        groupName: group.name,
        groupTone: group.tone,
        startMin,
        endMin,
        startTime,
        endTime,
        minutes,
        laneIndex,
        laneCount,
        showGroupTag,
        isSplit: true,
        kind: block.kind,
        activity: block.activity,
        tone: baseInfo.tone,
        prepIcon: baseInfo.prepIcon,
        lanes: tileLanes,
      };
    }

    const noteLines = parseNoteLines(block.notes);
    const linkedPlan = resolveLinkedPrepPlan(
      prepPlanMap,
      state.prepPlans,
      block.kind,
      block.prepPlanId,
      block.title,
    );
    const isConnected = noteLines.length > 0 || Boolean(linkedPlan);
    let planCardId: string | undefined;

    if (isConnected) {
      const customLabel =
        linkedPlan &&
        baseInfo.customLabel &&
        baseInfo.customLabel.trim().toLowerCase() === linkedPlan.name.trim().toLowerCase()
          ? undefined
          : baseInfo.customLabel;
      planCardId = `plan:${date}:${group.id}:${block.id}`;
      sortablePlanCards.push({
        card: {
          id: planCardId,
          timetablePageIndex,
          date,
          weekday,
          groupId: group.id,
          groupName: group.name,
          groupTone: group.tone,
          startTime,
          endTime,
          minutes,
          kind: block.kind,
          activity: block.activity,
          activityTitle: baseInfo.title,
          customLabel,
          tone: baseInfo.tone,
          prepIcon: baseInfo.prepIcon,
          placeName,
          placeTone,
          coaches: resolveCoaches(
            block.coachIdOverride,
            group,
            personMap,
            options.includeCoach,
          ),
          noteLines,
          prepPlan: linkedPlan ? toLinkedPrepPlan(linkedPlan) : undefined,
        },
        groupOrder,
        startMin,
        endMin,
        laneOrder: 0,
      });
    }

    return {
      id: `${date}:${group.id}:${block.id}`,
      groupId: group.id,
      groupName: group.name,
      groupTone: group.tone,
      startMin,
      endMin,
      startTime,
      endTime,
      minutes,
      laneIndex,
      laneCount,
      showGroupTag,
      isSplit: false,
      kind: block.kind,
      activity: block.activity,
      tone: baseInfo.tone,
      prepIcon: baseInfo.prepIcon,
      planCardId,
      lanes: [],
    };
  };

  const timetablePages: CoachPdfTimetablePage[] = [];

  if (options.mode === 'DAY') {
    const weekday = weekdayKeyOf(options.date);
    for (let i = 0; i < selectedGroups.length; i += DAY_GROUPS_PER_PAGE) {
      const pageIndex = timetablePages.length;
      const chunk = selectedGroups.slice(i, i + DAY_GROUPS_PER_PAGE);
      const columns: CoachPdfDayColumn[] = chunk.map((group) => {
        const entries = collectDayBlockEntries(state, group, options.date);
        const tiles = entries.map((entry) => buildTileFromEntry(entry, pageIndex, 0, 1, false));
        return {
          key: `${options.date}:${group.id}`,
          date: options.date,
          weekday,
          headerLabel: group.name,
          isRest: tiles.length === 0,
          subHeaders: group.subgroups.map((sg) => ({ label: sg.short })),
          tiles,
        };
      });
      const { minMin, maxMin } = computeTimeBounds(columns);
      timetablePages.push({
        pageIndex,
        groups: chunk.map((g) => ({ id: g.id, name: g.name, tone: g.tone })),
        isOverlapPacked: false,
        minMin,
        maxMin,
        columns,
      });
    }
  } else {
    const blockCache = new Map<string, ResolvedBlockEntry[]>();
    for (const date of weekDates) {
      for (const group of selectedGroups) {
        blockCache.set(`${date}:${group.id}`, collectDayBlockEntries(state, group, date));
      }
    }

    const partitions = partitionWeekGroups(
      selectedGroups,
      weekDates,
      blockCache,
      options.separateTimetablePerGroup,
    );

    for (const partition of partitions) {
      const pageIndex = timetablePages.length;
      const { groups: pageGroups, isOverlapPacked } = partition;
      const groupCount = pageGroups.length;

      const subHeaders =
        groupCount === 1
          ? pageGroups[0].subgroups.map((sg) => ({ label: sg.short }))
          : groupCount === 2
            ? pageGroups.map((g) => ({ label: g.name, tone: g.tone }))
            : [];

      const activeDates = options.showRestDays
        ? weekDates
        : weekDates.filter((date) =>
            pageGroups.some((g) => (blockCache.get(`${date}:${g.id}`)?.length ?? 0) > 0),
          );

      const columns: CoachPdfDayColumn[] = activeDates.map((date) => {
        const weekday = weekdayKeyOf(date);
        const dayEntries: ResolvedBlockEntry[] = [];
        for (const g of pageGroups) {
          const list = blockCache.get(`${date}:${g.id}`);
          if (list && list.length > 0) dayEntries.push(...list);
        }

        let tiles: CoachPdfTimetableTile[];
        if (groupCount === 1) {
          tiles = dayEntries.map((entry) => buildTileFromEntry(entry, pageIndex, 0, 1, false));
        } else if (groupCount === 2) {
          const groupSlot = new Map(pageGroups.map((g, idx) => [g.id, idx]));
          tiles = dayEntries
            .sort(
              (a, b) =>
                a.startMin - b.startMin ||
                a.endMin - b.endMin ||
                (groupSlot.get(a.group.id) ?? 0) - (groupSlot.get(b.group.id) ?? 0),
            )
            .map((entry) =>
              buildTileFromEntry(entry, pageIndex, groupSlot.get(entry.group.id) ?? 0, 2, false),
            );
        } else {
          const laneMap = assignPackedLanes(dayEntries, groupOrderMap);
          tiles = dayEntries
            .sort(
              (a, b) =>
                a.startMin - b.startMin ||
                a.endMin - b.endMin ||
                (groupOrderMap.get(a.group.id) ?? 0) - (groupOrderMap.get(b.group.id) ?? 0),
            )
            .map((entry) => {
              const assigned = laneMap.get(`${entry.date}:${entry.group.id}:${entry.block.id}`) ?? {
                laneIndex: 0,
                laneCount: 1,
              };
              return buildTileFromEntry(
                entry,
                pageIndex,
                assigned.laneIndex,
                assigned.laneCount,
                true,
              );
            });
        }

        const headerLabel = options.hideDate
          ? t.plan.weekdays[weekday]
          : formatDay(date, lang, 'long');

        return {
          key: `p${pageIndex}:${date}`,
          date,
          weekday,
          headerLabel,
          isRest: tiles.length === 0,
          subHeaders,
          tiles,
        };
      });

      const { minMin, maxMin } = computeTimeBounds(columns);
      timetablePages.push({
        pageIndex,
        groups: pageGroups.map((g) => ({ id: g.id, name: g.name, tone: g.tone })),
        isOverlapPacked,
        minMin,
        maxMin,
        columns,
      });
    }
  }

  sortablePlanCards.sort(
    (a, b) =>
      a.card.date.localeCompare(b.card.date) ||
      a.groupOrder - b.groupOrder ||
      a.startMin - b.startMin ||
      a.endMin - b.endMin ||
      a.laneOrder - b.laneOrder,
  );
  const planCards = sortablePlanCards.map((entry) => entry.card);

  return {
    mode: options.mode,
    date: effectiveDate,
    weekStart,
    weekEnd,
    hideDate: options.hideDate,
    totalRotations,
    totalLinkedPlans: planCards.length,
    timetablePages,
    planCards,
  };
}
