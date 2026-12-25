import { UsersRound } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppState } from '../../../context/AppContext';
import { useCoachGroupMode } from '../../../context/CoachGroupModeContext';
import { ALL_GROUP_WIDGET_IDS } from '../../../storage/focusSession';
import { useNowMinutes } from '../../../utils/coachClock';
import { hashCoachPin } from '../../../utils/coachPin';
import { resolveGroupLiveBlocks } from '../../../utils/coachGroupMode';
import { ErrorBoundary } from '../../common/ErrorBoundary';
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
 * - Tablet Landscape: Fixed left gymnast sidebar | Center 3-tab athlete workspace | Docked resizable right widgets panel.
 * - Tablet Portrait: Slim collapsible avatar rail | Center 3-tab athlete workspace + Focus-style pinned widgets.
 * - Mobile (`< 768px`): Compact top header (Exit + Gymnast switcher pill + NOW icon + direct widget toggles + 3-tab pill)
 *   + Focus-style pinned widgets + centered athlete workspace.
 * - Full-Page Expanded Widget Invariant: never covers the left gymnast sidebar (or mobile gymnast switcher header).
 */
export function CoachGroupModeShell() {
  const { state, t } = useAppState();
  const gm = t.coach.groupMode;
  const {
    session,
    groupModeSettings,
    activeGroup,
    selectedAthlete,
    pinPrompt,
    dismissPinPrompt,
    confirmPinVerified,
    settingsModalOpen,
    closeSettingsModal,
    updateSessionSettings,
    emergencyResetAll,
    switchGroup,
    setActiveTab,
  } = useCoachGroupMode();

  const viewportMode = useGroupViewportMode();
  const isMobile = viewportMode === 'mobile';
  const isLandscape = viewportMode === 'tablet-landscape';
  const isPortrait = viewportMode === 'tablet-portrait';

  const nowMinutes = useNowMinutes(Boolean(activeGroup));
  const live = useMemo(
    () =>
      activeGroup
        ? resolveGroupLiveBlocks(state, activeGroup, session.lockedDate, nowMinutes)
        : {
            nowActivities: [],
            nextActivities: [],
            activityBySubgroupId: new Map(),
            sessions: [],
            isRest: false,
          },
    [state, activeGroup, session.lockedDate, nowMinutes],
  );

  const [portraitDrawerOpen, setPortraitDrawerOpen] = useState(false);
  const [groupPickerOpen, setGroupPickerOpen] = useState(false);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [hasLogOrPrepModal, setHasLogOrPrepModal] = useState(false);
  const [dockHostEl, setDockHostEl] = useState<HTMLDivElement | null>(null);

  const handleModalsChange = useCallback((_hasAny: boolean, hasLogOrPrep: boolean) => {
    setHasLogOrPrepModal(hasLogOrPrep);
  }, []);

  if (!activeGroup || !selectedAthlete) return null;

  const hasFullWidget = ALL_GROUP_WIDGET_IDS.some(
    (id) => session.openWidgets[id] && session.widgetSizes[id] === 'FULL',
  );

  const athleteTabView = (
    <ErrorBoundary
      key={`${selectedAthlete.id}:${session.activeTab}`}
      scope="tab"
      onHome={() => setActiveTab('training')}
    >
      {session.activeTab === 'training' && <TrainingView />}
      {session.activeTab === 'routines' && <RoutinesView />}
      {session.activeTab === 'stats' && <StatsView />}
    </ErrorBoundary>
  );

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
            hideNavPill={hasFullWidget}
            onOpenGroupPicker={() => setGroupPickerOpen(true)}
            onOpenSchedule={() => setScheduleModalOpen(true)}
          />
          <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
            <GroupPinnedWidgetsBar coexist={hasLogOrPrepModal} />
            <main
              data-surface
              className="min-h-0 flex-1 overflow-y-auto px-3 pt-3 pb-36"
            >
              <div className="mx-auto max-w-xl">
                <ScopedAthleteProvider
                  hideActionDock={hasFullWidget}
                  onModalsOpenChange={handleModalsChange}
                >
                  {athleteTabView}
                </ScopedAthleteProvider>
              </div>
            </main>
            {/* Full view fills below the gymnast-switcher header and hides ActionDock */}
            <GroupFullWidgetOverlay />
          </div>
        </>
      ) : (
        /* ================ TABLET LANDSCAPE & PORTRAIT ================ */
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          {/* Zone 1: Left Gymnast Selection Column (full on landscape, slim rail on portrait) */}
          <GroupSidebar
            live={live}
            collapsed={isPortrait}
            onToggleCollapse={isPortrait ? () => setPortraitDrawerOpen(true) : undefined}
            onOpenGroupPicker={() => setGroupPickerOpen(true)}
            onOpenSchedule={() => setScheduleModalOpen(true)}
          />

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
            <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
              {/* Top Bar inside center workspace: Athlete name · 3-tab .kh-nav-pill · Icon-only widget toggles */}
              <div
                data-group-center-header
                data-no-swipe
                className="kh-header-surface z-20 flex flex-none items-center justify-between gap-2 border-b border-line px-4 py-2"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    data-tone={activeGroup.tone}
                    className="size-2.5 flex-none rounded-full bg-tone-accent"
                  />
                  <span className="truncate text-sm font-extrabold text-ink">
                    {selectedAthlete.name}
                  </span>
                </div>

                <div className="flex-none">
                  <GroupModeNavPill activeTab={session.activeTab} onChange={setActiveTab} />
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
                  data-surface
                  className="h-full overflow-y-auto px-4 pt-3 pb-32"
                >
                  <div className="mx-auto max-w-2xl">
                    <ScopedAthleteProvider
                      hideActionDock={hasFullWidget}
                      dockPortalContainer={dockHostEl}
                      onModalsOpenChange={handleModalsChange}
                    >
                      {athleteTabView}
                    </ScopedAthleteProvider>
                  </div>
                </main>
                {/* Dock portal host centered cleanly over the center athlete column */}
                <div ref={setDockHostEl} className="pointer-events-none absolute inset-0 z-20" />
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
