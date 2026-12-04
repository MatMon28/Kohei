import { Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { copyMusicAssignment } from '../../context/actions';
import type { CoachMusicTargetType } from '../../types';
import { uid } from '../../utils/ids';
import { Modal } from '../common/Modal';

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
    const q = query.trim().toLowerCase();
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
      let searchHaystack = track.title.toLowerCase();
      if (a.targetType === 'GYMNAST') {
        const ath = athleteById.get(a.targetId);
        const gNames = (ath?.groupIds ?? []).map((gid) => groupById.get(gid)?.name ?? '').filter(Boolean);
        subtitle = [ath?.name, ...gNames].filter(Boolean).join(' · ');
        searchHaystack += ` ${subtitle.toLowerCase()}`;
      } else if (a.targetType === 'PREP_PLAN') {
        const pl = planById.get(a.targetId);
        subtitle = pl?.name ?? '';
        searchHaystack += ` ${subtitle.toLowerCase()}`;
      } else {
        const fl = folderById.get(a.targetId);
        subtitle = fl?.name ?? '';
        searchHaystack += ` ${subtitle.toLowerCase()}`;
      }

      if (q && !searchHaystack.includes(q)) continue;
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
    <Modal title={t.music.addSongModalTitle} tone="PH" wide onClose={onClose}>
      <div className="space-y-3">
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="search"
            className="kh-input w-full pl-9"
            placeholder={t.music.searchPlaceholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <select
            className="kh-input"
            aria-label={t.music.filterByGroup}
            value={groupFilter}
            onChange={(e) => { setGroupFilter(e.target.value); setPrepFilter('ALL'); setFolderFilter('ALL'); }}
          >
            <option value="ALL">{t.music.allGroups}</option>
            {state.coachGroups.map((g) => (
              <option key={g.id} value={g.id}>{g.name}</option>
            ))}
            <option value="UNASSIGNED">{t.music.unassignedGroup}</option>
          </select>

          <select
            className="kh-input"
            aria-label={t.music.filterByPrep}
            value={prepFilter}
            onChange={(e) => { setPrepFilter(e.target.value); setGroupFilter('ALL'); setFolderFilter('ALL'); }}
          >
            <option value="ALL">{t.music.sectionPrepPlans}</option>
            {state.prepPlans.filter((p) => !p.isArchived).map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>

          <select
            className="kh-input"
            aria-label={t.music.filterByFolder}
            value={folderFilter}
            onChange={(e) => { setFolderFilter(e.target.value); setGroupFilter('ALL'); setPrepFilter('ALL'); }}
          >
            <option value="ALL">{t.music.sectionFolders}</option>
            {state.coachMusicFolders.map((f) => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </select>
        </div>

        <div className="max-h-72 space-y-1.5 overflow-y-auto">
          {candidates.length === 0 ? (
            <p className="py-6 text-center text-xs font-semibold text-muted">{t.music.noSongsYet}</p>
          ) : (
            candidates.map((c) => (
              <button
                key={c.assignmentId}
                type="button"
                className="flex w-full items-center gap-2 rounded-xl border border-line bg-inset px-3 py-2 text-left hover:bg-hover pressable"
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
