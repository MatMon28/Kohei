import { Pause, Pencil, Play, Plus, RotateCcw } from 'lucide-react';
import {
  useEffect, useMemo, useRef, useState,
  type KeyboardEvent, type PointerEvent as ReactPointerEvent,
} from 'react';
import { useApp } from '../../context/AppContext';
import { forkUpdateAssignmentTrim, renameMusicTrack } from '../../context/actions';
import { useCoachMusic } from '../../context/CoachMusicContext';
import { getAudioBlob, getNativeAudioFileUri } from '../../storage/audioStore';
import type { CoachMusicMark } from '../../types';
import { isAndroidApp } from '../../utils/android';
import { playFloorMusicBeep } from '../../utils/focusAudio';
import { uid } from '../../utils/ids';
import {
  formatAudioTenths,
  START_BEEP_PRE_SILENCE_SEC,
  START_BEEP_TOTAL_SEC,
} from '../../utils/musicQueue';
import {
  FALLBACK_WAVEFORM_PEAKS,
  getCachedWaveformPeaks,
  loadTrackWaveformPeaks,
} from '../../utils/musicWaveform';
import { useUnsavedGuard } from '../../utils/useUnsavedGuard';
import { Segmented } from '../common/Controls';
import { Modal } from '../common/Modal';
import {
  TrimCutInspector,
  TrimHeroTimeline,
  TrimIntroInspector,
  TrimMarksInspector,
  type EditToolTab,
  type TrimEndTarget,
} from './TrimSilenceParts';

interface EditDraftSnapshot {
  title: string;
  startBeep: boolean;
  leadIn: number;
  trimStart: number;
  trimEnd: number;
  marks: CoachMusicMark[];
}

const roundTenth = (value: number): number => Math.round(value * 10) / 10;

