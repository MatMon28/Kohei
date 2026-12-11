import {
  Archive, Copy, Folder, FolderPlus, GripVertical, ListMusic, Music, Pencil, Play, Plus, RotateCcw, Star, Trash2, Upload, Users,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  deleteMusicAssignment,
  deleteMusicFolder,
  reorderMusicAssignments,
  setMusicAssignmentArchived,
  setPrimaryGymnastSong,
} from '../../context/actions';
import {
  restoreMusicAssignmentBundle,
  restoreMusicFolderBundle,
  snapshotMusicAssignmentDelete,
  snapshotMusicFolderDelete,
} from '../../context/coachUndoActions';
import { useCoachMusic } from '../../context/CoachMusicContext';
import { deleteTrackBinaries } from '../../storage/audioStore';
import type { CoachAthlete, CoachMusicAssignment, CoachMusicTrack } from '../../types';
import { effectiveDurationOf, formatAudioDuration } from '../../utils/musicQueue';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { usePointerReorder } from '../../utils/usePointerReorder';
import { ActionDock, type DockAction } from '../common/ActionDock';
import { Collapse } from '../common/Collapse';
import { FilterToggleButton, SearchInput } from '../common/Controls';
import { SwipeTabs } from '../common/SwipeTabs';
import { ExpandRow, StoredTile } from '../common/Tile';
import { patchCoachFilters, readUiState } from '../../storage/uiState';
import { getCoachTourPreview } from '../../data/coachTourPreview';
import { CoachInfoButton, CoachSpotlightTour, useCoachPageTour } from './CoachSpotlightTour';

type SectionFilter = 'ALL' | 'GYMNASTS' | 'PREP_PLANS' | 'FOLDERS';

function AssignmentRow({
  assignment,
  track,
  showMainStar,
  onPlay,
  onSetMain,
  onTrim,
  onCopy,
  onToggleArchive: _onToggleArchive,
  onDelete,
  dragHandle,
}: {
  assignment: CoachMusicAssignment;
  track: CoachMusicTrack;
  showMainStar?: boolean;
  onPlay: () => void;
  onSetMain?: () => void;
  onTrim: () => void;
  onCopy: () => void;
  onToggleArchive: () => void;
  onDelete: () => void;
  dragHandle?: React.ReactNode;
}) {
  const { t } = useApp();
  const effDur = effectiveDurationOf({
    trimStartSec: assignment.trimStartSec,
    trimEndSec: assignment.trimEndSec,
    leadInSilenceSec: assignment.leadInSilenceSec,
    durationSeconds: track.durationSeconds,
  });

  return (
    <div className="flex items-center gap-1.5 rounded-xl border border-line bg-inset px-2.5 py-2">
      {dragHandle}
      <button
        type="button"
        className="kh-btn pressable !px-2"
        data-size="sm"
        data-variant="tone"
        data-tone="PH"
        aria-label="Play"
        onClick={onPlay}
      >
        <Play size={13} />
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-xs font-extrabold text-ink">{track.title}</span>
          {showMainStar && assignment.isPrimary && (
            <span className="kh-tag shrink-0" data-tone="PH">
              {t.music.mainBadge}
            </span>
          )}
        </div>
        <div className="text-[11px] font-semibold tabular-nums text-muted">
          {formatAudioDuration(effDur)}
          {assignment.leadInSilenceSec > 0 ? ` · +${assignment.leadInSilenceSec}s` : ''}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {showMainStar && !assignment.archived && onSetMain && (
          <button
            type="button"
            className="kh-btn pressable !px-1.5"
            data-size="sm"
            title={t.music.setMain}
            aria-label={t.music.setMain}
            onClick={onSetMain}
          >
            <Star size={13} fill={assignment.isPrimary ? 'currentColor' : 'none'} />
          </button>
        )}
        <button
          type="button"
          className="kh-btn pressable !px-1.5"
          data-size="sm"
          title={t.common.edit}
          aria-label={t.common.edit}
          onClick={onTrim}
        >
          <Pencil size={13} />
        </button>
        <button
          type="button"
          className="kh-btn pressable !px-1.5"
          data-size="sm"
          title={t.music.copyLink}
          aria-label={t.music.copyLink}
          onClick={onCopy}
        >
          <Copy size={13} />
        </button>
        <button
          type="button"
          className="kh-btn pressable !px-1.5"
          data-size="sm"
          title={t.music.deleteTrack}
          aria-label={t.music.deleteTrack}
          onClick={onDelete}
        >
          <Trash2 size={13} />
        </button>
      </div>
    </div>
  );
}

