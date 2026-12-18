import { FolderPlus, Music, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  ackPendingNativeAudioImports,
  audioExtensionForMime,
  clearPendingPwaAudioImports,
  deleteTrackBinaries,
  isIosBrowser,
  saveAudioBlob,
  saveNativeAudioFile,
} from '../../storage/audioStore';
import type { CoachAthlete, CoachMusicAssignment, CoachMusicFolder, CoachMusicTrack } from '../../types';
import { isAndroidApp } from '../../utils/android';
import { blobToBase64 } from '../../utils/fileExport';
import { uid } from '../../utils/ids';
import { formatAudioDuration } from '../../utils/musicQueue';
import {
  applyStickyGroupSelection,
  defaultBatchFolderName,
  type DraftImportFile,
  type ImportAssignMode,
} from '../../utils/musicImportLogic';
import { useUnsavedGuard } from '../../utils/useUnsavedGuard';
import { ChipChoice } from '../common/Controls';
import { Modal } from '../common/Modal';
import { SearchSelectField } from '../common/SearchSelectField';

export function MusicImportModal({
  initialItems,
  source,
  pendingShare,
  onClose,
}: {
  initialItems: DraftImportFile[];
  source?: 'whatsapp' | 'share' | 'files';
  pendingShare?: 'pwa' | 'native';
  onClose: () => void;
}) {
  const { state, mutate, lang, t } = useApp();
  const [items, setItems] = useState<DraftImportFile[]>(initialItems);
  const [batchFolderName, setBatchFolderName] = useState(() =>
    defaultBatchFolderName(source ?? 'files', new Date(), lang),
  );
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const { dirty } = useUnsavedGuard({ items, batchFolderName });
  const isMulti = items.length > 1;
  const iosTip = isIosBrowser();

  const athletesByGroup = useMemo(() => {
    const map = new Map<string, CoachAthlete[]>();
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

  const handleCancelClose = async () => {
    if (pendingShare === 'pwa') {
      await clearPendingPwaAudioImports();
    } else if (pendingShare === 'native') {
      const discardPaths = initialItems
        .map((it) => it.nativeFilePath)
        .filter((p): p is string => Boolean(p));
      await ackPendingNativeAudioImports(initialItems.map((it) => it.tempId), discardPaths);
    }
    onClose();
  };

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    setSaveError(null);
    const writtenBinaries: Array<{ id: string; nativeFilePath?: string }> = [];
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
            writtenBinaries.push({ id: trackId, nativeFilePath });
          } else {
            await saveAudioBlob(trackId, draft.blob);
            writtenBinaries.push({ id: trackId });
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
            (f) => f.name.toLowerCase() === t.music.importedFolder.toLowerCase(),
          );
          let singleFolderId = existingImported?.id;
          if (!singleFolderId) {
            singleFolderId = uid();
            newFolders.push({
              id: singleFolderId,
              name: t.music.importedFolder,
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
      if (pendingShare === 'pwa') {
        await clearPendingPwaAudioImports();
      } else if (pendingShare === 'native') {
        const keptIds = new Set(items.map((it) => it.tempId));
        const discardPaths = initialItems
          .filter((it) => !keptIds.has(it.tempId) && Boolean(it.nativeFilePath))
          .map((it) => it.nativeFilePath!);
        await ackPendingNativeAudioImports(initialItems.map((it) => it.tempId), discardPaths);
      }
      onClose();
    } catch (error) {
      if (writtenBinaries.length > 0) {
        await deleteTrackBinaries(writtenBinaries);
      }
      const detail = error instanceof Error && error.message ? ` (${error.message})` : '';
      setSaveError(`${t.backup.exportError}${detail}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={t.music.importTitle}
      tone="PH"
      wide
      onClose={() => void handleCancelClose()}
      unsaved={{ dirty, onSave: () => void handleSave(), canSave }}
      footer={
        <div className="flex items-center justify-end gap-2">
          <button type="button" className="kh-btn pressable" onClick={() => void handleCancelClose()}>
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
        {saveError && (
          <div role="alert" className="rounded-xl border border-fail-border bg-fail p-2.5 text-xs font-bold text-fail-ink">
            {saveError}
          </div>
        )}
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
                    {formatAudioDuration(item.durationSeconds)}
                  </span>
                  {items.length > 1 && (
                    <button
                      type="button"
                      className="kh-mini-btn pressable !size-8"
                      aria-label={t.common.delete}
                      title={t.common.delete}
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
                        aria-pressed={active}
                        data-tone="PH"
                        onClick={() => updateItem(idx, { assignMode: chip.id })}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>

                {item.assignMode === 'gymnast' && (
                  <div className="space-y-2">
                    <ChipChoice
                      compact
                      value={item.groupId || undefined}
                      onChange={(id) => handleGroupChange(idx, id ?? '')}
                      label={t.music.pickGroup}
                      options={[
                        ...state.coachGroups.map((g) => ({ value: g.id, label: g.name, tone: g.tone })),
                        { value: 'UNASSIGNED', label: t.music.unassignedGroup },
                      ]}
                    />
                    <SearchSelectField
                      size="sm"
                      value={item.athleteId || undefined}
                      onChange={(id) => updateItem(idx, { athleteId: id ?? '' })}
                      placeholder={t.music.pickGymnast}
                      ariaLabel={t.music.pickGymnast}
                      disabled={!item.groupId}
                      options={groupAthletes.map((a) => ({ id: a.id, label: a.name }))}
                    />
                  </div>
                )}

                {item.assignMode === 'prepPlan' && (
                  <SearchSelectField
                    size="sm"
                    value={item.prepPlanId || undefined}
                    onChange={(id) => updateItem(idx, { prepPlanId: id ?? '' })}
                    placeholder={t.music.pickPrepPlan}
                    ariaLabel={t.music.pickPrepPlan}
                    options={state.prepPlans.filter((p) => !p.isArchived).map((p) => ({ id: p.id, label: p.name }))}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
