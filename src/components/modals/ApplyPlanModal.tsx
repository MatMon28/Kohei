import { GripVertical, Plus, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useApp } from '../../context/AppContext';
import type { Apparatus, PlanTemplate, PlanTemplateDay, WeekdayKey } from '../../types';
import { cn } from '../../utils/cn';
import { formatDay, todayKey } from '../../utils/dates';
import { haptic } from '../../utils/haptics';
import {
  applyPlanTemplateToDays, collectGenericSlots, orderedWeekdays, weekDaysOf, weekdayKeyOf, weekStartOf,
  type ApplyPlanDayAssignment,
} from '../../utils/planning';
import { fmt } from '../../utils/search';
import { useUnsavedGuard } from '../../utils/useUnsavedGuard';
import { ApparatusIcon } from '../common/ApparatusIcon';
import { Field, Segmented } from '../common/Controls';
import { DatePickerField } from '../common/DateTimeFields';
import { Modal } from '../common/Modal';
import { SearchSelectField } from '../common/SearchSelectField';

const HOLD_DRAG_MS = 240;
const HOLD_MOVE_THRESHOLD_PX = 6;

interface DragSource { sourceType: 'slot' | 'tray'; sourceWeekday?: WeekdayKey; templateDayIndex: number }
interface ActiveDrag extends DragSource {
  pointerId: number;
  clientX: number;
  clientY: number;
  hoverWeekday: WeekdayKey | null;
}
interface DaySummaryInfo { apparatus: Apparatus[]; hasPrep: boolean; sessionCount: number }

function summarizeTemplateDay(tplDay: PlanTemplateDay): DaySummaryInfo {
  const seen = new Set<Apparatus>();
  const apparatus: Apparatus[] = [];
  let hasPrep = false;
  for (const session of tplDay.sessions) {
    for (const block of session.blocks) {
      if (block.kind === 'APPARATUS') {
        if (!seen.has(block.apparatus)) { seen.add(block.apparatus); apparatus.push(block.apparatus); }
      } else {
        hasPrep = true;
      }
    }
  }
  return { apparatus, hasPrep, sessionCount: tplDay.sessions.length };
}

function buildInitialSelection(
  template: PlanTemplate | undefined,
  defaultStartDate: string | undefined,
  mondayFirst: boolean,
): { selectedWeekdays: WeekdayKey[]; assignments: Partial<Record<WeekdayKey, number | null>> } {
  if (!template || template.days.length === 0) return { selectedWeekdays: [], assignments: {} };

  const canonical = orderedWeekdays(mondayFirst);
  if (template.days.length === 1) {
    const wd = weekdayKeyOf(defaultStartDate ?? todayKey());
    return { selectedWeekdays: [wd], assignments: { [wd]: 0 } };
  }

  if (template.shape === 'WEEKDAYS') {
    const byWd = new Map<WeekdayKey, number>();
    template.days.forEach((d, idx) => {
      if (d.weekday && !byWd.has(d.weekday)) byWd.set(d.weekday, idx);
    });
    if (byWd.size > 0) {
      const selectedWeekdays = canonical.filter((wd) => byWd.has(wd));
      const assignments: Partial<Record<WeekdayKey, number | null>> = {};
      for (const wd of selectedWeekdays) assignments[wd] = byWd.get(wd) ?? null;
      return { selectedWeekdays, assignments };
    }
  }

  const count = Math.min(7, template.days.length);
  const selectedWeekdays = canonical.slice(0, count);
  const assignments: Partial<Record<WeekdayKey, number | null>> = {};
  selectedWeekdays.forEach((wd, idx) => { assignments[wd] = idx; });
  return { selectedWeekdays, assignments };
}

