import { ChevronsUpDown, PanelLeftOpen, UsersRound } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useAppState } from '../../../context/AppContext';
import { useCoachGroupMode } from '../../../context/CoachGroupModeContext';
import { ALL_GROUP_WIDGET_IDS } from '../../../storage/focusSession';
import type { GroupModeTabId } from '../../../types';
import { useNowMinutes } from '../../../utils/coachClock';
import { resolveGroupLiveBlocks } from '../../../utils/coachGroupMode';
import { resolveEffectiveAthleteDay } from '../../../utils/coachSchedule';
import { hashCoachPin } from '../../../utils/coachPin';
import { haptic } from '../../../utils/haptics';
import { useHideOnScroll } from '../../../utils/useHideOnScroll';
import { ErrorBoundary } from '../../common/ErrorBoundary';
import { PageSwiper } from '../../common/PageSwiper';
import { ToggleIconTooltip } from '../../common/ToggleIconTooltip';
import { RoutinesView } from '../../routines/RoutinesView';
import { StatsView } from '../../stats/StatsView';
import { TrainingView } from '../../training/TrainingView';
import { GroupMobileHeader } from './GroupMobileHeader';
import { GroupModeNavPill } from './GroupModeNavPill';
import { GroupModeSettingsModal } from './GroupModeSettingsModal';
import { GroupPinModal } from './GroupPinModal';
import { GroupPinRecoveryModal } from './GroupPinRecoveryModal';
import { GroupFullScheduleModal, GroupPickerModal } from './GroupScheduleModal';
import { GroupSidebar } from './GroupSidebar';
import { GroupWidgetBar } from './GroupWidgetBar';
import {
  GroupFullWidgetOverlay,
  GroupLandscapeWidgetsPanel,
  GroupPinnedWidgetsBar,
} from './GroupWidgetsArea';
import { ScopedAthleteProvider } from './ScopedAthleteProvider';

const SWIPE_THRESHOLD_PX = 26;

type GroupViewportMode = 'mobile' | 'tablet-portrait' | 'tablet-landscape';

function detectViewportMode(): GroupViewportMode {
  if (typeof window === 'undefined') return 'tablet-landscape';
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (w < 768) return 'mobile';
  if (w >= 1024 && w >= h) return 'tablet-landscape';
  return 'tablet-portrait';
}

function useGroupViewportMode(): GroupViewportMode {
  const [mode, setMode] = useState<GroupViewportMode>(detectViewportMode);
  useEffect(() => {
    const update = () => setMode(detectViewportMode());
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);
  return mode;
}

/**
 * Top-left circular icon-only launcher rendered in Coach `Header.tsx` right next to the Profile button
 * (mirroring Gymnast Focus Mode's 2-hole Grip button placement).
 */
export function CoachGroupModeButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      data-tour-id="header-group-mode-btn"
      data-tone="FX"
      className="kh-icon-btn pressable"
      onClick={onClick}
      aria-label={label}
      title={label}
    >
      <span data-tone-ink className="grid place-items-center">
        <UsersRound size={20} />
      </span>
    </button>
  );
}

/**
 * Multi-Gymnast (Group) Mode responsive shell:
 * - Tablet Landscape: Collapsible left gymnast sidebar | Center swipeable athlete workspace | Docked resizable right widgets panel.
 * - Tablet Portrait: Slim collapsible avatar rail | Center swipeable athlete workspace + Focus-style pinned widgets.
 * - Mobile (`< 768px`): Compact top header (Exit + swipeable Gymnast switcher pill + NOW icon + direct widget toggles)
 *   + Focus-style pinned widgets + centered swipeable athlete workspace with floating auto-hiding nav pill.
 * - Full-Page Expanded Widget Invariant: never covers the left gymnast sidebar (or mobile gymnast switcher header).
 */
