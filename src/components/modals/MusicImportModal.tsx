import { FolderPlus, Music, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  audioExtensionForMime,
  isIosBrowser,
  saveAudioBlob,
  saveNativeAudioFile,
} from '../../storage/audioStore';
import type { CoachMusicAssignment, CoachMusicFolder, CoachMusicTrack } from '../../types';
import { isAndroidApp } from '../../utils/android';
import { uid } from '../../utils/ids';
import {
  applyStickyGroupSelection,
  defaultBatchFolderName,
  type DraftImportFile,
  type ImportAssignMode,
} from '../../utils/musicImportLogic';
import { Modal } from '../common/Modal';

function formatDur(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const total = Math.round(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function MusicImportModal({
  initialItems,
  source,
  onClose,
}: {
  initialItems: DraftImportFile[];
  source?: 'whatsapp' | 'share' | 'files';
  onClose: () => void;
}) {
  const { state, mutate, lang, t } = useApp();
  const [items, setItems] = useState<DraftImportFile[]>(initialItems);
  const [batchFolderName, setBatchFolderName] = useState(() =>
    defaultBatchFolderName(source ?? 'files', new Date(), lang),
  );
  const [saving, setSaving] = useState(false);

  const isMulti = items.length > 1;
  const iosTip = isIosBrowser();

  const athletesByGroup = useMemo(() => {
    const map = new Map<string, typeof state.coachAthletes>();
    for (const g of state.coachGroups) {
      map.set(
        g.id,
        state.coachAthletes.filter((a) => a.groupIds.includes(g.id)).sort((a, b) => a.name.localeCompare(b.name)),
      );
    }
    map.set(
      'UNASSIGNED',
      state.coachAthletes.filter((a) => a.groupIds.length === 0).sort((a, b) => a.name.localeCompare(b.name)),
    );
    return map;
  }, [state.coachAthletes, state.coachGroups]);

  const updateItem = (idx: number, patch: Partial<DraftImportFile>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const handleGroupChange = (idx: number, groupId: string) => {
    const validIds = new Set((athletesByGroup.get(groupId) ?? []).map((a) => a.id));
    setItems((prev) => applyStickyGroupSelection(prev, idx, groupId, validIds));
  };

  const removeItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const canSave = items.length > 0 && !saving && (!isMulti || batchFolderName.trim().length > 0);

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const newTracks: CoachMusicTrack[] = [];
      const newFolders: CoachMusicFolder[] = [];
      const newAssignments: CoachMusicAssignment[] = [];

      let batchFolderId: string | null = null;
      if (isMulti) {
        batchFolderId = uid();
        newFolders.push({
          id: batchFolderId,
          name: batchFolderName.trim() || defaultBatchFolderName(source ?? 'files', new Date(), lang),
          tone: 'PH',
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }

      const existingOrderMap = new Map<string, number>();
      const nextOrderFor = (targetType: CoachMusicAssignment['targetType'], targetId: string) => {
        const key = `${targetType}:${targetId}`;
        if (!existingOrderMap.has(key)) {
          const maxExisting = state.coachMusicAssignments
            .filter((a) => a.targetType === targetType && a.targetId === targetId)
            .reduce((m, a) => Math.max(m, a.order), -1);
          existingOrderMap.set(key, maxExisting + 1);
        }
        const cur = existingOrderMap.get(key)!;
        existingOrderMap.set(key, cur + 1);
        return cur;
      };

      const athletesWithPrimary = new Set(
        state.coachMusicAssignments
          .filter((a) => a.targetType === 'GYMNAST' && !a.archived && a.isPrimary)
          .map((a) => a.targetId),
      );

      for (const draft of items) {
        const trackId = uid();
        let nativeFilePath = draft.nativeFilePath;

        if (draft.blob) {
          if (isAndroidApp()) {
            const ext = audioExtensionForMime(draft.mimeType, draft.filename);
            const base64 = await blobToBase64(draft.blob);
            nativeFilePath = await saveNativeAudioFile(trackId, ext, base64);
          } else {
            await saveAudioBlob(trackId, draft.blob);
          }
        }

        const track: CoachMusicTrack = {
          id: trackId,
          title: draft.title.trim() || draft.filename,
          mimeType: draft.mimeType || 'audio/mpeg',
          durationSeconds: draft.durationSeconds,
          sizeBytes: draft.sizeBytes,
          nativeFilePath,
          createdAt: nowIso,
        };
        newTracks.push(track);

        const baseTrim = {
          trimStartSec: 0,
          trimEndSec: track.durationSeconds,
          leadInSilenceSec: 0,
          archived: false,
          addedAt: nowIso,
        };

        // Multi-track imports always stay grouped inside the batch folder
        if (batchFolderId) {
          newAssignments.push({
            id: uid(),
            trackId,
            targetType: 'FOLDER',
            targetId: batchFolderId,
            order: nextOrderFor('FOLDER', batchFolderId),
            ...baseTrim,
          });
        }

        if (draft.assignMode === 'gymnast' && draft.athleteId) {
          const isPrimary = !athletesWithPrimary.has(draft.athleteId);
          if (isPrimary) athletesWithPrimary.add(draft.athleteId);
          newAssignments.push({
            id: uid(),
            trackId,
            targetType: 'GYMNAST',
            targetId: draft.athleteId,
            isPrimary,
            order: nextOrderFor('GYMNAST', draft.athleteId),
            ...baseTrim,
          });
        } else if (draft.assignMode === 'prepPlan' && draft.prepPlanId) {
          newAssignments.push({
            id: uid(),
            trackId,
            targetType: 'PREP_PLAN',
            targetId: draft.prepPlanId,
            order: nextOrderFor('PREP_PLAN', draft.prepPlanId),
            ...baseTrim,
          });
        } else if (!batchFolderId) {
          // Single track with "Folder only" -> create or reuse an "Imported" folder
          const existingImported = state.coachMusicFolders.find(
            (f) => f.name.toLowerCase() === (lang === 'it' ? 'importati' : 'imported'),
          );
          let singleFolderId = existingImported?.id;
          if (!singleFolderId) {
            singleFolderId = uid();
            newFolders.push({
              id: singleFolderId,
              name: lang === 'it' ? 'Importati' : 'Imported',
              tone: 'PH',
              createdAt: nowIso,
              updatedAt: nowIso,
            });
          }
          newAssignments.push({
            id: uid(),
            trackId,
            targetType: 'FOLDER',
            targetId: singleFolderId,
            order: nextOrderFor('FOLDER', singleFolderId),
            ...baseTrim,
          });
        }
      }

      mutate((prev) => ({
        ...prev,
        coachMusicTracks: [...prev.coachMusicTracks, ...newTracks],
        coachMusicFolders: [...prev.coachMusicFolders, ...newFolders],
        coachMusicAssignments: [...prev.coachMusicAssignments, ...newAssignments],
      }));
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={t.music.importTitle}
      tone="PH"
      wide
      onClose={onClose}
      footer={
        <div className="flex items-center justify-end gap-2">
          <button type="button" className="kh-btn pressable" onClick={onClose}>
            {t.common.cancel}
          </button>
          <button
            type="button"
            className="kh-btn pressable"
            data-variant="tone"
            data-tone="PH"
            disabled={!canSave}
            onClick={() => void handleSave()}
          >
            {t.music.saveImport.replace('{n}', String(items.length))}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {iosTip && (
          <p className="rounded-xl bg-inset px-3 py-2 text-xs font-semibold text-muted">
            {t.music.iosShareTip}
          </p>
        )}

        {isMulti && (
          <div className="kh-inner space-y-1.5 p-3">
            <label className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.06em] text-muted">
              <FolderPlus size={14} />
              <span>{t.music.batchFolderLabel}</span>
            </label>
            <input
              type="text"
              className="kh-input w-full"
              value={batchFolderName}
              onChange={(e) => setBatchFolderName(e.target.value)}
            />
          </div>
        )}

        <div className="space-y-3">
          {items.map((item, idx) => {
            const groupAthletes = item.groupId ? athletesByGroup.get(item.groupId) ?? [] : [];
            const modeChips: Array<{ id: ImportAssignMode; label: string }> = [
              { id: 'folder', label: t.music.assignFolderOnly },
              { id: 'gymnast', label: t.music.assignGymnast },
              { id: 'prepPlan', label: t.music.assignPrepPlan },
            ];
            return (
              <div key={item.tempId} className="kh-inner space-y-2.5 p-3">
                <div className="flex items-center gap-2">
                  <Music size={15} className="shrink-0 text-tone-accent" data-tone="PH" data-tone-ink />
                  <input
                    type="text"
                    aria-label={t.music.trackTitleLabel}
                    className="kh-input min-w-0 flex-1"
                    value={item.title}
                    onChange={(e) => updateItem(idx, { title: e.target.value })}
                  />
                  <span className="text-xs font-bold tabular-nums text-muted">
                    {formatDur(item.durationSeconds)}
                  </span>
                  {items.length > 1 && (
                    <button
                      type="button"
                      className="kh-btn pressable !px-2"
                      data-size="sm"
                      aria-label={t.common.delete}
                      onClick={() => removeItem(idx)}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {modeChips.map((chip) => {
                    const active = item.assignMode === chip.id;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        className="kh-chip pressable"
                        data-active={active ? 'true' : undefined}
                        data-tone="PH"
                        onClick={() => updateItem(idx, { assignMode: chip.id })}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>

                {item.assignMode === 'gymnast' && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <select
                      className="kh-input"
                      aria-label={t.music.pickGroup}
                      value={item.groupId}
                      onChange={(e) => handleGroupChange(idx, e.target.value)}
                    >
                      <option value="">{t.music.pickGroup}…</option>
                      {state.coachGroups.map((g) => (
                        <option key={g.id} value={g.id}>{g.name}</option>
                      ))}
                      <option value="UNASSIGNED">{t.music.unassignedGroup}</option>
                    </select>
                    <select
                      className="kh-input"
                      aria-label={t.music.pickGymnast}
                      value={item.athleteId}
                      disabled={!item.groupId}
                      onChange={(e) => updateItem(idx, { athleteId: e.target.value })}
                    >
                      <option value="">{t.music.pickGymnast}…</option>
                      {groupAthletes.map((a) => (
                        <option key={a.id} value={a.id}>{a.name}</option>
                      ))}
                    </select>
                  </div>
                )}

                {item.assignMode === 'prepPlan' && (
                  <select
                    className="kh-input w-full"
                    aria-label={t.music.pickPrepPlan}
                    value={item.prepPlanId}
                    onChange={(e) => updateItem(idx, { prepPlanId: e.target.value })}
                  >
                    <option value="">{t.music.pickPrepPlan}…</option>
                    {state.prepPlans.filter((p) => !p.isArchived).map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
