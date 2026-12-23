import {
  audioExtensionForMime,
  deleteAudioBlob,
  exportNativeMusicBundleZip,
  getAudioBlob,
  hasAudioBlob,
  importNativeMusicBundleZip,
  probeAudioDuration,
  saveAudioBlob,
} from '../storage/audioStore';
import type {
  AppState,
  CoachMusicAssignment,
  CoachMusicFolder,
  CoachMusicMark,
  CoachMusicTrack,
} from '../types';
import { isAndroidApp } from './android';
import { arrayBufferToBase64 } from './fileExport';
import { uid } from './ids';
import { buildZip, parseZip, type ZipInputEntry } from './zipStore';

const MUSIC_BUNDLE_FORMAT = 'kohei-music-bundle';
const MUSIC_BUNDLE_VERSION = '1.0';

export interface MusicBundleManifestTrack extends CoachMusicTrack {
  entryName: string;
}

export interface MusicBundleManifestAssignment extends CoachMusicAssignment {
  /** Snapshot of target name (athlete name / prep plan name) for cross-device fallback matching. */
  targetName?: string;
}

export interface MusicBundleManifest {
  format: typeof MUSIC_BUNDLE_FORMAT;
  version: typeof MUSIC_BUNDLE_VERSION;
  exportedAt: string;
  tracks: MusicBundleManifestTrack[];
  folders: CoachMusicFolder[];
  assignments: MusicBundleManifestAssignment[];
  coachGymnastMusicOrder?: Record<string, string[]>;
}

export interface MusicBundleImportPlan {
  tracks: CoachMusicTrack[];
  folders: CoachMusicFolder[];
  assignments: CoachMusicAssignment[];
  coachGymnastMusicOrder: Record<string, string[]>;
  summary: {
    addedTracks: number;
    reusedTracks: number;
    addedAssignments: number;
    unmatchedCount: number;
    fallbackFolderId?: string;
  };
}

function sanitizeMarks(rawMarks: unknown): CoachMusicMark[] | undefined {
  if (!Array.isArray(rawMarks)) return undefined;
  const cleaned: CoachMusicMark[] = [];
  for (const item of rawMarks) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as { id?: unknown; timeSec?: unknown; label?: unknown };
    if (typeof rec.timeSec !== 'number' || !Number.isFinite(rec.timeSec)) continue;
    const timeSec = Math.max(0, Math.round(rec.timeSec * 10) / 10);
    const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : uid();
    const label = typeof rec.label === 'string' ? rec.label.trim() : '';
    cleaned.push({ id, timeSec, label });
  }
  if (cleaned.length === 0) return undefined;
  return cleaned.sort((a, b) => a.timeSec - b.timeSec);
}

export function buildMusicBundleManifest(state: AppState): MusicBundleManifest {
  const athleteNameById = new Map(state.coachAthletes.map((a) => [a.id, a.name]));
  const planNameById = new Map(state.prepPlans.map((p) => [p.id, p.name]));
  const folderNameById = new Map(state.coachMusicFolders.map((f) => [f.id, f.name]));

  const tracks: MusicBundleManifestTrack[] = state.coachMusicTracks.map((t) => {
    const ext = audioExtensionForMime(t.mimeType, t.nativeFilePath);
    return {
      ...t,
      nativeFilePath: undefined,
      entryName: `audio/${t.id}.${ext}`,
    };
  });

  const assignments: MusicBundleManifestAssignment[] = state.coachMusicAssignments.map((a) => {
    const targetName =
      a.targetType === 'GYMNAST'
        ? athleteNameById.get(a.targetId)
        : a.targetType === 'PREP_PLAN'
          ? planNameById.get(a.targetId)
          : folderNameById.get(a.targetId);
    const { marks: rawMarks, ...rest } = a;
    const marks = sanitizeMarks(rawMarks);
    return {
      ...rest,
      startBeep: Boolean(a.startBeep),
      ...(marks ? { marks } : {}),
      targetName,
    };
  });

  return {
    format: MUSIC_BUNDLE_FORMAT,
    version: MUSIC_BUNDLE_VERSION,
    exportedAt: new Date().toISOString(),
    tracks,
    folders: state.coachMusicFolders.map((f) => ({ ...f })),
    assignments,
    coachGymnastMusicOrder: state.settings.coachGymnastMusicOrder ?? {},
  };
}