function TemplateDayTags({
  summary, apparatusName, prepLabel,
}: {
  summary: DaySummaryInfo;
  apparatusName: (ap: Apparatus) => string;
  prepLabel: string;
}) {
  if (summary.apparatus.length === 0 && !summary.hasPrep) return null;
  return (
    <div className="flex flex-wrap items-center gap-1">
      {summary.apparatus.map((ap) => (
        <span
          key={ap}
          className="grid size-6 flex-none place-items-center rounded-full bg-tone text-tone-ink"
          data-tone={ap}
          data-tone-ink
          aria-label={apparatusName(ap)}
          title={apparatusName(ap)}
        >
          <ApparatusIcon apparatus={ap} size={13} />
        </span>
      ))}
      {summary.hasPrep && <span className="kh-tag !px-1.5 !py-0.5 !text-[10px] font-bold">{prepLabel}</span>}
    </div>
  );
}

function DraggableTemplateDayCard({
  tplDay, templateDayIndex, sourceType, sourceWeekday, repeatCount, isDragging,
  apparatusName, prepLabel, clearLabel, onClear, onBeginPointer,
}: {
  tplDay: PlanTemplateDay;
  templateDayIndex: number;
  sourceType: 'slot' | 'tray';
  sourceWeekday?: WeekdayKey;
  repeatCount?: number;
  isDragging: boolean;
  apparatusName: (ap: Apparatus) => string;
  prepLabel: string;
  clearLabel: string;
  onClear?: () => void;
  onBeginPointer: (e: ReactPointerEvent<HTMLElement>, source: DragSource, immediate: boolean) => void;
}) {
  const summary = useMemo(() => summarizeTemplateDay(tplDay), [tplDay]);

  return (
    <div
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('button, [data-no-drag]')) return;
        onBeginPointer(e, { sourceType, sourceWeekday, templateDayIndex }, false);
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
          onBeginPointer(e, { sourceType, sourceWeekday, templateDayIndex }, true);
        }}
        className="flex shrink-0 cursor-grab items-center text-muted touch-none active:cursor-grabbing"
        aria-hidden="true"
      >
        <GripVertical size={14} />
      </span>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-sm font-bold">{tplDay.label}</span>
          {repeatCount !== undefined && repeatCount > 1 && (
            <span className="kh-tag shrink-0 !px-1.5 !py-0.5 !text-[10px] font-extrabold" data-tone="HB">×{repeatCount}</span>
          )}
        </div>
        <TemplateDayTags summary={summary} apparatusName={apparatusName} prepLabel={prepLabel} />
      </div>

      {onClear && (
        <button
          type="button"
          className="kh-mini-btn pressable shrink-0 !h-7 !w-7"
          aria-label={clearLabel}
          title={clearLabel}
          onClick={onClear}
        >
          <X size={13} />
        </button>
      )}
    </div>
  );
}

