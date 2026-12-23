import { Pause, Play, RotateCcw, Scissors, SkipForward, Volume2 } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { useApp } from '../../context/AppContext';
import { forkUpdateAssignmentTrim, renameMusicTrack } from '../../context/actions';
import { useCoachMusic } from '../../context/CoachMusicContext';
import { getAudioBlob, getNativeAudioFileUri } from '../../storage/audioStore';
import { isAndroidApp } from '../../utils/android';
import { playFloorMusicBeep } from '../../utils/focusAudio';
import {
  formatAudioTenths,
  START_BEEP_PRE_SILENCE_SEC,
  START_BEEP_TOTAL_SEC,
} from '../../utils/musicQueue';
import { useUnsavedGuard } from '../../utils/useUnsavedGuard';
import { Field, SwitchRow } from '../common/Controls';
import { Modal } from '../common/Modal';

const roundTenth = (value: number): number => Math.round(value * 10) / 10;
const SILENCE_NUDGES = [-0.5, 0.5] as const;
const TRIM_NUDGES = [-0.5, -0.1, 0.1, 0.5] as const;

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
  const [startBeep, setStartBeep] = useState(Boolean(assignment?.startBeep));
  const [leadIn, setLeadIn] = useState(assignment?.leadInSilenceSec ?? 0);
  const [trimStart, setTrimStart] = useState(assignment?.trimStartSec ?? 0);
  const [trimEnd, setTrimEnd] = useState(assignment?.trimEndSec && assignment.trimEndSec > 0 ? assignment.trimEndSec : initialMaxDur);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [playheadSec, setPlayheadSec] = useState(0);

  const { dirty } = useUnsavedGuard({ title, startBeep, leadIn, trimStart, trimEnd });

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const leadTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const rafRef = useRef<number | null>(null);
  const beepFiredRef = useRef(false);

  const halfDur = Math.max(0.5, Math.round((maxDur / 2) * 10) / 10);
  const beepDur = startBeep ? START_BEEP_TOTAL_SEC : 0;
  const preAudioDur = beepDur + leadIn;
  const effectiveActive = Math.max(0.5, trimEnd - trimStart);
  const effectiveDur = preAudioDur + effectiveActive;
  const trimTail = Math.max(0, maxDur - trimEnd);
  const maxStart = Math.min(halfDur, Math.max(0, trimEnd - 0.5));
  const minEnd = Math.max(halfDur, Math.min(maxDur, trimStart + 0.5));

  const stopPreview = () => {
    if (leadTimerRef.current !== null) {
      clearInterval(leadTimerRef.current);
      leadTimerRef.current = null;
    }
    if (rafRef.current !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    beepFiredRef.current = false;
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

  const startAudioSegment = (audioFrom: number, stopAtAudio: number, snapEnd: boolean) => {
    const audio = audioRef.current;
    if (!audio) {
      stopPreview();
      return;
    }
    audio.currentTime = audioFrom;
    void audio.play().catch(() => stopPreview());
    const tick = () => {
      if (!audioRef.current || audioRef.current.paused) return;
      const cur = audioRef.current.currentTime;
      if (cur >= stopAtAudio) {
        stopPreview();
        if (snapEnd) setPlayheadSec(effectiveDur);
        return;
      }
      setPlayheadSec(preAudioDur + Math.max(0, cur - trimStart));
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const playFromEffectiveSec = (startEffSec: number, stopAtAudio: number, snapEnd: boolean) => {
    pauseForPreview();
    stopPreview();
    if (!audioRef.current) return;

    const clampedStart = Math.max(0, Math.min(effectiveDur, startEffSec));
    setPlayheadSec(clampedStart);
    setPreviewPlaying(true);

    if (clampedStart < preAudioDur) {
      beepFiredRef.current = startBeep && clampedStart >= START_BEEP_PRE_SILENCE_SEC;
      const startedAt = performance.now();
      leadTimerRef.current = setInterval(() => {
        const elapsed = clampedStart + (performance.now() - startedAt) / 1000;
        if (startBeep && !beepFiredRef.current && elapsed >= START_BEEP_PRE_SILENCE_SEC) {
          beepFiredRef.current = true;
          playFloorMusicBeep(true);
        }
        if (elapsed >= preAudioDur) {
          if (leadTimerRef.current !== null) {
            clearInterval(leadTimerRef.current);
            leadTimerRef.current = null;
          }
          startAudioSegment(trimStart, stopAtAudio, snapEnd);
        } else {
          setPlayheadSec(elapsed);
        }
      }, 40);
      return;
    }

    const audioFrom = Math.max(trimStart, Math.min(trimEnd, trimStart + (clampedStart - preAudioDur)));
    startAudioSegment(audioFrom, stopAtAudio, snapEnd);
  };

  const startPreviewAt = (mode: 'full' | 'start' | 'end3s') => {
    if (mode === 'end3s') {
      const audioFrom = Math.max(trimStart, trimEnd - 3);
      playFromEffectiveSec(preAudioDur + (audioFrom - trimStart), trimEnd, true);
      return;
    }
    if (mode === 'start') {
      playFromEffectiveSec(0, Math.min(trimEnd, trimStart + 4), false);
      return;
    }
    playFromEffectiveSec(0, trimEnd, true);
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
        startBeep,
      });
      return next;
    });
    onClose();
  };

  if (!assignment || !track) return null;

  const totalVisual = Math.max(0.1, beepDur + leadIn + maxDur);
  const beepPct = (beepDur / totalVisual) * 100;
  const leadPct = (leadIn / totalVisual) * 100;
  const trimLeftPct = (trimStart / totalVisual) * 100;
  const activePct = (effectiveActive / totalVisual) * 100;
  const trimRightPct = Math.max(0, 100 - beepPct - leadPct - trimLeftPct - activePct);

  const effToVisualPct = (effSec: number): number => {
    if (effSec <= preAudioDur) {
      return (Math.max(0, effSec) / totalVisual) * 100;
    }
    const songOffset = Math.min(maxDur - trimStart, Math.max(0, effSec - preAudioDur));
    return ((preAudioDur + trimStart + songOffset) / totalVisual) * 100;
  };

  const playheadVisualPos = Math.min(99.5, Math.max(0, effToVisualPct(playheadSec)));

  const handleTimelineClick = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const visSec = frac * totalVisual;
    let targetEff = 0;
    if (visSec <= preAudioDur) {
      targetEff = visSec;
    } else if (visSec <= preAudioDur + trimStart) {
      targetEff = preAudioDur;
    } else if (visSec <= preAudioDur + trimEnd) {
      targetEff = preAudioDur + (visSec - preAudioDur - trimStart);
    } else {
      targetEff = effectiveDur;
    }
    setPlayheadSec(targetEff);
    if (previewPlaying) {
      playFromEffectiveSec(targetEff, trimEnd, true);
    }
  };

  const handleTimelineKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const delta = e.key === 'ArrowRight' ? 1 : -1;
    const targetEff = Math.max(0, Math.min(effectiveDur, roundTenth(playheadSec + delta)));
    setPlayheadSec(targetEff);
    if (previewPlaying) {
      playFromEffectiveSec(targetEff, trimEnd, true);
    }
  };

  const applyLeadIn = (next: number) => {
    setLeadIn(Math.max(0, Math.min(15, roundTenth(next))));
  };

  const applyTrimStart = (next: number) => {
    setTrimStart(Math.max(0, Math.min(maxStart, roundTenth(next))));
  };

  const applyTrimEnd = (next: number) => {
    setTrimEnd(Math.max(minEnd, Math.min(maxDur, roundTenth(next))));
  };

  const formatNudge = (step: number): string => `${step > 0 ? '+' : ''}${step.toFixed(1)}s`;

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

        {/* 4-zone visual timeline: Beep -> Added silence -> Trimmed start -> Active song -> Trimmed end */}
        <div className="kh-inner space-y-2.5 p-3">
          <div
            role="slider"
            tabIndex={0}
            aria-label={t.music.scrubTimeline}
            aria-valuemin={0}
            aria-valuemax={roundTenth(effectiveDur)}
            aria-valuenow={roundTenth(playheadSec)}
            onClick={handleTimelineClick}
            onKeyDown={handleTimelineKeyDown}
            className="relative flex h-12 w-full cursor-pointer overflow-hidden rounded-xl border border-line bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tone-accent"
            data-tone="PH"
          >
            {beepPct > 0 && (
              <div
                className="kh-music-zone-beep flex h-full min-w-0 items-center justify-center border-r border-line"
                style={{ width: `${beepPct}%` }}
                title={`${t.music.zoneBeep} · 1.5s`}
              />
            )}
            {leadPct > 0 && (
              <div
                className="kh-music-zone-silence h-full min-w-0 border-r border-line"
                style={{ width: `${leadPct}%` }}
                title={`${t.music.zoneSilence} · ${leadIn.toFixed(1)}s`}
              />
            )}
            {trimLeftPct > 0 && (
              <div
                className="kh-music-zone-cut flex h-full min-w-0 items-center justify-center"
                style={{ width: `${trimLeftPct}%` }}
                title={`${t.music.zoneTrimmed} · ${trimStart.toFixed(1)}s`}
              >
                {trimLeftPct >= 7 && <Scissors size={11} aria-hidden="true" />}
              </div>
            )}
            <div
              className="h-full min-w-0 border-x border-tone-border bg-tone-soft"
              data-tone="PH"
              style={{ width: `${Math.max(1, activePct)}%` }}
              title={`${t.music.zoneActive} · ${formatAudioTenths(effectiveActive)}`}
            />
            {trimRightPct > 0 && (
              <div
                className="kh-music-zone-cut flex h-full min-w-0 items-center justify-center"
                style={{ width: `${trimRightPct}%` }}
                title={`${t.music.zoneTrimmed} · ${trimTail.toFixed(1)}s`}
              >
                {trimRightPct >= 7 && <Scissors size={11} aria-hidden="true" />}
              </div>
            )}
            {assignment.marks?.map((mark) => (
              <div
                key={mark.id}
                className="pointer-events-none absolute top-0 bottom-0 w-px bg-ink/50"
                style={{ left: `${Math.min(99.5, Math.max(0, effToVisualPct(mark.timeSec)))}%` }}
                title={mark.label}
              />
            ))}
            <div
              className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-tone-accent"
              data-tone="PH"
              style={{ left: `${playheadVisualPos}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {startBeep && (
              <span className="kh-tag kh-music-zone-beep tabular-nums">
                {t.music.zoneBeep} 1.5s
              </span>
            )}
            {leadIn > 0 && (
              <span className="kh-tag kh-music-zone-silence tabular-nums">
                {t.music.zoneSilence} {leadIn.toFixed(1)}s
              </span>
            )}
            <span className="kh-tag kh-music-zone-cut tabular-nums">
              {t.music.zoneTrimmed} {trimStart.toFixed(1)}s / {trimTail.toFixed(1)}s
            </span>
            <span className="kh-tag tabular-nums" data-tone="PH">
              {t.music.zoneActive} {formatAudioTenths(effectiveActive)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              className="kh-btn pressable"
              data-size="sm"
              data-variant="tone"
              data-tone="PH"
              onClick={() => (previewPlaying ? stopPreview() : startPreviewAt('full'))}
            >
              {previewPlaying ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
              <span>{previewPlaying ? t.music.previewPause : t.music.previewPlay}</span>
            </button>
            <button
              type="button"
              className="kh-btn pressable"
              data-size="sm"
              onClick={() => startPreviewAt('start')}
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>{t.music.previewStart}</span>
            </button>
            <button
              type="button"
              className="kh-btn pressable"
              data-size="sm"
              onClick={() => startPreviewAt('end3s')}
            >
              <SkipForward size={14} aria-hidden="true" />
              <span>{t.music.previewEnd}</span>
            </button>
          </div>
        </div>

        {/* Start beep */}
        <div className="kh-inner space-y-2.5 p-3">
          <SwitchRow
            label={t.music.startBeepLabel}
            hint={t.music.startBeepHint}
            checked={startBeep}
            onChange={setStartBeep}
          />
          <div>
            <button
              type="button"
              className="kh-btn pressable"
              data-size="sm"
              onClick={() => playFloorMusicBeep(true)}
            >
              <Volume2 size={14} aria-hidden="true" />
              <span>{t.music.testBeep}</span>
            </button>
          </div>
        </div>

        {/* Added silence + precision half-song trim controls */}
        <div className="kh-inner space-y-3.5 p-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs font-bold">
              <span className="text-muted">{t.music.leadInLabel}</span>
              <span className="tabular-nums text-ink">{leadIn.toFixed(1)}s</span>
            </div>
            <input
              type="range"
              aria-label={t.music.leadInLabel}
              min={0}
              max={15}
              step={0.5}
              value={leadIn}
              onChange={(e) => applyLeadIn(Number(e.target.value))}
              className="kh-music-range"
              data-tone="PH"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {SILENCE_NUDGES.map((step) => (
                <button
                  key={step}
                  type="button"
                  className="kh-btn pressable tabular-nums"
                  data-size="sm"
                  disabled={step < 0 ? leadIn <= 0 : leadIn >= 15}
                  onClick={() => applyLeadIn(leadIn + step)}
                >
                  {formatNudge(step)}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5 border-t border-line pt-3">
            <div className="flex items-center justify-between gap-2 text-xs font-bold">
              <span className="text-muted">{t.music.trimStartLabel}</span>
              <span className="tabular-nums text-ink">{formatAudioTenths(trimStart)}</span>
            </div>
            <p className="text-[11px] font-semibold text-muted">
              {t.music.trimFirstHalfHint.replace('{max}', formatAudioTenths(halfDur))}
            </p>
            <input
              type="range"
              aria-label={t.music.trimStartLabel}
              min={0}
              max={maxStart}
              step={0.1}
              value={Math.max(0, Math.min(maxStart, trimStart))}
              onChange={(e) => applyTrimStart(Number(e.target.value))}
              className="kh-music-range"
              data-tone="PH"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {TRIM_NUDGES.map((step) => (
                <button
                  key={step}
                  type="button"
                  className="kh-btn pressable tabular-nums"
                  data-size="sm"
                  disabled={step < 0 ? trimStart <= 0 : trimStart >= maxStart}
                  onClick={() => applyTrimStart(trimStart + step)}
                >
                  {formatNudge(step)}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5 border-t border-line pt-3">
            <div className="flex items-center justify-between gap-2 text-xs font-bold">
              <span className="text-muted">{t.music.trimEndLabel}</span>
              <span className="tabular-nums text-ink">{formatAudioTenths(trimEnd)}</span>
            </div>
            <p className="text-[11px] font-semibold text-muted">
              {t.music.trimSecondHalfHint
                .replace('{min}', formatAudioTenths(halfDur))
                .replace('{max}', formatAudioTenths(maxDur))}
            </p>
            <input
              type="range"
              aria-label={t.music.trimEndLabel}
              min={minEnd}
              max={maxDur}
              step={0.1}
              value={Math.max(minEnd, Math.min(maxDur, trimEnd))}
              onChange={(e) => applyTrimEnd(Number(e.target.value))}
              className="kh-music-range"
              data-tone="PH"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {TRIM_NUDGES.map((step) => (
                <button
                  key={step}
                  type="button"
                  className="kh-btn pressable tabular-nums"
                  data-size="sm"
                  disabled={step < 0 ? trimEnd <= minEnd : trimEnd >= maxDur}
                  onClick={() => applyTrimEnd(trimEnd + step)}
                >
                  {formatNudge(step)}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Song title */}
        <div className="kh-inner p-3">
          <Field label={t.music.songTitle}>
            <input
              type="text"
              className="kh-input w-full"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>
        </div>
      </div>
    </Modal>
  );
}
