import type {
  AppState, CoachMusicAssignment, CoachMusicFolder, CoachMusicMark, CoachMusicTargetType, CoachMusicTrack,
} from '../../types';

/** Removes any CoachMusicTrack no longer referenced by any assignment, returning removed tracks for binary GC. */
export function pruneOrphanedMusicTracks(state: AppState): { state: AppState; orphanedTracks: CoachMusicTrack[] } {
  const referencedIds = new Set(state.coachMusicAssignments.map((a) => a.trackId));
  const orphanedTracks = state.coachMusicTracks.filter((t) => !referencedIds.has(t.id));
  if (orphanedTracks.length === 0) return { state, orphanedTracks: [] };
  return {
    state: {
      ...state,
      coachMusicTracks: state.coachMusicTracks.filter((t) => referencedIds.has(t.id)),
    },
    orphanedTracks,
  };
}

export function setPrimaryGymnastSong(state: AppState, athleteId: string, assignmentId: string): AppState {
  return {
    ...state,
    coachMusicAssignments: state.coachMusicAssignments.map((a) => {
      if (a.targetType !== 'GYMNAST' || a.targetId !== athleteId) return a;
      return { ...a, isPrimary: a.id === assignmentId };
    }),
  };
}

/**
 * Links an existing track to a new target without duplicating the binary.
 * Copies the source assignment's current trimStartSec, trimEndSec, and leadInSilenceSec.
 */
export function copyMusicAssignment(
  state: AppState,
  sourceAssignmentId: string,
  targetType: CoachMusicTargetType,
  targetId: string,
  newId: string,
  addedAt: string,
): AppState {
  const source = state.coachMusicAssignments.find((a) => a.id === sourceAssignmentId);
  if (!source) return state;
  const existingForTarget = state.coachMusicAssignments.filter(
    (a) => a.targetType === targetType && a.targetId === targetId,
  );
  const nextOrder = existingForTarget.reduce((max, a) => Math.max(max, a.order), -1) + 1;
  const hasPrimary = existingForTarget.some((a) => a.isPrimary && !a.archived);
  const copied: CoachMusicAssignment = {
    id: newId,
    trackId: source.trackId,
    targetType,
    targetId,
    trimStartSec: source.trimStartSec,
    trimEndSec: source.trimEndSec,
    leadInSilenceSec: source.leadInSilenceSec,
    startBeep: source.startBeep,
    marks: source.marks?.map((m) => ({ ...m })),
    isPrimary: targetType === 'GYMNAST' ? !hasPrimary : undefined,
    archived: false,
    order: nextOrder,
    addedAt,
  };
  return {
    ...state,
    coachMusicAssignments: [...state.coachMusicAssignments, copied],
  };
}

export function renameMusicTrack(state: AppState, trackId: string, title: string): AppState {
  const trimmed = title.trim();
  if (!trimmed) return state;
  return {
    ...state,
    coachMusicTracks: state.coachMusicTracks.map((tr) =>
      tr.id === trackId ? { ...tr, title: trimmed } : tr,
    ),
  };
}

/** Fork-on-edit: updates trim, lead-in silence, optional start beep, and optional cue marks for ONLY the specified assignment. */
export function forkUpdateAssignmentTrim(
  state: AppState,
  assignmentId: string,
  patch: {
    trimStartSec: number;
    trimEndSec: number;
    leadInSilenceSec: number;
    startBeep?: boolean;
    marks?: CoachMusicMark[];
  },
): AppState {
  const target = state.coachMusicAssignments.find((a) => a.id === assignmentId);
  if (!target) return state;
  const track = state.coachMusicTracks.find((t) => t.id === target.trackId);
  const maxDur = track && track.durationSeconds > 0 ? track.durationSeconds : Math.max(patch.trimEndSec, 0);
  const trimStartSec = Math.max(0, Math.min(patch.trimStartSec, maxDur));
  const trimEndSec = Math.max(trimStartSec, Math.min(patch.trimEndSec, maxDur));
  const leadInSilenceSec = Math.max(0, Math.round(patch.leadInSilenceSec * 10) / 10);
  const nextStartBeep = patch.startBeep !== undefined ? patch.startBeep : target.startBeep;
  const beepDur = nextStartBeep ? 1.45 : 0;
  const newEffectiveDur = beepDur + leadInSilenceSec + Math.max(0, trimEndSec - trimStartSec);
  return {
    ...state,
    coachMusicAssignments: state.coachMusicAssignments.map((a) => {
      if (a.id !== assignmentId) return a;
      let nextMarks: CoachMusicMark[] | undefined;
      if (patch.marks !== undefined) {
        const sanitized = patch.marks
          .map((m) => ({
            id: m.id,
            timeSec: Math.max(0, Math.min(Math.round(m.timeSec * 10) / 10, newEffectiveDur)),
            label: m.label.trim(),
          }))
          .filter((m) => m.label.length > 0)
          .sort((x, y) => x.timeSec - y.timeSec);
        nextMarks = sanitized.length > 0 ? sanitized : undefined;
      } else {
        nextMarks = a.marks?.map((m) => ({
          ...m,
          timeSec: Math.max(0, Math.min(m.timeSec, newEffectiveDur)),
        }));
      }
      const next: CoachMusicAssignment = {
        ...a,
        trimStartSec,
        trimEndSec,
        leadInSilenceSec,
        ...(patch.startBeep !== undefined ? { startBeep: patch.startBeep } : {}),
      };
      if (nextMarks !== undefined) next.marks = nextMarks;
      else if (patch.marks !== undefined) delete next.marks;
      return next;
    }),
  };
}