function cloneMarks(marks?: CoachMusicMark[]): CoachMusicMark[] {
  if (!marks || marks.length === 0) return [];
  return [...marks].map((m) => ({ ...m })).sort((a, b) => a.timeSec - b.timeSec);
}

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

  const initialTrimEnd = assignment?.trimEndSec && assignment.trimEndSec > 0 ? assignment.trimEndSec : initialMaxDur;
  const initialDraft: EditDraftSnapshot = {
    title: track?.title ?? '',
    startBeep: Boolean(assignment?.startBeep),
    leadIn: assignment?.leadInSilenceSec ?? 0,
    trimStart: assignment?.trimStartSec ?? 0,
    trimEnd: initialTrimEnd,
    marks: cloneMarks(assignment?.marks),
  };
  const initialDraftRef = useRef<EditDraftSnapshot>(initialDraft);

  const [maxDur, setMaxDur] = useState(initialMaxDur);
  const [discoveredDuration, setDiscoveredDuration] = useState<number | null>(null);
  const [title, setTitle] = useState(initialDraft.title);
  const [startBeep, setStartBeep] = useState(initialDraft.startBeep);
  const [leadIn, setLeadIn] = useState(initialDraft.leadIn);
  const [trimStart, setTrimStart] = useState(initialDraft.trimStart);
  const [trimEnd, setTrimEnd] = useState(initialDraft.trimEnd);
  const [marks, setMarks] = useState<CoachMusicMark[]>(() => cloneMarks(initialDraft.marks));
  const [markDraftLabel, setMarkDraftLabel] = useState('');
  const [activeTab, setActiveTab] = useState<EditToolTab>('trim');
  const [trimTarget, setTrimTarget] = useState<TrimEndTarget>('start');
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [playheadSec, setPlayheadSec] = useState(0);
  const [waveformPeaks, setWaveformPeaks] = useState<readonly number[]>(() =>
    (track ? getCachedWaveformPeaks(track.id) : null) ?? FALLBACK_WAVEFORM_PEAKS,
  );

  const draft = useMemo<EditDraftSnapshot>(
    () => ({ title, startBeep, leadIn, trimStart, trimEnd, marks }),
    [title, startBeep, leadIn, trimStart, trimEnd, marks],
  );
  const { dirty, resetBaseline } = useUnsavedGuard(draft);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const leadTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const rafRef = useRef<number | null>(null);
  const beepFiredRef = useRef(false);
  const playSessionRef = useRef(0);
  const scrubRef = useRef<{ pointerId: number; wasPlaying: boolean; targetEff: number } | null>(null);

  const halfDur = Math.max(0.5, Math.round((maxDur / 2) * 10) / 10);
  const beepDur = startBeep ? START_BEEP_TOTAL_SEC : 0;
  const preAudioDur = beepDur + leadIn;
  const effectiveActive = Math.max(0.5, trimEnd - trimStart);
  const effectiveDur = preAudioDur + effectiveActive;
  const trimTail = Math.max(0, maxDur - trimEnd);
  const maxStart = Math.min(halfDur, Math.max(0, trimEnd - 0.5));
  const minEnd = Math.max(halfDur, Math.min(maxDur, trimStart + 0.5));

  const stopPreview = () => {
    playSessionRef.current += 1;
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
              initialDraftRef.current = { ...initialDraftRef.current, trimEnd: dur };
              resetBaseline({ ...initialDraftRef.current });
              return dur;
            }
            return prev;
          });
        }
      }
    };
    const handleEnded = () => {
      if (cancelled) return;
      stopPreview();
    };
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('ended', handleEnded);

    const load = async () => {
      if (!track) return;
      if (isAndroidApp() && track.nativeFilePath) {
        const uri = await getNativeAudioFileUri(track.nativeFilePath);
        if (!cancelled && uri) {
          audio.src = uri;
          void loadTrackWaveformPeaks(track.id, { uri }).then((peaks) => {
            if (!cancelled) setWaveformPeaks(peaks);
          });
        }
      } else {
        const blob = await getAudioBlob(track.id);
        if (!cancelled && blob) {
          const url = URL.createObjectURL(blob);
          urlRef.current = url;
          audio.src = url;
          void loadTrackWaveformPeaks(track.id, { blob }).then((peaks) => {
            if (!cancelled) setWaveformPeaks(peaks);
          });
        }
      }
    };
    void load();

    return () => {
      cancelled = true;
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('ended', handleEnded);
      stopPreview();
      audio.src = '';
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current);
        urlRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track?.id]);

  const startAudioSegment = (sessionId: number, audioFrom: number, stopAtAudio: number, snapEnd: boolean) => {
    const audio = audioRef.current;
    if (!audio || playSessionRef.current !== sessionId) {
      if (playSessionRef.current === sessionId) stopPreview();
      return;
    }
    try {
      audio.currentTime = audioFrom;
    } catch {
      /* ignore seek before metadata */
    }
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      void playPromise.then(
        () => {
          if (playSessionRef.current !== sessionId) {
            audio.pause();
          }
        },
        () => {
          if (playSessionRef.current === sessionId) stopPreview();
        },
      );
    }
    const tick = () => {
      if (playSessionRef.current !== sessionId || !audioRef.current || audioRef.current.paused) return;
      const cur = audioRef.current.currentTime;
      if (cur >= stopAtAudio) {
        stopPreview();
        if (snapEnd) setPlayheadSec(effectiveDur);
        return;
      }
      setPlayheadSec(preAudioDur + Math.max(0, cur - trimStart));
      rafRef.current = requestAnimationFrame(tick);
    };
    if (typeof requestAnimationFrame === 'function') {
      rafRef.current = requestAnimationFrame(tick);
    }
  };

  const playFromEffectiveSec = (startEffSec: number, stopAtAudio: number, snapEnd: boolean) => {
    pauseForPreview();
    stopPreview();
    if (!audioRef.current) return;

    const sessionId = playSessionRef.current;
    const clampedStart = Math.max(0, Math.min(effectiveDur, startEffSec));
    setPlayheadSec(clampedStart);
    setPreviewPlaying(true);

    if (clampedStart < preAudioDur) {
      beepFiredRef.current = startBeep && clampedStart >= START_BEEP_PRE_SILENCE_SEC;
      const startedAt = performance.now();
      leadTimerRef.current = setInterval(() => {
        if (playSessionRef.current !== sessionId) {
          if (leadTimerRef.current !== null) {
            clearInterval(leadTimerRef.current);
            leadTimerRef.current = null;
          }
          return;
        }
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
          startAudioSegment(sessionId, trimStart, stopAtAudio, snapEnd);
        } else {
          setPlayheadSec(elapsed);
        }
      }, 40);
      return;
    }

    const audioFrom = Math.max(trimStart, Math.min(trimEnd, trimStart + (clampedStart - preAudioDur)));
    startAudioSegment(sessionId, audioFrom, stopAtAudio, snapEnd);
  };

  const togglePlayPause = () => {
    if (previewPlaying) {
      stopPreview();
      return;
    }
    const startFrom = playheadSec >= effectiveDur - 0.05 ? 0 : playheadSec;
    playFromEffectiveSec(startFrom, trimEnd, true);
  };

  const handleJumpStart = () => {
    setPlayheadSec(0);
    if (previewPlaying) {
      playFromEffectiveSec(0, trimEnd, true);
    }
  };

  const handleResetSession = () => {
    stopPreview();
    const base = initialDraftRef.current;
    setTitle(base.title);
    setStartBeep(base.startBeep);
    setLeadIn(base.leadIn);
    setTrimStart(base.trimStart);
    setTrimEnd(base.trimEnd);
    setMarks(cloneMarks(base.marks));
    setMarkDraftLabel('');
    setPlayheadSec(0);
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
        marks,
      });
      return next;
    });
    onClose();
  };

  if (!assignment || !track) return null;

  const totalVisual = Math.max(0.1, beepDur + leadIn + maxDur);
  const beepPct = (beepDur / totalVisual) * 100;
  const leadPct = (leadIn / totalVisual) * 100;
  const songPct = Math.max(1, 100 - beepPct - leadPct);
  const songTrimStartPct = maxDur > 0 ? (trimStart / maxDur) * 100 : 0;
  const songTrimEndPct = maxDur > 0 ? (trimEnd / maxDur) * 100 : 100;
  const songActivePct = Math.max(1, songTrimEndPct - songTrimStartPct);
  const songTrimRightPct = Math.max(0, 100 - songTrimEndPct);

  const effToVisualPct = (effSec: number): number => {
    if (effSec <= preAudioDur) {
      return (Math.max(0, effSec) / totalVisual) * 100;
    }
    const songOffset = Math.min(maxDur - trimStart, Math.max(0, effSec - preAudioDur));
    return ((preAudioDur + trimStart + songOffset) / totalVisual) * 100;
  };

  const visualXToEffSec = (clientX: number, rect: DOMRect): number => {
    if (rect.width <= 0) return 0;
    const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const visSec = frac * totalVisual;
    if (visSec <= preAudioDur) return roundTenth(visSec);
    if (visSec <= preAudioDur + trimStart) return roundTenth(preAudioDur);
    if (visSec <= preAudioDur + trimEnd) return roundTenth(preAudioDur + (visSec - preAudioDur - trimStart));
    return roundTenth(effectiveDur);
  };

  const playheadVisualPos = Math.min(99.4, Math.max(0.4, effToVisualPct(playheadSec)));

  const handleTimelinePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.isPrimary === false || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if ((e.target as Element).closest('button')) return;
    const targetEff = visualXToEffSec(e.clientX, e.currentTarget.getBoundingClientRect());
    const wasPlaying = previewPlaying;
    if (wasPlaying) stopPreview();
    scrubRef.current = { pointerId: e.pointerId, wasPlaying, targetEff };
    setPlayheadSec(targetEff);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch { /* pointer capture unavailable */ }
  };

  const handleTimelinePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const scrub = scrubRef.current;
    if (!scrub || scrub.pointerId !== e.pointerId) return;
    const targetEff = visualXToEffSec(e.clientX, e.currentTarget.getBoundingClientRect());
    scrub.targetEff = targetEff;
    setPlayheadSec(targetEff);
  };

  const finishTimelineScrub = (e: ReactPointerEvent<HTMLDivElement>, commit: boolean) => {
    const scrub = scrubRef.current;
    if (!scrub || scrub.pointerId !== e.pointerId) return;
    scrubRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch { /* ignore */ }
    if (commit && scrub.wasPlaying) {
      playFromEffectiveSec(scrub.targetEff, trimEnd, true);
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

  const jumpToMark = (timeSec: number) => {
    const targetEff = Math.max(0, Math.min(effectiveDur, timeSec));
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

  const snapActiveTrimToPlayhead = () => {
    const songSec = trimStart + Math.max(0, playheadSec - preAudioDur);
    if (trimTarget === 'start') applyTrimStart(songSec);
    else applyTrimEnd(songSec);
  };

  const stampMarkAtPlayhead = (customLabel?: string) => {
    const clamped = Math.max(0, Math.min(effectiveDur, roundTenth(playheadSec)));
    const fallback = t.music.markDefaultLabel.replace('{n}', String(marks.length + 1));
    const label = (customLabel ?? markDraftLabel).trim() || fallback;
    const nextMark: CoachMusicMark = { id: uid(), timeSec: clamped, label };
    setMarks((prev) => [...prev, nextMark].sort((a, b) => a.timeSec - b.timeSec));
    if (customLabel === undefined) setMarkDraftLabel('');
  };

  const nudgeDraftMark = (markId: string, delta: number) => {
    setMarks((prev) =>
      prev
        .map((m) =>
          m.id === markId
            ? { ...m, timeSec: Math.max(0, Math.min(effectiveDur, roundTenth(m.timeSec + delta))) }
            : m,
        )
        .sort((a, b) => a.timeSec - b.timeSec),
    );
  };

  const deleteDraftMark = (markId: string) => {
    setMarks((prev) => prev.filter((m) => m.id !== markId));
  };

  return (
    <Modal
      title={title.trim() || track.title}
      titleContent={
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            className="kh-music-title-input"
            aria-label={t.music.songTitle}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Pencil size={13} className="shrink-0 text-muted opacity-70" aria-hidden="true" />
        </div>
      }
      subtitle={t.music.forkNotice}
      tone="PH"
      wide
      onClose={() => { stopPreview(); onClose(); }}
      unsaved={{ dirty, onSave: handleSave, canSave: true }}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold tabular-nums text-muted">
              {t.music.totalLengthLabel} {formatAudioTenths(effectiveDur)}
            </span>
            <button
              type="button"
              className="kh-btn pressable"
              data-size="sm"
              disabled={!dirty}
              onClick={handleResetSession}
              aria-label={t.music.resetChangesTitle}
              title={t.music.resetChangesTitle}
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>{t.music.resetChanges}</span>
            </button>
          </div>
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
      <div className="space-y-3">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs font-extrabold tabular-nums">
            <span className="text-tone-accent" data-tone="PH">
              {formatAudioTenths(playheadSec)}
            </span>
            <span className="text-muted">
              {t.music.activeLengthLabel} {formatAudioTenths(effectiveActive)} · {t.music.totalLengthLabel} {formatAudioTenths(effectiveDur)}
            </span>
          </div>

          <TrimHeroTimeline
            beepPct={beepPct}
            leadPct={leadPct}
            songPct={songPct}
            songTrimStartPct={songTrimStartPct}
            songActivePct={songActivePct}
            songTrimRightPct={songTrimRightPct}
            leadIn={leadIn}
            trimStart={trimStart}
            trimEnd={trimEnd}
            trimTail={trimTail}
            maxDur={maxDur}
            effectiveActive={effectiveActive}
            effectiveDur={effectiveDur}
            playheadSec={playheadSec}
            playheadVisualPos={playheadVisualPos}
            waveformPeaks={waveformPeaks}
            marks={marks}
            activeTab={activeTab}
            isStartTrim={trimTarget === 'start'}
            effToVisualPct={effToVisualPct}
            onJumpToMark={jumpToMark}
            onPointerDown={handleTimelinePointerDown}
            onPointerMove={handleTimelinePointerMove}
            onPointerUp={(e) => finishTimelineScrub(e, true)}
            onPointerCancel={(e) => finishTimelineScrub(e, false)}
            onLostPointerCapture={(e) => {
              if (e.target === e.currentTarget) finishTimelineScrub(e, false);
            }}
            onKeyDown={handleTimelineKeyDown}
          />

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <button type="button" className="kh-btn pressable" data-size="sm" onClick={handleJumpStart}>
              <RotateCcw size={14} aria-hidden="true" />
              <span>{t.music.jumpToStart}</span>
            </button>
            <button
              type="button"
              className="kh-btn pressable !px-5"
              data-variant="solid"
              onClick={togglePlayPause}
              aria-label={previewPlaying ? t.music.pause : t.music.play}
            >
              {previewPlaying ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
              <span>{previewPlaying ? t.music.pause : t.music.play}</span>
            </button>
            <button
              type="button"
              className="kh-btn pressable"
              data-size="sm"
              onClick={() => stampMarkAtPlayhead('')}
              title={t.music.addMark}
            >
              <Plus size={14} aria-hidden="true" />
              <span>{t.music.stampMark}</span>
            </button>
          </div>
        </div>

        <Segmented<EditToolTab>
          uniform
          variant="pill"
          tone="PH"
          label={t.music.editToolsLabel}
          value={activeTab}
          onChange={setActiveTab}
          options={[
            { value: 'intro', label: t.music.tabIntro },
            { value: 'trim', label: t.music.tabTrim },
            { value: 'marks', label: `${t.music.tabMarks} (${marks.length})` },
          ]}
        />

        {activeTab === 'intro' && (
          <TrimIntroInspector
            startBeep={startBeep}
            leadIn={leadIn}
            onChangeStartBeep={setStartBeep}
            onChangeLeadIn={applyLeadIn}
          />
        )}

        {activeTab === 'trim' && (
          <TrimCutInspector
            trimTarget={trimTarget}
            trimStart={trimStart}
            trimEnd={trimEnd}
            halfDur={halfDur}
            maxDur={maxDur}
            maxStart={maxStart}
            minEnd={minEnd}
            onChangeTarget={setTrimTarget}
            onChangeStart={applyTrimStart}
            onChangeEnd={applyTrimEnd}
            onSnap={snapActiveTrimToPlayhead}
          />
        )}

        {activeTab === 'marks' && (
          <TrimMarksInspector
            marks={marks}
            playheadSec={playheadSec}
            draftLabel={markDraftLabel}
            onChangeDraftLabel={setMarkDraftLabel}
            onStamp={() => stampMarkAtPlayhead()}
            onJump={jumpToMark}
            onNudge={nudgeDraftMark}
            onDelete={deleteDraftMark}
          />
        )}
      </div>
    </Modal>
  );
}
