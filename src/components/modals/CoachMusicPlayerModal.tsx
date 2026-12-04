import {
  ArrowLeftRight, Copy, GripVertical, Music, Pause, Play, Scissors, SkipBack, SkipForward, Timer, VolumeX,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useCoachMusic, type DelayedStartSec } from '../../context/CoachMusicContext';
import { effectiveDurationOf } from '../../utils/musicQueue';
import { usePointerReorder } from '../../utils/usePointerReorder';
import { Modal } from '../common/Modal';

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function CoachMusicPlayerModal({ onClose }: { onClose: () => void }) {
  const { openModal, t } = useApp();
  const {
    queue,
    currentItem,
    status,
    isPlaying,
    delayRemainingSec,
    effectiveTimeSec,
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
    swapCurrentGymnastSong,
    swapQueueGymnastSong,
    reorderQueue,
  } = useCoachMusic();

  const items = queue?.items ?? [];
  const { dragIndex, getHandleProps, getRowDragProps, registerRow } = usePointerReorder(items.length, reorderQueue);

  const canSwapCurrent = Boolean(
    currentItem?.alternateAssignmentIds && currentItem.alternateAssignmentIds.length > 1,
  );

  const dur = Math.max(0.1, effectiveDurationSec);
  const leadPct = currentItem ? (currentItem.leadInSilenceSec / dur) * 100 : 0;
  const playheadPct = Math.min(100, Math.max(0, (effectiveTimeSec / dur) * 100));

  return (
    <Modal title={currentItem?.title ?? t.music.title} eyebrow={queue?.contextLabel} tone="PH" wide onClose={onClose}>
      {!currentItem || !queue ? (
        <div className="py-10 text-center text-sm font-semibold text-muted">{t.music.emptyQueue}</div>
      ) : (
        <div className="space-y-4">
          {/* Status / Cued banner */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-ink">
              <Music size={15} className="text-tone-accent" data-tone="PH" data-tone-ink />
              <span>{currentItem.targetLabel}</span>
              {cuedNextLabel && (
                <span className="kh-tag" data-tone="PH">
                  {t.music.readyFor.replace('{name}', cuedNextLabel)}
                </span>
              )}
              {status === 'delay' && (
                <span className="kh-tag" data-tone="COND">
                  -{delayRemainingSec}s
                </span>
              )}
            </div>
            {(status === 'playing' || status === 'lead-in') && (
              <span className="kh-tag" data-tone="DAILY">
                <VolumeX size={12} />
                <span>{t.music.timersMuted}</span>
              </span>
            )}
          </div>

          {/* Visual Silence + Active Timeline + Seek */}
          <div className="kh-inner space-y-2 p-3">
            <div
              className="relative flex h-8 w-full cursor-pointer overflow-hidden rounded-xl border border-line bg-card"
              data-tone="PH"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                seek(ratio * effectiveDurationSec);
              }}
            >
              {leadPct > 0 && (
                <div
                  className="kh-music-silence-stripe h-full border-r border-line"
                  style={{ width: `${leadPct}%` }}
                />
              )}
              <div
                className="h-full bg-tone-soft"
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
              <span>{fmtTime(effectiveTimeSec)}</span>
              <span>{fmtTime(effectiveDurationSec)}</span>
            </div>
          </div>

          {/* Main Transport Controls */}
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              className="kh-btn pressable"
              disabled={queue.currentIndex <= 0}
              onClick={prev}
              aria-label="Previous"
            >
              <SkipBack size={18} />
            </button>
            <button
              type="button"
              className="kh-btn pressable !px-6"
              data-variant="tone"
              data-tone="PH"
              onClick={togglePlayPause}
            >
              {isPlaying ? <Pause size={20} /> : <Play size={20} />}
            </button>
            <button
              type="button"
              className="kh-btn pressable"
              disabled={queue.currentIndex + 1 >= items.length}
              onClick={next}
              aria-label="Next"
            >
              <SkipForward size={18} />
            </button>
          </div>

          {/* Quick Actions + Delayed Start */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-y border-line py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {canSwapCurrent && (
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
              >
                <Scissors size={14} />
                <span>{t.music.trimSilence}</span>
              </button>
              <button
                type="button"
                className="kh-btn pressable"
                data-size="sm"
                onClick={() => openModal({ type: 'musicCopy', sourceAssignmentId: currentItem.assignmentId })}
              >
                <Copy size={14} />
                <span>{t.music.copyLink}</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <Timer size={14} className="text-muted" />
              <span className="text-xs font-bold text-ink">{t.music.delayedStart}</span>
              <button
                type="button"
                role="switch"
                aria-checked={delayedStartEnabled}
                className="kh-switch pressable"
                onClick={() => setDelayedStart(!delayedStartEnabled)}
              />
              {delayedStartEnabled && (
                <div className="flex items-center gap-1">
                  {([3, 5, 10] as DelayedStartSec[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      className="kh-chip pressable"
                      data-tone="PH"
                      data-active={delayedStartSec === s ? 'true' : undefined}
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
                      isCurrent ? 'border-tone-border bg-tone-soft' : 'border-line bg-inset'
                    } ${dragIndex === idx ? 'opacity-70' : ''}`}
                    data-tone={isCurrent ? 'PH' : undefined}
                  >
                    {items.length > 1 && (
                      <button
                        type="button"
                        className="cursor-grab touch-none text-muted"
                        aria-label="Reorder"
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
                        {item.title} · {fmtTime(effectiveDurationOf(item))}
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
        </div>
      )}
    </Modal>
  );
}
