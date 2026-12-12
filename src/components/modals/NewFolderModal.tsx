import { Check, ChevronDown, Star } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { CoachMusicAssignment, CoachMusicFolder, PrepTone } from '../../types';
import { cn } from '../../utils/cn';
import { uid } from '../../utils/ids';
import { useUnsavedGuard } from '../../utils/useUnsavedGuard';
import { COACH_TONES } from '../../data/coachDefaults';
import { Collapse } from '../common/Collapse';
import { ColorSwatchPicker } from '../common/ColorSwatchPicker';
import { ChipChoice } from '../common/Controls';
import { Modal } from '../common/Modal';

const FOLDER_TONES: PrepTone[] = ['PH', ...COACH_TONES.filter((tn) => tn !== 'PH')];

export function NewFolderModal({
  folderId,
  onClose,
}: {
  folderId?: string;
  onClose: () => void;
}) {
  const { state, mutate, t } = useApp();
  const existing = folderId ? state.coachMusicFolders.find((f) => f.id === folderId) : undefined;

  const [name, setName] = useState(existing?.name ?? '');
  const [tone, setTone] = useState<PrepTone>(existing?.tone ?? 'PH');
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');
  const [selectedAssignmentIds, setSelectedAssignmentIds] = useState<Set<string>>(() => new Set());
  const [expandedAthletes, setExpandedAthletes] = useState<Set<string>>(() => new Set());

  const { dirty } = useUnsavedGuard({
    name,
    tone,
    selectedCount: selectedAssignmentIds.size,
    selectedList: [...selectedAssignmentIds].sort(),
  });

  const trackById = useMemo(
    () => new Map(state.coachMusicTracks.map((tr) => [tr.id, tr])),
    [state.coachMusicTracks],
  );

  // Gymnasts in the chosen group who have at least 1 active song
  const groupGymnastsWithSongs = useMemo(() => {
    if (!selectedGroupId) return [];
    const athletes = state.coachAthletes
      .filter((a) =>
        selectedGroupId === 'UNASSIGNED'
          ? a.groupIds.length === 0
          : a.groupIds.includes(selectedGroupId),
      )
      .sort((a, b) => a.name.localeCompare(b.name));

    return athletes
      .map((athlete) => {
        const songs = state.coachMusicAssignments
          .filter((a) => a.targetType === 'GYMNAST' && a.targetId === athlete.id && !a.archived && trackById.has(a.trackId))
          .sort((a, b) => a.order - b.order);
        const defaultSong = songs.find((s) => s.isPrimary) ?? songs[songs.length - 1];
        return { athlete, songs, defaultSong };
      })
      .filter((entry) => entry.songs.length > 0);
  }, [selectedGroupId, state.coachAthletes, state.coachMusicAssignments, trackById]);

  const toggleAthlete = (_athleteId: string, songs: CoachMusicAssignment[], defaultSong?: CoachMusicAssignment) => {
    setSelectedAssignmentIds((prev) => {
      const next = new Set(prev);
      const anyChecked = songs.some((s) => next.has(s.id));
      if (anyChecked) {
        for (const s of songs) next.delete(s.id);
      } else if (defaultSong) {
        next.add(defaultSong.id);
      }
      return next;
    });
  };

  const toggleSingleSong = (assignmentId: string) => {
    setSelectedAssignmentIds((prev) => {
      const next = new Set(prev);
      if (next.has(assignmentId)) next.delete(assignmentId);
      else next.add(assignmentId);
      return next;
    });
  };

  const selectAllInGroup = () => {
    setSelectedAssignmentIds((prev) => {
      const next = new Set(prev);
      for (const entry of groupGymnastsWithSongs) {
        if (entry.defaultSong) next.add(entry.defaultSong.id);
      }
      return next;
    });
  };

  const clearGroupSelection = () => {
    setSelectedAssignmentIds((prev) => {
      const next = new Set(prev);
      for (const entry of groupGymnastsWithSongs) {
        for (const s of entry.songs) next.delete(s.id);
      }
      return next;
    });
  };

  const handleSave = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const nowIso = new Date().toISOString();

    mutate((prev) => {
      const targetFolderId = existing ? existing.id : uid();
      const folder: CoachMusicFolder = {
        id: targetFolderId,
        name: trimmed,
        tone,
        createdAt: existing?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };
      const nextFolders = existing
        ? prev.coachMusicFolders.map((f) => (f.id === targetFolderId ? folder : f))
        : [...prev.coachMusicFolders, folder];

      let nextOrder = prev.coachMusicAssignments
        .filter((a) => a.targetType === 'FOLDER' && a.targetId === targetFolderId)
        .reduce((m, a) => Math.max(m, a.order), -1) + 1;

      const addedAssignments: CoachMusicAssignment[] = [];
      for (const sourceId of selectedAssignmentIds) {
        const src = prev.coachMusicAssignments.find((a) => a.id === sourceId);
        if (!src) continue;
        addedAssignments.push({
          id: uid(),
          trackId: src.trackId,
          targetType: 'FOLDER',
          targetId: targetFolderId,
          trimStartSec: src.trimStartSec,
          trimEndSec: src.trimEndSec,
          leadInSilenceSec: src.leadInSilenceSec,
          archived: false,
          order: nextOrder++,
          addedAt: nowIso,
        });
      }

      return {
        ...prev,
        coachMusicFolders: nextFolders,
        coachMusicAssignments: [...prev.coachMusicAssignments, ...addedAssignments],
      };
    });
    onClose();
  };

  return (
    <Modal
      title={existing ? t.music.editFolderTitle : t.music.newFolderTitle}
      tone={tone}
      onClose={onClose}
      unsaved={{ dirty, onSave: handleSave, canSave: Boolean(name.trim()) }}
      footer={
        <div className="flex items-center justify-end gap-2">
          <button type="button" className="kh-btn pressable" onClick={onClose}>
            {t.common.cancel}
          </button>
          <button
            type="button"
            className="kh-btn pressable"
            data-variant="tone"
            data-tone={tone}
            disabled={!name.trim()}
            onClick={handleSave}
          >
            {existing ? t.common.save : t.music.createFolder}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">
            {t.music.folderName}
          </label>
          <input
            type="text"
            className="kh-input w-full"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
        </div>

        <div className="space-y-1.5">
          <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">
            {t.music.folderTone}
          </span>
          <ColorSwatchPicker tones={FOLDER_TONES} value={tone} onChange={setTone} ariaLabel={t.music.folderTone} />
        </div>

        <div className="kh-inner space-y-2.5 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">
              {t.music.quickImportGroup}
            </span>
            {groupGymnastsWithSongs.length > 0 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  className="kh-chip pressable"
                  data-tone={tone}
                  onClick={selectAllInGroup}
                >
                  {t.music.selectAllGroup.replace('{n}', String(groupGymnastsWithSongs.length))}
                </button>
                <button
                  type="button"
                  className="kh-chip pressable"
                  onClick={clearGroupSelection}
                >
                  {t.music.clearGroupSelection}
                </button>
              </div>
            )}
          </div>

          <ChipChoice
            compact
            value={selectedGroupId || undefined}
            onChange={(id) => setSelectedGroupId(id ?? '')}
            label={t.music.pickGroup}
            options={[
              ...state.coachGroups.map((g) => ({ value: g.id, label: g.name, tone: g.tone })),
              { value: 'UNASSIGNED', label: t.music.unassignedGroup },
            ]}
          />

          {groupGymnastsWithSongs.length > 0 && (
            <div className="max-h-56 space-y-1.5 overflow-y-auto pt-1">
              {groupGymnastsWithSongs.map(({ athlete, songs, defaultSong }) => {
                const checkedCount = songs.filter((s) => selectedAssignmentIds.has(s.id)).length;
                const isExpanded = expandedAthletes.has(athlete.id);
                const multiSong = songs.length > 1;
                return (
                  <div key={athlete.id} className="rounded-xl border border-line bg-card px-2.5 py-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-line bg-inset text-ink"
                        data-tone={checkedCount > 0 ? tone : undefined}
                        onClick={() => toggleAthlete(athlete.id, songs, defaultSong)}
                        aria-label={athlete.name}
                      >
                        {checkedCount > 0 && <Check size={13} strokeWidth={2.6} />}
                      </button>
                      <button
                        type="button"
                        className="min-w-0 flex-1 text-left"
                        onClick={() => toggleAthlete(athlete.id, songs, defaultSong)}
                      >
                        <div className="truncate text-sm font-bold text-ink">{athlete.name}</div>
                        <div className="truncate text-[11px] font-semibold text-muted">
                          {defaultSong ? trackById.get(defaultSong.trackId)?.title : ''}
                          {multiSong ? ` (+${songs.length - 1})` : ''}
                        </div>
                      </button>
                      {multiSong && (
                        <button
                          type="button"
                          className="kh-mini-btn pressable !size-7"
                          aria-expanded={isExpanded}
                          aria-label={isExpanded ? t.common.collapse : t.common.expand}
                          title={isExpanded ? t.common.collapse : t.common.expand}
                          onClick={() =>
                            setExpandedAthletes((prev) => {
                              const next = new Set(prev);
                              if (next.has(athlete.id)) next.delete(athlete.id);
                              else next.add(athlete.id);
                              return next;
                            })
                          }
                        >
                          <ChevronDown
                            size={14}
                            className={cn('transition-transform duration-200', isExpanded && 'rotate-180')}
                            aria-hidden="true"
                          />
                        </button>
                      )}
                    </div>

                    {multiSong && (
                      <Collapse open={isExpanded}>
                        <div className="mt-2 space-y-1 border-t border-line pt-2 pl-6">
                          {songs.map((s) => {
                            const tr = trackById.get(s.trackId);
                            if (!tr) return null;
                            const checked = selectedAssignmentIds.has(s.id);
                            return (
                              <button
                                key={s.id}
                                type="button"
                                className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-xs font-semibold hover:bg-hover"
                                onClick={() => toggleSingleSong(s.id)}
                              >
                                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-line bg-inset">
                                  {checked && <Check size={11} strokeWidth={2.6} />}
                                </span>
                                <span className="min-w-0 flex-1 truncate text-ink">{tr.title}</span>
                                {s.isPrimary && <Star size={12} className="shrink-0 text-tone-accent" data-tone="PH" data-tone-ink />}
                              </button>
                            );
                          })}
                        </div>
                      </Collapse>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
