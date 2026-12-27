import {
  Archive, Folder, FolderPlus, Music, Pencil, Play, Plus, RotateCcw, Trash2, Upload,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  deleteMusicAssignment,
  deleteMusicFolder,
  setMusicAssignmentArchived,
} from '../../context/actions';
import {
  restoreMusicAssignmentBundle,
  restoreMusicFolderBundle,
  snapshotMusicAssignmentDelete,
  snapshotMusicFolderDelete,
} from '../../context/coachUndoActions';
import { useCoachMusic } from '../../context/CoachMusicContext';
import { deleteTrackBinaries } from '../../storage/audioStore';
import type { CoachAthlete, CoachMusicAssignment } from '../../types';
import { isGroupArchived, orderGroupAthletes } from '../../utils/coachGroups';
import { effectiveDurationOf, formatAudioDuration } from '../../utils/musicQueue';
import { fmt, matches } from '../../utils/search';
import { computeTileGridSpans, useExpandedTileSet } from '../../utils/tileGrid';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { ActionDock, type DockAction } from '../common/ActionDock';
import { Collapse } from '../common/Collapse';
import { FilterToggleButton, SearchInput } from '../common/Controls';
import { SwipeTabs } from '../common/SwipeTabs';
import { EmptyHint, ExpandRow, StoredTile } from '../common/Tile';
import { patchCoachFilters, readUiState } from '../../storage/uiState';
import { getCoachTourPreview } from '../../data/coachTourPreview';
import { GymnastMusicSection, MusicGroupChips, PrepPlanMusicSection, ReorderableAssignmentList } from './CoachMusicParts';
import { CoachSpotlightTour, useCoachPageTour } from './CoachSpotlightTour';

type SectionFilter = 'ALL' | 'GYMNASTS' | 'PREP_PLANS' | 'FOLDERS';

const MUSIC_SECTION_TILE_KEYS = ['coach-music:gymnasts', 'coach-music:prep', 'coach-music:folders'] as const;

