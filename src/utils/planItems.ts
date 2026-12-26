import type {
  Apparatus,
  CoachPlanItem,
  CoachPlanItemKind,
  DayPlan,
  EnvironmentTag,
  PlannedBlock,
  PlannedRoutineTarget,
  PlannedSkillTarget,
  RoutineType,
  TargetCountMode,
} from '../types';
import { joinNoteLines, parseNoteLines } from './coachScheduleSplit';
import { uid } from './ids';

export type PlanItemKind = CoachPlanItemKind;
export type PlanItemEntry = CoachPlanItem;

export interface PlanItemSuggestion {
  key: string;
  kind: PlanItemKind;
  text: string;
  alt?: string;
  sub?: string;
  target?: number;
  countMode?: TargetCountMode;
  length?: RoutineType;
  environmentTag?: EnvironmentTag;
  routineId?: string;
  skillId?: string;
  isPersonal?: boolean;
  codeNumber?: string;
  eponym?: string;
  difficultyValue?: number;
}

export function clampPlanTarget(target: number | undefined, fallback = 1): number {
  const n = typeof target === 'number' && Number.isFinite(target) ? Math.round(target) : fallback;
  return Math.max(1, Math.min(50, n));
}

/**
 * Strictly orders plan items as all `ROUTINE` items first, then all `SKILL` items,
 * and finally all `NOTE` items, preserving relative order within each kind.
 */
export function sortPlanItems<T extends { kind: PlanItemKind }>(items: readonly T[]): T[] {
  const routines: T[] = [];
  const skills: T[] = [];
  const notes: T[] = [];
  for (const item of items) {
    if (item.kind === 'ROUTINE') routines.push(item);
    else if (item.kind === 'SKILL') skills.push(item);
    else notes.push(item);
  }
  return [...routines, ...skills, ...notes];
}

/** Formats a single Coach plan item into a human-readable line for mirrored `notes`. */
function formatCoachPlanItemLine(item: CoachPlanItem): string {
  const text = item.text.trim();
  if (!text) return '';
  if (item.kind === 'NOTE') return text;
  return `${clampPlanTarget(item.target, 1)}× ${text}`;
}

/** Mirrors ordered Coach plan items into a newline-delimited `notes` string for legacy/PDF/widget/share consumers. */
function mirrorCoachItemsToNotes(items: readonly CoachPlanItem[]): string | undefined {
  const ordered = sortPlanItems(items);
  const lines = ordered.map(formatCoachPlanItemLine).filter((line) => line.length > 0);
  return lines.length > 0 ? lines.join('\n') : undefined;
}

/**
 * Resolves a Coach block or lane's items: uses `items` when explicitly present, or falls back
 * to treating legacy `notes` lines as `NOTE` items.
 */
export function resolveCoachBlockItems(
  items: readonly CoachPlanItem[] | undefined,
  notes: string | undefined,
): CoachPlanItem[] {
  if (items !== undefined) return sortPlanItems(items);
  return parseNoteLines(notes).map((line, idx) => ({
    id: `legacy-note-${idx}`,
    kind: 'NOTE' as const,
    text: line,
  }));
}

/**
 * Extracts ONLY `NOTE` lines from a Coach block or lane (for read-only display in Group Mode).
 * Legacy blocks without `items` treat all `notes` lines as read-only `NOTE` items.
 */
export function extractCoachNoteLinesOnly(
  items: readonly CoachPlanItem[] | undefined,
  fallbackNotes: string | undefined,
): string | undefined {
  if (items !== undefined) {
    return joinNoteLines(items.filter((i) => i.kind === 'NOTE').map((i) => i.text));
  }
  return joinNoteLines(parseNoteLines(fallbackNotes));
}