function ReorderableAssignmentList({
  targetType,
  targetId,
  assignments,
  trackById,
  onPlay,
  onTrim,
  onCopy,
  onToggleArchive,
  onDelete,
}: {
  targetType: 'PREP_PLAN' | 'FOLDER';
  targetId: string;
  assignments: CoachMusicAssignment[];
  trackById: Map<string, CoachMusicTrack>;
  onPlay: (assignmentId: string) => void;
  onTrim: (assignmentId: string) => void;
  onCopy: (assignmentId: string) => void;
  onToggleArchive: (assignmentId: string, archived: boolean) => void;
  onDelete: (assignmentId: string) => void;
}) {
  const { mutate } = useApp();
  const { dragIndex, getHandleProps, getRowDragProps, registerRow } = usePointerReorder(
    assignments.length,
    (from, to) => {
      const ids = assignments.map((a) => a.id);
      const [moved] = ids.splice(from, 1);
      if (!moved) return;
      ids.splice(to, 0, moved);
      mutate((prev) => reorderMusicAssignments(prev, targetType, targetId, ids));
    },
  );

  return (
    <div className="space-y-1.5">
      {assignments.map((a, idx) => {
        const track = trackById.get(a.trackId);
        if (!track) return null;
        return (
          <div
            key={a.id}
            ref={registerRow(idx)}
            {...getRowDragProps(idx)}
            className={dragIndex === idx ? 'opacity-70' : undefined}
          >
            <AssignmentRow
              assignment={a}
              track={track}
              onPlay={() => onPlay(a.id)}
              onTrim={() => onTrim(a.id)}
              onCopy={() => onCopy(a.id)}
              onToggleArchive={() => onToggleArchive(a.id, !a.archived)}
              onDelete={() => onDelete(a.id)}
              dragHandle={
                assignments.length > 1 ? (
                  <button
                    type="button"
                    className="cursor-grab touch-none text-muted"
                    aria-label="Reorder"
                    {...getHandleProps(idx)}
                  >
                    <GripVertical size={14} />
                  </button>
                ) : undefined
              }
            />
          </div>
        );
      })}
    </div>
  );
}