export function ApplyPlanModal({
  templateId, defaultStartDate, onClose,
}: {
  templateId: string;
  defaultStartDate?: string;
  onClose: () => void;
}) {
  const { state, mutate, t, lang, apparatusName, allSkills, skillName } = useApp();
  const template = state.planTemplates.find((entry) => entry.id === templateId);
  const mondayFirst = state.settings.weekStartsOnMonday;
  const isSingleDayPlan = (template?.days.length ?? 0) === 1;

  const [startDate, setStartDate] = useState<string>(() => defaultStartDate ?? weekStartOf(todayKey(), mondayFirst));
  const [mode, setMode] = useState<'replace' | 'merge'>('replace');
  const [bindings, setBindings] = useState<Record<string, string | undefined>>({});

  const [initialSelection] = useState(() => buildInitialSelection(template, defaultStartDate, mondayFirst));
  const [selectedWeekdays, setSelectedWeekdays] = useState<WeekdayKey[]>(initialSelection.selectedWeekdays);
  const [assignments, setAssignments] = useState<Partial<Record<WeekdayKey, number | null>>>(initialSelection.assignments);
  const [openPickerWeekday, setOpenPickerWeekday] = useState<WeekdayKey | null>(null);
  const [activeDrag, setActiveDrag] = useState<ActiveDrag | null>(null);

  const dragCleanupRef = useRef<(() => void) | null>(null);
  const selectedWeekdaysRef = useRef(selectedWeekdays);
  const assignmentsRef = useRef(assignments);

  useEffect(() => {
    selectedWeekdaysRef.current = selectedWeekdays;
    assignmentsRef.current = assignments;
  }, [selectedWeekdays, assignments]);

  useEffect(() => () => { dragCleanupRef.current?.(); }, []);

  const targetWeekStart = useMemo(() => weekStartOf(startDate, mondayFirst), [startDate, mondayFirst]);
  const weekDates = useMemo(() => weekDaysOf(targetWeekStart), [targetWeekStart]);
  const weekEntries = useMemo(() => weekDates.map((date) => ({ weekday: weekdayKeyOf(date), date })), [weekDates]);
  const dateByWeekday = useMemo(() => {
    const map: Partial<Record<WeekdayKey, string>> = {};
    for (const entry of weekEntries) map[entry.weekday] = entry.date;
    return map;
  }, [weekEntries]);

  const canonicalWeekdays = useMemo(() => orderedWeekdays(mondayFirst), [mondayFirst]);

  const toggleWeekday = useCallback((wd: WeekdayKey) => {
    if (!template) return;
    setSelectedWeekdays((prev) => {
      if (prev.includes(wd)) {
        const next = prev.filter((item) => item !== wd);
        setAssignments((curr) => { const copy = { ...curr }; delete copy[wd]; return copy; });
        setOpenPickerWeekday((curr) => (curr === wd ? null : curr));
        return next;
      }

      const nextSet = new Set([...prev, wd]);
      const next = canonicalWeekdays.filter((item) => nextSet.has(item));
      setAssignments((curr) => {
        if (isSingleDayPlan) return { ...curr, [wd]: 0 };
        const used = new Set<number>();
        for (const existingWd of prev) {
          const idx = curr[existingWd];
          if (typeof idx === 'number') used.add(idx);
        }
        const firstFree = template.days.findIndex((_, idx) => !used.has(idx));
        return { ...curr, [wd]: firstFree >= 0 ? firstFree : null };
      });
      return next;
    });
  }, [canonicalWeekdays, isSingleDayPlan, template]);

  const handleDrop = useCallback((drag: ActiveDrag) => {
    const targetWd = drag.hoverWeekday;
    if (!targetWd) return;
    setAssignments((prev) => {
      if (drag.sourceType === 'slot' && drag.sourceWeekday) {
        if (drag.sourceWeekday === targetWd) return prev;
        return { ...prev, [targetWd]: prev[drag.sourceWeekday] ?? null, [drag.sourceWeekday]: prev[targetWd] ?? null };
      }
      if (drag.sourceType === 'tray') return { ...prev, [targetWd]: drag.templateDayIndex };
      return prev;
    });
    setOpenPickerWeekday((curr) => (curr === targetWd ? null : curr));
  }, []);

  const handleTrayQuickTap = useCallback((templateDayIndex: number) => {
    const firstEmpty = selectedWeekdaysRef.current.find((wd) => {
      const val = assignmentsRef.current[wd];
      return val === null || val === undefined;
    });
    if (!firstEmpty) return;
    setAssignments((prev) => ({ ...prev, [firstEmpty]: templateDayIndex }));
    setOpenPickerWeekday((curr) => (curr === firstEmpty ? null : curr));
  }, []);

  const beginPointer = useCallback((e: ReactPointerEvent<HTMLElement>, source: DragSource, immediate: boolean) => {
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
      const dropEl = document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>('[data-drop-weekday]');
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
      if (holdTimer !== null) { window.clearTimeout(holdTimer); holdTimer = null; }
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
      setActiveDrag((curr) => (curr && curr.pointerId === pointerId
        ? { ...curr, clientX: ev.clientX, clientY: ev.clientY, hoverWeekday: currentHover }
        : curr));
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      if (dragging) {
        handleDrop({ ...source, pointerId, clientX: ev.clientX, clientY: ev.clientY, hoverWeekday: currentHover });
        setActiveDrag(null);
      } else if (!movedTooFar && source.sourceType === 'tray') {
        handleTrayQuickTap(source.templateDayIndex);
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
      holdTimer = window.setTimeout(() => { holdTimer = null; activateDrag(startX, startY); }, HOLD_DRAG_MS);
    }
  }, [handleDrop, handleTrayQuickTap]);

  const activeAssignments = useMemo<ApplyPlanDayAssignment[]>(() => {
    if (!template) return [];
    const out: ApplyPlanDayAssignment[] = [];
    for (const wd of selectedWeekdays) {
      const idx = assignments[wd];
      const date = dateByWeekday[wd];
      if (typeof idx === 'number' && idx >= 0 && idx < template.days.length && date) {
        out.push({ date, templateDayIndex: idx });
      }
    }
    return out;
  }, [assignments, dateByWeekday, selectedWeekdays, template]);

  const usedTemplateIndices = useMemo(
    () => Array.from(new Set(activeAssignments.map((a) => a.templateDayIndex))),
    [activeAssignments],
  );

  const slots = useMemo(
    () => (template ? collectGenericSlots(template, usedTemplateIndices) : []),
    [template, usedTemplateIndices],
  );

  const repeatCounts = useMemo(() => {
    const counts = new Map<number, number>();
    for (const wd of selectedWeekdays) {
      const idx = assignments[wd];
      if (typeof idx === 'number') counts.set(idx, (counts.get(idx) ?? 0) + 1);
    }
    return counts;
  }, [assignments, selectedWeekdays]);

  const unassignedIndices = useMemo(() => {
    if (!template || isSingleDayPlan) return [];
    return template.days.map((_, idx) => idx).filter((idx) => (repeatCounts.get(idx) ?? 0) === 0);
  }, [isSingleDayPlan, repeatCounts, template]);

  const apply = () => {
    if (!template || activeAssignments.length === 0) return;
    mutate((s) => ({
      ...s,
      dayPlans: applyPlanTemplateToDays(
        s.dayPlans, template, targetWeekStart, mode, bindings, s.routines, allSkills, skillName, activeAssignments,
      ),
    }));
    onClose();
  };

  const { dirty } = useUnsavedGuard({ startDate, mode, selectedWeekdays, assignments, bindings });
  const canSave = Boolean(startDate && activeAssignments.length > 0);

  if (!template) return null;

  const discipline = state.profile?.discipline ?? 'MAG';
  const prepLabel = t.nav.prep;
  const applyLabel = activeAssignments.length === 1
    ? t.plan.applySelectedOne
    : fmt(t.plan.applySelectedCount, { n: activeAssignments.length });
  const draggedTplDay = activeDrag ? template.days[activeDrag.templateDayIndex] : undefined;

  return (
    <Modal
      title={t.plan.applyPlanTitle}
      eyebrow={template.name}
      onClose={onClose}
      tone="HB"
      wide={slots.length > 0 || !isSingleDayPlan}
      unsaved={{ dirty, onSave: apply, canSave }}
      footer={(
        <button type="button" className="kh-btn pressable w-full" data-variant="tone" data-tone="HB" data-size="lg" disabled={!canSave} onClick={apply}>
          {applyLabel}
        </button>
      )}
    >
      <div className="space-y-4">
        <Field label={t.plan.weekOfLabel}>
          <DatePickerField mode="week" value={startDate} onChange={setStartDate} label={t.plan.weekOfLabel} />
        </Field>

        <Field label={t.plan.targetDays} hint={isSingleDayPlan ? t.plan.targetDaysSingleHint : t.plan.targetDaysMultiHint}>
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {weekEntries.map(({ weekday }) => {
                const selected = selectedWeekdays.includes(weekday);
                return (
                  <button
                    key={weekday}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleWeekday(weekday)}
                    className="kh-chip pressable !min-h-9 !px-3 font-bold"
                    data-tone={selected ? 'HB' : undefined}
                  >
                    {t.plan.weekdaysShort[weekday]}
                  </button>
                );
              })}
            </div>

            {selectedWeekdays.length > 0 && (
              <div className="space-y-2">
                {selectedWeekdays.map((wd) => {
                  const date = dateByWeekday[wd];
                  const assignedIdx = assignments[wd];
                  const tplDay = typeof assignedIdx === 'number' ? template.days[assignedIdx] : undefined;
                  const isHovered = activeDrag?.hoverWeekday === wd;
                  const isSlotDragging = activeDrag?.sourceType === 'slot' && activeDrag.sourceWeekday === wd;

                  return (
                    <div
                      key={wd}
                      data-drop-weekday={wd}
                      className={cn('rounded-2xl bg-inset p-2.5 transition-shadow', isHovered && 'ring-2 ring-tone-border')}
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-14 shrink-0">
                          <div className="text-xs font-extrabold uppercase tracking-wide">{t.plan.weekdaysShort[wd]}</div>
                          {date && <div className="text-[11px] font-medium text-muted">{formatDay(date, lang, 'tiny')}</div>}
                        </div>

                        <div className="min-w-0 flex-1">
                          {isSingleDayPlan && template.days[0] ? (
                            <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl border border-line bg-card px-2.5 py-2">
                              <div className="flex min-w-0 items-center gap-1.5">
                                <span className="truncate text-sm font-bold">{template.days[0].label}</span>
                                <span className="kh-tag shrink-0 !px-1.5 !py-0.5 !text-[10px] font-bold" data-tone="HB">
                                  {t.plan.singleDayLabel}
                                </span>
                              </div>
                              <TemplateDayTags summary={summarizeTemplateDay(template.days[0])} apparatusName={apparatusName} prepLabel={prepLabel} />
                            </div>
                          ) : tplDay && typeof assignedIdx === 'number' ? (
                            <DraggableTemplateDayCard
                              tplDay={tplDay}
                              templateDayIndex={assignedIdx}
                              sourceType="slot"
                              sourceWeekday={wd}
                              repeatCount={repeatCounts.get(assignedIdx)}
                              isDragging={isSlotDragging}
                              apparatusName={apparatusName}
                              prepLabel={prepLabel}
                              clearLabel={t.plan.clearDaySlot}
                              onClear={() => setAssignments((prev) => ({ ...prev, [wd]: null }))}
                              onBeginPointer={beginPointer}
                            />
                          ) : (
                            <div className="space-y-2">
                              <button
                                type="button"
                                onClick={() => setOpenPickerWeekday((curr) => (curr === wd ? null : wd))}
                                className="flex w-full items-center justify-between gap-2 rounded-xl border border-dashed border-line px-2.5 py-2 text-left text-xs font-semibold text-muted hover:border-tone-border hover:text-ink"
                              >
                                <span className="inline-flex items-center gap-1"><Plus size={13} /> {t.plan.pickDayToRepeat}</span>
                                <span className="text-[11px] opacity-75">{t.plan.emptyDaySlot}</span>
                              </button>

                              {openPickerWeekday === wd && (
                                <div className="flex flex-wrap gap-1.5 pt-0.5">
                                  {template.days.map((candidate, idx) => (
                                    <button
                                      key={`${candidate.label}-${idx}`}
                                      type="button"
                                      onClick={() => { setAssignments((prev) => ({ ...prev, [wd]: idx })); setOpenPickerWeekday(null); }}
                                      className="kh-chip pressable !min-h-8 !px-2.5 text-xs font-bold"
                                      data-tone="HB"
                                    >
                                      {candidate.label}
                                    </button>
                                  ))}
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
            )}

            {unassignedIndices.length > 0 && (
              <div className="space-y-2 rounded-2xl border border-dashed border-line bg-inset/60 p-3">
                <div>
                  <div className="text-xs font-extrabold">{t.plan.unassignedDaysTitle}</div>
                  <div className="text-[11px] font-medium text-muted">{t.plan.unassignedDaysHint}</div>
                </div>
                <div className="space-y-1.5">
                  {unassignedIndices.map((idx) => {
                    const tplDay = template.days[idx];
                    if (!tplDay) return null;
                    return (
                      <DraggableTemplateDayCard
                        key={`${tplDay.label}-${idx}`}
                        tplDay={tplDay}
                        templateDayIndex={idx}
                        sourceType="tray"
                        isDragging={activeDrag?.sourceType === 'tray' && activeDrag.templateDayIndex === idx}
                        apparatusName={apparatusName}
                        prepLabel={prepLabel}
                        clearLabel={t.plan.clearDaySlot}
                        onBeginPointer={beginPointer}
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </Field>

        <Field label={t.plan.applyMode}>
          <Segmented
            value={mode}
            onChange={setMode}
            label={t.plan.applyMode}
            options={[
              { value: 'replace', label: t.plan.replaceExisting },
              { value: 'merge', label: t.plan.mergeExisting },
            ]}
          />
        </Field>

        {slots.length > 0 && (
          <Field label={t.plan.bindGenericSlots} hint={t.plan.bindGenericHint}>
            <div className="space-y-2">
              {slots.map((slot) => {
                const routinesForAp = state.routines.filter((r) => r.apparatus === slot.apparatus && r.discipline === discipline && !r.isArchived);
                const skillsForAp = allSkills.filter((sk) => sk.apparatus === slot.apparatus && sk.discipline === discipline);
                const options = slot.kind === 'ROUTINE'
                  ? routinesForAp.map((r) => ({ id: r.id, label: r.name }))
                  : skillsForAp.map((sk) => ({ id: sk.id, label: skillName(sk) }));

                return (
                  <div key={slot.slotKey} className="space-y-1.5 rounded-2xl bg-inset p-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="grid size-6 flex-none place-items-center rounded-full bg-tone text-tone-ink"
                        data-tone={slot.apparatus}
                        data-tone-ink
                        aria-label={apparatusName(slot.apparatus)}
                        title={apparatusName(slot.apparatus)}
                      >
                        <ApparatusIcon apparatus={slot.apparatus} size={14} />
                      </span>
                      <span className="truncate text-sm font-extrabold">{slot.label}</span>
                      {slot.length && <span className="kh-tag">{t.routineType[slot.length]}</span>}
                      {slot.environmentTag && <span className="kh-tag">{t.env[slot.environmentTag]}</span>}
                    </div>
                    <SearchSelectField
                      value={bindings[slot.slotKey]}
                      options={options}
                      onChange={(val) => setBindings((prev) => ({ ...prev, [slot.slotKey]: val }))}
                      placeholder={slot.kind === 'ROUTINE' ? t.plan.addRoutineOrGeneric : t.plan.addSkillOrGeneric}
                      emptyOptionLabel={t.plan.keepGeneric}
                      ariaLabel={slot.label}
                      tone={slot.apparatus}
                      size="sm"
                    />
                  </div>
                );
              })}
            </div>
          </Field>
        )}
      </div>

      {activeDrag && draggedTplDay && (
        <div
          className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2 rounded-xl border border-tone-border bg-card px-3 py-2 shadow-lg"
          style={{ left: activeDrag.clientX, top: activeDrag.clientY }}
        >
          <div className="flex items-center gap-2">
            <GripVertical size={14} className="text-muted" />
            <span className="text-sm font-bold">{draggedTplDay.label}</span>
          </div>
        </div>
      )}
    </Modal>
  );
}
