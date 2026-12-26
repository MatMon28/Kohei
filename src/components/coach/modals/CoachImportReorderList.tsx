import { GripVertical, Plus, X } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
} from 'react';
import { useApp } from '../../../context/AppContext';
import { ALL_APPARATUS } from '../../../data/apparatus';
import { prepCategoryName } from '../../../data/prepCategories';
import type {
  Apparatus,
  Language,
  PrepCategory,
  SharedPlanBundle,
  SharedPlanDay,
  WeekdayKey,
} from '../../../types';
import { cn } from '../../../utils/cn';
import { formatDay } from '../../../utils/dates';
import { haptic } from '../../../utils/haptics';
import { orderedWeekdays, weekDaysOf, weekdayKeyOf } from '../../../utils/planning';
import { ApparatusIcon } from '../../common/ApparatusIcon';
import { PrepIcon } from '../../common/PrepIcon';

const HOLD_DRAG_MS = 240;
const HOLD_MOVE_THRESHOLD_PX = 6;
const APPARATUS_SET = new Set<string>(ALL_APPARATUS);

export interface CoachImportReorderListProps {
  bundle: SharedPlanBundle;
  weekStart: string;
  hideDates: boolean;
  dayAssignments: Partial<Record<WeekdayKey, number | null>>;
  onChangeAssignments: (next: Partial<Record<WeekdayKey, number | null>>) => void;
  prepCatMap: Map<string, PrepCategory>;
}

export interface SharedDaySummary {
  apparatus: Apparatus[];
  prepCategories: PrepCategory[];
  timeRange: string | null;
  blockCount: number;
}

interface DragSource {
  sourceType: 'slot' | 'tray';
  sourceWeekday?: WeekdayKey;
  dayIndex: number;
}

interface ActiveDrag extends DragSource {
  pointerId: number;
  clientX: number;
  clientY: number;
  hoverWeekday: WeekdayKey | null;
}

export function summarizeSharedDay(
  day: SharedPlanDay,
  prepCatMap: Map<string, PrepCategory>,
): SharedDaySummary {
  const seenAp = new Set<Apparatus>();
  const apparatus: Apparatus[] = [];
  const seenPrep = new Map<string, PrepCategory>();
  let earliestStart: string | null = null;
  let latestEnd: string | null = null;
  let blockCount = 0;

  const recordActivity = (kind: 'APPARATUS' | 'PREP', activity: string) => {
    if (kind === 'APPARATUS') {
      if (APPARATUS_SET.has(activity)) {
        const ap = activity as Apparatus;
        if (!seenAp.has(ap)) {
          seenAp.add(ap);
          apparatus.push(ap);
        }
      }
      return;
    }
    const cat = prepCatMap.get(activity);
    if (cat && !seenPrep.has(cat.id)) {
      seenPrep.set(cat.id, cat);
    }
  };

  if (!day.isRest) {
    for (const session of day.sessions) {
      for (const block of session.blocks) {
        blockCount += 1;
        if (block.startTime && (earliestStart === null || block.startTime < earliestStart)) {
          earliestStart = block.startTime;
        }
        if (block.endTime && (latestEnd === null || block.endTime > latestEnd)) {
          latestEnd = block.endTime;
        }
        const laneValues = block.bySubgroup
          ? Object.values(block.bySubgroup).filter((lane) => lane !== undefined)
          : [];
        if (laneValues.length > 0) {
          for (const lane of laneValues) {
            recordActivity(lane.kind, lane.activity);
          }
        } else {
          recordActivity(block.kind, block.activity);
        }
      }
    }
  }

  return {
    apparatus,
    prepCategories: Array.from(seenPrep.values()),
    timeRange: earliestStart && latestEnd ? `${earliestStart}–${latestEnd}` : null,
    blockCount,
  };
}

export function SharedDayActivityTags({
  summary,
  apparatusName,
  lang,
}: {
  summary: SharedDaySummary;
  apparatusName: (ap: Apparatus) => string;
  lang: Language;
}): ReactElement | null {
  if (summary.apparatus.length === 0 && summary.prepCategories.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center gap-1">
      {summary.apparatus.map((ap) => (
        <span
          key={`ap:${ap}`}
          className="grid size-6 flex-none place-items-center rounded-full bg-tone text-tone-ink"
          data-tone={ap}
          data-tone-ink
          aria-label={apparatusName(ap)}
          title={apparatusName(ap)}
        >
          <ApparatusIcon apparatus={ap} size={13} />
        </span>
      ))}
      {summary.prepCategories.map((cat) => (
        <span
          key={`prep:${cat.id}`}
          className="grid size-6 flex-none place-items-center rounded-full bg-tone text-tone-ink"
          data-tone={cat.tone}
          data-tone-ink
          aria-label={prepCategoryName(cat, lang)}
          title={prepCategoryName(cat, lang)}
        >
          <PrepIcon id={cat.icon} size={13} />
        </span>
      ))}
    </div>
  );
}

