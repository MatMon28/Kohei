import {
  Archive, Copy, Flag, Maximize2, Music, Pause, Pencil, Play,
  RectangleHorizontal, RotateCcw, SkipBack, SkipForward, SquareSplitVertical, Timer, X,
} from 'lucide-react';
import {
  useEffect, useMemo, useRef, useState,
  type PointerEvent as ReactPointerEvent, type ReactElement,
} from 'react';
import { useAppState, useAppUi } from '../../context/AppContext';
import { useCoachMusic, useCoachMusicClock, type DelayedStartSec } from '../../context/CoachMusicContext';
import { patchCoachFilters, readUiState } from '../../storage/uiState';
import type { CoachMusicMark } from '../../types';
import {
  formatAudioPlayhead,
  type MusicQueueItem,
} from '../../utils/musicQueue';
import { matches } from '../../utils/search';
import { Collapse } from '../common/Collapse';
import { FilterToggleButton, SearchInput, Switch } from '../common/Controls';
import { EmptyHint } from '../common/Tile';
import { MusicGroupChips, MusicMarksSection, MusicQueueList } from './CoachMusicParts';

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

function findNearestMark(
  marks: CoachMusicMark[] | undefined,
  timeSec: number,
  durationSec: number,
): CoachMusicMark | null {
  if (!marks || marks.length === 0) return null;
  const threshold = Math.max(1.5, Math.min(2.5, durationSec * 0.04));
  let best: CoachMusicMark | null = null;
  let bestDist = Infinity;
  for (const m of marks) {
    const dist = Math.abs(m.timeSec - timeSec);
    if (dist <= threshold && dist < bestDist) {
      best = m;
      bestDist = dist;
    }
  }
  return best;
}

