import {
  ArrowLeftRight, ChevronDown, ChevronUp, Maximize2, Music, Pause, Play, Search, SkipForward, VolumeX,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useCoachMusic } from '../../context/CoachMusicContext';

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

/**
 * Unified Top Music Strip across all Coach Mode pages.
 * On the Training tab, expands inline to `half` mode with search & quick-launch filters.
 */
export function CoachMusicStrip() {
  const { state, activeTab, t } = useApp();
  const {
    queue,
    currentItem,
    status,
    isPlaying,
    delayRemainingSec,
    effectiveTimeSec,
    effectiveDurationSec,
    cuedNextLabel,
    widgetMode,
    setWidgetMode,
    togglePlayPause,
    next,
    swapCurrentGymnastSong,
    openFullPlayer,
    playGymnast,
    playPrepPlan,
    playFolder,
  } = useCoachMusic();

  const [query, setQuery] = useState('');
  const [facet, setFacet] = useState<'ALL' | 'GYMNAST' | 'PREP_PLAN' | 'FOLDER'>('ALL');
  const [groupFilter, setGroupFilter] = useState<string>('ALL');

  const isTraining = activeTab === 'training';
  const showHalf = isTraining && widgetMode === 'half';
  const visible = Boolean(currentItem) || showHalf;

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

  const quickResults = useMemo(() => {
    if (!showHalf) return [];
    const q = query.trim().toLowerCase();
    const rows: Array<{
      id: string;
      title: string;
      subtitle: string;
      onPlay: () => void;
    }> = [];

    for (const a of state.coachMusicAssignments) {
      if (a.archived) continue;
      if (facet !== 'ALL' && a.targetType !== facet) continue;
      const track = trackById.get(a.trackId);
      if (!track) continue;

      if (a.targetType === 'GYMNAST') {
        const ath = athleteById.get(a.targetId);
        if (!ath) continue;
        if (groupFilter !== 'ALL') {
          if (groupFilter === 'UNASSIGNED') {
            if (ath.groupIds.length > 0) continue;
          } else if (!ath.groupIds.includes(groupFilter)) {
            continue;
          }
        }
        const gNames = ath.groupIds.map((gid) => groupById.get(gid)?.name ?? '').filter(Boolean);
        const hay = `${track.title} ${ath.name} ${gNames.join(' ')}`.toLowerCase();
        if (q && !hay.includes(q)) continue;
        const primaryGroupId = groupFilter !== 'ALL' ? groupFilter : (ath.groupIds[0] ?? 'UNASSIGNED');
        rows.push({
          id: a.id,
          title: ath.name,
          subtitle: `${track.title}${gNames.length ? ` · ${gNames.join(', ')}` : ''}`,
          onPlay: () => playGymnast(ath.id, primaryGroupId, a.id),
        });
      } else if (a.targetType === 'PREP_PLAN') {
        if (groupFilter !== 'ALL') continue;
        const plan = planById.get(a.targetId);
        if (!plan) continue;
        const hay = `${track.title} ${plan.name}`.toLowerCase();
        if (q && !hay.includes(q)) continue;
        rows.push({
          id: a.id,
          title: plan.name,
          subtitle: track.title,
          onPlay: () => playPrepPlan(plan.id, a.id),
        });
      } else {
        if (groupFilter !== 'ALL') continue;
        const folder = folderById.get(a.targetId);
        if (!folder) continue;
        const hay = `${track.title} ${folder.name}`.toLowerCase();
        if (q && !hay.includes(q)) continue;
        rows.push({
          id: a.id,
          title: folder.name,
          subtitle: track.title,
          onPlay: () => playFolder(folder.id, a.id),
        });
      }
    }
    return rows.slice(0, 24);
  }, [
    athleteById,
    facet,
    folderById,
    groupById,
    groupFilter,
    planById,
    playFolder,
    playGymnast,
    playPrepPlan,
    query,
    showHalf,
    state.coachMusicAssignments,
    trackById,
  ]);

  if (!visible) return null;

  const pct = effectiveDurationSec > 0 ? Math.min(100, Math.max(0, (effectiveTimeSec / effectiveDurationSec) * 100)) : 0;
  const canNext = Boolean(queue && queue.currentIndex + 1 < queue.items.length);
  const canSwap = Boolean(currentItem?.alternateAssignmentIds && currentItem.alternateAssignmentIds.length > 1);

  return (
    <div className="mx-auto max-w-6xl px-3 pt-2 sm:px-4" data-no-swipe>
      <div className="kh-card overflow-hidden p-2.5" data-tone="PH">
        {/* Compact Strip Bar */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="flex min-w-0 flex-1 items-center gap-2 text-left"
            onClick={openFullPlayer}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-tone-soft text-tone-accent" data-tone="PH" data-tone-ink>
              <Music size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-xs font-extrabold text-ink">
                  {currentItem ? currentItem.title : t.music.title}
                </span>
                {(status === 'playing' || status === 'lead-in') && (
                  <span className="kh-tag shrink-0" data-tone="DAILY">
                    <VolumeX size={10} />
                    <span>{t.music.timersMuted}</span>
                  </span>
                )}
                {status === 'delay' && (
                  <span className="kh-tag shrink-0" data-tone="COND">
                    -{delayRemainingSec}s
                  </span>
                )}
              </div>
              <div className="truncate text-[11px] font-semibold text-muted">
                {cuedNextLabel
                  ? t.music.readyFor.replace('{name}', cuedNextLabel)
                  : currentItem
                    ? `${currentItem.targetLabel} · ${fmtTime(effectiveTimeSec)} / ${fmtTime(effectiveDurationSec)}`
                    : t.music.emptyQueue}
              </div>
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-1">
            {canSwap && (
              <button
                type="button"
                className="kh-btn pressable !px-2"
                data-size="sm"
                title={t.music.swapSong}
                aria-label={t.music.swapSong}
                onClick={swapCurrentGymnastSong}
              >
                <ArrowLeftRight size={14} />
              </button>
            )}
            {currentItem && (
              <button
                type="button"
                className="kh-btn pressable !px-2.5"
                data-size="sm"
                data-variant="tone"
                data-tone="PH"
                aria-label={isPlaying ? 'Pause' : 'Play'}
                onClick={togglePlayPause}
              >
                {isPlaying ? <Pause size={15} /> : <Play size={15} />}
              </button>
            )}
            {canNext && (
              <button
                type="button"
                className="kh-btn pressable !px-2"
                data-size="sm"
                aria-label="Next"
                onClick={next}
              >
                <SkipForward size={14} />
              </button>
            )}
            {isTraining && (
              <button
                type="button"
                className="kh-btn pressable !px-2"
                data-size="sm"
                title={showHalf ? t.music.collapseHalf : t.music.expandHalf}
                aria-label={showHalf ? t.music.collapseHalf : t.music.expandHalf}
                onClick={() => setWidgetMode(showHalf ? 'strip' : 'half')}
              >
                {showHalf ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </button>
            )}
            <button
              type="button"
              className="kh-btn pressable !px-2"
              data-size="sm"
              title={t.music.openPlayer}
              aria-label={t.music.openPlayer}
              onClick={openFullPlayer}
            >
              <Maximize2 size={14} />
            </button>
          </div>
        </div>

        {currentItem && (
          <div className="kh-music-progress mt-2" data-tone="PH">
            <div className="kh-music-progress-fill" style={{ width: `${pct}%` }} />
          </div>
        )}

        {/* Half Mode: Training Page Inline Search & Multi-Facet Quick Launch */}
        {showHalf && (
          <div className="mt-3 space-y-2.5 border-t border-line pt-2.5">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  type="search"
                  className="kh-input w-full pl-8 text-xs"
                  placeholder={t.music.searchPlaceholder}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <select
                className="kh-input text-xs sm:w-44"
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
              >
                <option value="ALL">{t.music.allGroups}</option>
                {state.coachGroups.map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
                <option value="UNASSIGNED">{t.music.unassignedGroup}</option>
              </select>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'ALL', label: t.music.sectionAll },
                  { id: 'GYMNAST', label: t.music.sectionGymnasts },
                  { id: 'PREP_PLAN', label: t.music.sectionPrepPlans },
                  { id: 'FOLDER', label: t.music.sectionFolders },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  className="kh-chip pressable"
                  data-tone="PH"
                  data-active={facet === chip.id ? 'true' : undefined}
                  onClick={() => setFacet(chip.id)}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            <div className="max-h-48 space-y-1 overflow-y-auto">
              {quickResults.length === 0 ? (
                <p className="py-4 text-center text-xs font-semibold text-muted">{t.music.noSongsYet}</p>
              ) : (
                quickResults.map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    className="flex w-full items-center gap-2 rounded-xl bg-inset px-2.5 py-1.5 text-left hover:bg-hover pressable"
                    onClick={row.onPlay}
                  >
                    <Play size={13} className="shrink-0 text-tone-accent" data-tone="PH" data-tone-ink />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-bold text-ink">{row.title}</div>
                      <div className="truncate text-[11px] font-semibold text-muted">{row.subtitle}</div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