export function CoachMusicView() {
  const { state, mutate, openModal, confirm, lang, t } = useApp();
  const { open: tourOpen, startTour, closeTour } = useCoachPageTour('music');
  const { currentItem, stop, playGymnast, playPrepPlan, playFolder, openImportWithFiles } = useCoachMusic();

  const [query, setQuery] = useState(() => readUiState().coachFilters?.music?.query ?? '');
  const [section, setSection] = useState<SectionFilter>(() => (readUiState().coachFilters?.music?.section as SectionFilter) ?? 'ALL');
  const [groupFilter, setGroupFilter] = useState<string>(() => readUiState().coachFilters?.music?.groupFilter ?? 'ALL');
  const [showArchived, setShowArchived] = useState(() => readUiState().coachFilters?.music?.showArchived ?? false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const persistMusicFilters = (next: { query?: string; section?: SectionFilter; groupFilter?: string; showArchived?: boolean }) => {
    patchCoachFilters('music', {
      query: next.query ?? query,
      section: next.section ?? section,
      groupFilter: next.groupFilter ?? groupFilter,
      showArchived: next.showArchived ?? showArchived,
    });
  };
  const [draggingFiles, setDraggingFiles] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [openAthletes, setOpenAthletes] = useState<Record<string, boolean>>({});
  const [openArchivedStrip, setOpenArchivedStrip] = useState<Record<string, boolean>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  const trackById = useMemo(
    () => new Map(state.coachMusicTracks.map((tr) => [tr.id, tr])),
    [state.coachMusicTracks],
  );
  const groupById = useMemo(
    () => new Map(state.coachGroups.map((g) => [g.id, g])),
    [state.coachGroups],
  );

  const q = query.trim().toLowerCase();

  const handleDeleteAssignment = async (assignmentId: string) => {
    const title = trackById.get(
      state.coachMusicAssignments.find((a) => a.id === assignmentId)?.trackId ?? '',
    )?.title;
    if (!(await confirm({ title: t.confirm.deleteTitle, message: title, danger: true }))) return;
    if (currentItem?.assignmentId === assignmentId) stop();
    const { state: nextState, orphanedTracks } = deleteMusicAssignment(state, assignmentId);
    const snap = snapshotMusicAssignmentDelete(state, assignmentId, orphanedTracks);
    mutate(() => nextState);
    if (!snap) return;
    offerRemovalUndo(
      () => {
        mutate((s) => restoreMusicAssignmentBundle(s, snap));
      },
      {
        label: title,
        onExpire: () => {
          if (orphanedTracks.length > 0) void deleteTrackBinaries(orphanedTracks);
        },
      },
    );
  };

  const handleDeleteFolder = async (folderId: string) => {
    const folderName = state.coachMusicFolders.find((f) => f.id === folderId)?.name;
    if (!(await confirm({ title: t.confirm.deleteTitle, message: folderName, danger: true }))) return;
    const { state: nextState, orphanedTracks } = deleteMusicFolder(state, folderId);
    const snap = snapshotMusicFolderDelete(state, folderId, orphanedTracks);
    mutate(() => nextState);
    if (!snap) return;
    offerRemovalUndo(
      () => {
        mutate((s) => restoreMusicFolderBundle(s, snap));
      },
      {
        label: folderName,
        onExpire: () => {
          if (orphanedTracks.length > 0) void deleteTrackBinaries(orphanedTracks);
        },
      },
    );
  };

  // Group assignments by Gymnast
  const gymnastGroups = useMemo(() => {
    const assignmentsByAth = new Map<string, CoachMusicAssignment[]>();
    for (const a of state.coachMusicAssignments) {
      if (a.targetType !== 'GYMNAST' || !trackById.has(a.trackId)) continue;
      const list = assignmentsByAth.get(a.targetId) ?? [];
      list.push(a);
      assignmentsByAth.set(a.targetId, list);
    }

    const groupsToRender: Array<{ id: string; name: string; tone: string; athletes: CoachAthlete[] }> = [];
    for (const g of state.coachGroups) {
      if (groupFilter !== 'ALL' && groupFilter !== g.id) continue;
      const members = state.coachAthletes
        .filter((a) => a.groupIds.includes(g.id))
        .sort((a, b) => a.name.localeCompare(b.name));
      groupsToRender.push({ id: g.id, name: g.name, tone: g.tone, athletes: members });
    }
    if (groupFilter === 'ALL' || groupFilter === 'UNASSIGNED') {
      const unassigned = state.coachAthletes
        .filter((a) => a.groupIds.length === 0)
        .sort((a, b) => a.name.localeCompare(b.name));
      if (unassigned.length > 0) {
        groupsToRender.push({
          id: 'UNASSIGNED',
          name: t.music.unassignedGroup,
          tone: 'NEUTRAL',
          athletes: unassigned,
        });
      }
    }

    return groupsToRender
      .map((grp) => {
        const matchedAthletes = grp.athletes
          .map((ath) => {
            const all = [...(assignmentsByAth.get(ath.id) ?? [])].sort((a, b) => a.order - b.order);
            const filtered = all.filter((a) => {
              if (!showArchived && a.archived) return false;
              if (!q) return true;
              const tr = trackById.get(a.trackId);
              const hay = `${tr?.title ?? ''} ${ath.name} ${grp.name}`.toLowerCase();
              return hay.includes(q);
            });
            const active = filtered.filter((a) => !a.archived);
            const archived = all.filter((a) => a.archived);
            return { athlete: ath, active, archived, totalVisible: active.length + (showArchived ? archived.length : 0) };
          })
          .filter((entry) => entry.active.length > 0 || (showArchived && entry.archived.length > 0) || (!q && entry.archived.length > 0));
        return { ...grp, athletes: matchedAthletes };
      })
      .filter((grp) => grp.athletes.length > 0);
  }, [groupFilter, q, showArchived, state.coachAthletes, state.coachGroups, state.coachMusicAssignments, t.music.unassignedGroup, trackById]);

  // Prep Plans with music
  const prepPlanEntries = useMemo(() => {
    const byPlan = new Map<string, CoachMusicAssignment[]>();
    for (const a of state.coachMusicAssignments) {
      if (a.targetType !== 'PREP_PLAN' || !trackById.has(a.trackId)) continue;
      const list = byPlan.get(a.targetId) ?? [];
      list.push(a);
      byPlan.set(a.targetId, list);
    }

    return state.prepPlans
      .filter((p) => !p.isArchived)
      .map((plan) => {
        const all = [...(byPlan.get(plan.id) ?? [])].sort((a, b) => a.order - b.order);
        const matchesPlan = !q || plan.name.toLowerCase().includes(q);
        const active = all.filter((a) => {
          if (a.archived) return false;
          if (!q || matchesPlan) return true;
          return (trackById.get(a.trackId)?.title.toLowerCase() ?? '').includes(q);
        });
        const archived = all.filter((a) => a.archived);
        const totalDur = active.reduce((sum, a) => {
          const tr = trackById.get(a.trackId);
          return sum + (tr ? effectiveDurationOf({ ...a, durationSeconds: tr.durationSeconds }) : 0);
        }, 0);
        return { plan, active, archived, totalDur, hasAny: all.length > 0 };
      })
      .filter((entry) => entry.hasAny && (entry.active.length > 0 || (showArchived && entry.archived.length > 0) || !q));
  }, [state.prepPlans, q, showArchived, state.coachMusicAssignments, trackById]);

  // Folders
  const folderEntries = useMemo(() => {
    const byFolder = new Map<string, CoachMusicAssignment[]>();
    for (const a of state.coachMusicAssignments) {
      if (a.targetType !== 'FOLDER' || !trackById.has(a.trackId)) continue;
      const list = byFolder.get(a.targetId) ?? [];
      list.push(a);
      byFolder.set(a.targetId, list);
    }
    return state.coachMusicFolders
      .map((folder) => {
        const all = [...(byFolder.get(folder.id) ?? [])].sort((a, b) => a.order - b.order);
        const matchesFolder = !q || folder.name.toLowerCase().includes(q);
        const active = all.filter((a) => {
          if (a.archived) return false;
          if (!q || matchesFolder) return true;
          return (trackById.get(a.trackId)?.title.toLowerCase() ?? '').includes(q);
        });
        const archived = all.filter((a) => a.archived);
        const totalDur = active.reduce((sum, a) => {
          const tr = trackById.get(a.trackId);
          return sum + (tr ? effectiveDurationOf({ ...a, durationSeconds: tr.durationSeconds }) : 0);
        }, 0);
        return { folder, active, archived, totalDur };
      })
      .filter((entry) => !q || entry.active.length > 0 || entry.folder.name.toLowerCase().includes(q));
  }, [q, state.coachMusicAssignments, state.coachMusicFolders, trackById]);

  const dockActions: DockAction[] = [
    {
      id: 'import-audio',
      icon: <Upload size={19} />,
      label: t.music.importAction,
      tone: 'PH',
      onClick: () => fileInputRef.current?.click(),
    },
    {
      id: 'new-folder',
      icon: <FolderPlus size={19} />,
      label: t.music.newFolderAction,
      tone: 'FX',
      onClick: () => openModal({ type: 'musicNewFolder' }),
    },
    {
      id: 'music-bundle',
      icon: <Archive size={19} />,
      label: t.music.bundleAction,
      tone: 'SR',
      onClick: () => openModal({ type: 'musicBundle' }),
    },
  ];

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length > 0) await openImportWithFiles(files, 'files');
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDraggingFiles(false);
    const files = Array.from(e.dataTransfer.files ?? []).filter(
      (f) => f.type.startsWith('audio/') || /\.(mp3|m4a|wav|ogg|aac|opus|flac|webm)$/i.test(f.name),
    );
    if (files.length > 0) await openImportWithFiles(files, 'files');
  };

  const hasAnyMusic = state.coachMusicTracks.length > 0 || state.coachMusicFolders.length > 0;
  const hasActiveFilters = Boolean(query.trim() || groupFilter !== 'ALL' || showArchived);
  const resetFilters = () => {
    setQuery('');
    setGroupFilter('ALL');
    setShowArchived(false);
    persistMusicFilters({ query: '', groupFilter: 'ALL', showArchived: false });
  };

  const musicTourPreview = useMemo(() => (tourOpen && !hasAnyMusic ? getCoachTourPreview(lang) : null), [tourOpen, hasAnyMusic, lang]);

  return (
    <div
      className={`space-y-4 ${draggingFiles ? 'rounded-2xl ring-2 ring-tone-border' : ''}`}
      data-tone={draggingFiles ? 'PH' : undefined}
      onDragOver={(e) => { e.preventDefault(); setDraggingFiles(true); }}
      onDragLeave={() => setDraggingFiles(false)}
      onDrop={(e) => void handleDrop(e)}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac,.opus"
        className="hidden"
        onChange={(e) => void handleFilePick(e)}
      />

      <div className="relative" data-tour-id={hasAnyMusic ? 'coach-music-list' : undefined}>
        <div className="absolute right-0 top-0.5 z-10">
          <CoachInfoButton onClick={startTour} label={t.coach.tour.infoBtn} />
        </div>
        <SwipeTabs
          value={section}
          onChange={(next) => { setSection(next); persistMusicFilters({ section: next }); }}
          label={t.music.title}
          pillClassName="mb-3 mr-10"
          options={[
            { value: 'ALL', label: t.music.sectionAll },
            { value: 'GYMNASTS', label: t.music.sectionGymnasts },
            { value: 'PREP_PLANS', label: t.music.sectionPrepPlans },
            { value: 'FOLDERS', label: t.music.sectionFolders },
          ]}
          between={
            <div className="mb-3 space-y-3" data-no-swipe>
              <div className="space-y-2" data-tour-id="coach-music-search">
                <div className="flex items-center gap-2">
                  <SearchInput
                    className="flex-1"
                    placeholder={t.music.searchPlaceholder}
                    value={query}
                    onChange={(v) => { setQuery(v); persistMusicFilters({ query: v }); }}
                  />
                  {hasActiveFilters && (
                    <button
                      type="button"
                      className="kh-icon-btn pressable"
                      onClick={resetFilters}
                      aria-label={t.common.resetFilters}
                      title={t.common.resetFilters}
                    >
                      <RotateCcw size={16} />
                    </button>
                  )}
                  <FilterToggleButton
                    open={filtersOpen}
                    onToggle={() => setFiltersOpen((v) => !v)}
                    label={t.common.filters}
                  />
                </div>

                <Collapse open={filtersOpen}>
                  <div className="kh-card space-y-2.5 p-3">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                        aria-pressed={groupFilter === 'ALL'}
                        onClick={() => { setGroupFilter('ALL'); persistMusicFilters({ groupFilter: 'ALL' }); }}
                      >
                        {t.music.allGroups}
                      </button>
                      {state.coachGroups.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          data-tone={g.tone}
                          className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                          aria-pressed={groupFilter === g.id}
                          onClick={() => {
                            const next = groupFilter === g.id ? 'ALL' : g.id;
                            setGroupFilter(next);
                            persistMusicFilters({ groupFilter: next });
                          }}
                        >
                          {g.name}
                        </button>
                      ))}
                      <button
                        type="button"
                        className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                        aria-pressed={groupFilter === 'UNASSIGNED'}
                        onClick={() => {
                          const next = groupFilter === 'UNASSIGNED' ? 'ALL' : 'UNASSIGNED';
                          setGroupFilter(next);
                          persistMusicFilters({ groupFilter: next });
                        }}
                      >
                        {t.music.unassignedGroup}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        className="kh-chip pressable"
                        data-tone="PH"
                        aria-pressed={showArchived}
                        onClick={() => { const next = !showArchived; setShowArchived(next); persistMusicFilters({ showArchived: next }); }}
                      >
                        <Archive size={12} />
                        <span>{t.music.showArchived}</span>
                      </button>
                    </div>
                  </div>
                </Collapse>
              </div>

              {!hasAnyMusic && (
                <div className="kh-card space-y-3 p-6 text-center">
                  <Music size={28} className="mx-auto text-tone-accent" data-tone="PH" />
                  <div className="text-sm font-extrabold text-ink">{t.music.noSongsYet}</div>
                  <p className="text-xs font-semibold text-muted">{t.music.dropHint}</p>
                  <button
                    type="button"
                    className="kh-btn pressable"
                    data-variant="tone"
                    data-tone="PH"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload size={15} />
                    <span>{t.music.importAction}</span>
                  </button>
                </div>
              )}
            </div>
          }
          renderPane={(tab) => (
            <div className="space-y-4">
              {/* 1. Gymnasts (subdivided by Group + Unassigned) */}
              {(tab === 'ALL' || tab === 'GYMNASTS') && gymnastGroups.length > 0 && (
        <StoredTile
          id="coach-music-gymnasts"
          tileKey="coach-music:gymnasts"
          tone="FX"
          icon={<Users size={18} />}
          code="GYM"
          label={t.music.sectionGymnasts}
          summary={`${gymnastGroups.reduce((sum, g) => sum + g.athletes.length, 0)}`}
        >
          <div className="space-y-2.5">
            {gymnastGroups.map((grp) => {
              const gOpen = openGroups[grp.id] ?? true;
              return (
                <ExpandRow
                  key={grp.id}
                  open={gOpen}
                  onToggle={() => setOpenGroups((p) => ({ ...p, [grp.id]: !gOpen }))}
                  header={
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-tone-accent" data-tone={grp.tone} />
                      <span className="text-sm font-extrabold text-ink">{grp.name}</span>
                      <span className="text-xs font-bold text-muted">({grp.athletes.length})</span>
                    </div>
                  }
                >
                  <div className="space-y-2">
                    {grp.athletes.map(({ athlete, active, archived }) => {
                      const aKey = `${grp.id}:${athlete.id}`;
                      const aOpen = openAthletes[aKey] ?? false;
                      const archOpen = openArchivedStrip[aKey] ?? false;
                      const primary = active.find((s) => s.isPrimary) ?? active[0];
                      return (
                        <ExpandRow
                          key={aKey}
                          open={aOpen}
                          onToggle={() => setOpenAthletes((p) => ({ ...p, [aKey]: !aOpen }))}
                          header={
                            <div className="min-w-0">
                              <div className="truncate text-sm font-bold text-ink">{athlete.name}</div>
                              <div className="truncate text-[11px] font-semibold text-muted">
                                {primary ? trackById.get(primary.trackId)?.title : t.music.archivedCount.replace('{n}', String(archived.length))}
                              </div>
                            </div>
                          }
                          trailing={
                            primary ? (
                              <button
                                type="button"
                                className="kh-btn pressable !px-2"
                                data-size="sm"
                                data-variant="tone"
                                data-tone="PH"
                                onClick={() => playGymnast(athlete.id, grp.id, primary.id)}
                                aria-label="Play"
                              >
                                <Play size={13} />
                              </button>
                            ) : undefined
                          }
                        >
                          <div className="space-y-1.5">
                            {active.map((a) => {
                              const tr = trackById.get(a.trackId);
                              if (!tr) return null;
                              return (
                                <AssignmentRow
                                  key={a.id}
                                  assignment={a}
                                  track={tr}
                                  showMainStar={active.length >= 2}
                                  onPlay={() => playGymnast(athlete.id, grp.id, a.id)}
                                  onSetMain={() => mutate((prev) => setPrimaryGymnastSong(prev, athlete.id, a.id))}
                                  onTrim={() => openModal({ type: 'musicTrim', assignmentId: a.id })}
                                  onCopy={() => openModal({ type: 'musicCopy', sourceAssignmentId: a.id })}
                                  onToggleArchive={() => mutate((prev) => setMusicAssignmentArchived(prev, a.id, true))}
                                  onDelete={() => handleDeleteAssignment(a.id)}
                                />
                              );
                            })}

                            {archived.length > 0 && (
                              <div className="pt-1">
                                <button
                                  type="button"
                                  className="kh-chip pressable"
                                  data-tone="PH"
                                  aria-pressed={archOpen}
                                  onClick={() => setOpenArchivedStrip((p) => ({ ...p, [aKey]: !archOpen }))}
                                >
                                  <Archive size={12} />
                                  <span>{t.music.archivedCount.replace('{n}', String(archived.length))}</span>
                                </button>
                                <Collapse open={archOpen}>
                                  <div className="mt-1.5 space-y-1.5">
                                    {archived.map((a) => {
                                      const tr = trackById.get(a.trackId);
                                      if (!tr) return null;
                                      return (
                                        <AssignmentRow
                                          key={a.id}
                                          assignment={a}
                                          track={tr}
                                          onPlay={() => playGymnast(athlete.id, grp.id, a.id)}
                                          onTrim={() => openModal({ type: 'musicTrim', assignmentId: a.id })}
                                          onCopy={() => openModal({ type: 'musicCopy', sourceAssignmentId: a.id })}
                                          onToggleArchive={() => mutate((prev) => setMusicAssignmentArchived(prev, a.id, false))}
                                          onDelete={() => handleDeleteAssignment(a.id)}
                                        />
                                      );
                                    })}
                                  </div>
                                </Collapse>
                              </div>
                            )}
                          </div>
                        </ExpandRow>
                      );
                    })}
                  </div>
                </ExpandRow>
              );
            })}
          </div>
        </StoredTile>
      )}

      {/* 2. Prep Plans */}
      {(tab === 'ALL' || tab === 'PREP_PLANS') && prepPlanEntries.length > 0 && (
        <StoredTile
          id="coach-music-prep"
          tileKey="coach-music:prep"
          tone="COND"
          icon={<ListMusic size={18} />}
          code="PREP"
          label={t.music.sectionPrepPlans}
          summary={`${prepPlanEntries.length}`}
        >
          <div className="space-y-2.5">
            {prepPlanEntries.map(({ plan, active, archived, totalDur }) => {
              const pKey = `prep:${plan.id}`;
              const pOpen = openGroups[pKey] ?? false;
              const archOpen = openArchivedStrip[pKey] ?? false;
              const groupNames = (plan.groupIds ?? []).map((gid) => groupById.get(gid)?.name).filter(Boolean);
              return (
                <ExpandRow
                  key={plan.id}
                  open={pOpen}
                  onToggle={() => setOpenGroups((p) => ({ ...p, [pKey]: !pOpen }))}
                  header={
                    <div className="min-w-0">
                      <div className="truncate text-sm font-extrabold text-ink">{plan.name}</div>
                      <div className="truncate text-[11px] font-semibold text-muted">
                        {t.music.songsCount.replace('{n}', String(active.length))} · {formatAudioDuration(totalDur)}
                        {groupNames.length ? ` · ${groupNames.join(', ')}` : ''}
                      </div>
                    </div>
                  }
                  trailing={
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        className="kh-btn pressable !px-2"
                        data-size="sm"
                        title={t.music.addSong}
                        onClick={() => openModal({ type: 'musicAddSong', targetType: 'PREP_PLAN', targetId: plan.id })}
                      >
                        <Plus size={13} />
                      </button>
                      {active.length > 0 && (
                        <button
                          type="button"
                          className="kh-btn pressable !px-2"
                          data-size="sm"
                          data-variant="tone"
                          data-tone="PH"
                          aria-label="Play"
                          onClick={() => playPrepPlan(plan.id)}
                        >
                          <Play size={13} />
                        </button>
                      )}
                    </div>
                  }
                >
                  <div className="space-y-2">
                    <ReorderableAssignmentList
                      targetType="PREP_PLAN"
                      targetId={plan.id}
                      assignments={active}
                      trackById={trackById}
                      onPlay={(aid) => playPrepPlan(plan.id, aid)}
                      onTrim={(aid) => openModal({ type: 'musicTrim', assignmentId: aid })}
                      onCopy={(aid) => openModal({ type: 'musicCopy', sourceAssignmentId: aid })}
                      onToggleArchive={(aid, arch) => mutate((prev) => setMusicAssignmentArchived(prev, aid, arch))}
                      onDelete={handleDeleteAssignment}
                    />
                    {archived.length > 0 && (
                      <div className="pt-1">
                        <button
                          type="button"
                          className="kh-chip pressable"
                          data-tone="PH"
                          aria-pressed={archOpen}
                          onClick={() => setOpenArchivedStrip((p) => ({ ...p, [pKey]: !archOpen }))}
                        >
                          <Archive size={12} />
                          <span>{t.music.archivedCount.replace('{n}', String(archived.length))}</span>
                        </button>
                        <Collapse open={archOpen}>
                          <div className="mt-1.5 space-y-1.5">
                            {archived.map((a) => {
                              const tr = trackById.get(a.trackId);
                              if (!tr) return null;
                              return (
                                <AssignmentRow
                                  key={a.id}
                                  assignment={a}
                                  track={tr}
                                  onPlay={() => playPrepPlan(plan.id, a.id)}
                                  onTrim={() => openModal({ type: 'musicTrim', assignmentId: a.id })}
                                  onCopy={() => openModal({ type: 'musicCopy', sourceAssignmentId: a.id })}
                                  onToggleArchive={() => mutate((prev) => setMusicAssignmentArchived(prev, a.id, false))}
                                  onDelete={() => handleDeleteAssignment(a.id)}
                                />
                              );
                            })}
                          </div>
                        </Collapse>
                      </div>
                    )}
                  </div>
                </ExpandRow>
              );
            })}
          </div>
        </StoredTile>
      )}

      {/* 3. Folders (Manual & Imported) */}
      {(tab === 'ALL' || tab === 'FOLDERS') && (
        <StoredTile
          id="coach-music-folders"
          tileKey="coach-music:folders"
          tone="PH"
          icon={<Folder size={18} />}
          code="DIR"
          label={t.music.sectionFolders}
          summary={`${folderEntries.length}`}
          onAdd={() => openModal({ type: 'musicNewFolder' })}
          addLabel={t.music.newFolderAction}
        >
          {folderEntries.length === 0 ? (
            <p className="py-3 text-center text-xs font-semibold text-muted">{t.music.noSongsYet}</p>
          ) : (
            <div className="space-y-2.5">
              {folderEntries.map(({ folder, active, totalDur }) => {
                const fKey = `folder:${folder.id}`;
                const fOpen = openGroups[fKey] ?? false;
                return (
                  <ExpandRow
                    key={folder.id}
                    open={fOpen}
                    onToggle={() => setOpenGroups((p) => ({ ...p, [fKey]: !fOpen }))}
                    header={
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-tone-accent" data-tone={folder.tone} />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-extrabold text-ink">{folder.name}</div>
                          <div className="text-[11px] font-semibold text-muted">
                            {t.music.songsCount.replace('{n}', String(active.length))} · {formatAudioDuration(totalDur)}
                          </div>
                        </div>
                      </div>
                    }
                    trailing={active.length > 0 ? (
                      <button
                        type="button"
                        className="kh-btn pressable !px-2"
                        data-size="sm"
                        data-variant="tone"
                        data-tone="PH"
                        aria-label="Play"
                        onClick={() => playFolder(folder.id)}
                      >
                        <Play size={13} />
                      </button>
                    ) : undefined}
                  >
                    <div className="space-y-2.5">
                      <ReorderableAssignmentList
                        targetType="FOLDER"
                        targetId={folder.id}
                        assignments={active}
                        trackById={trackById}
                        onPlay={(aid) => playFolder(folder.id, aid)}
                        onTrim={(aid) => openModal({ type: 'musicTrim', assignmentId: aid })}
                        onCopy={(aid) => openModal({ type: 'musicCopy', sourceAssignmentId: aid })}
                        onToggleArchive={(aid, arch) => mutate((prev) => setMusicAssignmentArchived(prev, aid, arch))}
                        onDelete={handleDeleteAssignment}
                      />
                      <div className="flex items-center justify-end gap-0.5 border-t border-line pt-2">
                        <button
                          type="button"
                          className="kh-mini-btn pressable"
                          aria-label={t.music.addSong}
                          title={t.music.addSong}
                          onClick={() => openModal({ type: 'musicAddSong', targetType: 'FOLDER', targetId: folder.id })}
                        >
                          <Plus size={15} />
                        </button>
                        <button
                          type="button"
                          className="kh-mini-btn pressable"
                          aria-label={t.music.editFolderTitle}
                          title={t.music.editFolderTitle}
                          onClick={() => openModal({ type: 'musicNewFolder', folderId: folder.id })}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          className="kh-mini-btn pressable"
                          aria-label={t.common.delete}
                          title={t.common.delete}
                          onClick={() => handleDeleteFolder(folder.id)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  </ExpandRow>
                );
              })}
            </div>
          )}
        </StoredTile>
      )}
            </div>
          )}
        />
      </div>

      {musicTourPreview && (
        <div className="kh-card space-y-2 p-3 opacity-90 pointer-events-none" data-tone="PH" data-tour-id="coach-music-list" aria-hidden="true">
          <div className="text-xs font-extrabold text-ink">{musicTourPreview.athletes[0].name}</div>
          <div className="text-[11px] font-semibold text-muted">{musicTourPreview.musicSampleTitle} · 1:30</div>
        </div>
      )}

      <ActionDock tab="music" label={t.music.title} actions={dockActions} />
      <CoachSpotlightTour
        tab="music"
        open={tourOpen}
        onClose={closeTour}
        steps={[
          { targetId: 'coach-music-search', title: t.coach.tour.music.searchTitle, body: t.coach.tour.music.searchBody },
        ]}
      />
    </div>
  );
}
