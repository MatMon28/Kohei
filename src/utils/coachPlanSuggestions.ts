import type {
  Apparatus,
  AppState,
  CoachPlanItem,
  CoachPlannedSession,
} from '../types';
import {
  clampPlanTarget,
  resolveCoachBlockItems,
  type PlanItemKind,
  type PlanItemSuggestion,
} from './planItems';

export type CoachPlanSuggestionStateSlice = Pick<
  AppState,
  'coachDayPlans' | 'coachRecurringPlans' | 'coachAthleteDayPlans' | 'coachAthleteRecurringPlans'
>;

interface RankedPlanSource {
  updatedAt: string;
  date: string;
  sessions: CoachPlannedSession[];
}

function collectGroupSources(
  state: CoachPlanSuggestionStateSlice,
  groupId: string,
): RankedPlanSource[] {
  const sources: RankedPlanSource[] = [];

  for (const dp of state.coachDayPlans) {
    if (dp.groupId !== groupId || dp.isRest) continue;
    sources.push({ updatedAt: dp.updatedAt ?? '', date: dp.date ?? '', sessions: dp.sessions });
  }
  for (const adp of state.coachAthleteDayPlans) {
    if (adp.groupId !== groupId || adp.isRest) continue;
    sources.push({ updatedAt: adp.updatedAt ?? '', date: adp.date ?? '', sessions: adp.sessions });
  }
  for (const rp of state.coachRecurringPlans) {
    if (rp.groupId !== groupId || rp.isRest) continue;
    sources.push({ updatedAt: rp.updatedAt ?? '', date: '', sessions: rp.sessions });
  }
  for (const arp of state.coachAthleteRecurringPlans) {
    if (arp.groupId !== groupId || arp.isRest) continue;
    sources.push({ updatedAt: arp.updatedAt ?? '', date: '', sessions: arp.sessions });
  }

  sources.sort((a, b) => {
    const updCmp = b.updatedAt.localeCompare(a.updatedAt);
    if (updCmp !== 0) return updCmp;
    return b.date.localeCompare(a.date);
  });

  return sources;
}

/**
 * Derives group-scoped recent `Routine`, `Skill`, or `Note` suggestions strictly from the
 * selected `groupId`'s day plans, recurring plans, and individual athlete overrides.
 *
 * - Strictly isolated by `groupId` (never leaks items from another group).
 * - Scoped by `kind`, and also by `apparatus` for `ROUTINE` and `SKILL`.
 * - Deduplicated case-insensitively, keeping the most recently saved entry's target, countMode, and tag.
 */
export function getCoachGroupPlanSuggestions(
  state: CoachPlanSuggestionStateSlice,
  groupId: string,
  kind: PlanItemKind,
  apparatus?: Apparatus | string,
): PlanItemSuggestion[] {
  if (!groupId) return [];
  const sources = collectGroupSources(state, groupId);
  const seen = new Set<string>();
  const out: PlanItemSuggestion[] = [];
  const isVT = apparatus === 'VT';

  const recordItems = (
    blockKind: 'APPARATUS' | 'PREP',
    activity: string,
    items: readonly CoachPlanItem[] | undefined,
    notes: string | undefined,
  ) => {
    if (kind !== 'NOTE') {
      if (blockKind !== 'APPARATUS') return;
      if (apparatus && activity !== apparatus) return;
    }

    const resolved = resolveCoachBlockItems(items, notes);
    for (const item of resolved) {
      if (item.kind !== kind) continue;
      const text = item.text.trim();
      if (!text) continue;
      const norm = text.toLowerCase();
      if (seen.has(norm)) continue;
      seen.add(norm);

      if (kind === 'NOTE') {
        out.push({
          key: `coach-note:${norm}`,
          kind: 'NOTE',
          text,
          isPersonal: true,
        });
      } else if (kind === 'ROUTINE') {
        out.push({
          key: `coach-routine:${norm}`,
          kind: 'ROUTINE',
          text,
          target: clampPlanTarget(item.target, 1),
          countMode: item.countMode === 'NAILED' ? 'NAILED' : 'ATTEMPTS',
          ...(!isVT && item.length ? { length: item.length } : {}),
          ...(item.routineId ? { routineId: item.routineId } : {}),
          isPersonal: true,
        });
      } else {
        out.push({
          key: `coach-skill:${norm}`,
          kind: 'SKILL',
          text,
          target: clampPlanTarget(item.target, 3),
          countMode: item.countMode === 'NAILED' ? 'NAILED' : 'ATTEMPTS',
          ...(item.environmentTag ? { environmentTag: item.environmentTag } : {}),
          ...(item.skillId ? { skillId: item.skillId } : {}),
          isPersonal: true,
        });
      }
    }
  };

  for (const src of sources) {
    for (const sess of src.sessions) {
      for (const blk of sess.blocks) {
        if (blk.splitBySubgroup && blk.bySubgroup) {
          for (const detail of Object.values(blk.bySubgroup)) {
            if (!detail) continue;
            recordItems(detail.kind, detail.activity, detail.items, detail.notes);
          }
        } else {
          recordItems(blk.kind, blk.activity, blk.items, blk.notes);
        }
      }
    }
  }

  return out;
}
