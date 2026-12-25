import {
  Clock,
  Hash,
  Music,
  PanelRightClose,
  PanelRightOpen,
  Trophy,
  Users,
} from 'lucide-react';
import {
  useCallback,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useAppState } from '../../../context/AppContext';
import { useCoachGroupMode } from '../../../context/CoachGroupModeContext';
import { useCoachMusic } from '../../../context/CoachMusicContext';
import { useCoachWidgets, useCoachWidgetsClock, type CoachTimerSlot } from '../../../context/CoachWidgetsContext';
import { ALL_GROUP_WIDGET_IDS, type FocusToolSize } from '../../../storage/focusSession';
import type { GroupWidgetId } from '../../../types';
import { sumCounterEntries } from '../../../utils/focusChallengeRunner';
import { fmt } from '../../../utils/search';
import { useWidgetPaneResize } from '../../../utils/useWidgetPaneResize';
import {
  createWidgetResizeDrag,
  resolveWidgetResizeSnap,
  stepWidgetResizeDrag,
  type WidgetResizeDragState,
  type WidgetResizeSnapHint,
} from '../../../utils/widgetResizeSnap';
import { IconCornerBadge } from '../../common/Controls';
import { WidgetResizeHandle } from '../../common/WidgetResizeHandle';
import { FocusChallengeWidget } from '../../focus/FocusChallengeWidget';
import { FocusCounterWidget } from '../../focus/FocusCounterWidget';
import { FocusTimerWidget } from '../../focus/FocusTimerWidget';
import { GroupMusicWidget } from './GroupMusicWidget';

const DEFAULT_PANEL_WIDTH = 360;
const DEFAULT_CARD_HEIGHT = 310;

/**
 * Renders one Group Mode widget card (`timer1`, `timer2`, `counter`, `music`, `challenge`)
 * wired to shared `CoachWidgetsContext` / `CoachMusicContext` or the individual per-athlete Counter.
 */
