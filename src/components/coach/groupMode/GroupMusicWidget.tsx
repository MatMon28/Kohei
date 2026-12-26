import {
  ChevronDown,
  Flag,
  Folder,
  ListMusic,
  Music,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Timer,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAppState } from '../../../context/AppContext';
import { useCoachMusic, useCoachMusicClock, type DelayedStartSec } from '../../../context/CoachMusicContext';
import type { FocusToolSize } from '../../../storage/focusSession';
import { cn } from '../../../utils/cn';
import { buildGymnastGroupQueue, formatAudioPlayhead } from '../../../utils/musicQueue';
import { Collapse } from '../../common/Collapse';
import { Segmented, Switch } from '../../common/Controls';
import { EmptyHint } from '../../common/Tile';
import { FocusWidgetHeader, FocusWidgetStrip } from '../../focus/FocusWidgetHeader';
import { MusicMarksSection, MusicQueueList } from '../CoachMusicParts';
import { MusicScrubBar } from '../CoachMusicStrip';

type QueueSourceTab = 'ACTIVE_GROUP' | 'GROUPS' | 'PREP' | 'FOLDERS';

/**
 * Shared Group Mode Music widget reusing `CoachMusicContext` / `MusicScrubBar` / `MusicMarksSection`
 * / `MusicQueueList` (with cue marks, delayed start, and automatic timer audio ducking).
 *
 * - Defaults to the active group's gymnast music queue.
 * - Queue picker switches cleanly to other groups, Prep Plans, or Folders.
 * - Closing (`×`) hides the card WITHOUT stopping playback (live green dot stays visible).
 */
