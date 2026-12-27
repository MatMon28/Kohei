import type { AppState, CoachMusicAssignment, CoachMusicMark, CoachMusicTrack } from '../types';
import { orderGroupAthletes } from './coachGroups';

export const START_BEEP_PRE_SILENCE_SEC = 0.5;
const START_BEEP_TONE_SEC = 0.45;
const START_BEEP_POST_SILENCE_SEC = 0.5;
export const START_BEEP_TOTAL_SEC = START_BEEP_PRE_SILENCE_SEC + START_BEEP_TONE_SEC + START_BEEP_POST_SILENCE_SEC;

export function preAudioDurationOf(item: { startBeep?: boolean; leadInSilenceSec: number }): number {
  return (item.startBeep ? START_BEEP_TOTAL_SEC : 0) + Math.max(0, item.leadInSilenceSec);
}

export type MusicQueueKind = 'GYMNAST_GROUP' | 'PREP_PLAN' | 'FOLDER' | 'SINGLE';

export interface MusicQueueItem {
  assignmentId: string;
  trackId: string;
  title: string;
  targetType: CoachMusicAssignment['targetType'];
  targetId: string;
  /** Display label for gymnast / prep plan / folder. */
  targetLabel: string;
  athleteId?: string;
  alternateAssignmentIds?: string[];
  trimStartSec: number;
  trimEndSec: number;
  leadInSilenceSec: number;
  startBeep?: boolean;
  marks?: CoachMusicMark[];
  durationSeconds: number;
  mimeType: string;
  nativeFilePath?: string;
}

export interface MusicQueueState {
  kind: MusicQueueKind;
  contextId: string; // groupId, prepPlanId, folderId, or assignmentId
  contextLabel: string;
  items: MusicQueueItem[];
  currentIndex: number;
  cuedPaused: boolean;
  shouldAutoPlay: boolean;
}