function GroupWidgetCard({
  id,
  size,
  coexistCompact = false,
}: {
  id: GroupWidgetId;
  size: FocusToolSize;
  coexistCompact?: boolean;
}) {
  const { t } = useAppState();
  const gm = t.coach.groupMode;
  const {
    activeGroup,
    roster,
    selectedAthlete,
    setWidgetSize,
    closeWidget,
    athleteCounter,
  } = useCoachGroupMode();
  const widgets = useCoachWidgets();
  const now = useCoachWidgetsClock();
  const { status: musicStatus } = useCoachMusic();

  if (id === 'timer1' || id === 'timer2') {
    const slot: CoachTimerSlot = id;
    const timer = slot === 'timer1' ? widgets.timer1 : widgets.timer2;
    const title = slot === 'timer1' ? t.coach.widgets.timer1 : t.coach.widgets.timer2;
    const externallyMuted = musicStatus === 'playing' || musicStatus === 'lead-in';
    return (
      <FocusTimerWidget
        size={size}
        coexistCompact={coexistCompact}
        controller={{
          timer,
          now,
          title,
          baseTone: slot === 'timer1' ? 'COND' : 'SR',
          externallyMuted,
          showAutoRest: false,
          showTabataPresets: true,
          widgetScope: 'coach',
          coachSlot: slot,
          onSizeChange: (next) => setWidgetSize(id, next),
          onClose: () => closeWidget(id),
          setTimerMode: (mode) => widgets.setTimerMode(slot, mode),
          toggleMute: () => widgets.toggleMute(slot),
          setStartDelay: (seconds) => widgets.setStartDelay(slot, seconds),
          toggleStopwatch: () => widgets.toggleStopwatch(slot),
          resetStopwatch: () => widgets.resetStopwatch(slot),
          selectCountdownPreset: (seconds) => widgets.selectCountdownPreset(slot, seconds),
          toggleCountdown: () => widgets.toggleCountdown(slot),
          resetCountdown: () => widgets.resetCountdown(slot),
          addCountdownPreset: widgets.addCountdownPreset,
          removeCountdownPreset: widgets.removeCountdownPreset,
          setTabataConfig: (cfg) => widgets.setTabataConfig(slot, cfg),
          toggleTabata: () => widgets.toggleTabata(slot),
          skipTabataPhase: () => widgets.skipTabataPhase(slot),
          resetTabata: () => widgets.resetTabata(slot),
          saveTabataPreset: widgets.saveTabataPreset,
          deleteTabataPreset: widgets.deleteTabataPreset,
          applyTabataPreset: (preset) => widgets.applyTabataPreset(slot, preset),
        }}
      />
    );
  }

  if (id === 'counter') {
    const counter = athleteCounter.state;
    const title = selectedAthlete
      ? fmt(gm.counterForAthlete, { name: selectedAthlete.name })
      : t.focus.counterTitle;
    return (
      <FocusCounterWidget
        size={size}
        coexistCompact={coexistCompact}
        controller={{
          title,
          mode: counter.mode,
          count: counter.count,
          entries: counter.entries,
          note: counter.note,
          onSizeChange: (next) => setWidgetSize('counter', next),
          onClose: () => closeWidget('counter'),
          incrementCounter: athleteCounter.incrementCounter,
          setCounterMode: athleteCounter.setCounterMode,
          addCounterEntry: athleteCounter.addCounterEntry,
          removeCounterEntry: athleteCounter.removeCounterEntry,
          resetCounter: athleteCounter.resetCounter,
          setCounterNote: athleteCounter.setCounterNote,
          saveAndNewCounter: athleteCounter.saveAndNewCounter,
          widgetScope: 'coach',
        }}
      />
    );
  }

  if (id === 'music') {
    return (
      <GroupMusicWidget
        activeGroupId={activeGroup?.id ?? ''}
        size={size}
        coexistCompact={coexistCompact}
        onSizeChange={(next) => setWidgetSize('music', next)}
        onClose={() => closeWidget('music')}
      />
    );
  }

  const presentAthletes = roster?.presentAthletes ?? [];
  return (
    <FocusChallengeWidget
      size={size}
      coexistCompact={coexistCompact}
      controller={{
        challenge: widgets.challenge,
        now,
        onSizeChange: (next) => setWidgetSize('challenge', next),
        onClose: () => closeWidget('challenge'),
        updateChallengeSetup: widgets.updateChallengeSetup,
        startChallenge: widgets.startChallenge,
        selectChallengeParticipant: widgets.selectChallengeParticipant,
        logChallengeValue: widgets.logChallengeValue,
        undoLastChallengeAttempt: widgets.undoLastChallengeAttempt,
        toggleChallengeTimed: widgets.toggleChallengeTimed,
        resetChallengeTimedClock: widgets.resetChallengeTimedClock,
        stepChallengeTimedCursor: widgets.stepChallengeTimedCursor,
        editChallengeTimedSlot: widgets.editChallengeTimedSlot,
        endChallenge: widgets.endChallenge,
        setChallengeResultsMeta: widgets.setChallengeResultsMeta,
        saveChallengeResult: widgets.saveChallengeResult,
        rematchChallenge: widgets.rematchChallenge,
        newChallengeSetup: widgets.newChallengeSetup,
        widgetScope: 'coach',
        setupHeaderSlot: presentAthletes.length > 0 ? (
          <button
            type="button"
            className="kh-btn pressable w-full"
            data-size="sm"
            data-on-tile="true"
            onClick={() => widgets.loadChallengeFromGroup(presentAthletes)}
          >
            <Users size={14} />
            <span>{gm.loadPresentGymnasts} ({presentAthletes.length})</span>
          </button>
        ) : undefined,
      }}
    />
  );
}