export function MusicScrubBar({
  item,
  currentTimeSec,
  durationSec,
  onSeek,
  ariaLabel,
  compact = false,
  interactiveTestAttr = false,
}: {
  item: MusicQueueItem;
  currentTimeSec: number;
  durationSec: number;
  onSeek: (sec: number) => void;
  ariaLabel: string;
  compact?: boolean;
  interactiveTestAttr?: boolean;
}): ReactElement {
  const [scrubTimeSec, setScrubTimeSec] = useState<number | null>(null);
  const scrubRef = useRef<{ pointerId: number; sec: number } | null>(null);

  const dur = Math.max(0.1, durationSec);
  const displayTimeSec = scrubTimeSec ?? currentTimeSec;
  const playheadPct = Math.min(100, Math.max(0, (displayTimeSec / dur) * 100));
  const nearMark = scrubTimeSec !== null ? findNearestMark(item.marks, scrubTimeSec, durationSec) : null;
  const tooltipText = scrubTimeSec !== null
    ? (nearMark ? `${formatAudioPlayhead(scrubTimeSec)} · ${nearMark.label}` : formatAudioPlayhead(scrubTimeSec))
    : null;

  const finishScrub = (event: ReactPointerEvent<HTMLDivElement>, commit: boolean) => {
    const scrub = scrubRef.current;
    if (!scrub || scrub.pointerId !== event.pointerId) return;
    scrubRef.current = null;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch { /* ignore */ }
    if (commit) onSeek(scrub.sec);
    setScrubTimeSec(null);
  };

  return (
    <div
      {...(interactiveTestAttr ? { 'data-music-timeline': '' } : {})}
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={Math.max(0, Math.round(durationSec))}
      aria-valuenow={Math.round(displayTimeSec)}
      aria-valuetext={`${formatAudioPlayhead(displayTimeSec)} / ${formatAudioPlayhead(durationSec)}`}
      data-tone="PH"
      className={
        compact
          ? 'relative -my-1.5 w-full cursor-pointer touch-none select-none py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tone-border focus-visible:rounded-full'
          : 'relative w-full cursor-pointer touch-none select-none rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tone-border'
      }
      onKeyDown={(e) => {
        if (durationSec <= 0) return;
        const step = e.shiftKey ? 15 : 5;
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
          e.preventDefault();
          onSeek(Math.min(durationSec, displayTimeSec + step));
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
          e.preventDefault();
          onSeek(Math.max(0, displayTimeSec - step));
        } else if (e.key === 'Home') {
          e.preventDefault();
          onSeek(0);
        } else if (e.key === 'End') {
          e.preventDefault();
          onSeek(durationSec);
        }
      }}
      onPointerDown={(e) => {
        if (e.isPrimary === false || (e.pointerType === 'mouse' && e.button !== 0)) return;
        const sec = timelineSecFromClientX(e.clientX, e.currentTarget.getBoundingClientRect(), durationSec);
        scrubRef.current = { pointerId: e.pointerId, sec };
        setScrubTimeSec(sec);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch { /* pointer capture unavailable */ }
      }}
      onPointerMove={(e) => {
        const scrub = scrubRef.current;
        if (!scrub || scrub.pointerId !== e.pointerId) return;
        const sec = timelineSecFromClientX(e.clientX, e.currentTarget.getBoundingClientRect(), durationSec);
        scrub.sec = sec;
        setScrubTimeSec(sec);
      }}
      onPointerUp={(e) => {
        const scrub = scrubRef.current;
        if (!scrub || scrub.pointerId !== e.pointerId) return;
        scrub.sec = timelineSecFromClientX(e.clientX, e.currentTarget.getBoundingClientRect(), durationSec);
        finishScrub(e, true);
      }}
      onPointerCancel={(e) => finishScrub(e, false)}
      onLostPointerCapture={(e) => {
        if (e.target === e.currentTarget) finishScrub(e, false);
      }}
    >
      {tooltipText !== null && (
        <div
          className="kh-music-scrub-tooltip"
          style={{ left: `clamp(10%, ${playheadPct}%, 90%)` }}
        >
          {tooltipText}
        </div>
      )}

      <div className={compact ? 'relative h-1.5 w-full' : 'relative h-8 w-full'}>
        <div
          className={
            compact
              ? 'relative h-full w-full overflow-hidden rounded-full bg-inset ring-1 ring-tone-border'
              : 'relative h-full w-full overflow-hidden rounded-xl border border-line bg-card'
          }
        >
          <div
            className="pointer-events-none absolute top-0 bottom-0 left-0 bg-tone-accent"
            data-tone="PH"
            style={{ width: `${playheadPct}%` }}
          />
          <div
            className={
              compact
                ? 'pointer-events-none absolute top-0 bottom-0 z-[2] w-0.5 -translate-x-1/2 bg-ink'
                : 'pointer-events-none absolute top-0 bottom-0 z-[2] w-0.5 -translate-x-1/2 bg-tone-accent'
            }
            data-tone="PH"
            style={{ left: `${playheadPct}%` }}
          />
        </div>

        {item.marks?.map((m) => {
          const rawPct = Math.min(100, Math.max(0, (m.timeSec / dur) * 100));
          const mPct = Math.min(99.2, Math.max(0.8, rawPct));
          const isNear = nearMark?.id === m.id;
          return (
            <div
              key={m.id}
              aria-hidden="true"
              className="pointer-events-none absolute top-0 bottom-0 z-[4] flex -translate-x-1/2 flex-col items-center"
              style={{ left: `${mPct}%` }}
            >
              <span
                className={
                  compact
                    ? `-mt-[2.5px] shrink-0 rotate-45 rounded-[1px] bg-ink ring-1 ring-card ${isNear ? 'size-2' : 'size-1.5'}`
                    : `-mt-1 shrink-0 rotate-45 rounded-[1.5px] bg-ink ring-[1.5px] ring-card ${isNear ? 'size-2.5' : 'size-2'}`
                }
              />
              <span
                className={
                  compact
                    ? `flex-1 bg-ink ring-[0.5px] ring-card/80 ${isNear ? 'w-[2.5px]' : 'w-[1.5px]'}`
                    : `flex-1 bg-ink ring-[1px] ring-card/80 ${isNear ? 'w-[3px]' : 'w-0.5'}`
                }
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Unified Top Music Widget across all Coach Mode pages (`strip` | `half` | `full`).
 * Closing (`×`) always stops playback, clears the active queue, and hides the widget.
 */
export function CoachMusicStrip(): ReactElement | null {
  const { state, t } = useAppState();
  const { activeTab, openModal, confirm } = useAppUi();
  const {
    queue, currentItem, status, isPlaying,
    effectiveDurationSec, cuedNextLabel,
    delayedStartEnabled, delayedStartSec, widgetMode,
    setWidgetMode, setDelayedStart, togglePlayPause, closeWidget,
    next, prev, seek, jumpToQueueIndex,
    reorderQueue, addMarkToCurrent, deleteMarkFromCurrent,
    archiveCurrentAssignment, playGymnast, playPrepPlan, playFolder,
  } = useCoachMusic();
  const { delayRemainingSec, effectiveTimeSec } = useCoachMusicClock();

  const [query, setQuery] = useState(() => readUiState().coachFilters?.musicStrip?.query ?? '');
  const [facet, setFacet] = useState<'ALL' | 'GYMNAST' | 'PREP_PLAN' | 'FOLDER'>(
    () => (readUiState().coachFilters?.musicStrip?.facet as 'ALL' | 'GYMNAST' | 'PREP_PLAN' | 'FOLDER') ?? 'ALL',
  );
  const [groupFilter, setGroupFilter] = useState<string>(() => readUiState().coachFilters?.musicStrip?.groupFilter ?? 'ALL');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [marksOpen, setMarksOpen] = useState(false);

  const persistStripFilters = (nextVal: { query?: string; facet?: 'ALL' | 'GYMNAST' | 'PREP_PLAN' | 'FOLDER'; groupFilter?: string }) => {
    patchCoachFilters('musicStrip', {
      query: nextVal.query ?? query,
      facet: nextVal.facet ?? facet,
      groupFilter: nextVal.groupFilter ?? groupFilter,
    });
  };

  const items = queue?.items ?? [];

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
    const hasQuery = Boolean(query.trim());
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
        if (hasQuery && !matches(query, track.title, ath.name, ...gNames)) continue;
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
        if (hasQuery && !matches(query, track.title, plan.name)) continue;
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
        if (hasQuery && !matches(query, track.title, folder.name)) continue;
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

  const canNext = Boolean(queue && queue.currentIndex + 1 < queue.items.length);

  const layoutControls = (
    <div className="flex flex-none items-center gap-0.5" role="group" aria-label={t.focus.layoutControls}>
      <button
        type="button"
        aria-pressed={widgetMode === 'strip'}
        onClick={() => setWidgetMode('strip')}
        className={`kh-tile-btn pressable !size-7 ${
          widgetMode === 'strip' ? 'bg-card text-ink ring-1 ring-tone-border' : ''
        }`}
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
          className={`kh-tile-btn pressable !size-7 ${
            widgetMode === 'half' ? 'bg-card text-ink ring-1 ring-tone-border' : ''
          }`}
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
        className={`kh-tile-btn pressable !size-7 ${
          widgetMode === 'full' ? 'bg-card text-ink ring-1 ring-tone-border' : ''
        }`}
        aria-label={t.focus.layoutFull}
        title={t.focus.layoutFull}
        data-toggle-hold-label={t.focus.layoutFull}
      >
        <Maximize2 size={13} />
      </button>
      <button
        type="button"
        onClick={closeWidget}
        className="kh-tile-btn pressable !size-7"
        aria-label={t.common.close}
        title={t.common.close}
      >
        <X size={14} />
      </button>
    </div>
  );

  return (
    <div data-coach-music-strip className={`mx-auto ${wideCoachMain ? 'max-w-3xl md:max-w-6xl' : 'max-w-3xl'} px-3 pt-2 sm:px-4`} data-no-swipe>
      <section className="kh-tile overflow-visible p-2.5" data-tone="PH">
        {/* Compact 1-line Strip Header */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="flex min-w-0 flex-1 items-center gap-2 text-left"
            onClick={() => setWidgetMode(showFull ? 'strip' : 'full')}
          >
            <span className="grid size-6 shrink-0 place-items-center" data-tone-ink aria-hidden="true">
              <Music size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-xs font-extrabold" data-tone-ink>
                  {currentItem ? currentItem.title : t.music.title}
                </span>
                {status === 'delay' && (
                  <span className="kh-tag shrink-0" data-tone="COND">
                    -{delayRemainingSec}s
                  </span>
                )}
              </div>
              <div className="truncate text-[11px] font-semibold opacity-80" data-tone-ink>
                {cuedNextLabel
                  ? t.music.readyFor.replace('{name}', cuedNextLabel)
                  : currentItem
                    ? `${currentItem.targetLabel} · ${formatAudioPlayhead(effectiveTimeSec)} / ${formatAudioPlayhead(effectiveDurationSec)}`
                    : t.music.emptyQueue}
              </div>
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-1">
            {!showFull && currentItem && (
              <button
                type="button"
                className="kh-btn pressable !size-7 !min-h-0 !rounded-full !p-0"
                data-on-tile="true"
                data-tone="PH"
                aria-label={isPlaying ? t.music.pause : t.music.play}
                title={isPlaying ? t.music.pause : t.music.play}
                onClick={togglePlayPause}
              >
                {isPlaying ? <Pause size={14} /> : <Play size={14} />}
              </button>
            )}
            {!showFull && canNext && (
              <button
                type="button"
                className="kh-tile-btn pressable !size-7"
                aria-label={t.common.next}
                title={t.common.next}
                onClick={next}
              >
                <SkipForward size={14} />
              </button>
            )}
            {layoutControls}
          </div>
        </div>

        {currentItem && !showFull && (
          <div className="mt-1.5">
            <MusicScrubBar
              item={currentItem}
              currentTimeSec={effectiveTimeSec}
              durationSec={effectiveDurationSec}
              onSeek={seek}
              ariaLabel={currentItem.title || t.music.scrubTimeline}
              compact
            />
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
                onClear={() => { setQuery(''); persistStripFilters({ query: '' }); }}
                clearLabel={t.common.clear}
              />
              {(facet !== 'ALL' || groupFilter !== 'ALL') && (
                <button
                  type="button"
                  className="kh-icon-btn pressable"
                  onClick={() => {
                    setFacet('ALL');
                    setGroupFilter('ALL');
                    persistStripFilters({ facet: 'ALL', groupFilter: 'ALL' });
                  }}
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
              <div className="kh-inner space-y-2 p-2.5">
                <MusicGroupChips
                  groups={state.coachGroups}
                  value={groupFilter}
                  onChange={(nextGroup) => { setGroupFilter(nextGroup); persistStripFilters({ groupFilter: nextGroup }); }}
                  allLabel={t.music.allGroups}
                  unassignedLabel={t.music.unassignedGroup}
                />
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
              </div>
            </Collapse>

            <div className="kh-inner max-h-48 space-y-1 overflow-y-auto p-1.5">
              {quickResults.length === 0 ? (
                <EmptyHint variant="plain">{t.music.noSongsYet}</EmptyHint>
              ) : (
                quickResults.map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    className="pressable flex w-full items-center gap-2 rounded-xl bg-inset px-2.5 py-1.5 text-left hover:bg-hover"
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

        {/* Full Mode: Timeline, Transport, Quick Actions, Delayed Start, Marks, Up Next Queue */}
        {showFull && (
          <div className="mt-3 space-y-3 border-t border-line pt-3">
            {!currentItem || !queue ? (
              <div className="kh-inner p-3">
                <EmptyHint variant="plain">{t.music.emptyQueue}</EmptyHint>
              </div>
            ) : (
              <>
                {queue.contextLabel && (
                  <div className="text-[11px] font-extrabold uppercase tracking-[0.06em] opacity-80" data-tone-ink>
                    {queue.contextLabel}
                  </div>
                )}

                {/* Visual Beep + Silence + Active Timeline + Cue Marks + Scrub */}
                <div className="kh-inner space-y-2 p-3">
                  <MusicScrubBar
                    item={currentItem}
                    currentTimeSec={effectiveTimeSec}
                    durationSec={effectiveDurationSec}
                    onSeek={seek}
                    ariaLabel={currentItem.title || t.music.scrubTimeline}
                    interactiveTestAttr
                  />
                  <div className="flex items-center justify-between text-xs font-bold tabular-nums text-muted">
                    <span>{formatAudioPlayhead(effectiveTimeSec)}</span>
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
                    title={t.common.back}
                  >
                    <SkipBack size={18} />
                  </button>
                  <button
                    type="button"
                    className="kh-btn pressable !px-6"
                    data-on-tile="true"
                    data-tone="PH"
                    onClick={togglePlayPause}
                    aria-label={isPlaying ? t.music.pause : t.music.play}
                    title={isPlaying ? t.music.pause : t.music.play}
                  >
                    {isPlaying ? <Pause size={20} /> : <Play size={20} />}
                  </button>
                  <button
                    type="button"
                    className="kh-btn pressable"
                    disabled={queue.currentIndex + 1 >= items.length}
                    onClick={next}
                    aria-label={t.common.next}
                    title={t.common.next}
                  >
                    <SkipForward size={18} />
                  </button>
                </div>

                {/* Modify / Copy / Marks / Archive + Delayed Start */}
                <div className="kh-inner flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      className="kh-mini-btn pressable !size-8"
                      onClick={() => openModal({ type: 'musicTrim', assignmentId: currentItem.assignmentId })}
                      aria-label={t.common.edit}
                      title={t.common.edit}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      className="kh-mini-btn pressable !size-8"
                      onClick={() => openModal({ type: 'musicCopy', sourceAssignmentId: currentItem.assignmentId })}
                      aria-label={t.music.copyLink}
                      title={t.music.copyLink}
                    >
                      <Copy size={14} />
                    </button>
                    <button
                      type="button"
                      aria-pressed={marksOpen}
                      data-tone="PH"
                      className={`kh-mini-btn pressable !inline-flex items-center justify-center !h-8 !w-auto gap-1 px-2 ${
                        marksOpen ? 'bg-tone text-tone-ink ring-1 ring-tone-border' : ''
                      }`}
                      onClick={() => setMarksOpen((v) => !v)}
                      aria-label={t.music.toggleMarks}
                      title={t.music.toggleMarks}
                    >
                      <Flag size={13} className="shrink-0" aria-hidden="true" />
                      <span className="text-[11px] font-extrabold leading-none tabular-nums">
                        {currentItem.marks?.length ?? 0}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="kh-mini-btn pressable !size-8"
                      onClick={() => {
                        void (async () => {
                          if (!(await confirm({ title: t.music.archiveConfirmTitle, message: currentItem.title, confirmLabel: t.music.archive, danger: false }))) return;
                          archiveCurrentAssignment();
                        })();
                      }}
                      aria-label={t.music.archive}
                      title={t.music.archive}
                    >
                      <Archive size={14} />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Timer size={14} className="text-muted" aria-hidden="true" />
                    <span className="text-xs font-bold text-ink">{t.music.delayedStart}</span>
                    <Switch
                      checked={delayedStartEnabled}
                      onChange={(nextVal) => setDelayedStart(nextVal)}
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

                {/* On-demand Song Marks drawer (Full mode only) */}
                <Collapse open={marksOpen}>
                  <div className="kh-inner p-3">
                    <MusicMarksSection
                      marks={currentItem.marks ?? []}
                      currentTimeSec={effectiveTimeSec}
                      durationSec={effectiveDurationSec}
                      onJump={seek}
                      onAdd={addMarkToCurrent}
                      onDelete={deleteMarkFromCurrent}
                    />
                  </div>
                </Collapse>

                {/* Up Next Queue (reorderable) */}
                <div className="kh-inner p-3">
                  <MusicQueueList
                    items={items}
                    currentIndex={queue.currentIndex}
                    onReorder={reorderQueue}
                    onJumpToIndex={jumpToQueueIndex}
                  />
                </div>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