/** Normalizes and sorts Coach plan items for storage, returning both `items` and mirrored `notes`. */
export function normalizeCoachBlockItems(
  items: readonly CoachPlanItem[],
  apparatus?: Apparatus | string,
): { items: CoachPlanItem[] | undefined; notes: string | undefined } {
  const isVT = apparatus === 'VT';
  const cleaned: CoachPlanItem[] = [];
  for (const raw of items) {
    const text = raw.text.trim();
    if (!text) continue;
    const id = raw.id && !raw.id.startsWith('legacy-note-') ? raw.id : uid();
    if (raw.kind === 'NOTE') {
      cleaned.push({ id, kind: 'NOTE', text });
    } else if (raw.kind === 'ROUTINE') {
      cleaned.push({
        id,
        kind: 'ROUTINE',
        text,
        target: clampPlanTarget(raw.target, 1),
        countMode: raw.countMode === 'NAILED' ? 'NAILED' : 'ATTEMPTS',
        ...(!isVT && raw.length ? { length: raw.length } : {}),
        ...(raw.routineId ? { routineId: raw.routineId } : {}),
      });
    } else {
      cleaned.push({
        id,
        kind: 'SKILL',
        text,
        target: clampPlanTarget(raw.target, 3),
        countMode: raw.countMode === 'NAILED' ? 'NAILED' : 'ATTEMPTS',
        ...(raw.environmentTag ? { environmentTag: raw.environmentTag } : {}),
        ...(raw.skillId ? { skillId: raw.skillId } : {}),
      });
    }
  }
  const ordered = sortPlanItems(cleaned);
  return {
    items: ordered.length > 0 ? ordered : undefined,
    notes: mirrorCoachItemsToNotes(ordered),
  };
}

export function cloneCoachPlanItems(
  items: readonly CoachPlanItem[] | undefined,
  freshIds = false,
): CoachPlanItem[] | undefined {
  if (!items) return undefined;
  return items.map((item) => ({
    ...item,
    id: freshIds ? uid() : item.id,
  }));
}

export function coachItemsEqual(
  a: readonly CoachPlanItem[] | undefined,
  b: readonly CoachPlanItem[] | undefined,
): boolean {
  const listA = a ?? [];
  const listB = b ?? [];
  if (listA.length !== listB.length) return false;
  for (let i = 0; i < listA.length; i += 1) {
    const ia = listA[i];
    const ib = listB[i];
    if (
      ia.kind !== ib.kind ||
      ia.text.trim() !== ib.text.trim() ||
      (ia.target ?? 0) !== (ib.target ?? 0) ||
      (ia.countMode ?? '') !== (ib.countMode ?? '') ||
      (ia.length ?? '') !== (ib.length ?? '') ||
      (ia.environmentTag ?? '') !== (ib.environmentTag ?? '') ||
      (ia.routineId ?? '') !== (ib.routineId ?? '') ||
      (ia.skillId ?? '') !== (ib.skillId ?? '')
    ) {
      return false;
    }
  }
  return true;
}

type AthleteApparatusBlock = Extract<PlannedBlock, { kind: 'APPARATUS' }>;

/** Adapts an Athlete Plan `APPARATUS` block into ordered `PlanItemEntry[]` (`Routine -> Skill -> Note`). */
export function athleteBlockToPlanItems(block: AthleteApparatusBlock): PlanItemEntry[] {
  const isVT = block.apparatus === 'VT';
  const routines: PlanItemEntry[] = block.routines.map((rt) => ({
    id: rt.id,
    kind: 'ROUTINE',
    text: rt.label,
    target: clampPlanTarget(rt.target, 1),
    countMode: rt.countMode,
    ...(!isVT && rt.length ? { length: rt.length } : {}),
    ...(rt.routineId ? { routineId: rt.routineId } : {}),
  }));
  const skills: PlanItemEntry[] = block.skills.map((st) => ({
    id: st.id,
    kind: 'SKILL',
    text: st.label,
    target: clampPlanTarget(st.target, 3),
    countMode: st.countMode,
    ...(st.environmentTag ? { environmentTag: st.environmentTag } : {}),
    ...(st.skillId ? { skillId: st.skillId } : {}),
  }));
  const notes: PlanItemEntry[] = (block.notes ?? [])
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line, idx) => ({
      id: `note-${idx}`,
      kind: 'NOTE',
      text: line,
    }));
  return [...routines, ...skills, ...notes];
}