/** Per-widget vertically resizable container inside the Tablet Landscape right side-panel. */
function ResizableLandscapeWidgetCard({ id }: { id: GroupWidgetId }) {
  const { t } = useAppState();
  const { session, setWidgetSize, setWidgetHeightPx } = useCoachGroupMode();
  const size = session.widgetSizes[id] ?? 'HALF';
  const storedHeight = session.widgetHeightsPx?.[id] ?? DEFAULT_CARD_HEIGHT;
  const boxRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<WidgetResizeDragState | null>(null);
  const [snapHint, setSnapHint] = useState<WidgetResizeSnapHint>(null);

  if (size === 'STRIP') {
    return <GroupWidgetCard id={id} size="STRIP" />;
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const box = boxRef.current;
    if (!box) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const startH = Math.round(box.getBoundingClientRect().height);
    dragRef.current = createWidgetResizeDrag(e.clientY, startH, 680, e.timeStamp);
    setSnapHint(null);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const box = boxRef.current;
    if (!drag || !box) return;
    const { previewHeight, snapHint: nextHint } = stepWidgetResizeDrag(drag, e.clientY, 170, true, e.timeStamp);
    box.style.height = `${previewHeight}px`;
    setSnapHint(nextHint);
  };

  const finishDrag = (e: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const drag = dragRef.current;
    const box = boxRef.current;
    if (!drag || !box) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setSnapHint(null);
    if (cancelled) {
      box.style.height = `${storedHeight}px`;
      return;
    }
    const result = resolveWidgetResizeSnap({
      rawHeight: drag.rawH,
      startHeight: drag.startH,
      minHeight: 170,
      maxHeight: 680,
      velocityY: drag.velocityY,
      allowFull: true,
    });
    if (result.action === 'STRIP' || result.action === 'FULL') {
      setWidgetSize(id, result.action);
    } else {
      box.style.height = `${result.heightPx}px`;
      setWidgetHeightPx(id, result.heightPx);
    }
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setWidgetHeightPx(id, storedHeight - 28);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setWidgetHeightPx(id, storedHeight + 28);
    }
  };

  return (
    <div className="flex flex-col">
      <div
        ref={boxRef}
        className="flex flex-col overflow-hidden"
        style={{ height: `${storedHeight}px`, minHeight: '160px', maxHeight: '680px' }}
      >
        <GroupWidgetCard id={id} size="HALF" />
      </div>
      <WidgetResizeHandle
        snapHint={snapHint}
        ariaLabel={t.coach.groupMode.resizeWidget}
        ariaValueMin={160}
        ariaValueMax={680}
        ariaValueNow={storedHeight}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => finishDrag(e, false)}
        onPointerCancel={(e) => finishDrag(e, true)}
      />
    </div>
  );
}

/**
 * Tablet Landscape docked right widgets side-panel with:
 * - Draggable horizontal width divider (`cursor-col-resize`)
 * - Collapse-to-strip button
 * - Per-widget vertical height resize handle (`WidgetResizeHandle`)
 */
