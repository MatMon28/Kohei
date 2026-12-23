import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useAppState, useAppUi } from './AppContext';
import {
  addMusicAssignmentMark,
  deleteMusicAssignmentMark,
  setMusicAssignmentArchived,
} from './actions/music';
import {
  clearPendingPwaAudioImports,
  onNativeMusicImportPending,
  peekPendingNativeAudioImports,
  peekPendingPwaAudioImports,
  probeAudioDuration,
} from '../storage/audioStore';
import { setExternalAudioMuted } from '../utils/focusAudio';
import { uid } from '../utils/ids';
import { createDraftImportItems, type DraftImportFile } from '../utils/musicImportLogic';
import { CoachMusicEngine, type MusicPlaybackStatus, type MusicPlayerClock } from '../utils/musicPlayer';
import {
  advanceQueueOnTrackEnd,
  buildFolderQueue,
  buildGymnastGroupQueue,
  buildPrepPlanQueue,
  buildSingleAssignmentQueue,
  effectiveDurationOf,
  reorderGymnastOrder,
  swapGymnastQueueSong,
  type MusicQueueItem,
  type MusicQueueState,
} from '../utils/musicQueue';

export type DelayedStartSec = 3 | 5 | 10;
export type MusicWidgetMode = 'closed' | 'strip' | 'half' | 'full';

interface CoachMusicContextValue {
  queue: MusicQueueState | null;
  currentItem: MusicQueueItem | null;
  status: MusicPlaybackStatus;
  isPlaying: boolean;
  effectiveDurationSec: number;
  cuedNextLabel: string | null;
  delayedStartEnabled: boolean;
  delayedStartSec: DelayedStartSec;
  widgetMode: MusicWidgetMode;
  setWidgetMode: (mode: MusicWidgetMode) => void;
  setDelayedStart: (enabled: boolean, sec?: DelayedStartSec) => void;
  playGymnast: (athleteId: string, groupId: string, assignmentId?: string) => void;
  playPrepPlan: (prepPlanId: string, startAssignmentId?: string) => void;
  playFolder: (folderId: string, startAssignmentId?: string) => void;
  playSingleAssignment: (assignmentId: string, label?: string) => void;
  togglePlayPause: () => void;
  pauseForPreview: () => void;
  stop: () => void;
  closeWidget: () => void;
  next: () => void;
  prev: () => void;
  seek: (effectiveSec: number) => void;
  jumpToQueueIndex: (index: number) => void;
  swapCurrentGymnastSong: () => void;
  swapQueueGymnastSong: (index: number) => void;
  reorderQueue: (fromIdx: number, toIdx: number) => void;
  addMarkToCurrent: (label: string, timeSec?: number) => void;
  deleteMarkFromCurrent: (markId: string) => void;
  archiveCurrentAssignment: () => void;
  openFullPlayer: () => void;
  openImportWithFiles: (files: File[], source?: 'whatsapp' | 'share' | 'files') => Promise<void>;
}

const DEFAULT_CLOCK: MusicPlayerClock = { delayRemainingSec: 0, effectiveTimeSec: 0 };

class MusicClockStore {
  private snap: MusicPlayerClock = DEFAULT_CLOCK;
  private listeners = new Set<() => void>();
  get = () => this.snap;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };
  set(next: MusicPlayerClock) {
    if (this.snap.delayRemainingSec === next.delayRemainingSec && this.snap.effectiveTimeSec === next.effectiveTimeSec) return;
    this.snap = next;
    this.listeners.forEach((fn) => fn());
  }
}

const CoachMusicContext = createContext<CoachMusicContextValue | null>(null);
const CoachMusicClockContext = createContext<MusicClockStore | null>(null);