export function CoachMusicView() {
  const { state, mutate, openModal, confirm, lang, t } = useApp();
  const { open: tourOpen, closeTour } = useCoachPageTour('music');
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
  const activeGroups = useMemo(
    () => state.coachGroups.filter((g) => !g.isTemporary && !isGroupArchived(g)),
    [state.coachGroups],
  );
  const chipGroups = useMemo(() => {
    if (groupFilter === 'ALL' || groupFilter === 'UNASSIGNED') return activeGroups;
    if (activeGroups.some((g) => g.id === groupFilter)) return activeGroups;
    const selected = groupById.get(groupFilter);
    return selected && !selected.isTemporary ? [...activeGroups, selected] : activeGroups;
  }, [activeGroups, groupById, groupFilter]);

  const hasQuery = Boolean(query.trim());

  const handleToggleArchive = async (assignmentId: string, archived: boolean) => {
    if (archived) {
      const title = trackById.get(
        state.coachMusicAssignments.find((a) => a.id === assignmentId)?.trackId ?? '',
      )?.title;
      if (!(await confirm({ title: t.music.archiveConfirmTitle, message: title, confirmLabel: t.music.archive, danger: false }))) return;
      if (currentItem?.assignmentId === assignmentId) stop();
    }
    mutate((prev) => setMusicAssignmentArchived(prev, assignmentId, archived));
  };

  const handleDeleteAssignment = async (assignmentId: string) => {
    const title = trackById.get(
      state.coachMusicAssignments.find((a) => a.id === assignmentId)?.trackId ?? '',
    )?.title;
    if (!(await confirm({ title: t.confirm.deleteTitle, message: title, danger: true }))) return;
    if (currentItem?.assignmentId === assignmentId) stop();
    const { orphanedTracks } = deleteMusicAssignment(state, assignmentId);
    const snap = snapshotMusicAssignmentDelete(state, assignmentId, orphanedTracks);
    mutate((s) => deleteMusicAssignment(s, assignmentId).state);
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
    const { orphanedTracks } = deleteMusicFolder(state, folderId);
    const snap = snapshotMusicFolderDelete(state, folderId, orphanedTracks);
    mutate((s) => deleteMusicFolder(s, folderId).state);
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
    for (const g of chipGroups) {
      if (groupFilter !== 'ALL' && groupFilter !== g.id) continue;
      const members = orderGroupAthletes(
        g,
        state.coachAthletes.filter((a) => a.groupIds.includes(g.id)),
      );
      groupsToRender.push({ id: g.id, name: g.name, tone: g.tone, athletes: members });
    }
    if (groupFilter === 'ALL' || groupFilter === 'UNASSIGNED') {
      const activeGroupIds = new Set(activeGroups.map((g) => g.id));
      const unassigned = state.coachAthletes
        .filter((a) => !a.groupIds.some((id) => activeGroupIds.has(id)))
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
              if (!hasQuery) return true;
              const tr = trackById.get(a.trackId);
              return matches(query, tr?.title, ath.name, grp.name);
            });
            const active = filtered.filter((a) => !a.archived);
            const archived = all.filter((a) => a.archived);
            return { athlete: ath, active, archived, totalVisible: active.length + (showArchived ? archived.length : 0) };
          })
          .filter((entry) => entry.active.length > 0 || (showArchived && entry.archived.length > 0) || (!hasQuery && entry.archived.length > 0));
        return { ...grp, athletes: matchedAthletes };
      })
      .filter((grp) => grp.athletes.length > 0);
  }, [activeGroups, chipGroups, groupFilter, hasQuery, query, showArchived, state.coachAthletes, state.coachMusicAssignments, t.music.unassignedGroup, trackById]);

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
        const matchesPlan = !hasQuery || matches(query, plan.name);
        const active = all.filter((a) => {
          if (a.archived) return false;
          if (matchesPlan) return true;
          return matches(query, trackById.get(a.trackId)?.title);
        });
        const archived = all.filter((a) => a.archived);
        const totalDur = active.reduce((sum, a) => {
          const tr = trackById.get(a.trackId);
          return sum + (tr ? effectiveDurationOf({ ...a, durationSeconds: tr.durationSeconds }) : 0);
        }, 0);
        return { plan, active, archived, totalDur, hasAny: all.length > 0 };
      })
      .filter((entry) => entry.hasAny && (entry.active.length > 0 || (showArchived && entry.archived.length > 0) || !hasQuery));
  }, [state.prepPlans, hasQuery, query, showArchived, state.coachMusicAssignments, trackById]);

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
        const matchesFolder = !hasQuery || matches(query, folder.name);
        const active = all.filter((a) => {
          if (a.archived) return false;
          if (matchesFolder) return true;
          return matches(query, trackById.get(a.trackId)?.title);
        });
        const archived = all.filter((a) => a.archived);
        const totalDur = active.reduce((sum, a) => {
          const tr = trackById.get(a.trackId);
          return sum + (tr ? effectiveDurationOf({ ...a, durationSeconds: tr.durationSeconds }) : 0);
        }, 0);
        return { folder, active, archived, totalDur };
      })
      .filter((entry) => !hasQuery || entry.active.length > 0 || matches(query, entry.folder.name));
  }, [hasQuery, query, state.coachMusicAssignments, state.coachMusicFolders, trackById]);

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
  const expandedMusicSet = useExpandedTileSet(MUSIC_SECTION_TILE_KEYS);
  const foldersCount = folderEntries.length;
  const foldersSummary = foldersCount === 0
    ? t.music.noFoldersShort
    : foldersCount === 1
      ? t.music.oneFolder
      : fmt(t.music.foldersCount, { n: foldersCount });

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
        aria-label={t.music.importAction}
        className="hidden"
        onChange={(e) => void handleFilePick(e)}
      />

      <div className="relative" data-tour-id={hasAnyMusic ? 'coach-music-list' : undefined}>
        <SwipeTabs
          value={section}
          onChange={(next) => { setSection(next); persistMusicFilters({ section: next }); }}
          label={t.music.title}
          pillClassName="mb-3"
          options={[
            { value: 'ALL', label: t.music.sectionAll },
            { value: 'GYMNASTS', label: t.music.sectionGymnasts },
            { value: 'PREP_PLANS', label: t.music.sectionPrepPlans },
            { value: 'FOLDERS', label: t.music.sectionFolders },
          ]}
          between={
            <div className="mb-3 space-y-3">
              <div className="space-y-2" data-tour-id="coach-music-search">
                <div className="flex items-center gap-2">
                  <SearchInput
                    className="flex-1"
                    placeholder={t.music.searchPlaceholder}
                    value={query}
                    onChange={(v) => { setQuery(v); persistMusicFilters({ query: v }); }}
                    onClear={() => { setQuery(''); persistMusicFilters({ query: '' }); }}
                    clearLabel={t.common.clear}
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
                    <MusicGroupChips
                      groups={chipGroups}
                      value={groupFilter}
                      onChange={(next) => { setGroupFilter(next); persistMusicFilters({ groupFilter: next }); }}
                      allLabel={t.music.allGroups}
                      unassignedLabel={t.music.unassignedGroup}
                    />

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
                <div className="kh-card p-4" data-tone="PH">
                  <EmptyHint
                    action={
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
                    }
                  >
                    <Music size={28} className="mx-auto mb-2 text-tone-accent" data-tone="PH" />
                    <span className="block font-extrabold text-ink">{t.music.noSongsYet}</span>
                    <span className="mt-1 block text-xs text-muted">{t.music.dropHint}</span>
                  </EmptyHint>
                </div>
              )}
            </div>
          }
          renderPane={(tab) => {
            const showGymnasts = (tab === 'ALL' || tab === 'GYMNASTS') && (!hasQuery || gymnastGroups.length > 0);
            const showPrepPlans = (tab === 'ALL' || tab === 'PREP_PLANS') && (!hasQuery || prepPlanEntries.length > 0);
            const showFolders = (tab === 'ALL' || tab === 'FOLDERS') && (!hasQuery || folderEntries.length > 0 || tab === 'FOLDERS');
            const visibleKeys: string[] = [];
            if (showGymnasts) visibleKeys.push('coach-music:gymnasts');
            if (showPrepPlans) visibleKeys.push('coach-music:prep');
            if (showFolders) visibleKeys.push('coach-music:folders');
            const musicSpans = computeTileGridSpans(visibleKeys, expandedMusicSet);

            return (
              <div className="grid grid-cols-2 gap-2.5">
                {/* 1. Gymnasts (subdivided by Group + Unassigned) */}
                {showGymnasts && (
                  <GymnastMusicSection
                    gymnastGroups={gymnastGroups}
                    trackById={trackById}
                    openGroups={openGroups}
                    openAthletes={openAthletes}
                    openArchivedStrip={openArchivedStrip}
                    compact
                    spanFull={musicSpans['coach-music:gymnasts'] === 2}
                    onToggleGroup={(id, next) => setOpenGroups((p) => ({ ...p, [id]: next }))}
                    onToggleAthlete={(key, next) => setOpenAthletes((p) => ({ ...p, [key]: next }))}
                    onToggleArchived={(key, next) => setOpenArchivedStrip((p) => ({ ...p, [key]: next }))}
                    onPlayGymnast={playGymnast}
                    onToggleArchive={handleToggleArchive}
                    onDeleteAssignment={handleDeleteAssignment}
                  />
                )}

                {/* 2. Prep Plans */}
                {showPrepPlans && (
                  <PrepPlanMusicSection
                    prepPlanEntries={prepPlanEntries}
                    groupById={groupById}
                    trackById={trackById}
                    openGroups={openGroups}
                    openArchivedStrip={openArchivedStrip}
                    compact
                    spanFull={musicSpans['coach-music:prep'] === 2}
                    onToggleGroup={(key, next) => setOpenGroups((p) => ({ ...p, [key]: next }))}
                    onToggleArchived={(key, next) => setOpenArchivedStrip((p) => ({ ...p, [key]: next }))}
                    onPlayPrepPlan={playPrepPlan}
                    onToggleArchive={handleToggleArchive}
                    onDeleteAssignment={handleDeleteAssignment}
                  />
                )}

                {/* 3. Folders (Manual & Imported) */}
                {showFolders && (
                  <StoredTile
                    id="coach-music-folders"
                    tileKey="coach-music:folders"
                    tone="PH"
                    icon={<Folder size={18} />}
                    code={t.music.sectionFolders}
                    label={t.music.sectionFolders}
                    compact
                    spanFull={musicSpans['coach-music:folders'] === 2}
                    empty={foldersCount === 0}
                    compactSummary={foldersSummary}
                    summary={foldersSummary}
                    onAdd={() => openModal({ type: 'musicNewFolder' })}
                    addLabel={t.music.newFolderAction}
                  >
                    {folderEntries.length === 0 ? (
                      <EmptyHint variant="inset">{t.music.noSongsYet}</EmptyHint>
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
                                    <div className="truncate text-sm font-bold text-ink">{folder.name}</div>
                                    <div className="text-[11px] font-semibold text-muted">
                                      {t.music.songsCount.replace('{n}', String(active.length))} · {formatAudioDuration(totalDur)}
                                    </div>
                                  </div>
                                </div>
                              }
                              trailing={active.length > 0 ? (
                                <button
                                  type="button"
                                  className="kh-btn pressable !size-8 !min-h-0 shrink-0 !rounded-full !p-0"
                                  data-size="sm"
                                  data-variant="tone"
                                  data-tone="PH"
                                  aria-label={t.music.play}
                                  title={t.music.play}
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
                                  onToggleArchive={(aid, arch) => void handleToggleArchive(aid, arch)}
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
            );
          }}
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
          { targetId: 'coach-music-list', title: t.coach.tour.music.listTitle, body: t.coach.tour.music.listBody },
          {
            targetSelector: '[data-dock-action="import-audio"]',
            fallbackSelectors: ['[data-dock]'],
            title: t.coach.tour.music.dockImportTitle,
            body: t.coach.tour.music.dockImportBody,
          },
          {
            targetSelector: '[data-dock-action="new-folder"]',
            fallbackSelectors: ['[data-dock-action="music-bundle"]', '[data-dock]'],
            title: t.coach.tour.music.dockOrganizeTitle,
            body: t.coach.tour.music.dockOrganizeBody,
          },
        ]}
      />
    </div>
  );
}
