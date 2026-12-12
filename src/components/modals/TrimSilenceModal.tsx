import { Archive, Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { forkUpdateAssignmentTrim, renameMusicTrack, setMusicAssignmentArchived } from '../../context/actions';
import { useCoachMusic } from '../../context/CoachMusicContext';
import { getAudioBlob, getNativeAudioFileUri } from '../../storage/audioStore';
import { isAndroidApp } from '../../utils/android';
import { formatAudioTenths } from '../../utils/musicQueue';
import { useUnsavedGuard } from '../../utils/useUnsavedGuard';
import { Modal } from '../common/Modal';

export function TrimSilenceModal({
  assignmentId,
  onClose,
}: {
  assignmentId: string;
  onClose: () => void;
}) {
  const { state, mutate, t } = useApp();
  const { pauseForPreview } = useCoachMusic();

  const assignment = state.coachMusicAssignments.find((a) => a.id === assignmentId);
  const track = assignment ? state.coachMusicTracks.find((tr) => tr.id === assignment.trackId) : undefined;
  const initialMaxDur = track && track.durationSeconds > 0 ? track.durationSeconds : Math.max(assignment?.trimEndSec ?? 30, 30);

  const [maxDur, setMaxDur] = useState(initialMaxDur);
  const [discoveredDuration, setDiscoveredDuration] = useState<number | null>(null);
  const [title, setTitle] = useState(track?.title ?? '');
  const [archived, setArchived] = useState(assignment?.archived ?? false);
  const [leadIn, setLeadIn] = useState(assignment?.leadInSilenceSec ?? 0);
  const [trimStart, setTrimStart] = useState(assignment?.trimStartSec ?? 0);
  const [trimEnd, setTrimEnd] = useState(assignment?.trimEndSec && assignment.trimEndSec > 0 ? assignment.trimEndSec : initialMaxDur);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [playheadSec, setPlayheadSec] = useState(0); // effective preview position (0..effectiveDur)

  const { dirty } = useUnsavedGuard({ title, archived, leadIn, trimStart, trimEnd });

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const leadTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const rafRef = useRef<number | null>(null);

  const effectiveActive = Math.max(0, trimEnd - trimStart);
  const effectiveDur = leadIn + effectiveActive;

  const stopPreview = () => {
    if (leadTimerRef.current !== null) {
      clearInterval(leadTimerRef.current);
      leadTimerRef.current = null;
    }
    if (rafRef.current !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    audioRef.current?.pause();
    setPreviewPlaying(false);
  };

  useEffect(() => {
    pauseForPreview();
    const audio = new Audio();
    audio.preload = 'auto';
    audioRef.current = audio;
    let cancelled = false;

    const handleLoadedMetadata = () => {
      if (cancelled) return;
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        const dur = audio.duration;
        setDiscoveredDuration(dur);
        setMaxDur((prevMax) => (track && track.durationSeconds > 0 ? prevMax : dur));
        if (!track || track.durationSeconds <= 0) {
          setTrimEnd((prev) => {
            if (!assignment?.trimEndSec || assignment.trimEndSec <= 0 || prev === 30) {
              return dur;
            }
            return prev;
          });
        }
      }
    };
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);

    const load = async () => {
      if (!track) return;
      if (isAndroidApp() && track.nativeFilePath) {
        const uri = await getNativeAudioFileUri(track.nativeFilePath);
        if (!cancelled && uri) audio.src = uri;
      } else {
        const blob = await getAudioBlob(track.id);
        if (!cancelled && blob) {
          const url = URL.createObjectURL(blob);
          urlRef.current = url;
          audio.src = url;
        }
      }
    };
    void load();

    return () => {
      cancelled = true;
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      stopPreview();
      audio.src = '';
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current);
        urlRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track?.id]);

  const startPreviewAt = (mode: 'full' | 'start' | 'end3s') => {
    pauseForPreview();
    stopPreview();
    const audio = audioRef.current;
    if (!audio) return;

    if (mode === 'end3s') {
      const startFrom = Math.max(trimStart, trimEnd - 3);
      audio.currentTime = startFrom;
      setPlayheadSec(leadIn + (startFrom - trimStart));
      setPreviewPlaying(true);
      void audio.play().catch(() => setPreviewPlaying(false));
      const tickEnd = () => {
        if (!audio || audio.paused) return;
        if (audio.currentTime >= trimEnd) {
          stopPreview();
          setPlayheadSec(effectiveDur);
          return;
        }
        setPlayheadSec(leadIn + Math.max(0, audio.currentTime - trimStart));
        rafRef.current = requestAnimationFrame(tickEnd);
      };
      rafRef.current = requestAnimationFrame(tickEnd);
      return;
    }

    setPlayheadSec(0);
    setPreviewPlaying(true);
    if (leadIn > 0) {
      const startedAt = performance.now();
      leadTimerRef.current = setInterval(() => {
        const elapsed = (performance.now() - startedAt) / 1000;
        if (elapsed >= leadIn) {
          if (leadTimerRef.current !== null) {
            clearInterval(leadTimerRef.current);
            leadTimerRef.current = null;
          }
          audio.currentTime = trimStart;
          void audio.play().catch(() => stopPreview());
          const tick = () => {
            if (!audio || audio.paused) return;
            if (audio.currentTime >= trimEnd || (mode === 'start' && audio.currentTime >= Math.min(trimEnd, trimStart + 4))) {
              stopPreview();
              return;
            }
            setPlayheadSec(leadIn + Math.max(0, audio.currentTime - trimStart));
            rafRef.current = requestAnimationFrame(tick);
          };
          rafRef.current = requestAnimationFrame(tick);
        } else {
          setPlayheadSec(elapsed);
        }
      }, 40);
    } else {
      audio.currentTime = trimStart;
      void audio.play().catch(() => stopPreview());
      const tick = () => {
        if (!audio || audio.paused) return;
        if (audio.currentTime >= trimEnd || (mode === 'start' && audio.currentTime >= Math.min(trimEnd, trimStart + 4))) {
          stopPreview();
          return;
        }
        setPlayheadSec(Math.max(0, audio.currentTime - trimStart));
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    }
  };

  const handleSave = () => {
    stopPreview();
    mutate((prev) => {
      let next = renameMusicTrack(prev, track!.id, title);
      if (track && track.durationSeconds <= 0 && discoveredDuration !== null && discoveredDuration > 0) {
        next = {
          ...next,
          coachMusicTracks: next.coachMusicTracks.map((tr) =>
            tr.id === track.id ? { ...tr, durationSeconds: discoveredDuration } : tr,
          ),
        };
      }
      next = forkUpdateAssignmentTrim(next, assignmentId, {
        trimStartSec: trimStart,
        trimEndSec: trimEnd,
        leadInSilenceSec: leadIn,
      });
      if (assignment && archived !== assignment.archived) {
        next = setMusicAssignmentArchived(next, assignmentId, archived);
      }
      return next;
    });
    onClose();
  };

  if (!assignment || !track) return null;

  const totalVisual = Math.max(0.1, leadIn + maxDur);
  const leadPct = (leadIn / totalVisual) * 100;
  const trimLeftPct = (trimStart / totalVisual) * 100;
  const activePct = (effectiveActive / totalVisual) * 100;
  const trimRightPct = Math.max(0, 100 - leadPct - trimLeftPct - activePct);
  const playheadVisualPos =
    playheadSec <= leadIn
      ? (playheadSec / totalVisual) * 100
      : ((leadIn + trimStart + (playheadSec - leadIn)) / totalVisual) * 100;

  return (
    <Modal
      title={t.music.trimModalTitle}
      eyebrow={track.title}
      tone="PH"
      wide
      onClose={() => { stopPreview(); onClose(); }}
      unsaved={{ dirty, onSave: handleSave, canSave: true }}
      footer={
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold tabular-nums text-muted">
            {t.music.activeLengthLabel}: {formatAudioTenths(effectiveDur)}
          </span>
          <div className="flex items-center gap-2">
            <button type="button" className="kh-btn pressable" onClick={() => { stopPreview(); onClose(); }}>
              {t.common.cancel}
            </button>
            <button
              type="button"
              className="kh-btn pressable"
              data-variant="tone"
              data-tone="PH"
              onClick={handleSave}
            >
              {t.common.save}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <p className="rounded-xl bg-inset px-3 py-2 text-xs font-semibold text-muted">
          {t.music.forkNotice}
        </p>

        {/* Visual Timeline: Lead-in silence (striped) + Trimmed start (dimmed) + Active + Trimmed end (dimmed) + Playhead */}
        <div className="kh-inner space-y-2 p-3">
          <div
            className="relative flex h-11 w-full overflow-hidden rounded-xl border border-line bg-card"
            data-tone="PH"
          >
            {leadPct > 0 && (
              <div
                className="kh-music-silence-stripe h-full border-r border-line"
                style={{ width: `${leadPct}%` }}
                title={t.music.leadInLabel}
              />
            )}
            {trimLeftPct > 0 && (
              <div
                className="h-full bg-inset opacity-60"
                style={{ width: `${trimLeftPct}%` }}
              />
            )}
            <div
              className="h-full bg-tone-soft border-x border-tone-border"
              data-tone="PH"
              style={{ width: `${Math.max(1, activePct)}%` }}
            />
            {trimRightPct > 0 && (
              <div
                className="h-full bg-inset opacity-60"
                style={{ width: `${trimRightPct}%` }}
              />
            )}
            <div
              className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-tone-accent"
              data-tone="PH"
              style={{ left: `${Math.min(99.5, Math.max(0, playheadVisualPos))}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              className="kh-btn pressable"
              data-size="sm"
              data-variant="tone"
              data-tone="PH"
              onClick={() => (previewPlaying ? stopPreview() : startPreviewAt('full'))}
            >
              {previewPlaying ? <Pause size={14} /> : <Play size={14} />}
              <span>{previewPlaying ? t.music.previewPause : t.music.previewPlay}</span>
            </button>
            <button
              type="button"
              className="kh-btn pressable"
              data-size="sm"
              onClick={() => startPreviewAt('start')}
            >
              <RotateCcw size={14} />
              <span>{t.music.previewStart}</span>
            </button>
            <button
              type="button"
              className="kh-btn pressable"
              data-size="sm"
              onClick={() => startPreviewAt('end3s')}
            >
              <SkipForward size={14} />
              <span>{t.music.previewEnd}</span>
            </button>
          </div>
        </div>

        {/* Sliders */}
        <div className="space-y-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-muted">{t.music.leadInLabel}</span>
              <span className="tabular-nums text-ink">{leadIn.toFixed(1)}s</span>
            </div>
            <input
              type="range"
              min={0}
              max={15}
              step={0.5}
              value={leadIn}
              onChange={(e) => setLeadIn(Number(e.target.value))}
              className="w-full"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-muted">{t.music.trimStartLabel}</span>
              <span className="tabular-nums text-ink">{formatAudioTenths(trimStart)}</span>
            </div>
            <input
              type="range"
              min={0}
              max={Math.max(0, trimEnd - 0.5)}
              step={0.1}
              value={trimStart}
              onChange={(e) => setTrimStart(Math.min(Number(e.target.value), Math.max(0, trimEnd - 0.5)))}
              className="w-full"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-muted">{t.music.trimEndLabel}</span>
              <span className="tabular-nums text-ink">{formatAudioTenths(trimEnd)}</span>
            </div>
            <input
              type="range"
              min={Math.min(maxDur, trimStart + 0.5)}
              max={maxDur}
              step={0.1}
              value={trimEnd}
              onChange={(e) => setTrimEnd(Math.max(Number(e.target.value), trimStart + 0.5))}
              className="w-full"
            />
          </div>
        </div>

        {/* Song title + Archive toggle */}
        <div className="kh-inner space-y-2.5 p-3">
          <label className="block space-y-1">
            <span className="text-xs font-bold text-muted">{t.music.songTitle}</span>
            <input
              type="text"
              className="kh-input w-full"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-muted">
              {archived ? t.common.archived : t.music.archive}
            </span>
            <button
              type="button"
              className="kh-btn pressable"
              data-size="sm"
              data-tone={archived ? 'OK' : 'NEUTRAL'}
              aria-pressed={archived}
              onClick={() => setArchived((v) => !v)}
              aria-label={archived ? t.music.unarchive : t.music.archive}
              title={archived ? t.music.unarchive : t.music.archive}
            >
              <Archive size={14} />
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
