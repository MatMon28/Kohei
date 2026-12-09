import {
  ArrowLeftRight, Copy, GripVertical, Maximize2, Music, Pause, Pencil, Play,
  RectangleHorizontal, SkipBack, SkipForward, SquareSplitVertical, Timer, X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useApp } from '../../context/AppContext';
import { useCoachMusic, type DelayedStartSec } from '../../context/CoachMusicContext';
import { patchCoachFilters, readUiState } from '../../storage/uiState';
import { effectiveDurationOf, formatAudioPlayhead } from '../../utils/musicQueue';
import { usePointerReorder } from '../../utils/usePointerReorder';
import { FilterToggleButton, SearchInput, Switch } from '../common/Controls';

/** Maps a horizontal pointer coordinate onto a timeline timestamp in seconds `[0, durationSec]`. */
export function timelineSecFromClientX(
  clientX: number,
  rect: Pick<DOMRect, 'left' | 'width'>,
  durationSec: number,
): number {
  if (rect.width <= 0 || durationSec <= 0) return 0;
  const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  return ratio * durationSec;
}

/**
 * Unified Top Music Widget across all Coach Mode pages (`strip` | `half` | `full`).
 * Closing (`×`) always stops playback, clears the active queue, and hides the widget.
 */
export function CoachMusicStrip() {
  const { state, activeTab, openModal, t } = useApp();
  const {
    queue, currentItem, status, isPlaying, delayRemainingSec,
    effectiveTimeSec, effectiveDurationSec, cuedNextLabel,
    delayedStartEnabled, delayedStartSec, widgetMode,
    setWidgetMode, setDelayedStart, togglePlayPause, closeWidget,
    next, prev, seek, jumpToQueueIndex, swapCurrentGymnastSong,
    swapQueueGymnastSong, reorderQueue, playGymnast, playPrepPlan, playFolder,
  } = useCoachMusic();

  const [query, setQuery] = useState(() => readUiState().coachFilters?.musicStrip?.query ?? '');
  const [facet, setFacet] = useState<'ALL' | 'GYMNAST' | 'PREP_PLAN' | 'FOLDER'>(
    () => (readUiState().coachFilters?.musicStrip?.facet as 'ALL' | 'GYMNAST' | 'PREP_PLAN' | 'FOLDER') ?? 'ALL',
  );
  const [groupFilter, setGroupFilter] = useState<string>(() => readUiState().coachFilters?.musicStrip?.groupFilter ?? 'ALL');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [scrubTimeSec, setScrubTimeSec] = useState<number | null>(null);
  const scrubRef = useRef<{ pointerId: number; sec: number } | null>(null);

  const persistStripFilters = (nextVal: { query?: string; facet?: 'ALL' | 'GYMNAST' | 'PREP_PLAN' | 'FOLDER'; groupFilter?: string }) => {
    patchCoachFilters('musicStrip', {
      query: nextVal.query ?? query,
      facet: nextVal.facet ?? facet,
      groupFilter: nextVal.groupFilter ?? groupFilter,
    });
  };

  const items = queue?.items ?? [];
  const { dragIndex, getHandleProps, getRowDragProps, registerRow } = usePointerReorder(items.length, reorderQueue);

  const isTraining = activeTab === 'training';
  const wideCoachMain = activeTab === 'schedule' || activeTab === 'training';
  const showHalf = isTraining && widgetMode === 'half';
  const showFull = widgetMode === 'full';
  const visible = widgetMode !== 'closed' || Boolean(currentItem);

  useEffect(() => {
    if (!isTraining && widgetMode === 'half') {
      setWidgetMode('strip');
    }
  }, [isTraining, widgetMode, setWidgetMode]);

  const trackById = useMemo(() => new Map(state.coachMusicTracks.map((tr) => [tr.id, tr])), [state.coachMusicTracks]);
  const athleteById = useMemo(() => new Map(state.coachAthletes.map((a) => [a.id, a])), [state.coachAthletes]);
  const groupById = useMemo(() => new Map(state.coachGroups.map((g) => [g.id, g])), [state.coachGroups]);
  const planById = useMemo(() => new Map(state.prepPlans.map((p) => [p.id, p])), [state.prepPlans]);
  const folderById = useMemo(() => new Map(state.coachMusicFolders.map((f) => [f.id, f])), [state.coachMusicFolders]);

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
    athleteById, facet, folderById, groupById, groupFilter, planById,
    playFolder, playGymnast, playPrepPlan, query, showHalf, state.coachMusicAssignments, trackById,
  ]);

  if (!visible) return null;

  const pct = effectiveDurationSec > 0 ? Math.min(100, Math.max(0, (effectiveTimeSec / effectiveDurationSec) * 100)) : 0;
  const canNext = Boolean(queue && queue.currentIndex + 1 < queue.items.length);
  const canSwap = Boolean(currentItem?.alternateAssignmentIds && currentItem.alternateAssignmentIds.length > 1);
  const dur = Math.max(0.1, effectiveDurationSec);
  const leadPct = currentItem ? (currentItem.leadInSilenceSec / dur) * 100 : 0;
  const displayTimeSec = scrubTimeSec ?? effectiveTimeSec;
  const playheadPct = Math.min(100, Math.max(0, (displayTimeSec / dur) * 100));

  const finishScrub = (event: ReactPointerEvent<HTMLDivElement>, commit: boolean) => {
    const scrub = scrubRef.current;
    if (!scrub || scrub.pointerId !== event.pointerId) return;
    scrubRef.current = null;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch { /* ignore */ }
    if (commit) seek(scrub.sec);
    setScrubTimeSec(null);
  };

  const layoutControls = (
    <div className="flex items-center gap-0.5 rounded-full bg-inset p-0.5">
      <button
        type="button"
        aria-pressed={widgetMode === 'strip'}
        onClick={() => setWidgetMode('strip')}
        className={`pressable grid size-7 place-items-center rounded-full ${widgetMode === 'strip' ? 'bg-card text-ink shadow-sm' : 'text-muted'}`}
        aria-label={t.focus.layoutStrip}
        title={t.focus.layoutStrip}
        data-toggle-hold-label={t.focus.layoutStrip}
      >
        <RectangleHorizontal size={13} />
      </button>
      {isTraining && (
        <button
          type="button"
          aria-pressed={widgetMode === 'half'}
          onClick={() => setWidgetMode('half')}
          className={`pressable grid size-7 place-items-center rounded-full ${widgetMode === 'half' ? 'bg-card text-ink shadow-sm' : 'text-muted'}`}
          aria-label={t.focus.layoutHalf}
          title={t.focus.layoutHalf}
          data-toggle-hold-label={t.focus.layoutHalf}
        >
          <SquareSplitVertical size={13} />
        </button>
      )}
      <button
        type="button"
        aria-pressed={widgetMode === 'full'}
        onClick={() => setWidgetMode('full')}
        className={`pressable grid size-7 place-items-center rounded-full ${widgetMode === 'full' ? 'bg-card text-ink shadow-sm' : 'text-muted'}`}
        aria-label={t.focus.layoutFull}
        title={t.focus.layoutFull}
        data-toggle-hold-label={t.focus.layoutFull}
      >
        <Maximize2 size={13} />
      </button>
      <button
        type="button"
        onClick={closeWidget}
        className="pressable grid size-7 place-items-center rounded-full text-muted hover:text-ink"
        aria-label={t.common.close}
        title={t.common.close}
      >
        <X size={14} />
      </button>
    </div>
  );

  return (
    <div data-coach-music-strip className={`mx-auto ${wideCoachMain ? 'max-w-3xl md:max-w-6xl' : 'max-w-3xl'} px-3 pt-2 sm:px-4`} data-no-swipe>
      <div className="kh-card overflow-hidden p-2.5" data-tone="PH">
        {/* Compact Strip Header */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="flex min-w-0 flex-1 items-center gap-2 text-left"
            onClick={() => setWidgetMode(showFull ? 'strip' : 'full')}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-tone text-tone-ink" data-tone="PH" data-tone-ink>
              <Music size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-xs font-extrabold text-ink">
                  {currentItem ? currentItem.title : t.music.title}
                </span>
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
                    ? `${currentItem.targetLabel} · ${formatAudioPlayhead(effectiveTimeSec)} / ${formatAudioPlayhead(effectiveDurationSec)}`
                    : t.music.emptyQueue}
              </div>
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-1">
            {!showFull && canSwap && (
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
            {!showFull && currentItem && (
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
            {!showFull && canNext && (
              <button
                type="button"
                className="kh-btn pressable !px-2"
                data-size="sm"
                aria-label={t.common.next}
                onClick={next}
              >
                <SkipForward size={14} />
              </button>
            )}
            {layoutControls}
          </div>
        </div>

        {currentItem && !showFull && (
          <div className="kh-music-progress mt-2" data-tone="PH">
            <div className="kh-music-progress-fill" style={{ width: `${pct}%` }} />
          </div>
        )}

        {/* Half Mode: Training Page Inline Search & Quick Launch */}
        {showHalf && (
          <div className="mt-3 space-y-2.5 border-t border-line pt-2.5">
            <div className="flex items-center gap-2">
              <SearchInput
                size="sm"
                className="flex-1"
                placeholder={t.music.searchPlaceholder}
                value={query}
                onChange={(v) => { setQuery(v); persistStripFilters({ query: v }); }}
              />
              <FilterToggleButton
                open={filtersOpen}
                onToggle={() => setFiltersOpen((v) => !v)}
                label={t.common.filters}
              />
            </div>

            {filtersOpen && (
              <div className="kh-inner space-y-2 p-2.5">
                <select
                  className="kh-input w-full text-xs"
                  value={groupFilter}
                  onChange={(e) => { setGroupFilter(e.target.value); persistStripFilters({ groupFilter: e.target.value }); }}
                >
                  <option value="ALL">{t.music.allGroups}</option>
                  {state.coachGroups.map((g) => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
                  <option value="UNASSIGNED">{t.music.unassignedGroup}</option>
                </select>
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
                      aria-pressed={facet === chip.id}
                      onClick={() => { setFacet(chip.id); persistStripFilters({ facet: chip.id }); }}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
                {(facet !== 'ALL' || groupFilter !== 'ALL') && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      className="kh-btn pressable"
                      data-size="sm"
                      onClick={() => {
                        setFacet('ALL');
                        setGroupFilter('ALL');
                        persistStripFilters({ facet: 'ALL', groupFilter: 'ALL' });
                      }}
                    >
                      {t.common.resetFilters}
                    </button>
                  </div>
                )}
              </div>
            )}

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
                    <Play size={13} className="shrink-0 text-tone-accent" data-tone="PH" />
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

        {/* Full Mode: Timeline, Transport, Delayed Start, Up Next Queue */}
        {showFull && (
          <div className="mt-3 space-y-3 border-t border-line pt-3">
            {!currentItem || !queue ? (
              <div className="py-6 text-center text-sm font-semibold text-muted">{t.music.emptyQueue}</div>
            ) : (
              <>
                {queue.contextLabel && (
                  <div className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-muted">
                    {queue.contextLabel}
                  </div>
                )}

                {/* Visual Silence + Active Timeline + Scrub */}
                <div className="kh-inner space-y-2 p-3">
                  <div
                    data-music-timeline
                    className="relative flex h-8 w-full cursor-pointer touch-none select-none overflow-hidden rounded-xl border border-line bg-card"
                    data-tone="PH"
                    onPointerDown={(e) => {
                      if (e.isPrimary === false || (e.pointerType === 'mouse' && e.button !== 0)) return;
                      const sec = timelineSecFromClientX(e.clientX, e.currentTarget.getBoundingClientRect(), effectiveDurationSec);
                      scrubRef.current = { pointerId: e.pointerId, sec };
                      setScrubTimeSec(sec);
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch { /* pointer capture unavailable */ }
                    }}
                    onPointerMove={(e) => {
                      const scrub = scrubRef.current;
                      if (!scrub || scrub.pointerId !== e.pointerId) return;
                      const sec = timelineSecFromClientX(e.clientX, e.currentTarget.getBoundingClientRect(), effectiveDurationSec);
                      scrub.sec = sec;
                      setScrubTimeSec(sec);
                    }}
                    onPointerUp={(e) => {
                      const scrub = scrubRef.current;
                      if (!scrub || scrub.pointerId !== e.pointerId) return;
                      scrub.sec = timelineSecFromClientX(e.clientX, e.currentTarget.getBoundingClientRect(), effectiveDurationSec);
                      finishScrub(e, true);
                    }}
                    onPointerCancel={(e) => finishScrub(e, false)}
                    onLostPointerCapture={(e) => {
                      if (e.target === e.currentTarget) finishScrub(e, false);
                    }}
                  >
                    {leadPct > 0 && (
                      <div
                        className="kh-music-silence-stripe h-full border-r border-line"
                        style={{ width: `${leadPct}%` }}
                      />
                    )}
                    <div
                      className="h-full bg-tone-accent"
                      data-tone="PH"
                      style={{ width: `${playheadPct}%` }}
                    />
                    <div
                      className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-tone-accent"
                      data-tone="PH"
                      style={{ left: `${playheadPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs font-bold tabular-nums text-muted">
                    <span>{formatAudioPlayhead(displayTimeSec)}</span>
                    <span>{formatAudioPlayhead(effectiveDurationSec)}</span>
                  </div>
                </div>

                {/* Main Transport Controls */}
                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    className="kh-btn pressable"
                    disabled={queue.currentIndex <= 0}
                    onClick={prev}
                    aria-label={t.common.back}
                  >
                    <SkipBack size={18} />
                  </button>
                  <button
                    type="button"
                    className="kh-btn pressable !px-6"
                    data-variant="tone"
                    data-tone="PH"
                    onClick={togglePlayPause}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                  >
                    {isPlaying ? <Pause size={20} /> : <Play size={20} />}
                  </button>
                  <button
                    type="button"
                    className="kh-btn pressable"
                    disabled={queue.currentIndex + 1 >= items.length}
                    onClick={next}
                    aria-label={t.common.next}
                  >
                    <SkipForward size={18} />
                  </button>
                </div>

                {/* Quick Actions + Delayed Start */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-y border-line py-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {canSwap && (
                      <button type="button" className="kh-btn pressable" data-size="sm" onClick={swapCurrentGymnastSong}>
                        <ArrowLeftRight size={14} />
                        <span>{t.music.swapSong}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="kh-btn pressable"
                      data-size="sm"
                      onClick={() => openModal({ type: 'musicTrim', assignmentId: currentItem.assignmentId })}
                      aria-label={t.common.edit}
                      title={t.common.edit}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      className="kh-btn pressable"
                      data-size="sm"
                      onClick={() => openModal({ type: 'musicCopy', sourceAssignmentId: currentItem.assignmentId })}
                      aria-label={t.music.copyLink}
                      title={t.music.copyLink}
                    >
                      <Copy size={14} />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <Timer size={14} className="text-muted" />
                    <span className="text-xs font-bold text-ink">{t.music.delayedStart}</span>
                    <Switch
                      checked={delayedStartEnabled}
                      onChange={(next) => setDelayedStart(next)}
                      label={t.music.delayedStart}
                    />
                    {delayedStartEnabled && (
                      <div className="flex items-center gap-1">
                        {([3, 5, 10] as DelayedStartSec[]).map((s) => (
                          <button
                            key={s}
                            type="button"
                            className="kh-chip pressable"
                            data-tone="PH"
                            aria-pressed={delayedStartSec === s}
                            onClick={() => setDelayedStart(true, s)}
                          >
                            {s}s
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Up Next Queue (reorderable) */}
                <div className="space-y-1.5">
                  <div className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">
                    {t.music.upNext} ({items.length})
                  </div>
                  <div className="max-h-56 space-y-1 overflow-y-auto">
                    {items.map((item, idx) => {
                      const isCurrent = idx === queue.currentIndex;
                      const canSwapRow = Boolean(item.alternateAssignmentIds && item.alternateAssignmentIds.length > 1);
                      return (
                        <div
                          key={`${item.assignmentId}-${idx}`}
                          ref={registerRow(idx)}
                          {...getRowDragProps(idx)}
                          className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 ${
                            isCurrent
                              ? 'border-tone-border bg-inset text-ink ring-1 ring-tone-border'
                              : 'border-line bg-inset text-ink'
                          } ${dragIndex === idx ? 'opacity-70' : ''}`}
                          data-tone={isCurrent ? 'PH' : undefined}
                        >
                          {items.length > 1 && (
                            <button
                              type="button"
                              className="cursor-grab touch-none text-muted"
                              aria-label={t.common.dragToReorder}
                              {...getHandleProps(idx)}
                            >
                              <GripVertical size={15} />
                            </button>
                          )}
                          <button
                            type="button"
                            className="min-w-0 flex-1 text-left"
                            onClick={() => jumpToQueueIndex(idx)}
                          >
                            <div className="truncate text-sm font-bold text-ink">{item.targetLabel}</div>
                            <div className="truncate text-[11px] font-semibold text-muted">
                              {item.title} · {formatAudioPlayhead(effectiveDurationOf(item))}
                            </div>
                          </button>
                          {canSwapRow && (
                            <button
                              type="button"
                              className="kh-btn pressable !px-2"
                              data-size="sm"
                              title={t.music.swapSong}
                              aria-label={t.music.swapSong}
                              onClick={() => swapQueueGymnastSong(idx)}
                            >
                              <ArrowLeftRight size={14} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