export async function exportMusicBundleZip(
  state: AppState,
  language?: string,
): Promise<{
  blob?: Blob;
  filename: string;
  bytes: number;
  trackCount: number;
  nativeHandled?: boolean;
  cancelled?: boolean;
}> {
  const manifest = buildMusicBundleManifest(state);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `kohei-music-bundle-${dateStamp}.zip`;
  const manifestJson = JSON.stringify(manifest, null, 2);

  if (isAndroidApp()) {
    const nativeTracks = state.coachMusicTracks
      .filter((t) => Boolean(t.nativeFilePath))
      .map((t) => {
        const ext = audioExtensionForMime(t.mimeType, t.nativeFilePath);
        return {
          id: t.id,
          nativeFilePath: t.nativeFilePath!,
          entryName: `audio/${t.id}.${ext}`,
        };
      });
    const res = await exportNativeMusicBundleZip(manifestJson, filename, nativeTracks, language);
    return {
      filename,
      bytes: res.bytes,
      trackCount: res.trackCount ?? nativeTracks.length,
      nativeHandled: true,
      cancelled: res.cancelled,
    };
  }

  const encoder = new TextEncoder();
  const entries: ZipInputEntry[] = [
    { name: 'manifest.json', data: encoder.encode(manifestJson) },
  ];

  for (const track of manifest.tracks) {
    const blob = await getAudioBlob(track.id);
    if (!blob) continue;
    const buf = await blob.arrayBuffer();
    entries.push({ name: track.entryName, data: new Uint8Array(buf) });
  }

  const zipBytes = buildZip(entries);
  const blob = new Blob([zipBytes as unknown as BlobPart], { type: 'application/zip' });
  return {
    blob,
    filename,
    bytes: blob.size,
    trackCount: entries.length - 1,
  };
}

/**
 * Pure import planner: deduplicates tracks by `id`, matches Gymnasts & Prep Plans
 * by `id` first then exact case-insensitive name, and places any unmatched
 * assignments safely into a fallback imported folder so zero data is lost.
 */