export function addMusicAssignmentMark(
  state: AppState,
  assignmentId: string,
  mark: CoachMusicMark,
): AppState {
  const target = state.coachMusicAssignments.find((a) => a.id === assignmentId);
  if (!target) return state;
  const nextMark: CoachMusicMark = {
    id: mark.id,
    timeSec: Math.max(0, Math.round(mark.timeSec * 10) / 10),
    label: mark.label.trim(),
  };
  return {
    ...state,
    coachMusicAssignments: state.coachMusicAssignments.map((a) => {
      if (a.id !== assignmentId) return a;
      const marks = [...(a.marks ?? []), nextMark].sort((x, y) => x.timeSec - y.timeSec);
      return { ...a, marks };
    }),
  };
}

export function deleteMusicAssignmentMark(
  state: AppState,
  assignmentId: string,
  markId: string,
): AppState {
  const target = state.coachMusicAssignments.find((a) => a.id === assignmentId);
  if (!target) return state;
  return {
    ...state,
    coachMusicAssignments: state.coachMusicAssignments.map((a) => {
      if (a.id !== assignmentId) return a;
      const marks = (a.marks ?? []).filter((m) => m.id !== markId);
      return { ...a, marks: marks.length > 0 ? marks : undefined };
    }),
  };
}

/** Per-assignment archive toggle: never archives the track on other targets. */
export function setMusicAssignmentArchived(state: AppState, assignmentId: string, archived: boolean): AppState {
  const target = state.coachMusicAssignments.find((a) => a.id === assignmentId);
  if (!target) return state;
  const updated = state.coachMusicAssignments.map((a) => {
    if (a.id !== assignmentId) return a;
    return { ...a, archived, isPrimary: archived ? false : a.isPrimary };
  });
  // If we archived the primary gymnast song, promote the first remaining active song if any
  if (archived && target.targetType === 'GYMNAST' && target.isPrimary) {
    const fallback = updated.find(
      (a) => a.targetType === 'GYMNAST' && a.targetId === target.targetId && !a.archived,
    );
    if (fallback) {
      return {
        ...state,
        coachMusicAssignments: updated.map((a) => (a.id === fallback.id ? { ...a, isPrimary: true } : a)),
      };
    }
  }
  return { ...state, coachMusicAssignments: updated };
}

export function deleteMusicAssignment(
  state: AppState,
  assignmentId: string,
): { state: AppState; orphanedTracks: CoachMusicTrack[] } {
  const target = state.coachMusicAssignments.find((a) => a.id === assignmentId);
  if (!target) return { state, orphanedTracks: [] };
  let remaining = state.coachMusicAssignments.filter((a) => a.id !== assignmentId);
  if (target.targetType === 'GYMNAST' && target.isPrimary) {
    const fallback = remaining.find(
      (a) => a.targetType === 'GYMNAST' && a.targetId === target.targetId && !a.archived,
    );
    if (fallback) {
      remaining = remaining.map((a) => (a.id === fallback.id ? { ...a, isPrimary: true } : a));
    }
  }
  return pruneOrphanedMusicTracks({ ...state, coachMusicAssignments: remaining });
}

export function deleteMusicFolder(
  state: AppState,
  folderId: string,
): { state: AppState; orphanedTracks: CoachMusicTrack[] } {
  const nextFolders = state.coachMusicFolders.filter((f: CoachMusicFolder) => f.id !== folderId);
  const nextAssignments = state.coachMusicAssignments.filter(
    (a) => !(a.targetType === 'FOLDER' && a.targetId === folderId),
  );
  return pruneOrphanedMusicTracks({
    ...state,
    coachMusicFolders: nextFolders,
    coachMusicAssignments: nextAssignments,
  });
}

export function reorderMusicAssignments(
  state: AppState,
  targetType: CoachMusicTargetType,
  targetId: string,
  orderedIds: string[],
): AppState {
  const rank = new Map(orderedIds.map((id, idx) => [id, idx]));
  return {
    ...state,
    coachMusicAssignments: state.coachMusicAssignments.map((a) => {
      if (a.targetType !== targetType || a.targetId !== targetId) return a;
      const nextOrder = rank.get(a.id);
      return nextOrder === undefined ? a : { ...a, order: nextOrder };
    }),
  };
}
