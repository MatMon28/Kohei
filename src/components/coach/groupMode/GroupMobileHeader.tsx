import { CalendarClock, ChevronDown, Clock, Lock, LogOut, Settings } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useAppState } from '../../../context/AppContext';
import { useCoachGroupMode } from '../../../context/CoachGroupModeContext';
import type { GroupResolvedLiveRotation } from '../../../utils/coachGroupMode';
import { hasCoachPin } from '../../../utils/coachPin';
import { cn } from '../../../utils/cn';
import { haptic } from '../../../utils/haptics';
import { initialsOf } from '../../../utils/search';
import { Modal } from '../../common/Modal';
import { ActivityIconBadge } from './GroupScheduleModal';
import { GroupWidgetBar } from './GroupWidgetBar';

const SWIPE_THRESHOLD_PX = 26;

/**
 * Mobile (`< 768px`) compact sticky top header:
 * - Exit icon, active gymnast switcher pill tinted in `group.tone` (tap opens Gymnast & Schedule
 *   sheet; swipe up/down cycles gymnasts in roster order), paired-subgroup NOW icon schedule
 *   trigger, and direct icon-only widget toggles.
 */
export function GroupMobileHeader({
  live,
  onOpenGroupPicker,
  onOpenSchedule,
}: {
  live: GroupResolvedLiveRotation;
  onOpenGroupPicker: () => void;
  onOpenSchedule: () => void;
}) {
  const { t } = useAppState();
  const gm = t.coach.groupMode;
  const {
    groupModeSettings,
    activeGroup,
    roster,
    selectedAthlete,
    selectAthlete,
    switchAthleteByDelta,
    requestExitGroupMode,
    requestOpenSettings,
  } = useCoachGroupMode();
  const [sheetOpen, setSheetOpen] = useState(false);
  const swipeRef = useRef<{ id: number; startX: number; startY: number; triggered: boolean } | null>(null);
  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (suppressTimerRef.current !== null) window.clearTimeout(suppressTimerRef.current);
  }, []);

  if (!activeGroup || !roster || !selectedAthlete) return null;

  const pinProtected = hasCoachPin(groupModeSettings);
  const canSwipeAthlete = roster.allOrdered.length > 1;

  const triggerSwipe = (dx: number, dy: number): boolean => {
    if (!canSwipeAthlete) return false;
    if (Math.abs(dy) < SWIPE_THRESHOLD_PX || Math.abs(dy) <= Math.abs(dx) * 1.2) return false;
    suppressClickRef.current = true;
    if (suppressTimerRef.current !== null) window.clearTimeout(suppressTimerRef.current);
    suppressTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = false;
      suppressTimerRef.current = null;
    }, 250);
    haptic('light');
    switchAthleteByDelta(dy < 0 ? 1 : -1);
    return true;
  };

  const onSwitcherPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!e.isPrimary || e.button !== 0) return;
    suppressClickRef.current = false;
    if (suppressTimerRef.current !== null) {
      window.clearTimeout(suppressTimerRef.current);
      suppressTimerRef.current = null;
    }
    swipeRef.current = { id: e.pointerId, startX: e.clientX, startY: e.clientY, triggered: false };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* pointer capture unavailable */
    }
  };

  const onSwitcherPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const s = swipeRef.current;
    if (!s || s.id !== e.pointerId || s.triggered) return;
    if (triggerSwipe(e.clientX - s.startX, e.clientY - s.startY)) {
      s.triggered = true;
    }
  };

  const onSwitcherPointerUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const s = swipeRef.current;
    if (!s || s.id !== e.pointerId) return;
    swipeRef.current = null;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    }
    if (!s.triggered) {
      triggerSwipe(e.clientX - s.startX, e.clientY - s.startY);
    }
  };

  const onSwitcherPointerCancel = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const s = swipeRef.current;
    if (s && s.id === e.pointerId) swipeRef.current = null;
  };

  return (
    <>
      <header
        data-group-mobile-header
        data-no-swipe
        className="kh-header-surface sticky top-0 z-[58] border-b border-line px-2.5 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2"
      >
        <div className="mx-auto max-w-3xl">
          {/* Exit + Gymnast switcher pill (tap opens sheet, vertical swipe switches gymnast) + NOW schedule + direct widget toggles */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              className="kh-icon-btn pressable !size-9 flex-none"
              onClick={requestExitGroupMode}
              aria-label={gm.exitBtn}
              title={gm.exitBtn}
            >
              <LogOut size={17} />
            </button>

            <button
              type="button"
              data-group-mobile-switcher
              data-tone={activeGroup.tone}
              onPointerDown={onSwitcherPointerDown}
              onPointerMove={onSwitcherPointerMove}
              onPointerUp={onSwitcherPointerUp}
              onPointerCancel={onSwitcherPointerCancel}
              onLostPointerCapture={onSwitcherPointerCancel}
              onClick={() => {
                if (suppressClickRef.current) {
                  suppressClickRef.current = false;
                  return;
                }
                setSheetOpen(true);
              }}
              aria-label={`${gm.pickGymnast}: ${selectedAthlete.name}`}
              title={canSwipeAthlete ? `${gm.pickGymnast} · ${gm.swipeGymnastHint}` : gm.pickGymnast}
              className="kh-tile pressable flex min-w-0 flex-1 touch-none items-center gap-1.5 !rounded-full px-2.5 py-1.5 text-left"
            >
              <span data-tone-ink className="grid size-6 flex-none place-items-center rounded-full border border-current/20 text-[10px] font-extrabold">
                {initialsOf(selectedAthlete.name)}
              </span>
              <span data-tone-ink className="min-w-0 flex-1 truncate text-xs font-extrabold">
                {selectedAthlete.name}
              </span>
              <ChevronDown size={13} className="flex-none opacity-75" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onOpenSchedule}
              aria-label={gm.openSchedule}
              title={gm.openSchedule}
              className="pressable flex h-9 flex-none items-center gap-0.5 rounded-full border border-line bg-inset px-1.5"
            >
              {live.nowActivities.length > 0 ? (
                live.nowActivities.slice(0, 2).map((act) => (
                  <ActivityIconBadge key={act.laneId} kind={act.kind} activity={act.activity} size="xs" />
                ))
              ) : (
                <Clock size={15} className="text-muted" />
              )}
            </button>

            <GroupWidgetBar compact />
          </div>
        </div>
      </header>

      {/* Mobile Gymnast & Schedule Sheet */}
      {sheetOpen && (
        <Modal
          title={activeGroup.name}
          eyebrow={gm.pickGymnast}
          onClose={() => setSheetOpen(false)}
          tone={activeGroup.tone}
          tall
          headerAction={
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="kh-mini-btn pressable"
                onClick={() => {
                  setSheetOpen(false);
                  requestOpenSettings();
                }}
                aria-label={gm.settingsBtn}
                title={gm.settingsBtn}
              >
                <Settings size={16} />
              </button>
              <button
                type="button"
                className="kh-mini-btn pressable"
                onClick={() => {
                  setSheetOpen(false);
                  requestExitGroupMode();
                }}
                aria-label={gm.exitBtn}
                title={gm.exitBtn}
              >
                {pinProtected ? <Lock size={16} /> : <LogOut size={16} />}
              </button>
            </div>
          }
        >
          <div className="space-y-3">
            {/* Switch Group + Full Schedule row */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-tone={activeGroup.tone}
                onClick={() => {
                  setSheetOpen(false);
                  onOpenGroupPicker();
                }}
                className="kh-tile pressable flex min-w-0 flex-1 items-center justify-between gap-2 !rounded-2xl px-3 py-2 text-left"
              >
                <span data-tone-ink className="truncate text-sm font-extrabold">{activeGroup.name}</span>
                <span className="text-xs font-bold opacity-80">{gm.switchGroup}</span>
              </button>
              <button
                type="button"
                className="kh-btn pressable flex-none"
                data-size="sm"
                onClick={() => {
                  setSheetOpen(false);
                  onOpenSchedule();
                }}
                aria-label={gm.openSchedule}
                title={gm.openSchedule}
              >
                <CalendarClock size={15} />
              </button>
            </div>

            {/* NOW / NEXT preview inside sheet */}
            {(live.nowActivities.length > 0 || live.nextActivities.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  setSheetOpen(false);
                  onOpenSchedule();
                }}
                className="kh-card pressable grid w-full grid-cols-2 gap-2 p-2.5 text-left"
              >
                <div className="space-y-1">
                  <div className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-muted">{gm.nowLabel}</div>
                  <div className="flex flex-wrap gap-1">
                    {live.nowActivities.length > 0 ? (
                      live.nowActivities.map((act) => (
                        <ActivityIconBadge key={`m-now:${act.laneId}`} kind={act.kind} activity={act.activity} size="sm" />
                      ))
                    ) : (
                      <span className="text-xs font-bold text-muted">—</span>
                    )}
                  </div>
                </div>
                <div className="space-y-1 border-l border-line pl-2">
                  <div className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-muted">{gm.nextLabel}</div>
                  <div className="flex flex-wrap gap-1">
                    {live.nextActivities.length > 0 ? (
                      live.nextActivities.map((act) => (
                        <ActivityIconBadge key={`m-next:${act.laneId}`} kind={act.kind} activity={act.activity} size="sm" />
                      ))
                    ) : (
                      <span className="text-xs font-bold text-muted">—</span>
                    )}
                  </div>
                </div>
              </button>
            )}

            {/* Fixed Subgroup-Divided Roster + Dimmed Absent at bottom of list */}
            <div className="space-y-3">
              {roster.sections.map((section) => {
                const sgActivity = section.subgroup ? live.activityBySubgroupId.get(section.subgroup.id) : undefined;
                const showHeader = Boolean(section.subgroup || (roster.sections.length > 1 && section.id === '__unassigned__'));
                return (
                  <div key={section.id} className="space-y-1">
                    {showHeader && (
                      <div className="flex items-center justify-between gap-2 px-1">
                        <span className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-muted">
                          {section.subgroup ? section.label : gm.unassignedSection}
                        </span>
                        {sgActivity && (
                          <ActivityIconBadge kind={sgActivity.kind} activity={sgActivity.activity} size="xs" />
                        )}
                      </div>
                    )}
                    <div className="space-y-1">
                      {section.athletes.map((ath) => {
                        const isSelected = ath.id === selectedAthlete.id;
                        return (
                          <button
                            key={ath.id}
                            type="button"
                            data-tone={isSelected ? activeGroup.tone : undefined}
                            aria-pressed={isSelected}
                            onClick={() => {
                              selectAthlete(ath.id);
                              setSheetOpen(false);
                            }}
                            className={cn(
                              'pressable flex w-full items-center gap-2.5 rounded-2xl px-3 py-2 text-left',
                              isSelected ? 'kh-tile' : 'hover:bg-hover',
                            )}
                          >
                            <span
                              data-tone-ink={isSelected ? '' : undefined}
                              className={cn(
                                'grid size-8 flex-none place-items-center rounded-full text-xs font-extrabold',
                                isSelected ? 'border border-current/20' : 'bg-inset text-muted',
                              )}
                            >
                              {initialsOf(ath.name)}
                            </span>
                            <span data-tone-ink={isSelected ? '' : undefined} className="min-w-0 flex-1 truncate text-sm font-extrabold">
                              {ath.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {roster.absent.length > 0 && (
                <div className="space-y-1 border-t border-line pt-2 opacity-55">
                  <div className="px-1 text-[11px] font-extrabold uppercase tracking-[0.06em] text-muted">
                    {gm.absentSection}
                  </div>
                  {roster.absent.map((ath) => {
                    const isSelected = ath.id === selectedAthlete.id;
                    return (
                      <button
                        key={ath.id}
                        type="button"
                        data-tone={isSelected ? activeGroup.tone : undefined}
                        aria-pressed={isSelected}
                        onClick={() => {
                          selectAthlete(ath.id);
                          setSheetOpen(false);
                        }}
                        className={cn(
                          'pressable flex w-full items-center gap-2.5 rounded-2xl px-3 py-1.5 text-left',
                          isSelected ? 'kh-tile' : 'hover:bg-hover',
                        )}
                      >
                        <span
                          data-tone-ink={isSelected ? '' : undefined}
                          className={cn(
                            'grid size-7 flex-none place-items-center rounded-full text-[11px] font-extrabold',
                            isSelected ? 'border border-current/20' : 'bg-inset text-muted',
                          )}
                        >
                          {initialsOf(ath.name)}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-xs font-bold">{ath.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
