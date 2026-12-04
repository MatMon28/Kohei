import { CalendarRange, MapPin, Plus, Users, ZoomIn, ZoomOut } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { prepCategoryName } from '../../data/prepCategories';
import type { Apparatus } from '../../types';
import { cn } from '../../utils/cn';
import { resolveEffectiveGroupDay } from '../../utils/coachSchedule';
import { formatDay } from '../../utils/dates';
import { weekDaysOf, weekStartOf } from '../../utils/planning';
import { ActionDock } from '../common/ActionDock';
import { Segmented } from '../common/Controls';
import { Modal } from '../common/Modal';
import { DayNavigator } from '../training/DayNavigator';
import { CoachScheduleGrid, type ScheduleGroupEntry } from './CoachScheduleGrid';

function FullWeekGrid({
  weekStart,
  groupIds,
  placeFilterId,
  onSelectDay,
  zoom = 1,
}: {
  weekStart: string;
  groupIds: Set<string>;
  placeFilterId?: string;
  onSelectDay?: (date: string) => void;
  zoom?: number;
}) {
  const { state, lang, code, openModal, t } = useApp();
  const dates = useMemo(() => weekDaysOf(weekStart), [weekStart]);
  const prepCatMap = useMemo(() => new Map(state.prepCategories.map((c) => [c.id, c])), [state.prepCategories]);
  const visibleGroups = useMemo(
    () => state.coachGroups.filter((g) => groupIds.has(g.id)),
    [state.coachGroups, groupIds],
  );

  return (
    <div className="overflow-x-auto" data-no-swipe>
      <div
        className="grid grid-cols-7 gap-2 origin-top-left"
        style={{
          minWidth: `${Math.round(760 * zoom)}px`,
          fontSize: `${Math.round(100 * zoom)}%`,
        }}
      >
        {dates.map((date) => (
          <div key={date} className="kh-card space-y-2 p-2">
            <button
              type="button"
              onClick={() => onSelectDay?.(date)}
              className="w-full rounded-lg bg-inset px-2 py-1 text-center text-xs font-extrabold capitalize hover:bg-hover"
            >
              {formatDay(date, lang, 'short')}
            </button>
            {visibleGroups.map((group) => {
              const resolved = resolveEffectiveGroupDay(state, group, date);
              if (resolved.isRest || resolved.sessions.length === 0) return null;
              return (
                <div key={group.id} className="space-y-1">
                  <div className="truncate px-1 text-[11px] font-extrabold text-muted">{group.name}</div>
                  {resolved.sessions.map((sess) =>
                    sess.blocks
                      .filter((b) => !placeFilterId || (b.placeId ?? sess.placeId ?? group.defaultPlaceId) === placeFilterId)
                      .map((block) => (
                        <button
                          key={block.id}
                          type="button"
                          data-tone={block.splitBySubgroup ? group.tone : (block.kind === 'APPARATUS' ? block.activity : 'COND')}
                          onClick={() =>
                            openModal({
                              type: 'coachBlock',
                              groupId: group.id,
                              date,
                              sessionId: sess.id,
                              blockId: block.id,
                            })
                          }
                          className="kh-tile pressable w-full p-1.5 text-left text-[11px]"
                        >
                          <div className="font-bold tabular-nums text-muted">{block.startTime}</div>
                          <div className="truncate font-extrabold" data-tone-ink>
                            {block.splitBySubgroup
                              ? group.subgroups
                                  .map((sg) => {
                                    const sub = block.bySubgroup?.[sg.id];
                                    if (!sub) return null;
                                    const label = sub.kind === 'APPARATUS'
                                      ? code(sub.activity as Apparatus)
                                      : (prepCatMap.get(sub.activity) ? prepCategoryName(prepCatMap.get(sub.activity)!, lang) : sub.activity);
                                    return `${sg.short}:${label}`;
                                  })
                                  .filter(Boolean)
                                  .join(' ')
                              : block.kind === 'APPARATUS'
                                ? code(block.activity as Apparatus)
                                : prepCatMap.get(block.activity)
                                  ? prepCategoryName(prepCatMap.get(block.activity)!, lang)
                                  : block.title || block.activity}
                          </div>
                        </button>
                      )),
                  )}
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => openModal({ type: 'coachBlock', date })}
              className="kh-btn pressable w-full !min-h-7 !text-[11px]"
            >
              <Plus size={12} /> {t.common.add}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CoachScheduleView() {
  const { state, selectedDate, setSelectedDate, openModal, t } = useApp();
  const [scope, setScope] = useState<'MY' | 'ALL'>('MY');
  const [groupFilterId, setGroupFilterId] = useState<string>('');
  const [placeFilterId, setPlaceFilterId] = useState<string>('');
  const [desktopMode, setDesktopMode] = useState<'DAY' | 'WEEK'>('DAY');
  const [mobileWeekOpen, setMobileWeekOpen] = useState(false);
  const [weekZoom, setWeekZoom] = useState(1);

  const myCoachId = useMemo(() => state.coachPeople.find((p) => p.isMe)?.id, [state.coachPeople]);

  const visibleGroups = useMemo(() => {
    const base =
      scope === 'MY' && myCoachId
        ? state.coachGroups.filter((g) => g.coachIds.includes(myCoachId))
        : state.coachGroups;
    const effective = base.length > 0 ? base : state.coachGroups;
    return groupFilterId ? effective.filter((g) => g.id === groupFilterId) : effective;
  }, [scope, myCoachId, state.coachGroups, groupFilterId]);

  const dayEntries: ScheduleGroupEntry[] = useMemo(
    () =>
      visibleGroups.map((group) => ({
        group,
        sessions: resolveEffectiveGroupDay(state, group, selectedDate).sessions,
      })),
    [visibleGroups, state, selectedDate],
  );

  const weekStart = weekStartOf(selectedDate, state.settings.weekStartsOnMonday);
  const visibleGroupIdSet = useMemo(() => new Set(visibleGroups.map((g) => g.id)), [visibleGroups]);

  return (
    <div className="space-y-3">
      <DayNavigator ignoreFocus />

      <div className="flex flex-wrap items-center justify-between gap-2" data-no-swipe>
        <Segmented
          value={scope}
          onChange={setScope}
          label={t.coach.schedule.scopeFilter}
          className="!w-auto"
          options={[
            { value: 'MY', label: t.coach.schedule.myGroups },
            { value: 'ALL', label: t.coach.schedule.allGym },
          ]}
        />

        <div className="hidden md:block">
          <Segmented
            value={desktopMode}
            onChange={setDesktopMode}
            label={t.coach.schedule.viewMode}
            className="!w-auto"
            options={[
              { value: 'DAY', label: t.coach.schedule.dayMatrix },
              { value: 'WEEK', label: t.coach.schedule.fullWeek },
            ]}
          />
        </div>

        <button
          type="button"
          className="kh-btn pressable md:hidden"
          data-size="sm"
          onClick={() => setMobileWeekOpen(true)}
        >
          <CalendarRange size={15} /> {t.coach.schedule.fullWeek}
        </button>
      </div>

      {/* Group & Place Filter Chips */}
      <div className="flex flex-wrap gap-1.5" data-no-swipe>
        {state.coachGroups.length > 1 && (
          <>
            <button
              type="button"
              className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
              aria-pressed={!groupFilterId}
              onClick={() => setGroupFilterId('')}
            >
              <Users size={12} /> {t.coach.schedule.allGroupsChip}
            </button>
            {state.coachGroups.map((g) => (
              <button
                key={g.id}
                type="button"
                data-tone={g.tone}
                className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                aria-pressed={groupFilterId === g.id}
                onClick={() => setGroupFilterId(groupFilterId === g.id ? '' : g.id)}
              >
                {g.name}
              </button>
            ))}
          </>
        )}
        {state.coachPlaces.map((p) => (
          <button
            key={p.id}
            type="button"
            data-tone={p.tone ?? 'NEUTRAL'}
            className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
            aria-pressed={placeFilterId === p.id}
            onClick={() => setPlaceFilterId(placeFilterId === p.id ? '' : p.id)}
          >
            <MapPin size={12} /> {p.name}
          </button>
        ))}
      </div>

      {/* Desktop: Day Matrix or Full Week; Mobile: Day Matrix */}
      <div className={cn(desktopMode === 'WEEK' ? 'md:hidden' : '')}>
        <CoachScheduleGrid entries={dayEntries} date={selectedDate} placeFilterId={placeFilterId || undefined} />
      </div>
      {desktopMode === 'WEEK' && (
        <div className="hidden md:block">
          <FullWeekGrid
            weekStart={weekStart}
            groupIds={visibleGroupIdSet}
            placeFilterId={placeFilterId || undefined}
            onSelectDay={(d) => {
              setSelectedDate(d);
              setDesktopMode('DAY');
            }}
          />
        </div>
      )}

      {/* Mobile Zoomable Full Week Modal */}
      {mobileWeekOpen && (
        <Modal
          title={t.coach.schedule.fullWeek}
          wide
          onClose={() => setMobileWeekOpen(false)}
          headerAction={(
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="kh-mini-btn pressable !size-8"
                onClick={() => setWeekZoom((z) => Math.max(0.75, Math.round((z - 0.25) * 100) / 100))}
                aria-label={t.coach.schedule.zoomOut}
              >
                <ZoomOut size={15} />
              </button>
              <span className="text-xs font-extrabold tabular-nums w-10 text-center">{Math.round(weekZoom * 100)}%</span>
              <button
                type="button"
                className="kh-mini-btn pressable !size-8"
                onClick={() => setWeekZoom((z) => Math.min(1.5, Math.round((z + 0.25) * 100) / 100))}
                aria-label={t.coach.schedule.zoomIn}
              >
                <ZoomIn size={15} />
              </button>
            </div>
          )}
        >
          <FullWeekGrid
            weekStart={weekStart}
            groupIds={visibleGroupIdSet}
            placeFilterId={placeFilterId || undefined}
            zoom={weekZoom}
            onSelectDay={(d) => {
              setSelectedDate(d);
              setMobileWeekOpen(false);
            }}
          />
        </Modal>
      )}

      <ActionDock
        tab="schedule"
        label={t.coach.nav.schedule}
        actions={[
          {
            id: 'add-slot',
            icon: <Plus size={20} strokeWidth={2.5} />,
            label: t.coach.schedule.addSlot,
            tone: 'SR',
            onClick: () => openModal({ type: 'coachBlock', date: selectedDate, groupId: groupFilterId || undefined, dockId: 'add-slot' }),
          },
        ]}
      />
    </div>
  );
}