export function GroupMusicWidget({
  activeGroupId,
  size,
  coexistCompact = false,
  onSizeChange,
  onClose,
}: {
  activeGroupId: string;
  size: FocusToolSize;
  coexistCompact?: boolean;
  onSizeChange: (next: FocusToolSize) => void;
  onClose: () => void;
}) {
  const { state, t } = useAppState();
  const gm = t.coach.groupMode;
  const {
    queue,
    currentItem,
    status,
    isPlaying,
    effectiveDurationSec,
    cuedNextLabel,
    delayedStartEnabled,
    delayedStartSec,
    setDelayedStart,
    togglePlayPause,
    next,
    prev,
    seek,
    jumpToQueueIndex,
    reorderQueue,
    addMarkToCurrent,
    deleteMarkFromCurrent,
    playGymnast,
    playPrepPlan,
    playFolder,
  } = useCoachMusic();
  const { delayRemainingSec, effectiveTimeSec } = useCoachMusicClock();

  const [sourceTab, setSourceTab] = useState<QueueSourceTab>('ACTIVE_GROUP');
  const [queuePickerOpen, setQueuePickerOpen] = useState(false);
  const [marksOpen, setMarksOpen] = useState(false);

  const items = queue?.items ?? [];
  const isStrip = size === 'STRIP';
  const isFull = size === 'FULL' && !coexistCompact;
  const activeGroup = state.coachGroups.find((g) => g.id === activeGroupId);

  // Active group's default gymnast queue preview
  const activeGroupItems = useMemo(
    () => buildGymnastGroupQueue(state, activeGroupId)?.items ?? [],
    [state, activeGroupId],
  );

  // Other groups with at least 1 assigned song
  const otherGroupsWithMusic = useMemo(() => {
    return state.coachGroups
      .filter((g) => g.id !== activeGroupId && !g.isTemporary)
      .map((g) => ({ group: g, items: buildGymnastGroupQueue(state, g.id)?.items ?? [] }))
      .filter((entry) => entry.items.length > 0);
  }, [state, activeGroupId]);

  // Prep plans with at least 1 non-archived music assignment
  const prepPlansWithMusic = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of state.coachMusicAssignments) {
      if (!a.archived && a.targetType === 'PREP_PLAN') {
        counts.set(a.targetId, (counts.get(a.targetId) ?? 0) + 1);
      }
    }
    return state.prepPlans
      .filter((p) => !p.isArchived && (counts.get(p.id) ?? 0) > 0)
      .map((plan) => ({ plan, count: counts.get(plan.id) ?? 0 }));
  }, [state.coachMusicAssignments, state.prepPlans]);

  // Folders with at least 1 non-archived music assignment
  const foldersWithMusic = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of state.coachMusicAssignments) {
      if (!a.archived && a.targetType === 'FOLDER') {
        counts.set(a.targetId, (counts.get(a.targetId) ?? 0) + 1);
      }
    }
    return state.coachMusicFolders
      .filter((f) => (counts.get(f.id) ?? 0) > 0)
      .map((folder) => ({ folder, count: counts.get(folder.id) ?? 0 }));
  }, [state.coachMusicAssignments, state.coachMusicFolders]);

  const handlePlayActiveGroupDefault = () => {
    const first = activeGroupItems[0];
    if (!first) return;
    playGymnast(first.targetId, activeGroupId, first.assignmentId);
  };

  // ---- STRIP VIEW ----
  if (isStrip) {
    return (
      <FocusWidgetStrip
        tone="PH"
        widgetAttrs={{ 'data-group-widget': 'music' }}
        icon={<Music size={16} />}
        onExpandHalf={() => onSizeChange('HALF')}
        onExpandFull={coexistCompact ? undefined : () => onSizeChange('FULL')}
        onClose={onClose}
        actions={
          currentItem ? (
            <>
              <button
                type="button"
                className="kh-tile-btn pressable !size-8"
                onClick={prev}
                disabled={!queue || queue.currentIndex <= 0}
                aria-label={t.common.back}
                title={t.common.back}
              >
                <SkipBack size={14} />
              </button>
              <button
                type="button"
                className="kh-tile-btn pressable !size-8"
                onClick={togglePlayPause}
                aria-label={isPlaying ? t.music.pause : t.music.play}
                title={isPlaying ? t.music.pause : t.music.play}
              >
                {isPlaying ? <Pause size={14} /> : <Play size={14} />}
              </button>
              <button
                type="button"
                className="kh-tile-btn pressable !size-8"
                onClick={next}
                disabled={!queue || queue.currentIndex + 1 >= items.length}
                aria-label={t.common.next}
                title={t.common.next}
              >
                <SkipForward size={14} />
              </button>
            </>
          ) : activeGroupItems.length > 0 ? (
            <button
              type="button"
              className="kh-tile-btn pressable !size-8"
              onClick={handlePlayActiveGroupDefault}
              aria-label={gm.musicPlayGroup}
              title={gm.musicPlayGroup}
            >
              <Play size={14} />
            </button>
          ) : undefined
        }
      >
        <div className="min-w-0 flex-1">
          {currentItem ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-extrabold" data-tone-ink>
                  {currentItem.targetLabel} · {currentItem.title}
                </span>
                <span className="flex-none font-bold tabular-nums opacity-80">
                  {status === 'delay'
                    ? `${Math.ceil(delayRemainingSec)}s`
                    : `${formatAudioPlayhead(effectiveTimeSec)}/${formatAudioPlayhead(effectiveDurationSec)}`}
                </span>
              </div>
              <MusicScrubBar
                item={currentItem}
                currentTimeSec={effectiveTimeSec}
                durationSec={effectiveDurationSec}
                onSeek={seek}
                ariaLabel={t.music.scrubTimeline}
                compact
              />
            </div>
          ) : (
            <div className="truncate text-xs font-bold opacity-80" data-tone-ink>
              {activeGroup?.name ?? t.music.title} ({activeGroupItems.length})
            </div>
          )}
        </div>
      </FocusWidgetStrip>
    );
  }

  // ---- HALF / FULL VIEW ----
  const marksCount = currentItem?.marks?.length ?? 0;

  return (
    <section
      data-tone="PH"
      data-group-widget="music"
      className="kh-tile flex h-full min-h-0 flex-col overflow-hidden"
    >
      <FocusWidgetHeader
        title={activeGroup?.name || t.music.title}
        icon={<Music size={15} />}
        size={size}
        onSizeChange={onSizeChange}
        onClose={onClose}
        compact={coexistCompact}
      />

      <div className={cn('no-scrollbar flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3 pb-3', isFull && 'px-4 pb-5')}>
        {/* Live Player Card */}
        {currentItem ? (
          <div className="kh-inner space-y-2.5 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-extrabold text-ink">{currentItem.targetLabel}</div>
                <div className="truncate text-xs font-semibold text-muted">{currentItem.title}</div>
                {cuedNextLabel && (
                  <div className="mt-0.5 truncate text-[11px] font-bold text-tone-accent" data-tone="PH">
                    {t.music.readyFor.replace('{name}', cuedNextLabel)}
                  </div>
                )}
              </div>
              <span className="flex-none text-xs font-extrabold tabular-nums text-muted">
                {status === 'delay'
                  ? `${Math.ceil(delayRemainingSec)}s`
                  : `${formatAudioPlayhead(effectiveTimeSec)} / ${formatAudioPlayhead(effectiveDurationSec)}`}
              </span>
            </div>

            <MusicScrubBar
              item={currentItem}
              currentTimeSec={effectiveTimeSec}
              durationSec={effectiveDurationSec}
              onSeek={seek}
              ariaLabel={t.music.scrubTimeline}
            />

            {/* Transport + Marks + Delayed Start */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  className="kh-btn pressable !min-h-9 !px-2.5"
                  data-size="sm"
                  onClick={prev}
                  disabled={!queue || queue.currentIndex <= 0}
                  aria-label={t.common.back}
                  title={t.common.back}
                >
                  <SkipBack size={15} />
                </button>
                <button
                  type="button"
                  className="kh-btn pressable !min-h-9 !px-4"
                  data-size="sm"
                  data-variant="tone"
                  data-tone="PH"
                  onClick={togglePlayPause}
                  aria-label={isPlaying ? t.music.pause : t.music.play}
                  title={isPlaying ? t.music.pause : t.music.play}
                >
                  {isPlaying ? <Pause size={16} /> : <Play size={16} />}
                </button>
                <button
                  type="button"
                  className="kh-btn pressable !min-h-9 !px-2.5"
                  data-size="sm"
                  onClick={next}
                  disabled={!queue || queue.currentIndex + 1 >= items.length}
                  aria-label={t.common.next}
                  title={t.common.next}
                >
                  <SkipForward size={15} />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  className="kh-chip pressable !min-h-8 !px-2.5 !text-xs"
                  data-tone="PH"
                  aria-pressed={marksOpen}
                  onClick={() => setMarksOpen((v) => !v)}
                >
                  <Flag size={12} />
                  <span>{gm.musicCueMarks}</span>
                  {marksCount > 0 && <span className="tabular-nums opacity-80">({marksCount})</span>}
                </button>
              </div>
            </div>

            {/* Delayed start row */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-muted">
                <Timer size={13} aria-hidden="true" />
                <span>{t.music.delayedStart}</span>
              </span>
              <div className="flex items-center gap-1.5">
                {([3, 5, 10] as const satisfies readonly DelayedStartSec[]).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    className="kh-chip pressable !min-h-7 !px-2 !text-[11px] tabular-nums"
                    data-tone="PH"
                    aria-pressed={delayedStartEnabled && delayedStartSec === sec}
                    onClick={() => setDelayedStart(true, sec)}
                  >
                    {sec}s
                  </button>
                ))}
                <Switch
                  checked={delayedStartEnabled}
                  onChange={(on) => setDelayedStart(on)}
                  label={t.music.delayedStart}
                />
              </div>
            </div>

            <Collapse open={marksOpen}>
              <div className="border-t border-line pt-2.5">
                <MusicMarksSection
                  marks={currentItem.marks ?? []}
                  currentTimeSec={effectiveTimeSec}
                  durationSec={effectiveDurationSec}
                  onJump={(sec) => seek(sec)}
                  onAdd={(label, timeSec) => addMarkToCurrent(label, timeSec)}
                  onDelete={(markId) => deleteMarkFromCurrent(markId)}
                />
              </div>
            </Collapse>
          </div>
        ) : (
          <div className="kh-inner flex items-center justify-between gap-2 p-3">
            <div className="min-w-0">
              <div className="truncate text-sm font-extrabold text-ink">{activeGroup?.name ?? gm.musicActiveGroup}</div>
              <div className="text-xs font-semibold text-muted">
                {activeGroupItems.length > 0
                  ? t.music.songsCount.replace('{n}', String(activeGroupItems.length))
                  : gm.musicNoGroupTracks}
              </div>
            </div>
            {activeGroupItems.length > 0 && (
              <button
                type="button"
                className="kh-btn pressable flex-none"
                data-size="sm"
                data-variant="tone"
                data-tone="PH"
                onClick={handlePlayActiveGroupDefault}
              >
                <Play size={14} /> {t.music.play}
              </button>
            )}
          </div>
        )}

        {/* Inline collapsible queue switcher in Half mode */}
        {currentItem && !isFull && (
          <button
            type="button"
            aria-expanded={queuePickerOpen}
            onClick={() => setQueuePickerOpen((v) => !v)}
            aria-label={gm.musicSelectQueue}
            title={gm.musicSelectQueue}
            className="kh-inner pressable flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-extrabold text-ink hover:bg-hover"
          >
            <span className="inline-flex min-w-0 items-center gap-2">
              <ListMusic size={14} className="flex-none text-tone-accent" data-tone="PH" aria-hidden="true" />
              <span className="truncate">{gm.changeQueueBtn}</span>
            </span>
            <ChevronDown
              size={14}
              aria-hidden="true"
              className={cn('flex-none text-muted transition-transform', queuePickerOpen && 'rotate-180')}
            />
          </button>
        )}

        {/* Queue Picker (defaults to Active group; lets user pick other groups, Prep Plans, or Folders) */}
        <Collapse open={queuePickerOpen || !currentItem || isFull}>
          <div className="kh-inner space-y-2.5 p-2.5">
            <Segmented<QueueSourceTab>
              value={sourceTab}
              onChange={setSourceTab}
              label={gm.musicQueueSource}
              className="w-full [&>button]:!min-h-8 [&>button]:!px-1.5 [&>button]:!text-[11px]"
              options={[
                { value: 'ACTIVE_GROUP', label: gm.musicActiveGroup },
                { value: 'GROUPS', label: gm.musicOtherGroups },
                { value: 'PREP', label: gm.musicPrepPlans },
                { value: 'FOLDERS', label: gm.musicFolders },
              ]}
            />

            {sourceTab === 'ACTIVE_GROUP' && (
              activeGroupItems.length > 0 ? (
                <div className="max-h-44 space-y-1 overflow-y-auto">
                  {activeGroupItems.map((item) => {
                    const isActive = currentItem?.assignmentId === item.assignmentId;
                    return (
                      <button
                        key={item.assignmentId}
                        type="button"
                        data-tone={isActive ? 'PH' : undefined}
                        onClick={() => playGymnast(item.targetId, activeGroupId, item.assignmentId)}
                        className={cn(
                          'pressable flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left',
                          isActive ? 'border-tone-border bg-card ring-1 ring-tone-border' : 'border-line bg-inset hover:bg-hover',
                        )}
                      >
                        <Play size={13} className="flex-none text-tone-accent" data-tone="PH" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-extrabold text-ink">{item.targetLabel}</span>
                          <span className="block truncate text-[11px] font-semibold text-muted">{item.title}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <EmptyHint>{gm.musicNoGroupTracks}</EmptyHint>
              )
            )}

            {sourceTab === 'GROUPS' && (
              otherGroupsWithMusic.length > 0 ? (
                <div className="max-h-44 space-y-1 overflow-y-auto">
                  {otherGroupsWithMusic.map(({ group, items: groupItems }) => (
                    <button
                      key={group.id}
                      type="button"
                      data-tone={group.tone}
                      onClick={() => {
                        const first = groupItems[0];
                        if (first) playGymnast(first.targetId, group.id, first.assignmentId);
                      }}
                      className="pressable flex w-full items-center justify-between gap-2 rounded-xl border border-line bg-inset px-2.5 py-2 text-left hover:bg-hover"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Users size={13} className="flex-none text-tone-accent" data-tone={group.tone} />
                        <span className="truncate text-xs font-extrabold text-ink">{group.name}</span>
                      </span>
                      <span className="flex-none text-[11px] font-bold tabular-nums text-muted">
                        {groupItems.length}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <EmptyHint>{gm.musicNoGroupTracks}</EmptyHint>
              )
            )}

            {sourceTab === 'PREP' && (
              prepPlansWithMusic.length > 0 ? (
                <div className="max-h-44 space-y-1 overflow-y-auto">
                  {prepPlansWithMusic.map(({ plan, count }) => (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => playPrepPlan(plan.id)}
                      className="pressable flex w-full items-center justify-between gap-2 rounded-xl border border-line bg-inset px-2.5 py-2 text-left hover:bg-hover"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <ListMusic size={13} className="flex-none text-tone-accent" data-tone="COND" />
                        <span className="truncate text-xs font-extrabold text-ink">{plan.name}</span>
                      </span>
                      <span className="flex-none text-[11px] font-bold tabular-nums text-muted">{count}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <EmptyHint>{t.music.noSongsYet}</EmptyHint>
              )
            )}

            {sourceTab === 'FOLDERS' && (
              foldersWithMusic.length > 0 ? (
                <div className="max-h-44 space-y-1 overflow-y-auto">
                  {foldersWithMusic.map(({ folder, count }) => (
                    <button
                      key={folder.id}
                      type="button"
                      data-tone={folder.tone}
                      onClick={() => playFolder(folder.id)}
                      className="pressable flex w-full items-center justify-between gap-2 rounded-xl border border-line bg-inset px-2.5 py-2 text-left hover:bg-hover"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Folder size={13} className="flex-none text-tone-accent" data-tone={folder.tone} />
                        <span className="truncate text-xs font-extrabold text-ink">{folder.name}</span>
                      </span>
                      <span className="flex-none text-[11px] font-bold tabular-nums text-muted">{count}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <EmptyHint>{t.music.noSongsYet}</EmptyHint>
              )
            )}
          </div>
        </Collapse>

        {/* Active Up Next queue list */}
        {items.length > 1 && queue && (
          <div className="kh-inner p-2.5">
            <MusicQueueList
              items={items}
              currentIndex={queue.currentIndex}
              onReorder={reorderQueue}
              onJumpToIndex={jumpToQueueIndex}
            />
          </div>
        )}
      </div>
    </section>
  );
}
