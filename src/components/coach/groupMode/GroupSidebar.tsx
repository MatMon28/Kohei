import {
  ChevronDown,
  Clock,
  Lock,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
} from 'lucide-react';
import { useAppState } from '../../../context/AppContext';
import { useCoachGroupMode } from '../../../context/CoachGroupModeContext';
import type { GroupResolvedLiveRotation } from '../../../utils/coachGroupMode';
import { hasCoachPin } from '../../../utils/coachPin';
import { cn } from '../../../utils/cn';
import { initialsOf } from '../../../utils/search';
import { ActivityIconBadge } from './GroupScheduleModal';

/**
 * Left Gymnast Selection Column for Tablet Landscape (full fixed column) & Tablet Portrait
 * (collapsible slim avatar rail expandable on tap).
 *
 * - Single-select Group Pill at top (tinted in `group.tone`, tapping opens Group Picker Modal).
 * - NOW / NEXT & Full Schedule Card below (apparatus icons only; paired subgroup icons side by side).
 * - Fixed subgroup-divided roster (no MRU shuffling); subgroup headers show current apparatus icon.
 * - Absent gymnasts rendered dimmed immediately after the last subgroup (no gap).
 * - Bottom PIN-protected Exit + Settings buttons.
 */
export function GroupSidebar({
  live,
  collapsed,
  portraitOverlay = false,
  onToggleCollapse,
  onOpenGroupPicker,
  onOpenSchedule,
}: {
  live: GroupResolvedLiveRotation;
  collapsed: boolean;
  portraitOverlay?: boolean;
  onToggleCollapse?: () => void;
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
    requestExitGroupMode,
    requestOpenSettings,
  } = useCoachGroupMode();

  if (!activeGroup || !roster || !selectedAthlete) return null;

  const pinProtected = hasCoachPin(groupModeSettings);

  const handlePickAthlete = (id: string) => {
    selectAthlete(id);
    if (portraitOverlay && !collapsed) onToggleCollapse?.();
  };

  // ---- Slim Avatar Rail (Tablet Portrait collapsed) ----
  if (collapsed) {
    return (
      <aside
        data-group-sidebar="rail"
        data-no-swipe
        className="flex h-full w-16 flex-none flex-col items-center border-r border-line bg-canvas py-2.5"
      >
        <div className="flex flex-col items-center gap-1.5 pb-2">
          {onToggleCollapse && (
            <button
              type="button"
              className="kh-icon-btn pressable !size-9"
              onClick={onToggleCollapse}
              aria-label={gm.expandSidebar}
              title={gm.expandSidebar}
            >
              <PanelLeftOpen size={17} />
            </button>
          )}
          <button
            type="button"
            data-tone={activeGroup.tone}
            onClick={onOpenGroupPicker}
            aria-label={`${gm.switchGroup}: ${activeGroup.name}`}
            title={activeGroup.name}
            className="kh-tile pressable grid size-9 place-items-center !rounded-full text-xs font-extrabold"
          >
            <span data-tone-ink>{initialsOf(activeGroup.name)}</span>
          </button>
          <button
            type="button"
            onClick={onOpenSchedule}
            aria-label={gm.openSchedule}
            title={gm.openSchedule}
            className="kh-card pressable flex flex-col items-center gap-0.5 !rounded-2xl p-1.5"
          >
            {live.nowActivities.length > 0 ? (
              <span className="flex flex-wrap justify-center gap-0.5">
                {live.nowActivities.slice(0, 2).map((act) => (
                  <ActivityIconBadge key={act.laneId} kind={act.kind} activity={act.activity} size="xs" />
                ))}
              </span>
            ) : (
              <Clock size={14} className="text-muted" />
            )}
          </button>
        </div>

        <div className="no-scrollbar flex min-h-0 flex-1 flex-col items-center gap-1.5 overflow-y-auto px-1 py-1">
          {roster.sections.map((section, sIdx) => (
            <div key={section.id} className="flex flex-col items-center gap-1.5">
              {sIdx > 0 && <div className="my-0.5 h-px w-7 bg-line" aria-hidden="true" />}
              {section.athletes.map((ath) => {
                const isSelected = ath.id === selectedAthlete.id;
                return (
                  <button
                    key={ath.id}
                    type="button"
                    data-tone={isSelected ? activeGroup.tone : undefined}
                    aria-pressed={isSelected}
                    aria-label={ath.name}
                    title={ath.name}
                    onClick={() => handlePickAthlete(ath.id)}
                    className={cn(
                      'pressable grid size-10 place-items-center !rounded-full text-xs font-extrabold transition-colors',
                      isSelected ? 'kh-tile' : 'kh-icon-btn !size-10 text-ink',
                    )}
                  >
                    <span data-tone-ink={isSelected ? '' : undefined}>{initialsOf(ath.name)}</span>
                  </button>
                );
              })}
            </div>
          ))}

          {roster.absent.length > 0 && (
            <div className="mt-1 flex flex-col items-center gap-1.5 border-t border-line pt-1.5 opacity-55">
              {roster.absent.map((ath) => {
                const isSelected = ath.id === selectedAthlete.id;
                return (
                  <button
                    key={ath.id}
                    type="button"
                    data-tone={isSelected ? activeGroup.tone : undefined}
                    aria-pressed={isSelected}
                    aria-label={`${ath.name} (${gm.absentSection})`}
                    title={`${ath.name} (${gm.absentSection})`}
                    onClick={() => handlePickAthlete(ath.id)}
                    className={cn(
                      'pressable grid size-9 place-items-center !rounded-full text-[11px] font-extrabold',
                      isSelected ? 'kh-tile' : 'kh-icon-btn !size-9 text-muted',
                    )}
                  >
                    <span data-tone-ink={isSelected ? '' : undefined}>{initialsOf(ath.name)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-col items-center gap-1.5 pt-2">
          <button
            type="button"
            className="kh-icon-btn pressable !size-9"
            onClick={requestOpenSettings}
            aria-label={gm.settingsBtn}
            title={gm.settingsBtn}
          >
            <Settings size={16} />
          </button>
          <button
            type="button"
            data-tone="FAIL"
            className="kh-icon-btn pressable !size-9"
            onClick={requestExitGroupMode}
            aria-label={gm.exitBtn}
            title={gm.exitBtn}
          >
            <LogOut size={16} />
          </button>
        </div>
      </aside>
    );
  }

  // ---- Full Left Selection Column (Tablet Landscape or Expanded Portrait Drawer) ----
  return (
    <aside
      data-group-sidebar="full"
      data-no-swipe
      className={cn(
        'flex h-full w-64 flex-none flex-col border-r border-line bg-canvas',
        portraitOverlay && 'shadow-2xl',
      )}
    >
      {/* Top: Single-select Group Tile + NOW / NEXT Schedule Card */}
      <div className="space-y-2 p-3 pb-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-tone={activeGroup.tone}
            data-size="sm"
            onClick={onOpenGroupPicker}
            aria-label={`${gm.switchGroup}: ${activeGroup.name}`}
            title={gm.switchGroup}
            className="kh-tile pressable flex min-w-0 flex-1 items-center gap-2 px-3 py-2 text-left"
          >
            <span data-tone-ink className="min-w-0 flex-1 truncate text-sm font-extrabold">
              {activeGroup.name}
            </span>
            <ChevronDown size={15} className="flex-none opacity-75" aria-hidden="true" />
          </button>
          {onToggleCollapse && (
            <button
              type="button"
              className="kh-icon-btn pressable !size-9 flex-none"
              onClick={onToggleCollapse}
              aria-label={gm.collapseSidebar}
              title={gm.collapseSidebar}
            >
              <PanelLeftClose size={16} />
            </button>
          )}
        </div>

        {/* NOW / NEXT & Full Schedule Card (circular apparatus icons; paired subgroups side by side) */}
        <button
          type="button"
          data-group-schedule-card
          onClick={onOpenSchedule}
          aria-label={gm.openSchedule}
          title={gm.openSchedule}
          className="kh-card pressable flex w-full flex-col gap-1.5 p-2.5 text-left"
        >
          {live.nowActivities.length === 0 && live.nextActivities.length === 0 ? (
            <div className="flex items-center gap-2 text-xs font-bold text-muted">
              <Clock size={14} className="flex-none" aria-hidden="true" />
              <span className="truncate">{live.isRest ? gm.restDayToday : gm.noActiveRotation}</span>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <div className="min-w-0 space-y-1">
                <div className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-muted">
                  {gm.nowLabel}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {live.nowActivities.length > 0 ? (
                    live.nowActivities.map((act) => (
                      <ActivityIconBadge
                        key={`now:${act.laneId}`}
                        kind={act.kind}
                        activity={act.activity}
                        size="sm"
                      />
                    ))
                  ) : (
                    <span className="text-xs font-bold text-muted">—</span>
                  )}
                </div>
              </div>
              <div className="min-w-0 space-y-1 border-l border-line pl-2">
                <div className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-muted">
                  {gm.nextLabel}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {live.nextActivities.length > 0 ? (
                    live.nextActivities.map((act) => (
                      <ActivityIconBadge
                        key={`next:${act.laneId}`}
                        kind={act.kind}
                        activity={act.activity}
                        size="sm"
                      />
                    ))
                  ) : (
                    <span className="text-xs font-bold text-muted">—</span>
                  )}
                </div>
              </div>
            </div>
          )}
        </button>
      </div>

      {/* Fixed Subgroup-Divided Roster + Dimmed Absent immediately at bottom of list */}
      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-3 py-1.5" data-group-roster>
        <div className="space-y-2.5">
          {roster.sections.map((section) => {
            const sgActivity = section.subgroup ? live.activityBySubgroupId.get(section.subgroup.id) : undefined;
            const showHeader = Boolean(section.subgroup || (roster.sections.length > 1 && section.id === '__unassigned__'));
            return (
              <div key={section.id} className="space-y-1.5">
                {showHeader && (
                  <div className="flex items-center justify-between gap-2 px-1">
                    <span className="truncate text-[11px] font-extrabold uppercase tracking-[0.06em] text-muted">
                      {section.subgroup ? section.label : gm.unassignedSection}
                    </span>
                    {sgActivity && (
                      <ActivityIconBadge kind={sgActivity.kind} activity={sgActivity.activity} size="xs" />
                    )}
                  </div>
                )}
                <div className="space-y-0.5">
                  {section.athletes.map((ath) => {
                    const isSelected = ath.id === selectedAthlete.id;
                    const status = roster.attendanceByAthleteId.get(ath.id);
                    return (
                      <button
                        key={ath.id}
                        type="button"
                        data-group-athlete-id={ath.id}
                        data-tone={isSelected ? activeGroup.tone : undefined}
                        data-size={isSelected ? 'sm' : undefined}
                        aria-pressed={isSelected}
                        onClick={() => handlePickAthlete(ath.id)}
                        className={cn(
                          'pressable flex w-full items-center gap-2.5 px-2.5 py-2 text-left transition-colors',
                          isSelected ? 'kh-tile' : 'rounded-2xl hover:bg-hover',
                        )}
                      >
                        <span
                          data-tone-ink={isSelected ? '' : undefined}
                          className={cn(
                            'grid size-7 flex-none place-items-center rounded-full text-[11px] font-extrabold',
                            isSelected ? 'border border-current/20' : 'bg-hover text-muted',
                          )}
                        >
                          {initialsOf(ath.name)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span
                            data-tone-ink={isSelected ? '' : undefined}
                            className="block truncate text-sm font-extrabold"
                          >
                            {ath.name}
                          </span>
                          {status === 'LATE' && (
                            <span className="block text-[10px] font-bold uppercase tracking-wider text-muted">
                              {t.coach.attendance.LATE}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Absent gymnasts flow immediately after the last subgroup (no empty gap) */}
          {roster.absent.length > 0 && (
            <div className="space-y-1.5 border-t border-line pt-2 opacity-60" data-group-absent-section>
              <div className="px-1 text-[11px] font-extrabold uppercase tracking-[0.06em] text-muted">
                {gm.absentSection}
              </div>
              <div className="space-y-0.5">
                {roster.absent.map((ath) => {
                  const isSelected = ath.id === selectedAthlete.id;
                  return (
                    <button
                      key={ath.id}
                      type="button"
                      data-group-athlete-id={ath.id}
                      data-absent="true"
                      data-tone={isSelected ? activeGroup.tone : undefined}
                      data-size={isSelected ? 'sm' : undefined}
                      aria-pressed={isSelected}
                      onClick={() => handlePickAthlete(ath.id)}
                      className={cn(
                        'pressable flex w-full items-center gap-2.5 px-2.5 py-1.5 text-left transition-colors',
                        isSelected ? 'kh-tile' : 'rounded-2xl hover:bg-hover',
                      )}
                    >
                      <span
                        data-tone-ink={isSelected ? '' : undefined}
                        className={cn(
                          'grid size-7 flex-none place-items-center rounded-full text-[11px] font-extrabold',
                          isSelected ? 'border border-current/20' : 'bg-hover text-muted',
                        )}
                      >
                        {initialsOf(ath.name)}
                      </span>
                      <span
                        data-tone-ink={isSelected ? '' : undefined}
                        className="min-w-0 flex-1 truncate text-xs font-bold"
                      >
                        {ath.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom: Exit + Settings */}
      <div className="flex items-center gap-1.5 p-3 pt-2">
        <button
          type="button"
          className="kh-btn pressable flex-1 justify-center !min-h-10 bg-card text-xs"
          data-size="sm"
          onClick={requestExitGroupMode}
        >
          {pinProtected ? (
            <Lock size={13} aria-hidden="true" />
          ) : (
            <LogOut size={13} aria-hidden="true" />
          )}
          <span className="truncate">{gm.exitBtn}</span>
        </button>
        <button
          type="button"
          className="kh-icon-btn pressable !size-10 flex-none"
          onClick={requestOpenSettings}
          aria-label={gm.settingsBtn}
          title={gm.settingsBtn}
        >
          <Settings size={17} />
        </button>
      </div>
    </aside>
  );
}
