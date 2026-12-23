import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { copyMusicAssignment } from '../../context/actions';
import type { CoachMusicTargetType } from '../../types';
import { uid } from '../../utils/ids';
import { matches } from '../../utils/search';
import { ChipChoice, Field, SearchInput } from '../common/Controls';
import { Modal } from '../common/Modal';
import { SearchSelectField } from '../common/SearchSelectField';
import { EmptyHint } from '../common/Tile';

export function AddSongToFolderModal({
  targetType,
  targetId,
  onClose,
}: {
  targetType: CoachMusicTargetType;
  targetId: string;
  onClose: () => void;
}) {
  const { state, mutate, t } = useApp();
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<string>('ALL');
  const [prepFilter, setPrepFilter] = useState<string>('ALL');
  const [folderFilter, setFolderFilter] = useState<string>('ALL');

  const trackById = useMemo(
    () => new Map(state.coachMusicTracks.map((tr) => [tr.id, tr])),
    [state.coachMusicTracks],
  );
  const athleteById = useMemo(
    () => new Map(state.coachAthletes.map((a) => [a.id, a])),
    [state.coachAthletes],
  );
  const groupById = useMemo(
    () => new Map(state.coachGroups.map((g) => [g.id, g])),
    [state.coachGroups],
  );
  const planById = useMemo(
    () => new Map(state.prepPlans.map((p) => [p.id, p])),
    [state.prepPlans],
  );
  const folderById = useMemo(
    () => new Map(state.coachMusicFolders.map((f) => [f.id, f])),
    [state.coachMusicFolders],
  );

  // Deduplicated candidate assignments: one representative assignment per track, or all matching assignments
  const candidates = useMemo(() => {
    const seenTrackIds = new Set<string>();
    const results: Array<{
      assignmentId: string;
      trackId: string;
      title: string;
      subtitle: string;
    }> = [];

    for (const a of state.coachMusicAssignments) {
      const track = trackById.get(a.trackId);
      if (!track) continue;

      if (groupFilter !== 'ALL') {
        if (a.targetType !== 'GYMNAST') continue;
        const athlete = athleteById.get(a.targetId);
        if (!athlete) continue;
        if (groupFilter === 'UNASSIGNED') {
          if (athlete.groupIds.length > 0) continue;
        } else if (!athlete.groupIds.includes(groupFilter)) {
          continue;
        }
      }
      if (prepFilter !== 'ALL') {
        if (a.targetType !== 'PREP_PLAN' || a.targetId !== prepFilter) continue;
      }
      if (folderFilter !== 'ALL') {
        if (a.targetType !== 'FOLDER' || a.targetId !== folderFilter) continue;
      }

      let subtitle = '';
      if (a.targetType === 'GYMNAST') {
        const ath = athleteById.get(a.targetId);
        const gNames = (ath?.groupIds ?? []).map((gid) => groupById.get(gid)?.name ?? '').filter(Boolean);
        subtitle = [ath?.name, ...gNames].filter(Boolean).join(' · ');
      } else if (a.targetType === 'PREP_PLAN') {
        const pl = planById.get(a.targetId);
        subtitle = pl?.name ?? '';
      } else {
        const fl = folderById.get(a.targetId);
        subtitle = fl?.name ?? '';
      }

      if (!matches(query, track.title, subtitle)) continue;
      if (seenTrackIds.has(track.id) && groupFilter === 'ALL' && prepFilter === 'ALL' && folderFilter === 'ALL') {
        continue;
      }
      seenTrackIds.add(track.id);
      results.push({
        assignmentId: a.id,
        trackId: track.id,
        title: track.title,
        subtitle,
      });
    }
    return results;
  }, [
    athleteById,
    folderById,
    folderFilter,
    groupById,
    groupFilter,
    planById,
    prepFilter,
    query,
    state.coachMusicAssignments,
    trackById,
  ]);

  const handleLink = (sourceAssignmentId: string) => {
    const nowIso = new Date().toISOString();
    mutate((prev) => copyMusicAssignment(prev, sourceAssignmentId, targetType, targetId, uid(), nowIso));
    onClose();
  };

  return (
    <Modal title={t.music.addSongModalTitle} tone="PH" wide fitContent onClose={onClose}>
      <div className="space-y-3">
        <SearchInput
          value={query}
          onChange={setQuery}
          onClear={() => setQuery('')}
          clearLabel={t.common.clear}
          placeholder={t.music.searchPlaceholder}
          autoFocus
        />

        <div className="kh-inner space-y-3 p-3">
          <Field label={t.music.filterByGroup}>
            <ChipChoice
              compact
              value={groupFilter === 'ALL' ? undefined : groupFilter}
              onChange={(id) => {
                setGroupFilter(id ?? 'ALL');
                setPrepFilter('ALL');
                setFolderFilter('ALL');
              }}
              label={t.music.filterByGroup}
              options={[
                ...state.coachGroups.map((g) => ({ value: g.id, label: g.name, tone: g.tone })),
                { value: 'UNASSIGNED', label: t.music.unassignedGroup },
              ]}
            />
          </Field>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Field label={t.music.filterByPrep}>
              <SearchSelectField
                size="sm"
                value={prepFilter === 'ALL' ? undefined : prepFilter}
                onChange={(id) => {
                  setPrepFilter(id ?? 'ALL');
                  setGroupFilter('ALL');
                  setFolderFilter('ALL');
                }}
                placeholder={t.music.sectionPrepPlans}
                emptyOptionLabel={t.music.sectionPrepPlans}
                ariaLabel={t.music.filterByPrep}
                options={state.prepPlans.filter((p) => !p.isArchived).map((p) => ({ id: p.id, label: p.name }))}
              />
            </Field>

            <Field label={t.music.filterByFolder}>
              <SearchSelectField
                size="sm"
                value={folderFilter === 'ALL' ? undefined : folderFilter}
                onChange={(id) => {
                  setFolderFilter(id ?? 'ALL');
                  setGroupFilter('ALL');
                  setPrepFilter('ALL');
                }}
                placeholder={t.music.sectionFolders}
                emptyOptionLabel={t.music.sectionFolders}
                ariaLabel={t.music.filterByFolder}
                options={state.coachMusicFolders.map((f) => ({ id: f.id, label: f.name }))}
              />
            </Field>
          </div>
        </div>

        <div className="max-h-72 space-y-1.5 overflow-y-auto">
          {candidates.length === 0 ? (
            <EmptyHint variant="inset">{t.music.noSongsYet}</EmptyHint>
          ) : (
            candidates.map((c) => (
              <button
                key={c.assignmentId}
                type="button"
                className="kh-inner pressable flex w-full items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-hover"
                onClick={() => handleLink(c.assignmentId)}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-ink">{c.title}</div>
                  {c.subtitle && (
                    <div className="truncate text-[11px] font-semibold text-muted">{c.subtitle}</div>
                  )}
                </div>
                <Plus size={16} className="shrink-0 text-tone-accent" data-tone="PH" data-tone-ink />
              </button>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
}