function DraggableSharedDayCard({
  day,
  dayIndex,
  dayLabel,
  restLabel,
  summary,
  sourceType,
  sourceWeekday,
  isDragging,
  clearLabel,
  apparatusName,
  lang,
  onClear,
  onBeginPointer,
}: {
  day: SharedPlanDay;
  dayIndex: number;
  dayLabel: string;
  restLabel: string;
  summary: SharedDaySummary;
  sourceType: 'slot' | 'tray';
  sourceWeekday?: WeekdayKey;
  isDragging: boolean;
  clearLabel: string;
  apparatusName: (ap: Apparatus) => string;
  lang: Language;
  onClear?: () => void;
  onBeginPointer: (e: ReactPointerEvent<HTMLElement>, source: DragSource, immediate: boolean) => void;
}): ReactElement {
  return (
    <div
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('button, [data-no-drag]')) return;
        onBeginPointer(e, { sourceType, sourceWeekday, dayIndex }, false);
      }}
      className={cn(
        'flex items-center gap-2 rounded-xl border border-line bg-card px-2.5 py-2 select-none transition-opacity',
        isDragging && 'opacity-40',
      )}
    >
      <span
        data-drag-handle
        onPointerDown={(e) => {
          e.stopPropagation();
          onBeginPointer(e, { sourceType, sourceWeekday, dayIndex }, true);
        }}
        className="flex shrink-0 cursor-grab items-center text-muted touch-none active:cursor-grabbing"
        aria-hidden="true"
      >
        <GripVertical size={14} />
      </span>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="truncate text-sm font-bold text-ink">{dayLabel}</span>
          {day.isRest ? (
            <span className="kh-tag !px-1.5 !py-0.5 !text-[10px] font-bold">{restLabel}</span>
          ) : summary.timeRange ? (
            <span className="text-[11px] font-semibold tabular-nums text-muted">
              {summary.timeRange}
            </span>
          ) : null}
        </div>
        {!day.isRest && (
          <SharedDayActivityTags summary={summary} apparatusName={apparatusName} lang={lang} />
        )}
      </div>

      {onClear && (
        <button
          type="button"
          className="kh-mini-btn pressable shrink-0 !h-7 !w-7"
          aria-label={clearLabel}
          title={clearLabel}
          onClick={() => {
            haptic('light');
            onClear();
          }}
        >
          <X size={13} />
        </button>
      )}
    </div>
  );
}