export function GroupLandscapeWidgetsPanel() {
  const { t } = useAppState();
  const gm = t.coach.groupMode;
  const {
    session,
    athleteCounter,
    setWidgetPanelWidthPx,
    toggleWidgetPanelCollapsed,
  } = useCoachGroupMode();
  const { isTimer1Running, isTimer2Running, isChallengeActive } = useCoachWidgets();
  const { status: musicStatus } = useCoachMusic();

  const openIds = ALL_GROUP_WIDGET_IDS.filter((id) => session.openWidgets[id]);
  const panelWidth = session.widgetPanelWidthPx ?? DEFAULT_PANEL_WIDTH;
  const panelRef = useRef<HTMLElement>(null);
  const dragWidthRef = useRef<{ startX: number; startW: number } | null>(null);

  if (openIds.length === 0) return null;

  const isMusicLive = musicStatus === 'playing' || musicStatus === 'lead-in' || musicStatus === 'delay';
  const counterState = athleteCounter.state;
  const counterNum =
    counterState.mode === 'SUM' ? Math.round(sumCounterEntries(counterState.entries)) : counterState.count;
  const counterHasValue =
    counterState.mode === 'SUM' ? counterState.entries.length > 0 : counterState.count > 0;

  if (session.widgetPanelCollapsed) {
    return (
      <aside
        data-group-widgets-panel="collapsed"
        data-no-swipe
        className="flex h-full w-14 flex-none flex-col items-center gap-2 border-l border-line bg-card/85 py-2.5"
      >
        <button
          type="button"
          className="kh-icon-btn pressable !size-9"
          onClick={toggleWidgetPanelCollapsed}
          aria-label={gm.expandWidgets}
          title={gm.expandWidgets}
        >
          <PanelRightOpen size={17} />
        </button>
        <div className="flex flex-col items-center gap-2 pt-1">
          {openIds.map((id) => {
            const icon =
              id === 'timer1' || id === 'timer2' ? <Clock size={16} /> :
              id === 'counter' ? <Hash size={16} /> :
              id === 'music' ? <Music size={16} /> :
              <Trophy size={16} />;
            const tone =
              id === 'timer1' ? 'COND' : id === 'timer2' ? 'SR' : id === 'counter' ? 'DAILY' : id === 'music' ? 'PH' : 'PB';
            const dot =
              (id === 'timer1' && isTimer1Running) ||
              (id === 'timer2' && isTimer2Running) ||
              (id === 'music' && isMusicLive) ||
              (id === 'challenge' && isChallengeActive);
            const isRunning = dot || (id === 'counter' && counterHasValue);
            const badge =
              id === 'timer1'
                ? '1'
                : id === 'timer2'
                  ? '2'
                  : id === 'counter' && counterHasValue
                    ? (counterNum > 99 ? '99+' : counterNum)
                    : undefined;
            return (
              <span key={id} className="relative inline-flex">
                <button
                  type="button"
                  data-tone={tone}
                  data-active={isRunning ? 'true' : undefined}
                  className="kh-icon-btn pressable !size-9"
                  onClick={toggleWidgetPanelCollapsed}
                  aria-label={gm.expandWidgets}
                  title={gm.expandWidgets}
                >
                  <span data-tone-ink={isRunning ? '' : undefined} className="grid place-items-center">{icon}</span>
                </button>
                <IconCornerBadge
                  badge={badge}
                  dot={dot}
                  tone={isRunning ? tone : 'NEUTRAL'}
                  dotVariant={id === 'challenge' ? 'tone' : 'ok'}
                />
              </span>
            );
          })}
        </div>
      </aside>
    );
  }

  const onDividerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const panel = panelRef.current;
    if (!panel) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragWidthRef.current = { startX: e.clientX, startW: Math.round(panel.getBoundingClientRect().width) };
  };

  const onDividerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragWidthRef.current;
    const panel = panelRef.current;
    if (!drag || !panel) return;
    const nextW = Math.max(280, Math.min(580, drag.startW + (drag.startX - e.clientX)));
    panel.style.width = `${nextW}px`;
  };

  const onDividerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragWidthRef.current;
    const panel = panelRef.current;
    if (!drag || !panel) return;
    dragWidthRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const finalW = Math.max(280, Math.min(580, drag.startW + (drag.startX - e.clientX)));
    setWidgetPanelWidthPx(finalW);
  };

  return (
    <div className="relative flex h-full flex-none" data-no-swipe>
      {/* Draggable horizontal divider */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={gm.resizePanel}
        aria-valuemin={280}
        aria-valuemax={580}
        aria-valuenow={panelWidth}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') { e.preventDefault(); setWidgetPanelWidthPx(panelWidth + 24); }
          else if (e.key === 'ArrowRight') { e.preventDefault(); setWidgetPanelWidthPx(panelWidth - 24); }
        }}
        onPointerDown={onDividerDown}
        onPointerMove={onDividerMove}
        onPointerUp={onDividerUp}
        onPointerCancel={onDividerUp}
        className="group flex w-2.5 flex-none cursor-col-resize touch-none items-center justify-center bg-transparent hover:bg-hover/60"
      >
        <span className="h-12 w-1 rounded-full bg-line transition-colors group-hover:bg-muted" aria-hidden="true" />
      </div>

      <aside
        ref={panelRef}
        data-group-widgets-panel="docked"
        style={{ width: `${panelWidth}px` }}
        className="flex h-full flex-col border-l border-line bg-canvas/85"
      >
        <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
          <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-muted">
            {gm.widgetsPanelTitle}
          </span>
          <div className="flex items-center gap-1">
            {openIds.length > 0 && (
              <button
                type="button"
                className="kh-mini-btn pressable"
                onClick={toggleWidgetPanelCollapsed}
                aria-label={gm.collapseWidgets}
                title={gm.collapseWidgets}
              >
                <PanelRightClose size={15} />
              </button>
            )}
          </div>
        </div>
        <div className="no-scrollbar min-h-0 flex-1 space-y-2.5 overflow-y-auto p-2.5">
          {openIds.map((id) => (
            <ResizableLandscapeWidgetCard key={id} id={id} />
          ))}
        </div>
      </aside>
    </div>
  );
}