export function CoachMusicProvider({ children }: { children: ReactNode }) {
  const { state, isCoach, mutate, t } = useAppState();
  const { openModal } = useAppUi();
  const [queue, setQueue] = useState<MusicQueueState | null>(null);
  const [status, setStatus] = useState<MusicPlaybackStatus>('idle');
  const [engineEffectiveDurationSec, setEngineEffectiveDurationSec] = useState(0);
  const [delayedStartEnabled, setDelayedStartEnabled] = useState(false);
  const [delayedStartSec, setDelayedStartSec] = useState<DelayedStartSec>(5);
  const [widgetMode, setWidgetMode] = useState<MusicWidgetMode>('closed');
  const [clockStore] = useState(() => new MusicClockStore());

  const liveQueue = useMemo<MusicQueueState | null>(() => {
    if (!queue) return null;
    const assignmentById = new Map(state.coachMusicAssignments.map((a) => [a.id, a]));
    const trackById = new Map(state.coachMusicTracks.map((tr) => [tr.id, tr]));
    const items: MusicQueueItem[] = [];
    for (const it of queue.items) {
      const assignment = assignmentById.get(it.assignmentId);
      const track = assignment ? trackById.get(assignment.trackId) : undefined;
      if (!assignment || !track) continue;
      const trimEndSec = assignment.trimEndSec > 0 ? assignment.trimEndSec : track.durationSeconds;
      items.push({
        ...it,
        trackId: track.id,
        title: track.title,
        trimStartSec: Math.max(0, assignment.trimStartSec),
        trimEndSec: Math.max(0, trimEndSec),
        leadInSilenceSec: Math.max(0, assignment.leadInSilenceSec),
        startBeep: Boolean(assignment.startBeep),
        marks: assignment.marks ? [...assignment.marks].sort((a, b) => a.timeSec - b.timeSec) : [],
        durationSeconds: track.durationSeconds,
        mimeType: track.mimeType,
        nativeFilePath: track.nativeFilePath,
      });
    }
    if (items.length === 0) return null;
    const curItem = queue.items[queue.currentIndex];
    const preservedIdx = curItem ? items.findIndex((i) => i.assignmentId === curItem.assignmentId) : -1;
    const currentIndex = preservedIdx >= 0 ? preservedIdx : Math.min(queue.currentIndex, items.length - 1);
    return { ...queue, items, currentIndex };
  }, [queue, state.coachMusicAssignments, state.coachMusicTracks]);

  const currentItem = liveQueue ? liveQueue.items[liveQueue.currentIndex] ?? null : null;
  const effectiveDurationSec = currentItem ? effectiveDurationOf(currentItem) : engineEffectiveDurationSec;

  const queueRef = useRef<MusicQueueState | null>(liveQueue);
  const currentItemRef = useRef<MusicQueueItem | null>(currentItem);
  const stateRef = useRef(state);
  const delayRef = useRef({ enabled: delayedStartEnabled, sec: delayedStartSec });
  const prevEngineAssignmentIdRef = useRef<string | null>(null);
  useEffect(() => { queueRef.current = liveQueue; }, [liveQueue]);
  useEffect(() => { currentItemRef.current = currentItem; }, [currentItem]);
  useEffect(() => { stateRef.current = state; }, [state]);
  useEffect(() => { delayRef.current = { enabled: delayedStartEnabled, sec: delayedStartSec }; }, [delayedStartEnabled, delayedStartSec]);

  const engineRef = useRef<CoachMusicEngine | null>(null);

  // Keep engine metadata synced with live store updates without resetting playback
  useEffect(() => {
    if (!queue) {
      prevEngineAssignmentIdRef.current = null;
      return;
    }
    if (!currentItem) {
      if (prevEngineAssignmentIdRef.current !== null) {
        prevEngineAssignmentIdRef.current = null;
        void engineRef.current?.stop();
      }
      return;
    }
    const prevId = prevEngineAssignmentIdRef.current;
    prevEngineAssignmentIdRef.current = currentItem.assignmentId;
    if (prevId && prevId !== currentItem.assignmentId) {
      const prevStillInState = state.coachMusicAssignments.some((a) => a.id === prevId);
      if (!prevStillInState) {
        void engineRef.current?.loadAndPlay(currentItem, { delaySec: 0, autoPlay: false });
        return;
      }
    }
    engineRef.current?.syncCurrentItem(currentItem);
  }, [queue, currentItem, state.coachMusicAssignments]);

  const loadQueueItem = useCallback((nextQueue: MusicQueueState, autoPlay: boolean) => {
    const item = nextQueue.items[nextQueue.currentIndex];
    if (!item || !engineRef.current) return;
    const delaySec = autoPlay && delayRef.current.enabled ? delayRef.current.sec : 0;
    void engineRef.current.loadAndPlay(item, { delaySec, autoPlay });
  }, []);

  useEffect(() => {
    const engine = new CoachMusicEngine({
      onSnapshot: (snap) => {
        setStatus(snap.status);
        setEngineEffectiveDurationSec(snap.effectiveDurationSec);
      },
      onClock: (clock) => {
        clockStore.set(clock);
      },
      onEnded: () => {
        const cur = queueRef.current;
        if (!cur) return;
        const nextQ = advanceQueueOnTrackEnd(cur);
        setQueue(nextQ);
        const item = nextQ.items[nextQ.currentIndex];
        if (item && engineRef.current) {
          if (nextQ.shouldAutoPlay) {
            void engineRef.current.loadAndPlay(item, { delaySec: 0, autoPlay: true });
          } else if (nextQ.cuedPaused) {
            void engineRef.current.loadAndPlay(item, { delaySec: 0, autoPlay: false });
          }
        }
      },
      onNextRequested: () => {
        const cur = queueRef.current;
        if (!cur || cur.currentIndex + 1 >= cur.items.length) return;
        const nextQ: MusicQueueState = {
          ...cur,
          currentIndex: cur.currentIndex + 1,
          cuedPaused: false,
          shouldAutoPlay: true,
        };
        setQueue(nextQ);
        const item = nextQ.items[nextQ.currentIndex];
        if (item) void engineRef.current?.loadAndPlay(item, { delaySec: 0, autoPlay: true });
      },
      onPrevRequested: () => {
        const cur = queueRef.current;
        if (!cur || cur.currentIndex <= 0) return;
        const prevQ: MusicQueueState = {
          ...cur,
          currentIndex: cur.currentIndex - 1,
          cuedPaused: false,
          shouldAutoPlay: true,
        };
        setQueue(prevQ);
        const item = prevQ.items[prevQ.currentIndex];
        if (item) void engineRef.current?.loadAndPlay(item, { delaySec: 0, autoPlay: true });
      },
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
      setExternalAudioMuted(false);
    };
  }, [clockStore]);

  // Strict mutual exclusion: mute Timer & Tabata sounds whenever Coach Music is actively playing
  useEffect(() => {
    const active = isCoach && (status === 'playing' || status === 'lead-in');
    setExternalAudioMuted(active);
  }, [isCoach, status]);

  // Stop music cleanly if user switches to Gymnast Mode
  useEffect(() => {
    if (!isCoach && queueRef.current) {
      void engineRef.current?.stop();
      setQueue(null);
      setExternalAudioMuted(false);
    }
  }, [isCoach]);

  const openImportWithFiles = useCallback(
    async (files: File[], source: 'whatsapp' | 'share' | 'files' = 'files', pendingShare?: 'pwa' | 'native') => {
      if (files.length === 0) return;
      const items: DraftImportFile[] = [];
      const prepared = await Promise.all(
        files.map(async (f, idx) => ({
          tempId: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
          filename: f.name || `audio-${idx + 1}.mp3`,
          mimeType: f.type || 'audio/mpeg',
          sizeBytes: f.size,
          durationSeconds: await probeAudioDuration(f),
          blob: f,
        })),
      );
      items.push(...createDraftImportItems(prepared));
      openModal({ type: 'musicImport', initialItems: items, source, pendingShare });
    },
    [openModal],
  );

  // Peek pending PWA Share Target or Android native Share-to-Kohei imports (cleared/deleted only on save or cancel)
  useEffect(() => {
    if (!isCoach) return;
    let cancelled = false;

    const checkPwaShare = async () => {
      const url = new URL(window.location.href);
      const param = url.searchParams.get('import-audio');
      if (param === 'quota-error') {
        url.searchParams.delete('import-audio');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
        await clearPendingPwaAudioImports();
        window.alert(t.backup.shareQuotaError);
        return;
      }
      const files = await peekPendingPwaAudioImports();
      if (param === '1') {
        url.searchParams.delete('import-audio');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      }
      if (!cancelled && files.length > 0) {
        await openImportWithFiles(files, 'share', 'pwa');
      }
    };

    const checkNativeShare = async () => {
      const nativeItems = await peekPendingNativeAudioImports();
      if (cancelled || nativeItems.length === 0) return;
      const drafts = createDraftImportItems(
        nativeItems.map((it) => ({
          tempId: it.id,
          filename: it.filename || it.title,
          mimeType: it.mimeType || 'audio/mpeg',
          sizeBytes: it.sizeBytes,
          durationSeconds: it.durationSeconds,
          nativeFilePath: it.nativeFilePath,
        })),
      );
      openModal({ type: 'musicImport', initialItems: drafts, source: 'whatsapp', pendingShare: 'native' });
    };

    void checkPwaShare();
    void checkNativeShare();
    const unsubNative = onNativeMusicImportPending(() => {
      void checkNativeShare();
    });

    return () => {
      cancelled = true;
      unsubNative();
    };
  }, [isCoach, openImportWithFiles, openModal, t.backup.shareQuotaError]);

  const playGymnast = useCallback(
    (athleteId: string, groupId: string, assignmentId?: string) => {
      const label = groupId === 'UNASSIGNED' ? t.music.unassignedGroup : undefined;
      const nextQ = buildGymnastGroupQueue(stateRef.current, groupId, {
        startAthleteId: athleteId,
        startAssignmentId: assignmentId,
        contextLabel: label,
      });
      if (!nextQ) return;
      setQueue(nextQ);
      setWidgetMode((prev) => (prev === 'closed' ? 'strip' : prev));
      loadQueueItem(nextQ, true);
    },
    [loadQueueItem, t.music.unassignedGroup],
  );

  const playPrepPlan = useCallback(
    (prepPlanId: string, startAssignmentId?: string) => {
      const nextQ = buildPrepPlanQueue(stateRef.current, prepPlanId, { startAssignmentId });
      if (!nextQ) return;
      setQueue(nextQ);
      setWidgetMode((prev) => (prev === 'closed' ? 'strip' : prev));
      loadQueueItem(nextQ, true);
    },
    [loadQueueItem],
  );

  const playFolder = useCallback(
    (folderId: string, startAssignmentId?: string) => {
      const nextQ = buildFolderQueue(stateRef.current, folderId, { startAssignmentId });
      if (!nextQ) return;
      setQueue(nextQ);
      setWidgetMode((prev) => (prev === 'closed' ? 'strip' : prev));
      loadQueueItem(nextQ, true);
    },
    [loadQueueItem],
  );

  const playSingleAssignment = useCallback(
    (assignmentId: string, label?: string) => {
      const nextQ = buildSingleAssignmentQueue(stateRef.current, assignmentId, label);
      if (!nextQ) return;
      setQueue(nextQ);
      setWidgetMode((prev) => (prev === 'closed' ? 'strip' : prev));
      loadQueueItem(nextQ, true);
    },
    [loadQueueItem],
  );

  const togglePlayPause = useCallback(() => {
    if (!queueRef.current) return;
    if (status === 'playing' || status === 'lead-in' || status === 'delay') {
      void engineRef.current?.pause();
    } else {
      if (queueRef.current.cuedPaused) {
        setQueue({ ...queueRef.current, cuedPaused: false });
      }
      const delaySec = delayRef.current.enabled && clockStore.get().effectiveTimeSec === 0 ? delayRef.current.sec : 0;
      void engineRef.current?.resume(delaySec);
    }
  }, [clockStore, status]);

  const pauseForPreview = useCallback(() => {
    if (status === 'playing' || status === 'lead-in' || status === 'delay') {
      void engineRef.current?.pause();
    }
  }, [status]);

  const stop = useCallback(() => {
    void engineRef.current?.stop();
    setQueue(null);
  }, []);

  const closeWidget = useCallback(() => {
    stop();
    setWidgetMode('closed');
  }, [stop]);

  const next = useCallback(() => {
    const cur = queueRef.current;
    if (!cur || cur.currentIndex + 1 >= cur.items.length) return;
    const nextQ: MusicQueueState = {
      ...cur,
      currentIndex: cur.currentIndex + 1,
      cuedPaused: false,
      shouldAutoPlay: true,
    };
    setQueue(nextQ);
    loadQueueItem(nextQ, true);
  }, [loadQueueItem]);

  const prev = useCallback(() => {
    const cur = queueRef.current;
    if (!cur || cur.currentIndex <= 0) return;
    const prevQ: MusicQueueState = {
      ...cur,
      currentIndex: cur.currentIndex - 1,
      cuedPaused: false,
      shouldAutoPlay: true,
    };
    setQueue(prevQ);
    loadQueueItem(prevQ, true);
  }, [loadQueueItem]);

  const seek = useCallback((sec: number) => {
    void engineRef.current?.seek(sec);
  }, []);

  const jumpToQueueIndex = useCallback(
    (index: number) => {
      const cur = queueRef.current;
      if (!cur || index < 0 || index >= cur.items.length) return;
      const nextQ: MusicQueueState = {
        ...cur,
        currentIndex: index,
        cuedPaused: false,
        shouldAutoPlay: true,
      };
      setQueue(nextQ);
      loadQueueItem(nextQ, true);
    },
    [loadQueueItem],
  );

  const swapQueueGymnastSong = useCallback(
    (index: number) => {
      const cur = queueRef.current;
      if (!cur) return;
      const updated = swapGymnastQueueSong(stateRef.current, cur, index);
      setQueue(updated);
      if (index === updated.currentIndex) {
        loadQueueItem({ ...updated, cuedPaused: false }, true);
      }
    },
    [loadQueueItem],
  );

  const swapCurrentGymnastSong = useCallback(() => {
    const cur = queueRef.current;
    if (!cur) return;
    swapQueueGymnastSong(cur.currentIndex);
  }, [swapQueueGymnastSong]);

  const reorderQueue = useCallback(
    (fromIdx: number, toIdx: number) => {
      const cur = queueRef.current;
      if (!cur || fromIdx === toIdx) return;
      const items = [...cur.items];
      const [moved] = items.splice(fromIdx, 1);
      if (!moved) return;
      items.splice(toIdx, 0, moved);

      let nextIndex = cur.currentIndex;
      if (cur.currentIndex === fromIdx) nextIndex = toIdx;
      else if (fromIdx < cur.currentIndex && toIdx >= cur.currentIndex) nextIndex -= 1;
      else if (fromIdx > cur.currentIndex && toIdx <= cur.currentIndex) nextIndex += 1;

      setQueue({ ...cur, items, currentIndex: nextIndex });

      if (cur.kind === 'GYMNAST_GROUP') {
        const visibleIds = cur.items.map((i) => i.athleteId).filter((id): id is string => Boolean(id));
        const existingOrder = stateRef.current.settings.coachGymnastMusicOrder?.[cur.contextId] ?? [];
        const updatedOrder = reorderGymnastOrder(existingOrder, visibleIds, fromIdx, toIdx);
        mutate((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            coachGymnastMusicOrder: {
              ...(prev.settings.coachGymnastMusicOrder ?? {}),
              [cur.contextId]: updatedOrder,
            },
          },
        }));
      } else if (cur.kind === 'PREP_PLAN' || cur.kind === 'FOLDER') {
        const orderedIds = items.map((i) => i.assignmentId);
        const rank = new Map(orderedIds.map((id, idx) => [id, idx]));
        const targetType = cur.kind === 'PREP_PLAN' ? 'PREP_PLAN' : 'FOLDER';
        mutate((prev) => ({
          ...prev,
          coachMusicAssignments: prev.coachMusicAssignments.map((a) => {
            if (a.targetType !== targetType || a.targetId !== cur.contextId) return a;
            const nextOrder = rank.get(a.id);
            return nextOrder === undefined ? a : { ...a, order: nextOrder };
          }),
        }));
      }
    },
    [mutate],
  );

  const addMarkToCurrent = useCallback(
    (label: string, timeSec?: number) => {
      const item = currentItemRef.current;
      if (!item) return;
      const rawTime = timeSec ?? clockStore.get().effectiveTimeSec;
      const dur = effectiveDurationOf(item);
      const clamped = Math.max(0, Math.min(dur, rawTime));
      const defaultLabel = t.music.markDefaultLabel.replace('{n}', String((item.marks?.length ?? 0) + 1));
      const finalLabel = label.trim() || defaultLabel;
      mutate((prev) =>
        addMusicAssignmentMark(prev, item.assignmentId, {
          id: uid(),
          timeSec: clamped,
          label: finalLabel,
        }),
      );
    },
    [clockStore, mutate, t.music.markDefaultLabel],
  );

  const deleteMarkFromCurrent = useCallback(
    (markId: string) => {
      const item = currentItemRef.current;
      if (!item) return;
      mutate((prev) => deleteMusicAssignmentMark(prev, item.assignmentId, markId));
    },
    [mutate],
  );

  const archiveCurrentAssignment = useCallback(() => {
    const cur = queueRef.current;
    const item = currentItemRef.current;
    if (!cur || !item) return;
    const wasActive = status === 'playing' || status === 'lead-in' || status === 'delay';
    mutate((prev) => setMusicAssignmentArchived(prev, item.assignmentId, true));
    const remaining = cur.items.filter((_, idx) => idx !== cur.currentIndex);
    if (remaining.length === 0) {
      void engineRef.current?.stop();
      setQueue(null);
      return;
    }
    const nextIndex = Math.min(cur.currentIndex, remaining.length - 1);
    const nextQ: MusicQueueState = {
      ...cur,
      items: remaining,
      currentIndex: nextIndex,
      cuedPaused: false,
      shouldAutoPlay: false,
    };
    setQueue(nextQ);
    const nextItem = remaining[nextIndex];
    if (nextItem) {
      const shouldContinue = wasActive && cur.kind !== 'GYMNAST_GROUP';
      void engineRef.current?.loadAndPlay(nextItem, { delaySec: 0, autoPlay: shouldContinue });
    }
  }, [mutate, status]);

  const setDelayedStart = useCallback((enabled: boolean, sec?: DelayedStartSec) => {
    setDelayedStartEnabled(enabled);
    if (sec !== undefined) setDelayedStartSec(sec);
  }, []);

  const openFullPlayer = useCallback(() => {
    setWidgetMode('full');
  }, []);

  const cuedNextLabel = liveQueue?.cuedPaused && currentItem ? currentItem.targetLabel : null;
  const isPlaying = status === 'playing' || status === 'lead-in' || status === 'delay';

  const value = useMemo<CoachMusicContextValue>(
    () => ({
      queue: liveQueue,
      currentItem,
      status,
      isPlaying,
      effectiveDurationSec,
      cuedNextLabel,
      delayedStartEnabled,
      delayedStartSec,
      widgetMode,
      setWidgetMode,
      setDelayedStart,
      playGymnast,
      playPrepPlan,
      playFolder,
      playSingleAssignment,
      togglePlayPause,
      pauseForPreview,
      stop,
      closeWidget,
      next,
      prev,
      seek,
      jumpToQueueIndex,
      swapCurrentGymnastSong,
      swapQueueGymnastSong,
      reorderQueue,
      addMarkToCurrent,
      deleteMarkFromCurrent,
      archiveCurrentAssignment,
      openFullPlayer,
      openImportWithFiles,
    }),
    [
      liveQueue,
      currentItem,
      status,
      isPlaying,
      effectiveDurationSec,
      cuedNextLabel,
      delayedStartEnabled,
      delayedStartSec,
      widgetMode,
      setDelayedStart,
      playGymnast,
      playPrepPlan,
      playFolder,
      playSingleAssignment,
      togglePlayPause,
      pauseForPreview,
      stop,
      closeWidget,
      next,
      prev,
      seek,
      jumpToQueueIndex,
      swapCurrentGymnastSong,
      swapQueueGymnastSong,
      reorderQueue,
      addMarkToCurrent,
      deleteMarkFromCurrent,
      archiveCurrentAssignment,
      openFullPlayer,
      openImportWithFiles,
    ],
  );

  return (
    <CoachMusicClockContext.Provider value={clockStore}>
      <CoachMusicContext.Provider value={value}>{children}</CoachMusicContext.Provider>
    </CoachMusicClockContext.Provider>
  );
}

export function useCoachMusic(): CoachMusicContextValue {
  const ctx = useContext(CoachMusicContext);
  if (!ctx) throw new Error('useCoachMusic must be used inside CoachMusicProvider');
  return ctx;
}

const noopSubscribe = () => () => {};
const getDefaultClock = () => DEFAULT_CLOCK;

export function useCoachMusicClock(): MusicPlayerClock {
  const store = useContext(CoachMusicClockContext);
  return useSyncExternalStore(
    store ? store.subscribe : noopSubscribe,
    store ? store.get : getDefaultClock,
  );
}