export function CoachImportReorderList({
  bundle,
  weekStart,
  hideDates,
  dayAssignments,
  onChangeAssignments,
  prepCatMap,
}: CoachImportReorderListProps): ReactElement {
  const { state, apparatusName, lang, t } = useApp();
  const mondayFirst = state.settings.weekStartsOnMonday;

  const [openPickerWeekday, setOpenPickerWeekday] = useState<WeekdayKey | null>(null);
  const [activeDrag, setActiveDrag] = useState<ActiveDrag | null>(null);

  const dragCleanupRef = useRef<(() => void) | null>(null);
  const assignmentsRef = useRef(dayAssignments);
  const onChangeRef = useRef(onChangeAssignments);

  useEffect(() => {
    assignmentsRef.current = dayAssignments;
    onChangeRef.current = onChangeAssignments;
  }, [dayAssignments, onChangeAssignments]);

  useEffect(() => () => {
    dragCleanupRef.current?.();
  }, []);

  const canonicalWeekdays = useMemo(() => orderedWeekdays(mondayFirst), [mondayFirst]);

  const dateByWeekday = useMemo(() => {
    const map: Partial<Record<WeekdayKey, string>> = {};
    for (const date of weekDaysOf(weekStart)) {
      map[weekdayKeyOf(date)] = date;
    }
    return map;
  }, [weekStart]);

  const daySummaries = useMemo(
    () => bundle.days.map((day) => summarizeSharedDay(day, prepCatMap)),
    [bundle.days, prepCatMap],
  );

  const assignedDaySet = useMemo(() => {
    const used = new Set<number>();
    for (const wd of canonicalWeekdays) {
      const idx = dayAssignments[wd];
      if (typeof idx === 'number' && idx >= 0 && idx < bundle.days.length) {
        used.add(idx);
      }
    }
    return used;
  }, [bundle.days.length, canonicalWeekdays, dayAssignments]);

  const unassignedIndices = useMemo(
    () => bundle.days.map((_, idx) => idx).filter((idx) => !assignedDaySet.has(idx)),
    [assignedDaySet, bundle.days],
  );

  const labelForDay = useCallback(
    (day: SharedPlanDay): string => t.plan.weekdays[day.weekday],
    [t.plan.weekdays],
  );

  const handleDrop = useCallback((drag: ActiveDrag) => {
    const targetWd = drag.hoverWeekday;
    if (!targetWd) return;
    const prev = assignmentsRef.current;
    if (drag.sourceType === 'slot' && drag.sourceWeekday) {
      if (drag.sourceWeekday === targetWd) return;
      onChangeRef.current({
        ...prev,
        [targetWd]: prev[drag.sourceWeekday] ?? null,
        [drag.sourceWeekday]: prev[targetWd] ?? null,
      });
    } else if (drag.sourceType === 'tray') {
      onChangeRef.current({
        ...prev,
        [targetWd]: drag.dayIndex,
      });
    }
    setOpenPickerWeekday((curr) => (curr === targetWd ? null : curr));
  }, []);

  const handleTrayQuickTap = useCallback(
    (dayIndex: number) => {
      const curr = assignmentsRef.current;
      const firstEmpty = canonicalWeekdays.find((wd) => {
        const val = curr[wd];
        return val === null || val === undefined;
      });
      if (!firstEmpty) return;
      haptic('light');
      onChangeRef.current({ ...curr, [firstEmpty]: dayIndex });
      setOpenPickerWeekday((open) => (open === firstEmpty ? null : open));
    },
    [canonicalWeekdays],
  );

  const beginPointer = useCallback(
    (e: ReactPointerEvent<HTMLElement>, source: DragSource, immediate: boolean) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      dragCleanupRef.current?.();

      const pointerId = e.pointerId;
      const startX = e.clientX;
      const startY = e.clientY;
      let holdTimer: number | null = null;
      let dragging = false;
      let movedTooFar = false;
      let currentHover: WeekdayKey | null = null;
      const prevUserSelect = document.body.style.userSelect;

      const detectHover = (clientX: number, clientY: number): WeekdayKey | null => {
        const dropEl = document
          .elementFromPoint(clientX, clientY)
          ?.closest<HTMLElement>('[data-drop-weekday]');
        return (dropEl?.dataset.dropWeekday as WeekdayKey | undefined) ?? null;
      };

      const activateDrag = (clientX: number, clientY: number) => {
        dragging = true;
        currentHover = detectHover(clientX, clientY);
        document.body.style.userSelect = 'none';
        haptic('medium');
        setActiveDrag({ ...source, pointerId, clientX, clientY, hoverWeekday: currentHover });
      };

      const cleanup = () => {
        if (holdTimer !== null) {
          window.clearTimeout(holdTimer);
          holdTimer = null;
        }
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        document.body.style.userSelect = prevUserSelect;
        dragCleanupRef.current = null;
      };

      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        if (!dragging) {
          if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > HOLD_MOVE_THRESHOLD_PX) {
            movedTooFar = true;
            cleanup();
          }
          return;
        }
        ev.preventDefault();
        currentHover = detectHover(ev.clientX, ev.clientY);
        setActiveDrag((curr) =>
          curr && curr.pointerId === pointerId
            ? { ...curr, clientX: ev.clientX, clientY: ev.clientY, hoverWeekday: currentHover }
            : curr,
        );
      };

      const onUp = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        if (dragging) {
          handleDrop({
            ...source,
            pointerId,
            clientX: ev.clientX,
            clientY: ev.clientY,
            hoverWeekday: currentHover,
          });
          setActiveDrag(null);
        } else if (!movedTooFar && source.sourceType === 'tray') {
          handleTrayQuickTap(source.dayIndex);
        }
        cleanup();
      };

      const onCancel = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        if (dragging) setActiveDrag(null);
        cleanup();
      };

      dragCleanupRef.current = cleanup;
      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);

      if (immediate) {
        e.preventDefault();
        activateDrag(startX, startY);
      } else {
        holdTimer = window.setTimeout(() => {
          holdTimer = null;
          activateDrag(startX, startY);
        }, HOLD_DRAG_MS);
      }
    },
    [handleDrop, handleTrayQuickTap],
  );

  const draggedDay = activeDrag ? bundle.days[activeDrag.dayIndex] : undefined;

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        {canonicalWeekdays.map((wd) => {
          const date = dateByWeekday[wd];
          const assignedIdx = dayAssignments[wd];
          const day =
            typeof assignedIdx === 'number' && assignedIdx >= 0
              ? bundle.days[assignedIdx]
              : undefined;
          const summary =
            typeof assignedIdx === 'number' ? daySummaries[assignedIdx] : undefined;
          const isHovered = activeDrag?.hoverWeekday === wd;
          const isSlotDragging =
            activeDrag?.sourceType === 'slot' && activeDrag.sourceWeekday === wd;

          return (
            <div
              key={wd}
              data-drop-weekday={wd}
              className={cn(
                'rounded-2xl bg-inset p-2.5 transition-shadow',
                isHovered && 'ring-2 ring-tone-border',
              )}
            >
              <div className="flex items-center gap-2.5">
                <div className="w-14 shrink-0">
                  <div className="text-xs font-extrabold uppercase tracking-wide text-ink">
                    {t.plan.weekdaysShort[wd]}
                  </div>
                  {!hideDates && date && (
                    <div className="text-[11px] font-medium tabular-nums text-muted">
                      {formatDay(date, lang, 'tiny')}
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  {day && summary && typeof assignedIdx === 'number' ? (
                    <DraggableSharedDayCard
                      day={day}
                      dayIndex={assignedIdx}
                      dayLabel={labelForDay(day)}
                      restLabel={t.plan.rest}
                      summary={summary}
                      sourceType="slot"
                      sourceWeekday={wd}
                      isDragging={isSlotDragging}
                      clearLabel={t.coach.share.clearDaySlot}
                      apparatusName={apparatusName}
                      lang={lang}
                      onClear={() => onChangeAssignments({ ...dayAssignments, [wd]: null })}
                      onBeginPointer={beginPointer}
                    />
                  ) : (
                    <div className="space-y-2">
                      <button
                        type="button"
                        aria-expanded={openPickerWeekday === wd}
                        onClick={() => setOpenPickerWeekday((curr) => (curr === wd ? null : wd))}
                        className="flex w-full items-center justify-between gap-2 rounded-xl border border-dashed border-line px-2.5 py-2 text-left text-xs font-semibold text-muted hover:border-tone-border hover:text-ink"
                      >
                        <span className="inline-flex items-center gap-1">
                          {unassignedIndices.length > 0 && <Plus size={13} />}
                          {t.coach.share.emptyDaySlot}
                        </span>
                      </button>

                      {openPickerWeekday === wd && unassignedIndices.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {unassignedIndices.map((idx) => {
                            const candidate = bundle.days[idx];
                            if (!candidate) return null;
                            return (
                              <button
                                key={`${candidate.weekday}-${idx}`}
                                type="button"
                                onClick={() => {
                                  haptic('light');
                                  onChangeAssignments({ ...dayAssignments, [wd]: idx });
                                  setOpenPickerWeekday(null);
                                }}
                                className="kh-chip pressable !min-h-8 !px-2.5 text-xs font-bold"
                                data-tone={bundle.group.tone}
                              >
                                {labelForDay(candidate)}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {unassignedIndices.length > 0 && (
        <div className="space-y-2 rounded-2xl border border-dashed border-line bg-inset/60 p-3">
          <div>
            <div className="text-xs font-extrabold text-ink">{t.coach.share.unassignedDays}</div>
            <div className="text-[11px] font-medium text-muted">
              {t.coach.share.unassignedDaysHint}
            </div>
          </div>
          <div className="space-y-1.5">
            {unassignedIndices.map((idx) => {
              const day = bundle.days[idx];
              const summary = daySummaries[idx];
              if (!day || !summary) return null;
              return (
                <DraggableSharedDayCard
                  key={`tray-${day.weekday}-${idx}`}
                  day={day}
                  dayIndex={idx}
                  dayLabel={labelForDay(day)}
                  restLabel={t.plan.rest}
                  summary={summary}
                  sourceType="tray"
                  isDragging={activeDrag?.sourceType === 'tray' && activeDrag.dayIndex === idx}
                  clearLabel={t.coach.share.clearDaySlot}
                  apparatusName={apparatusName}
                  lang={lang}
                  onBeginPointer={beginPointer}
                />
              );
            })}
          </div>
        </div>
      )}

      {activeDrag && draggedDay && (
        <div
          className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2 rounded-xl border border-tone-border bg-card px-3 py-2 shadow-lg"
          style={{ left: activeDrag.clientX, top: activeDrag.clientY }}
        >
          <div className="flex items-center gap-2">
            <GripVertical size={14} className="text-muted" />
            <span className="text-sm font-bold text-ink">{labelForDay(draggedDay)}</span>
          </div>
        </div>
      )}
    </div>
  );
}