/**
 * Mobile (`< 768px`) & Tablet Portrait pinned widgets workspace mirroring Gymnast Focus Mode (`FocusWorkspace`):
 * - At most 1 widget in resizable Half view (with `WidgetResizeHandle`).
 * - All other open widgets auto-collapse to 1-line Strips stacked above it.
 */
export function GroupPinnedWidgetsBar({ coexist = false }: { coexist?: boolean }) {
  const { session, setWidgetSize, setMobileHalfHeightPx } = useCoachGroupMode();
  const paneRef = useRef<HTMLDivElement>(null);
  const halfBoxRef = useRef<HTMLDivElement>(null);

  const openIds = ALL_GROUP_WIDGET_IDS.filter((id) => session.openWidgets[id]);
  const fullId = openIds.find((id) => session.widgetSizes[id] === 'FULL') ?? null;

  // At most 1 Half widget; all others render as 1-line Strips stacked above it
  const halfCandidates = openIds.filter((id) => session.widgetSizes[id] === 'HALF');
  const primaryHalfId: GroupWidgetId | null =
    halfCandidates.length > 0
      ? (session.lastExpandedWidget && halfCandidates.includes(session.lastExpandedWidget)
          ? session.lastExpandedWidget
          : halfCandidates[halfCandidates.length - 1])
      : null;

  const stripIds = openIds.filter((id) => id !== primaryHalfId && id !== fullId);
  const storedHalfHeight = coexist ? session.mobileCoexistHeightPx : session.mobileHalfHeightPx;
  const noopSync = useCallback(() => {}, []);

  const handleSnap = (action: 'STRIP' | 'FULL') => {
    if (!primaryHalfId) return;
    if (action === 'STRIP') setWidgetSize(primaryHalfId, 'STRIP');
    else if (action === 'FULL' && !coexist) setWidgetSize(primaryHalfId, 'FULL');
  };

  const handleCommit = (h: number) => setMobileHalfHeightPx(h, coexist);

  const resize = useWidgetPaneResize({
    paneRef,
    halfBoxRef,
    minHeightPx: coexist ? 150 : 180,
    maxViewportRatio: coexist ? 0.42 : 0.62,
    maxHeightCss: coexist ? '42dvh' : '62dvh',
    allowFull: !coexist,
    shiftMain: false,
    syncOffset: noopSync,
    onSnap: handleSnap,
    onCommitHeight: handleCommit,
  });

  if (openIds.length === 0 || fullId) return null;

  return (
    <div
      ref={paneRef}
      data-group-pinned-widgets
      data-no-swipe
      className="flex-none border-b border-line bg-canvas/95 px-2.5 pt-2 pb-1"
    >
      <div className="mx-auto max-w-3xl space-y-1.5">
        {stripIds.map((id) => (
          <GroupWidgetCard key={id} id={id} size="STRIP" coexistCompact={coexist} />
        ))}
        {primaryHalfId && (
          <div>
            <div
              ref={halfBoxRef}
              className="flex flex-col overflow-hidden"
              style={{
                height: storedHalfHeight ? `${storedHalfHeight}px` : coexist ? '210px' : '275px',
                minHeight: coexist ? '150px' : '180px',
                maxHeight: coexist ? '42dvh' : '62dvh',
              }}
            >
              <GroupWidgetCard id={primaryHalfId} size="HALF" coexistCompact={coexist} />
            </div>
            <WidgetResizeHandle snapHint={resize.snapHint} {...resize.handleProps} />
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Full-Page Expanded widget overlay covering ONLY the center workspace + widgets area,
 * NEVER covering the left gymnast selection sidebar (Tablet) or the mobile gymnast switcher header.
 */
export function GroupFullWidgetOverlay() {
  const { session } = useCoachGroupMode();
  const fullId = ALL_GROUP_WIDGET_IDS.find(
    (id) => session.openWidgets[id] && session.widgetSizes[id] === 'FULL',
  );
  if (!fullId) return null;
  return (
    <div
      data-group-full-overlay
      data-no-swipe
      className="absolute inset-0 z-40 flex flex-col bg-canvas p-3 sm:p-4"
    >
      <div className="mx-auto flex h-full w-full max-w-4xl flex-1 flex-col min-h-0">
        <GroupWidgetCard id={fullId} size="FULL" />
      </div>
    </div>
  );
}
