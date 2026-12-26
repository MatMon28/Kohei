import type {
  CoachGroup,
  CoachPlannedBlock,
  CoachSubgroupBlockDetail,
} from '../types';

export interface ResolvedSplitLane {
  id: string;
  label: string;
  short: string;
  defaultCoachId?: string;
  isPermanent: boolean;
  detail: CoachSubgroupBlockDetail | undefined;
}

function buildBaseDetail(block: CoachPlannedBlock): CoachSubgroupBlockDetail {
  const detail: CoachSubgroupBlockDetail = {
    kind: block.kind,
    activity: block.activity,
  };
  if (block.prepPlanId !== undefined) detail.prepPlanId = block.prepPlanId;
  if (block.title !== undefined) detail.title = block.title;
  if (block.notes !== undefined) detail.notes = block.notes;
  if (block.items !== undefined) detail.items = block.items.map((item) => ({ ...item }));
  if (block.coachIdOverride !== undefined) detail.coachIdOverride = block.coachIdOverride;
  return detail;
}

/**
 * Resolves parallel lanes for a split block — using `block.bySubgroup` keys (permanent
 * `group.subgroups` first in subgroup order, followed by extra ad-hoc keys), or falling
 * back to `group.subgroups` when `bySubgroup` is empty/undefined.
 */
export function getBlockSubgroupLanes(
  block: CoachPlannedBlock,
  group: CoachGroup,
): ResolvedSplitLane[] {
  const bySub = block.bySubgroup ?? {};
  const rawKeys = Object.keys(bySub).filter((k) => bySub[k] !== undefined);
  if (rawKeys.length === 0) {
    if (group.subgroups.length > 0) {
      return group.subgroups.map((sg) => ({
        id: sg.id,
        label: sg.name,
        short: sg.short,
        defaultCoachId: sg.defaultCoachId,
        isPermanent: true,
        detail: undefined,
      }));
    }
    return [];
  }

  const permanentIds = new Set(group.subgroups.map((sg) => sg.id));
  const orderedKeys: string[] = [
    ...group.subgroups.map((sg) => sg.id).filter((id) => rawKeys.includes(id)),
    ...rawKeys
      .filter((id) => !permanentIds.has(id))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
  ];

  return orderedKeys.map((id, idx) => {
    const detail = bySub[id];
    const sg = group.subgroups.find((s) => s.id === id);
    const custom = detail?.laneName?.trim();
    const isNumeric = /^\d+$/.test(id);
    const label = custom || sg?.name || (isNumeric ? `#${id}` : id);
    const short = custom
      ? (custom.length <= 8 ? custom : custom.slice(0, 8))
      : (sg?.short || (isNumeric ? id : String(idx + 1)));
    return {
      id,
      label,
      short,
      defaultCoachId: sg?.defaultCoachId,
      isPermanent: Boolean(sg),
      detail,
    };
  });
}

/**
 * Splits a block into `targetCount` (>= 2) parallel lanes, cloning the block's
 * current apparatus/prep and metadata into every created lane.
 */
export function createSplitBlock(
  block: CoachPlannedBlock,
  group: CoachGroup,
  targetCount?: number,
): CoachPlannedBlock {
  const count = Math.max(2, Math.round(targetCount ?? Math.max(2, group.subgroups.length)));
  const usedIds = new Set<string>();
  const bySubgroup: Record<string, CoachSubgroupBlockDetail> = {};
  let nextNum = 1;

  for (let i = 0; i < count; i += 1) {
    let laneId: string;
    if (i < group.subgroups.length && !usedIds.has(group.subgroups[i].id)) {
      laneId = group.subgroups[i].id;
    } else {
      while (usedIds.has(String(nextNum))) nextNum += 1;
      laneId = String(nextNum);
      nextNum += 1;
    }
    usedIds.add(laneId);
    bySubgroup[laneId] = buildBaseDetail(block);
  }

  return {
    ...block,
    splitBySubgroup: true,
    bySubgroup,
  };
}

/**
 * Appends a new split lane to a block, cloning `sourceDetail` (or the last existing lane)
 * without copying `laneName`.
 */
