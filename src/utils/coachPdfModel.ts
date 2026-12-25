import type { Translations } from '../i18n/translations';
import type {
  AppState,
  Language,
  PrepCircuitConfig,
  PrepExerciseItem,
  PrepIconId,
  PrepPlanMode,
  PrepTabataConfig,
  WeekdayKey,
} from '../types';
import {
  assignPackedLanes,
  buildCoachPdfTile,
  collectDayBlockEntries,
  computeTimeBounds,
  partitionWeekGroups,
  type ResolvedBlockEntry,
  type SortablePlanCard,
  type TileBuildContext,
} from './coachPdfModelHelpers';
import { formatDay, weekdayKeyOf } from './dates';
import { weekDaysOf, weekStartOf } from './planning';

export interface CoachPdfExportOptions {
  mode: 'DAY' | 'WEEK';
  /** YYYY-MM-DD (in WEEK mode, normalized via weekStartOf). */
  date: string;
  groupIds: string[];
  /** Optional individual gymnast id; resolves that gymnast's effective plan instead of the whole group. */
  athleteId?: string;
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

export function buildCoachPdfModel(
  state: AppState,
  lang: Language,
  t: Translations,
  options: CoachPdfExportOptions,
): CoachPdfDocumentModel {
  const selectedIdSet = new Set(options.groupIds);
  const groupOrderMap = new Map<string, number>();
  state.coachGroups.forEach((g, idx) => groupOrderMap.set(g.id, idx));

  const selectedGroupsRaw = state.coachGroups.filter((g) => selectedIdSet.has(g.id));
  const targetAthlete = options.athleteId
    ? state.coachAthletes.find((a) => a.id === options.athleteId)
    : undefined;
  const rawGroupById = new Map(selectedGroupsRaw.map((g) => [g.id, g]));
  const selectedGroups = targetAthlete
    ? selectedGroupsRaw.map((g) => ({
        ...g,
        name: `${g.name} · ${targetAthlete.name}`,
        subgroups: [],
      }))
    : selectedGroupsRaw;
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

  const tileCtx: TileBuildContext = {
    state,
    lang,
    options,
    groupOrderMap,
    prepCatMap,
    prepPlanMap,
    personMap,
    placeMap,
    sortablePlanCards,
  };

  const buildTileFromEntry = (
    entry: ResolvedBlockEntry,
    timetablePageIndex: number,
    laneIndex: number,
    laneCount: number,
    showGroupTag: boolean,
  ): CoachPdfTimetableTile => {
    totalRotations += 1;
    return buildCoachPdfTile(tileCtx, entry, timetablePageIndex, laneIndex, laneCount, showGroupTag);
  };

  const timetablePages: CoachPdfTimetablePage[] = [];

  if (options.mode === 'DAY') {
    const weekday = weekdayKeyOf(options.date);
    for (let i = 0; i < selectedGroups.length; i += DAY_GROUPS_PER_PAGE) {
      const pageIndex = timetablePages.length;
      const chunk = selectedGroups.slice(i, i + DAY_GROUPS_PER_PAGE);
      const columns: CoachPdfDayColumn[] = chunk.map((group) => {
        const rawGroup = rawGroupById.get(group.id) ?? group;
        const entries = collectDayBlockEntries(state, rawGroup, options.date, options.athleteId, group);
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
        const rawGroup = rawGroupById.get(group.id) ?? group;
        blockCache.set(
          `${date}:${group.id}`,
          collectDayBlockEntries(state, rawGroup, date, options.athleteId, group),
        );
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