export function CoachGroupModeShell() {
  const { state, t } = useAppState();
  const gm = t.coach.groupMode;
  const {
    session,
    groupModeSettings,
    visibleTabs,
    activeGroup,
    roster,
    selectedAthlete,
    selectedAthleteSession,
    pinPrompt,
    dismissPinPrompt,
    confirmPinVerified,
    settingsModalOpen,
    closeSettingsModal,
    updateSessionSettings,
    emergencyResetAll,
    switchGroup,
    switchAthleteByDelta,
    setActiveTab,
    toggleLandscapeSidebar,
    setAthleteScroll,
  } = useCoachGroupMode();

  const viewportMode = useGroupViewportMode();
  const isMobile = viewportMode === 'mobile';
  const isLandscape = viewportMode === 'tablet-landscape';
  const isPortrait = viewportMode === 'tablet-portrait';

  const nowMinutes = useNowMinutes(Boolean(activeGroup));
  const selectedAthleteHasOverride = useMemo(() => {
    if (!activeGroup || !selectedAthlete) return false;
    return resolveEffectiveAthleteDay(state, activeGroup, selectedAthlete.id, session.lockedDate).source !== 'GROUP';
  }, [state, activeGroup, selectedAthlete, session.lockedDate]);

  const live = useMemo(() => {
    if (!activeGroup) {
      return {
        nowActivities: [],
        nextActivities: [],
        activityBySubgroupId: new Map(),
        sessions: [],
        isRest: false,
      };
    }
    const groupLive = resolveGroupLiveBlocks(state, activeGroup, session.lockedDate, nowMinutes);
    if (!selectedAthlete || !selectedAthleteHasOverride) {
      return groupLive;
    }
    const athleteLive = resolveGroupLiveBlocks(state, activeGroup, session.lockedDate, nowMinutes, selectedAthlete.id);
    return {
      ...athleteLive,
      activityBySubgroupId: groupLive.activityBySubgroupId,
    };
  }, [state, activeGroup, selectedAthlete, selectedAthleteHasOverride, session.lockedDate, nowMinutes]);

  const [portraitDrawerOpen, setPortraitDrawerOpen] = useState(false);
  const [groupPickerOpen, setGroupPickerOpen] = useState(false);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [hasLogOrPrepModal, setHasLogOrPrepModal] = useState(false);
  const [mainEl, setMainEl] = useState<HTMLElement | null>(null);
  const [dockHostEl, setDockHostEl] = useState<HTMLDivElement | null>(null);
  const [modalHostEl, setModalHostEl] = useState<HTMLDivElement | null>(null);
  const headerSwipeRef = useRef<{ id: number; startX: number; startY: number; triggered: boolean } | null>(null);

  const navHidden = useHideOnScroll(mainEl);

  const handleModalsChange = useCallback((_hasAny: boolean, hasLogOrPrep: boolean) => {
    setHasLogOrPrepModal(hasLogOrPrep);
  }, []);

  const visibleTabsArray = useMemo(() => [...visibleTabs], [visibleTabs]);
  const selectedAthleteId = selectedAthlete?.id ?? '';

  const handleScrollPositionChange = useCallback(
    (tab: GroupModeTabId, top: number) => {
      if (selectedAthleteId) {
        setAthleteScroll(selectedAthleteId, tab, top);
      }
    },
    [selectedAthleteId, setAthleteScroll],
  );

  const renderTab = useCallback(
    (tab: GroupModeTabId) => (
      <ErrorBoundary
        key={`${selectedAthleteId}:${tab}`}
        scope="tab"
        onHome={() => setActiveTab('training')}
      >
        {tab === 'training' && <TrainingView />}
        {tab === 'routines' && <RoutinesView />}
        {tab === 'stats' && <StatsView />}
      </ErrorBoundary>
    ),
    [selectedAthleteId, setActiveTab],
  );

  if (!activeGroup || !selectedAthlete) return null;

  const hasFullWidget = ALL_GROUP_WIDGET_IDS.some(
    (id) => session.openWidgets[id] && session.widgetSizes[id] === 'FULL',
  );
  const sidebarCollapsedLandscape = Boolean(session.sidebarCollapsedLandscape);
  const canSwipeAthlete = (roster?.allOrdered.length ?? 0) > 1;

  const triggerHeaderSwipe = (dx: number, dy: number): boolean => {
    if (!canSwipeAthlete) return false;
    if (Math.abs(dy) < SWIPE_THRESHOLD_PX || Math.abs(dy) <= Math.abs(dx) * 1.2) return false;
    haptic('light');
    switchAthleteByDelta(dy < 0 ? 1 : -1);
    return true;
  };

  const onHeaderSwipeDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!canSwipeAthlete || !e.isPrimary || e.button !== 0) return;
    headerSwipeRef.current = { id: e.pointerId, startX: e.clientX, startY: e.clientY, triggered: false };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* pointer capture unavailable */
    }
  };

  const onHeaderSwipeMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const s = headerSwipeRef.current;
    if (!s || s.id !== e.pointerId || s.triggered) return;
    if (triggerHeaderSwipe(e.clientX - s.startX, e.clientY - s.startY)) {
      s.triggered = true;
    }
  };

  const onHeaderSwipeUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const s = headerSwipeRef.current;
    if (!s || s.id !== e.pointerId) return;
    headerSwipeRef.current = null;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    }
    if (!s.triggered) {
      triggerHeaderSwipe(e.clientX - s.startX, e.clientY - s.startY);
    }
  };

  const onHeaderSwipeCancel = (e: ReactPointerEvent<HTMLDivElement>) => {
    const s = headerSwipeRef.current;
    if (s && s.id === e.pointerId) headerSwipeRef.current = null;
  };

  const athleteTabView = (
    <PageSwiper
      tabs={visibleTabsArray}
      active={session.activeTab}
      onChange={setActiveTab}
      disabled={visibleTabsArray.length <= 1}
      sessionKey={selectedAthlete.id}
      initialScrollPositions={selectedAthleteSession.scrollByTab}
      onScrollPositionChange={handleScrollPositionChange}
      render={renderTab}
    />
  );

  const navPill = (
    <GroupModeNavPill
      tabs={visibleTabs}
      activeTab={session.activeTab}
      onChange={setActiveTab}
      hidden={navHidden || hasFullWidget}
      scrollContainer={mainEl}
    />
  );

  const mainTopPadding = visibleTabs.length > 1 ? 'pt-2' : 'pt-3';

  return (
    <div
      data-group-mode-shell={viewportMode}
      className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-canvas"
    >
      {isMobile ? (
        /* ==================== MOBILE (< 768px) ==================== */
        <>
          <GroupMobileHeader
            live={live}
            onOpenGroupPicker={() => setGroupPickerOpen(true)}
            onOpenSchedule={() => setScheduleModalOpen(true)}
          />
          <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
            <GroupPinnedWidgetsBar coexist={hasLogOrPrepModal} />
            <div className="relative min-h-0 flex-1 overflow-hidden">
              <main
                ref={setMainEl}
                data-surface
                data-surface-scroll
                className={`h-full overflow-y-auto px-3 ${mainTopPadding} pb-36`}
              >
                <div className="mx-auto max-w-xl">
                  {navPill}
                  <ScopedAthleteProvider
                    hideActionDock={hasFullWidget}
                    modalPortalContainer={modalHostEl}
                    scrollContainer={mainEl}
                    onModalsOpenChange={handleModalsChange}
                  >
                    {athleteTabView}
                  </ScopedAthleteProvider>
                </div>
              </main>
              <div
                ref={setModalHostEl}
                data-group-modal-host
                className="pointer-events-none absolute inset-0 z-30"
              />
            </div>
            {/* Full view fills below the gymnast-switcher header and hides ActionDock */}
            <GroupFullWidgetOverlay />
          </div>
        </>
      ) : (
        /* ================ TABLET LANDSCAPE & PORTRAIT ================ */
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          {/* Zone 1: Left Gymnast Selection Column (collapsible on landscape, slim rail on portrait) */}
          {isPortrait && (
            <GroupSidebar
              live={live}
              collapsed
              onToggleCollapse={() => setPortraitDrawerOpen(true)}
              onOpenGroupPicker={() => setGroupPickerOpen(true)}
              onOpenSchedule={() => setScheduleModalOpen(true)}
            />
          )}
          {isLandscape && !sidebarCollapsedLandscape && (
            <GroupSidebar
              live={live}
              collapsed={false}
              onToggleCollapse={toggleLandscapeSidebar}
              onOpenGroupPicker={() => setGroupPickerOpen(true)}
              onOpenSchedule={() => setScheduleModalOpen(true)}
            />
          )}

          {/* Tablet Portrait expanded sidebar overlay drawer */}
          {isPortrait && portraitDrawerOpen && (
            <div className="fixed inset-0 z-50 flex">
              <GroupSidebar
                live={live}
                collapsed={false}
                portraitOverlay
                onToggleCollapse={() => setPortraitDrawerOpen(false)}
                onOpenGroupPicker={() => {
                  setPortraitDrawerOpen(false);
                  setGroupPickerOpen(true);
                }}
                onOpenSchedule={() => {
                  setPortraitDrawerOpen(false);
                  setScheduleModalOpen(true);
                }}
              />
              <button
                type="button"
                aria-label={t.common.close}
                className="flex-1 bg-transparent"
                style={{ backgroundColor: 'var(--scrim)' }}
                onClick={() => setPortraitDrawerOpen(false)}
              />
            </div>
          )}

          {/* Zone 2: Center Athlete Workspace + Right Widgets Panel (Full overlay stays strictly inside Zone 2!) */}
          <div className="relative flex min-w-0 flex-1 overflow-hidden">
            <div className="relative z-0 flex min-w-0 flex-1 flex-col overflow-hidden">
              {/* Top Bar inside center workspace: optional sidebar reopen · swipeable athlete name · icon-only widget toggles */}
              <div
                data-group-center-header
                data-no-swipe
                className="kh-header-surface z-20 flex flex-none items-center justify-between gap-2 border-b border-line px-4 py-2"
              >
                <div className="flex min-w-0 items-center gap-2">
                  {isLandscape && sidebarCollapsedLandscape && (
                    <button
                      type="button"
                      className="kh-icon-btn pressable !size-9 flex-none"
                      onClick={toggleLandscapeSidebar}
                      aria-label={gm.expandSidebar}
                      title={gm.expandSidebar}
                    >
                      <PanelLeftOpen size={17} />
                    </button>
                  )}
                  <div
                    data-group-gymnast-swipe
                    onPointerDown={onHeaderSwipeDown}
                    onPointerMove={onHeaderSwipeMove}
                    onPointerUp={onHeaderSwipeUp}
                    onPointerCancel={onHeaderSwipeCancel}
                    onLostPointerCapture={onHeaderSwipeCancel}
                    title={canSwipeAthlete ? gm.swipeGymnastHint : undefined}
                    className={
                      canSwipeAthlete
                        ? 'flex min-w-0 cursor-grab select-none touch-none items-center gap-1.5 rounded-xl px-1.5 py-1 transition-colors hover:bg-hover active:cursor-grabbing'
                        : 'flex min-w-0 select-none items-center gap-1.5 px-1 py-1'
                    }
                  >
                    <span className="truncate text-sm font-extrabold text-ink">
                      {selectedAthlete.name}
                    </span>
                    {canSwipeAthlete && (
                      <ChevronsUpDown size={14} className="flex-none text-muted opacity-70" aria-hidden="true" />
                    )}
                  </div>
                </div>

                <div className="flex flex-none items-center justify-end">
                  <GroupWidgetBar />
                </div>
              </div>

              {/* Tablet Portrait pinned widgets bar (FocusWorkspace-style below top bar) */}
              {isPortrait && <GroupPinnedWidgetsBar coexist={hasLogOrPrepModal} />}

              {/* Centered mobile-like single-column Kohei athlete workspace */}
              <div className="relative min-h-0 flex-1 overflow-hidden">
                <main
                  ref={setMainEl}
                  data-surface
                  data-surface-scroll
                  className={`h-full overflow-y-auto px-4 ${mainTopPadding} pb-32`}
                >
                  <div className="mx-auto max-w-2xl">
                    {navPill}
                    <ScopedAthleteProvider
                      hideActionDock={hasFullWidget}
                      dockPortalContainer={dockHostEl}
                      modalPortalContainer={modalHostEl}
                      scrollContainer={mainEl}
                      onModalsOpenChange={handleModalsChange}
                    >
                      {athleteTabView}
                    </ScopedAthleteProvider>
                  </div>
                </main>
                {/* Dock portal host centered cleanly over the center athlete column */}
                <div ref={setDockHostEl} className="pointer-events-none absolute inset-0 z-20" />
                {/* Scoped athlete modal host anchored strictly inside the athlete workspace */}
                <div
                  ref={setModalHostEl}
                  data-group-modal-host
                  className="pointer-events-none absolute inset-0 z-30"
                />
              </div>
            </div>

            {/* Zone 3: Tablet Landscape docked resizable right widgets side-panel */}
            {isLandscape && <GroupLandscapeWidgetsPanel />}

            {/* Full-Page Expanded Widget Overlay — covers ONLY Zone 2, NEVER the left gymnast sidebar! */}
            <GroupFullWidgetOverlay />
          </div>
        </div>
      )}

      {/* Local Coach-level Group Mode Modals */}
      {groupPickerOpen && (
        <GroupPickerModal
          activeGroupId={activeGroup.id}
          date={session.lockedDate}
          onSelect={switchGroup}
          onClose={() => setGroupPickerOpen(false)}
        />
      )}

      {scheduleModalOpen && (
        <GroupFullScheduleModal
          group={activeGroup}
          athleteName={selectedAthleteHasOverride ? selectedAthlete.name : undefined}
          date={session.lockedDate}
          live={live}
          onClose={() => setScheduleModalOpen(false)}
        />
      )}

      {settingsModalOpen && <GroupModeSettingsModal onClose={closeSettingsModal} />}

      {pinPrompt && !recoveryOpen && (
        <GroupPinModal
          mode="verify"
          settings={groupModeSettings}
          prompt={pinPrompt.purpose === 'EXIT' ? gm.pinExitPrompt : gm.pinSettingsPrompt}
          onVerified={confirmPinVerified}
          onForgotPin={() => setRecoveryOpen(true)}
          onClose={dismissPinPrompt}
        />
      )}

      {pinPrompt && recoveryOpen && (
        <GroupPinRecoveryModal
          settings={groupModeSettings}
          onRecovered={(newPin) => {
            updateSessionSettings({ pin: undefined, pinHash: hashCoachPin(newPin) });
            setRecoveryOpen(false);
            confirmPinVerified();
          }}
          onEmergencyReset={emergencyResetAll}
          onClose={() => setRecoveryOpen(false)}
        />
      )}

      <ToggleIconTooltip />
    </div>
  );
}