export function addSplitLane(
  block: CoachPlannedBlock,
  group: CoachGroup,
  sourceDetail?: CoachSubgroupBlockDetail,
): { block: CoachPlannedBlock; laneId: string; laneCount: number } {
  const existing = block.bySubgroup ?? {};
  const existingKeys = Object.keys(existing).filter((k) => existing[k] !== undefined);
  const existingSet = new Set(existingKeys);

  let laneId = group.subgroups.find((sg) => !existingSet.has(sg.id))?.id;
  if (!laneId) {
    let maxNum = 0;
    for (const k of existingKeys) {
      if (/^\d+$/.test(k)) {
        const n = Number(k);
        if (n > maxNum) maxNum = n;
      }
    }
    let candidate = maxNum + 1;
    while (existingSet.has(String(candidate))) candidate += 1;
    laneId = String(candidate);
  }

  const orderedLanes = getBlockSubgroupLanes(block, group);
  const lastLaneDetail = orderedLanes.length > 0 ? orderedLanes[orderedLanes.length - 1].detail : undefined;
  const templateDetail = sourceDetail ?? lastLaneDetail ?? buildBaseDetail(block);
  const clonedDetail: CoachSubgroupBlockDetail = {
    kind: templateDetail.kind,
    activity: templateDetail.activity,
    ...(templateDetail.prepPlanId !== undefined ? { prepPlanId: templateDetail.prepPlanId } : {}),
    ...(templateDetail.title !== undefined ? { title: templateDetail.title } : {}),
    ...(templateDetail.notes !== undefined ? { notes: templateDetail.notes } : {}),
    ...(templateDetail.items !== undefined ? { items: templateDetail.items.map((item) => ({ ...item })) } : {}),
    ...(templateDetail.coachIdOverride !== undefined ? { coachIdOverride: templateDetail.coachIdOverride } : {}),
  };

  const nextBySubgroup: Record<string, CoachSubgroupBlockDetail> = {
    ...existing,
    [laneId]: clonedDetail,
  };
  const nextBlock: CoachPlannedBlock = {
    ...block,
    splitBySubgroup: true,
    bySubgroup: nextBySubgroup,
  };

  return {
    block: nextBlock,
    laneId,
    laneCount: Object.keys(nextBySubgroup).filter((k) => nextBySubgroup[k] !== undefined).length,
  };
}

/** Updates a single split lane's detail, deleting `laneName` when empty. */
export function updateSplitLane(
  block: CoachPlannedBlock,
  laneId: string,
  patch: Partial<CoachSubgroupBlockDetail>,
): CoachPlannedBlock {
  const existing = block.bySubgroup ?? {};
  const prev = existing[laneId] ?? buildBaseDetail(block);
  const merged: CoachSubgroupBlockDetail = {
    ...prev,
    ...patch,
  };
  if ('laneName' in patch) {
    if (patch.laneName === undefined || patch.laneName === '') {
      delete merged.laneName;
    } else {
      merged.laneName = patch.laneName;
    }
  }
  return {
    ...block,
    splitBySubgroup: true,
    bySubgroup: {
      ...existing,
      [laneId]: merged,
    },
  };
}

/**
 * Removes a split lane. If at most 1 lane remains, reverts the block to an unsplit
 * single block preserving the remaining lane's activity and metadata.
 */
export function removeSplitLane(
  block: CoachPlannedBlock,
  group: CoachGroup,
  laneId: string,
): { block: CoachPlannedBlock; remainingCount: number } {
  const nextBySub: Record<string, CoachSubgroupBlockDetail> = { ...(block.bySubgroup ?? {}) };
  delete nextBySub[laneId];

  const remainingKeys = Object.keys(nextBySub).filter((k) => nextBySub[k] !== undefined);
  const remaining = remainingKeys.length > 0
    ? getBlockSubgroupLanes({ ...block, bySubgroup: nextBySub }, group)
    : [];

  if (remaining.length <= 1) {
    const sole = remaining[0]?.detail;
    const unsplit: CoachPlannedBlock = {
      id: block.id,
      kind: sole?.kind ?? block.kind,
      startTime: block.startTime,
      endTime: block.endTime,
      minutes: block.minutes,
      placeId: block.placeId,
      coachIdOverride: sole?.coachIdOverride ?? block.coachIdOverride,
      splitBySubgroup: false,
      activity: sole?.activity ?? block.activity,
      prepPlanId: sole ? sole.prepPlanId : block.prepPlanId,
      title: sole ? sole.title : block.title,
      notes: sole ? sole.notes : block.notes,
      items: sole ? (sole.items ? sole.items.map((item) => ({ ...item })) : undefined) : block.items,
      bySubgroup: undefined,
    };
    return { block: unsplit, remainingCount: 1 };
  }

  return {
    block: {
      ...block,
      splitBySubgroup: true,
      bySubgroup: nextBySub,
    },
    remainingCount: remaining.length,
  };
}

/** Splits a multi-line notes string into trimmed non-empty lines. */
export function parseNoteLines(notes?: string): string[] {
  return (notes ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/** Joins note lines into a single newline-delimited string, or `undefined` if all lines are blank. */
export function joinNoteLines(lines: readonly string[]): string | undefined {
  const cleaned = lines.map((line) => line.trim()).filter((line) => line.length > 0);
  return cleaned.length > 0 ? cleaned.join('\n') : undefined;
}