export function formatAudioPlayhead(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const s = Math.floor(sec);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function formatAudioDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const s = Math.round(sec);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function formatAudioTenths(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const rem = s - m * 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem.toFixed(1)}`;
}

export function effectiveDurationOf(
  item: Pick<MusicQueueItem, 'trimStartSec' | 'trimEndSec' | 'leadInSilenceSec' | 'startBeep' | 'durationSeconds'>,
): number {
  const end = item.trimEndSec > 0 ? item.trimEndSec : item.durationSeconds;
  const active = Math.max(0, end - Math.max(0, item.trimStartSec));
  return preAudioDurationOf(item) + active;
}

function toQueueItem(
  assignment: CoachMusicAssignment,
  track: CoachMusicTrack,
  targetLabel: string,
  extra?: { athleteId?: string; alternateAssignmentIds?: string[] },
): MusicQueueItem {
  const trimEndSec = assignment.trimEndSec > 0 ? assignment.trimEndSec : track.durationSeconds;
  return {
    assignmentId: assignment.id,
    trackId: track.id,
    title: track.title,
    targetType: assignment.targetType,
    targetId: assignment.targetId,
    targetLabel,
    athleteId: extra?.athleteId,
    alternateAssignmentIds: extra?.alternateAssignmentIds,
    trimStartSec: Math.max(0, assignment.trimStartSec),
    trimEndSec: Math.max(0, trimEndSec),
    leadInSilenceSec: Math.max(0, assignment.leadInSilenceSec),
    startBeep: Boolean(assignment.startBeep),
    marks: assignment.marks ? [...assignment.marks].sort((a, b) => a.timeSec - b.timeSec) : [],
    durationSeconds: track.durationSeconds,
    mimeType: track.mimeType,
    nativeFilePath: track.nativeFilePath,
  };
}

/**
 * Builds a queue for a CoachGroup (or 'UNASSIGNED') containing ONLY gymnasts in that group
 * who have at least 1 non-archived song, ordered by `settings.coachGymnastMusicOrder[groupId]`.
 */
export function buildGymnastGroupQueue(
  state: AppState,
  groupId: string,
  options?: { startAthleteId?: string; startAssignmentId?: string; contextLabel?: string },
): MusicQueueState | null {
  const trackById = new Map(state.coachMusicTracks.map((t) => [t.id, t]));
  const groupAthletes = state.coachAthletes.filter((a) =>
    groupId === 'UNASSIGNED' ? a.groupIds.length === 0 : a.groupIds.includes(groupId),
  );
  const activeByAthlete = new Map<string, CoachMusicAssignment[]>();
  for (const assignment of state.coachMusicAssignments) {
    if (assignment.targetType !== 'GYMNAST' || assignment.archived) continue;
    if (!trackById.has(assignment.trackId)) continue;
    const list = activeByAthlete.get(assignment.targetId) ?? [];
    list.push(assignment);
    activeByAthlete.set(assignment.targetId, list);
  }

  const athletesWithMusic = groupAthletes.filter((a) => (activeByAthlete.get(a.id)?.length ?? 0) > 0);
  if (athletesWithMusic.length === 0) return null;

  const group = groupId !== 'UNASSIGNED' ? state.coachGroups.find((g) => g.id === groupId) : undefined;
  const defaultOrdered = group
    ? orderGroupAthletes(group, athletesWithMusic)
    : [...athletesWithMusic].sort((a, b) => a.name.localeCompare(b.name));
  const defaultRank = new Map(defaultOrdered.map((a, idx) => [a.id, idx]));

  const savedOrder = state.settings.coachGymnastMusicOrder?.[groupId] ?? [];
  const rank = new Map(savedOrder.map((id, idx) => [id, idx]));
  const orderedAthletes = [...athletesWithMusic].sort((a, b) => {
    const ra = rank.get(a.id);
    const rb = rank.get(b.id);
    if (ra !== undefined && rb !== undefined) return ra - rb;
    if (ra !== undefined) return -1;
    if (rb !== undefined) return 1;
    return (defaultRank.get(a.id) ?? 0) - (defaultRank.get(b.id) ?? 0);
  });

  const items: MusicQueueItem[] = [];
  for (const athlete of orderedAthletes) {
    const songs = [...(activeByAthlete.get(athlete.id) ?? [])].sort((a, b) => a.order - b.order);
    const chosen =
      (options?.startAthleteId === athlete.id && options.startAssignmentId
        ? songs.find((s) => s.id === options.startAssignmentId)
        : undefined) ??
      songs.find((s) => s.isPrimary) ??
      songs[0];
    const track = chosen ? trackById.get(chosen.trackId) : undefined;
    if (!chosen || !track) continue;
    items.push(
      toQueueItem(chosen, track, athlete.name, {
        athleteId: athlete.id,
        alternateAssignmentIds: songs.map((s) => s.id),
      }),
    );
  }
  if (items.length === 0) return null;

  const startIdx = options?.startAthleteId
    ? Math.max(0, items.findIndex((item) => item.athleteId === options.startAthleteId))
    : 0;
  const groupName =
    options?.contextLabel ??
    state.coachGroups.find((g) => g.id === groupId)?.name ??
    groupId;

  return {
    kind: 'GYMNAST_GROUP',
    contextId: groupId,
    contextLabel: groupName,
    items,
    currentIndex: startIdx,
    cuedPaused: false,
    shouldAutoPlay: true,
  };
}

export function buildPrepPlanQueue(
  state: AppState,
  prepPlanId: string,
  options?: { startAssignmentId?: string },
): MusicQueueState | null {
  const plan = state.prepPlans.find((p) => p.id === prepPlanId);
  if (!plan) return null;
  const trackById = new Map(state.coachMusicTracks.map((t) => [t.id, t]));
  const assignments = state.coachMusicAssignments
    .filter((a) => a.targetType === 'PREP_PLAN' && a.targetId === prepPlanId && !a.archived)
    .sort((a, b) => a.order - b.order);
  const items: MusicQueueItem[] = [];
  for (const assignment of assignments) {
    const track = trackById.get(assignment.trackId);
    if (!track) continue;
    items.push(toQueueItem(assignment, track, plan.name));
  }
  if (items.length === 0) return null;
  const startIdx = options?.startAssignmentId
    ? Math.max(0, items.findIndex((i) => i.assignmentId === options.startAssignmentId))
    : 0;
  return {
    kind: 'PREP_PLAN',
    contextId: prepPlanId,
    contextLabel: plan.name,
    items,
    currentIndex: startIdx,
    cuedPaused: false,
    shouldAutoPlay: true,
  };
}

export function buildFolderQueue(
  state: AppState,
  folderId: string,
  options?: { startAssignmentId?: string },
): MusicQueueState | null {
  const folder = state.coachMusicFolders.find((f) => f.id === folderId);
  if (!folder) return null;
  const trackById = new Map(state.coachMusicTracks.map((t) => [t.id, t]));
  const assignments = state.coachMusicAssignments
    .filter((a) => a.targetType === 'FOLDER' && a.targetId === folderId && !a.archived)
    .sort((a, b) => a.order - b.order);
  const items: MusicQueueItem[] = [];
  for (const assignment of assignments) {
    const track = trackById.get(assignment.trackId);
    if (!track) continue;
    items.push(toQueueItem(assignment, track, folder.name));
  }
  if (items.length === 0) return null;
  const startIdx = options?.startAssignmentId
    ? Math.max(0, items.findIndex((i) => i.assignmentId === options.startAssignmentId))
    : 0;
  return {
    kind: 'FOLDER',
    contextId: folderId,
    contextLabel: folder.name,
    items,
    currentIndex: startIdx,
    cuedPaused: false,
    shouldAutoPlay: true,
  };
}

export function buildSingleAssignmentQueue(
  state: AppState,
  assignmentId: string,
  targetLabel?: string,
): MusicQueueState | null {
  const assignment = state.coachMusicAssignments.find((a) => a.id === assignmentId);
  if (!assignment) return null;
  const track = state.coachMusicTracks.find((t) => t.id === assignment.trackId);
  if (!track) return null;
  const label = targetLabel ?? track.title;
  return {
    kind: 'SINGLE',
    contextId: assignment.id,
    contextLabel: label,
    items: [toQueueItem(assignment, track, label)],
    currentIndex: 0,
    cuedPaused: false,
    shouldAutoPlay: true,
  };
}

/**
 * Transitions the queue when the active track finishes:
 * - PREP_PLAN / FOLDER: auto-advance to next track and keep playing; stop at end.
 * - GYMNAST_GROUP: NEVER auto-start next gymnast; cue next gymnast paused (`cuedPaused: true`).
 */
export function advanceQueueOnTrackEnd(queue: MusicQueueState): MusicQueueState {
  const hasNext = queue.currentIndex + 1 < queue.items.length;
  if (queue.kind === 'GYMNAST_GROUP') {
    if (!hasNext) {
      return {
        ...queue,
        cuedPaused: false,
        shouldAutoPlay: false,
      };
    }
    return {
      ...queue,
      currentIndex: queue.currentIndex + 1,
      cuedPaused: true,
      shouldAutoPlay: false,
    };
  }

  if (!hasNext) {
    return {
      ...queue,
      cuedPaused: false,
      shouldAutoPlay: false,
    };
  }
  return {
    ...queue,
    currentIndex: queue.currentIndex + 1,
    cuedPaused: false,
    shouldAutoPlay: true,
  };
}

/** Cycles a gymnast's queue item to their next active song (if they have 2+ songs). */
export function swapGymnastQueueSong(
  state: AppState,
  queue: MusicQueueState,
  queueIndex: number,
): MusicQueueState {
  const item = queue.items[queueIndex];
  if (!item || item.targetType !== 'GYMNAST' || !item.alternateAssignmentIds || item.alternateAssignmentIds.length < 2) {
    return queue;
  }
  const currentPos = item.alternateAssignmentIds.indexOf(item.assignmentId);
  const nextAssignmentId = item.alternateAssignmentIds[(currentPos + 1) % item.alternateAssignmentIds.length];
  const nextAssignment = state.coachMusicAssignments.find((a) => a.id === nextAssignmentId);
  if (!nextAssignment) return queue;
  const nextTrack = state.coachMusicTracks.find((t) => t.id === nextAssignment.trackId);
  if (!nextTrack) return queue;

  const replacement = toQueueItem(nextAssignment, nextTrack, item.targetLabel, {
    athleteId: item.athleteId,
    alternateAssignmentIds: item.alternateAssignmentIds,
  });
  return {
    ...queue,
    items: queue.items.map((it, idx) => (idx === queueIndex ? replacement : it)),
  };
}

export function reorderGymnastOrder(
  existingOrder: string[],
  visibleIds: string[],
  fromIdx: number,
  toIdx: number,
): string[] {
  if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= visibleIds.length || toIdx >= visibleIds.length) {
    return existingOrder;
  }
  const nextVisible = [...visibleIds];
  const [moved] = nextVisible.splice(fromIdx, 1);
  nextVisible.splice(toIdx, 0, moved);
  const visibleSet = new Set(nextVisible);
  const extras = existingOrder.filter((id) => !visibleSet.has(id));
  return [...nextVisible, ...extras];
}