/** Projects `PlanItemEntry[]` back onto an Athlete Plan `APPARATUS` block. */
export function applyPlanItemsToAthleteBlock(
  block: AthleteApparatusBlock,
  items: readonly PlanItemEntry[],
): AthleteApparatusBlock {
  const isVT = block.apparatus === 'VT';
  const ordered = sortPlanItems(items);
  const routines: PlannedRoutineTarget[] = [];
  const skills: PlannedSkillTarget[] = [];
  const notes: string[] = [];

  for (const item of ordered) {
    const label = item.text.trim();
    if (!label) continue;
    if (item.kind === 'ROUTINE') {
      routines.push({
        id: item.id || uid(),
        ...(item.routineId ? { routineId: item.routineId } : {}),
        label,
        ...(!isVT && item.length ? { length: item.length } : {}),
        target: clampPlanTarget(item.target, 1),
        countMode: item.countMode === 'NAILED' ? 'NAILED' : 'ATTEMPTS',
        isGeneric: !item.routineId,
      });
    } else if (item.kind === 'SKILL') {
      skills.push({
        id: item.id || uid(),
        ...(item.skillId ? { skillId: item.skillId } : {}),
        label,
        ...(item.environmentTag ? { environmentTag: item.environmentTag } : {}),
        target: clampPlanTarget(item.target, 3),
        countMode: item.countMode === 'NAILED' ? 'NAILED' : 'ATTEMPTS',
        isGeneric: !item.skillId,
      });
    } else {
      notes.push(label);
    }
  }

  const next: AthleteApparatusBlock = {
    ...block,
    routines,
    skills,
  };
  if (notes.length > 0) next.notes = notes;
  else delete next.notes;
  return next;
}

/** Collects recent Athlete Plan suggestions from `dayPlans` (most recent date first, deduped case-insensitively). */
export function collectAthleteRecentPlanSuggestions(
  dayPlans: readonly DayPlan[],
  apparatus: Apparatus,
  kind: PlanItemKind,
): PlanItemSuggestion[] {
  const isVT = apparatus === 'VT';
  const sorted = [...dayPlans].sort((a, b) => b.date.localeCompare(a.date));
  const seen = new Set<string>();
  const out: PlanItemSuggestion[] = [];

  for (const day of sorted) {
    if (day.isRest) continue;
    for (const sess of day.sessions) {
      for (const blk of sess.blocks) {
        if (blk.kind !== 'APPARATUS') continue;
        if (kind !== 'NOTE' && blk.apparatus !== apparatus) continue;

        if (kind === 'ROUTINE') {
          for (const rt of blk.routines) {
            const text = rt.label.trim();
            if (!text) continue;
            const norm = text.toLowerCase();
            if (seen.has(norm)) continue;
            seen.add(norm);
            out.push({
              key: `recent-routine:${norm}`,
              kind: 'ROUTINE',
              text,
              target: clampPlanTarget(rt.target, 1),
              countMode: rt.countMode,
              ...(!isVT && rt.length ? { length: rt.length } : {}),
              ...(rt.routineId ? { routineId: rt.routineId } : {}),
              isPersonal: true,
            });
          }
        } else if (kind === 'SKILL') {
          for (const st of blk.skills) {
            const text = st.label.trim();
            if (!text) continue;
            const norm = text.toLowerCase();
            if (seen.has(norm)) continue;
            seen.add(norm);
            out.push({
              key: `recent-skill:${norm}`,
              kind: 'SKILL',
              text,
              target: clampPlanTarget(st.target, 3),
              countMode: st.countMode,
              ...(st.environmentTag ? { environmentTag: st.environmentTag } : {}),
              ...(st.skillId ? { skillId: st.skillId } : {}),
              isPersonal: true,
            });
          }
        } else {
          for (const rawLine of blk.notes ?? []) {
            const text = rawLine.trim();
            if (!text) continue;
            const norm = text.toLowerCase();
            if (seen.has(norm)) continue;
            seen.add(norm);
            out.push({
              key: `recent-note:${norm}`,
              kind: 'NOTE',
              text,
              isPersonal: true,
            });
          }
        }
      }
    }
  }

  return out;
}
