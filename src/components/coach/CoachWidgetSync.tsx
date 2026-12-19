import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { useAppState } from '../../context/AppContext';
import { useCoachMusic, useCoachMusicClock } from '../../context/CoachMusicContext';
import { useCoachWidgets } from '../../context/CoachWidgetsContext';
import type { AppState } from '../../types';
import { isAndroidApp } from '../../utils/android';
import {
  notifyWidgetPlaybackState,
  pullPendingWidgetTimer,
  syncCoachWidgetSnapshot,
} from '../../utils/coachWidgetNative';
import {
  buildCoachWidgetSnapshot,
  DEFAULT_WIDGET_TABATA_PRESETS,
  DEFAULT_WIDGET_TIMER_PRESETS_SEC,
  readLiveWidgetThemePalette,
  type WidgetTimerSnapshot,
} from '../../utils/coachWidgetSnapshot';
import { todayKey } from '../../utils/dates';
import { isAnyTimerRunning, type FocusTimerState } from '../../utils/focusTimers';
import { resolveMode, subscribeSystemColorMode } from '../../utils/themes';

const SNAPSHOT_DEBOUNCE_MS = 250;

function toWidgetTimerSnapshot(timer: FocusTimerState, state: AppState): WidgetTimerSnapshot {
  const presetsSec = state.settings.focusTimerPresets?.length
    ? [...state.settings.focusTimerPresets]
    : [...DEFAULT_WIDGET_TIMER_PRESETS_SEC];
  const tabataPresets = state.settings.focusTabataPresets?.length
    ? state.settings.focusTabataPresets.map((p) => ({
        workSec: p.workSeconds,
        restSec: p.restSeconds,
        rounds: p.rounds,
      }))
    : DEFAULT_WIDGET_TABATA_PRESETS.map((p) => ({ ...p }));

  return {
    mode: timer.mode,
    running: isAnyTimerRunning(timer),
    swAccumMs: timer.swAccumMs,
    swStartedAt: timer.swStartedAt,
    cdDurationMs: timer.cdDurationMs,
    cdRemainingMs: timer.cdRemainingMs,
    cdEndAt: timer.cdEndAt,
    tabataWorkSec: timer.tabataConfig.workSeconds,
    tabataRestSec: timer.tabataConfig.restSeconds,
    tabataRounds: timer.tabataConfig.rounds,
    tabataPhase: timer.tabataPhase,
    tabataRound: timer.tabataRound,
    tabataRemainingMs: timer.tabataRemainingMs,
    tabataEndAt: timer.tabataEndAt,
    muted: timer.muted,
    presetsSec,
    tabataPresets,
    updatedAt: Date.now(),
  };
}

function CoachWidgetSyncInner() {
  const { state, isCoach } = useAppState();
  const { timer1, applyExternalTimerSnapshot } = useCoachWidgets();
  const { currentItem, isPlaying, effectiveDurationSec, queue } = useCoachMusic();
  const { effectiveTimeSec } = useCoachMusicClock();

  const latestRef = useRef({
    state,
    isCoach,
    timer1,
    applyExternalTimerSnapshot,
    currentItem,
    isPlaying,
    effectiveTimeSec,
  });
  useLayoutEffect(() => {
    latestRef.current = {
      state,
      isCoach,
      timer1,
      applyExternalTimerSnapshot,
      currentItem,
      isPlaying,
      effectiveTimeSec,
    };
  });

  const didInitialSyncRef = useRef(false);
  const didNotifyMusicRef = useRef(false);

  const pushSnapshot = useCallback((timerOverride?: WidgetTimerSnapshot) => {
    const cur = latestRef.current;
    const resolvedMode = resolveMode(cur.state.settings.colorMode);
    const theme = readLiveWidgetThemePalette(cur.state.settings.theme, resolvedMode);
    const timer = timerOverride ?? toWidgetTimerSnapshot(cur.timer1, cur.state);
    const snapshot = buildCoachWidgetSnapshot({
      state: cur.state,
      dateKey: todayKey(),
      isCoachProfile: cur.isCoach,
      theme,
      timer,
      musicPlaying: cur.isPlaying,
      musicTitle: cur.currentItem?.title,
      musicTargetLabel: cur.currentItem?.targetLabel,
    });
    void syncCoachWidgetSnapshot(snapshot);
  }, []);

  // Initial sync via rAF so live CSS variables are painted; subsequent updates debounced 250ms.
  useEffect(() => {
    if (!didInitialSyncRef.current) {
      didInitialSyncRef.current = true;
      const rafId = window.requestAnimationFrame(() => {
        pushSnapshot();
      });
      return () => window.cancelAnimationFrame(rafId);
    }
    const timeoutId = window.setTimeout(() => {
      pushSnapshot();
    }, SNAPSHOT_DEBOUNCE_MS);
    return () => window.clearTimeout(timeoutId);
  }, [state, isCoach, timer1, currentItem, isPlaying, pushSnapshot]);

  // Lightweight playback state notification (includes position without rebuilding full schedule snapshot).
  const positionWholeSec = Math.floor(effectiveTimeSec);
  useEffect(() => {
    if (!isPlaying && !currentItem && !didNotifyMusicRef.current) return;
    didNotifyMusicRef.current = true;
    void notifyWidgetPlaybackState({
      playing: isPlaying,
      title: currentItem?.title,
      targetLabel: currentItem?.targetLabel,
      groupId: queue?.kind === 'GYMNAST_GROUP' ? queue.contextId : undefined,
      assignmentId: currentItem?.assignmentId,
      positionSec: latestRef.current.effectiveTimeSec,
      durationSec: effectiveDurationSec,
    });
  }, [isPlaying, currentItem, effectiveDurationSec, queue, positionWholeSec]);

  // Re-sync when OS prefers-color-scheme changes while colorMode === 'system'.
  useEffect(() => {
    if (state.settings.colorMode !== 'system') return;
    let rafId = 0;
    const unsubscribe = subscribeSystemColorMode(() => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        pushSnapshot();
      });
    });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      unsubscribe();
    };
  }, [state.settings.colorMode, pushSnapshot]);

  // Merge pending timer edits from the home-screen widget and refresh snapshot on resume.
  useEffect(() => {
    let cancelled = false;
    let rafId = 0;
    let removeAppListener: (() => void) | undefined;

    const onBecomeActive = async () => {
      const pending = await pullPendingWidgetTimer();
      if (cancelled) return;
      if (pending) {
        latestRef.current.applyExternalTimerSnapshot?.(pending);
      }
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        if (!cancelled) pushSnapshot(pending ?? undefined);
      });
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void onBecomeActive();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    void import('@capacitor/app')
      .then(async ({ App: NativeApp }) => {
        const handle = await NativeApp.addListener('appStateChange', ({ isActive }) => {
          if (isActive) void onBecomeActive();
        });
        if (cancelled) void handle.remove();
        else removeAppListener = () => { void handle.remove(); };
      })
      .catch(() => { /* plugin unavailable */ });

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      removeAppListener?.();
    };
  }, [pushSnapshot]);

  return null;
}

/** Headless Android widget synchronizer; renders nothing and incurs zero overhead on web. */
export function CoachWidgetSync() {
  if (!isAndroidApp()) return null;
  return <CoachWidgetSyncInner />;
}