export function planMusicBundleImport(
  currentState: AppState,
  manifest: MusicBundleManifest,
  fallbackFolderName: string,
  nowIso: string = new Date().toISOString(),
  nativePathByTrackId?: Map<string, { nativeFilePath: string; sizeBytes?: number; durationSeconds?: number }>,
): MusicBundleImportPlan {
  const existingTrackMap = new Map(currentState.coachMusicTracks.map((t) => [t.id, t]));
  const existingFolderMap = new Map(currentState.coachMusicFolders.map((f) => [f.id, f]));
  const existingAssignmentIds = new Set(currentState.coachMusicAssignments.map((a) => a.id));

  const athleteIdSet = new Set(currentState.coachAthletes.map((a) => a.id));
  const athleteByName = new Map(currentState.coachAthletes.map((a) => [a.name.trim().toLowerCase(), a.id]));
  const planIdSet = new Set(currentState.prepPlans.map((p) => p.id));
  const planByName = new Map(currentState.prepPlans.map((p) => [p.name.trim().toLowerCase(), p.id]));

  let addedTracks = 0;
  let reusedTracks = 0;

  for (const rawTrack of manifest.tracks) {
    const nativeInfo = nativePathByTrackId?.get(rawTrack.id);
    const existing = existingTrackMap.get(rawTrack.id);
    if (existing) {
      if (nativeInfo) {
        existingTrackMap.set(rawTrack.id, {
          ...existing,
          nativeFilePath: nativeInfo.nativeFilePath,
          sizeBytes: nativeInfo.sizeBytes ?? existing.sizeBytes,
          durationSeconds: nativeInfo.durationSeconds || existing.durationSeconds,
        });
      }
      reusedTracks += 1;
      continue;
    }
    const { entryName: _e, ...cleanTrack } = rawTrack;
    existingTrackMap.set(rawTrack.id, {
      ...cleanTrack,
      nativeFilePath: nativeInfo?.nativeFilePath ?? cleanTrack.nativeFilePath,
      sizeBytes: nativeInfo?.sizeBytes ?? cleanTrack.sizeBytes,
      durationSeconds: nativeInfo?.durationSeconds || cleanTrack.durationSeconds,
    });
    addedTracks += 1;
  }

  for (const folder of manifest.folders) {
    if (!existingFolderMap.has(folder.id)) {
      existingFolderMap.set(folder.id, folder);
    }
  }

  let fallbackFolderId: string | undefined;
  let unmatchedCount = 0;
  let addedAssignments = 0;
  const nextAssignments = [...currentState.coachMusicAssignments];

  for (const rawAssign of manifest.assignments) {
    if (!existingTrackMap.has(rawAssign.trackId)) continue;
    const { targetName, marks: rawMarks, ...cleanAssign } = rawAssign;
    const sanitizedMarks = sanitizeMarks(rawMarks);
    let resolvedType = cleanAssign.targetType;
    let resolvedTargetId = cleanAssign.targetId;
    let matched = false;

    if (cleanAssign.targetType === 'GYMNAST') {
      if (athleteIdSet.has(cleanAssign.targetId)) {
        matched = true;
      } else if (targetName) {
        const byName = athleteByName.get(targetName.trim().toLowerCase());
        if (byName) {
          resolvedTargetId = byName;
          matched = true;
        }
      }
    } else if (cleanAssign.targetType === 'PREP_PLAN') {
      if (planIdSet.has(cleanAssign.targetId)) {
        matched = true;
      } else if (targetName) {
        const byName = planByName.get(targetName.trim().toLowerCase());
        if (byName) {
          resolvedTargetId = byName;
          matched = true;
        }
      }
    } else if (cleanAssign.targetType === 'FOLDER') {
      matched = existingFolderMap.has(cleanAssign.targetId);
    }

    if (!matched) {
      if (!fallbackFolderId) {
        fallbackFolderId = uid();
        existingFolderMap.set(fallbackFolderId, {
          id: fallbackFolderId,
          name: fallbackFolderName,
          tone: 'PH',
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }
      resolvedType = 'FOLDER';
      resolvedTargetId = fallbackFolderId;
      unmatchedCount += 1;
    }

    const finalId = existingAssignmentIds.has(cleanAssign.id) ? uid() : cleanAssign.id;
    existingAssignmentIds.add(finalId);
    nextAssignments.push({
      ...cleanAssign,
      id: finalId,
      targetType: resolvedType,
      targetId: resolvedTargetId,
      ...(cleanAssign.startBeep !== undefined ? { startBeep: Boolean(cleanAssign.startBeep) } : {}),
      ...(sanitizedMarks ? { marks: sanitizedMarks } : {}),
    });
    addedAssignments += 1;
  }

  const mergedOrder: Record<string, string[]> = {
    ...(currentState.settings.coachGymnastMusicOrder ?? {}),
  };
  for (const [groupId, list] of Object.entries(manifest.coachGymnastMusicOrder ?? {})) {
    const existing = mergedOrder[groupId] ?? [];
    const seen = new Set(existing);
    const additions = list.filter((id) => !seen.has(id) && athleteIdSet.has(id));
    mergedOrder[groupId] = [...existing, ...additions];
  }

  return {
    tracks: [...existingTrackMap.values()],
    folders: [...existingFolderMap.values()],
    assignments: nextAssignments,
    coachGymnastMusicOrder: mergedOrder,
    summary: {
      addedTracks,
      reusedTracks,
      addedAssignments,
      unmatchedCount,
      fallbackFolderId,
    },
  };
}

export async function importMusicBundleZip(
  file: File,
  currentState: AppState,
  fallbackFolderName: string,
): Promise<MusicBundleImportPlan> {
  if (isAndroidApp()) {
    const buf = await file.arrayBuffer();
    const base64 = arrayBufferToBase64(buf);
    const existingIds = currentState.coachMusicTracks.map((t) => t.id);
    const nativeRes = await importNativeMusicBundleZip(base64, existingIds);
    const manifest = JSON.parse(nativeRes.manifestJson) as MusicBundleManifest;
    if (manifest.format !== MUSIC_BUNDLE_FORMAT) {
      throw new Error('Invalid Kohei music bundle');
    }
    const nativeMap = new Map(
      nativeRes.importedTracks.map((it) => [
        it.trackId,
        { nativeFilePath: it.nativeFilePath, sizeBytes: it.sizeBytes, durationSeconds: it.durationSeconds },
      ]),
    );
    return planMusicBundleImport(currentState, manifest, fallbackFolderName, new Date().toISOString(), nativeMap);
  }

  const buf = await file.arrayBuffer();
  const entries = await parseZip(buf);
  const manifestEntry = entries.find((e) => e.name === 'manifest.json');
  if (!manifestEntry) throw new Error('Missing manifest.json in music bundle');

  const manifest = JSON.parse(new TextDecoder().decode(manifestEntry.data)) as MusicBundleManifest;
  if (manifest.format !== MUSIC_BUNDLE_FORMAT) {
    throw new Error('Invalid Kohei music bundle');
  }

  const entryMap = new Map(entries.map((e) => [e.name, e.data]));
  const existingTrackIds = new Set(currentState.coachMusicTracks.map((t) => t.id));
  const writtenTrackIds: string[] = [];

  try {
    for (const track of manifest.tracks) {
      if (existingTrackIds.has(track.id) && (await hasAudioBlob(track.id))) continue;
      const raw = entryMap.get(track.entryName);
      if (!raw) continue;
      const blob = new Blob([raw as unknown as BlobPart], { type: track.mimeType || 'audio/mpeg' });
      await saveAudioBlob(track.id, blob);
      writtenTrackIds.push(track.id);
      if (!track.durationSeconds || track.durationSeconds <= 0) {
        track.durationSeconds = await probeAudioDuration(blob);
      }
    }
  } catch (error) {
    for (const id of writtenTrackIds) {
      await deleteAudioBlob(id);
    }
    throw error;
  }

  return planMusicBundleImport(currentState, manifest, fallbackFolderName);
}
