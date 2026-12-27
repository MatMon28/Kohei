import { ChevronDown, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useApp } from '../../../context/AppContext';
import type { CoachGroupDaySession, PrepTone, WeekdayKey } from '../../../types';
import { cn } from '../../../utils/cn';
import { formatTimeMinutes, parseTimeMinutes } from '../../../utils/coachSchedule';
import { uid } from '../../../utils/ids';
import { orderedWeekdays } from '../../../utils/planning';
import { fmt } from '../../../utils/search';
import { Collapse } from '../../common/Collapse';
import { TimePickerField } from '../../common/DateTimeFields';

export interface CoachGroupScheduleEditorProps {
  trainingDays: WeekdayKey[];
  defaultStartTime: string;
  defaultEndTime: string;
  daySchedules: Partial<Record<WeekdayKey, CoachGroupDaySession[]>>;
  tone: PrepTone;
  onChange: (next: Partial<Record<WeekdayKey, CoachGroupDaySession[]>>) => void;
}

function nextSessionWindow(
  slots: CoachGroupDaySession[],
  defaultStartTime: string,
  defaultEndTime: string,
): { startTime: string; endTime: string } {
  const last = slots[slots.length - 1];
  if (!last) return { startTime: defaultStartTime, endTime: defaultEndTime };
  const lastEndMin = parseTimeMinutes(last.endTime);
  const defStartMin = parseTimeMinutes(defaultStartTime);
  if (lastEndMin < 15 * 60 && defStartMin > lastEndMin) {
    return { startTime: defaultStartTime, endTime: defaultEndTime };
  }
  const nextStartMin = Math.min(22 * 60, lastEndMin + 60);
  const nextEndMin = Math.min(23 * 60 + 55, nextStartMin + 90);
  return {
    startTime: formatTimeMinutes(nextStartMin),
    endTime: formatTimeMinutes(Math.max(nextStartMin + 5, nextEndMin)),
  };
}

export function CoachGroupScheduleEditor({
  trainingDays,
  defaultStartTime,
  defaultEndTime,
  daySchedules,
  tone,
  onChange,
}: CoachGroupScheduleEditorProps): ReactElement | null {
  const { state, t } = useApp();
  const [open, setOpen] = useState(false);

  if (trainingDays.length === 0) return null;

  const activeSet = new Set(trainingDays);
  const orderedActiveDays = orderedWeekdays(state.settings.weekStartsOnMonday).filter((wd) =>
    activeSet.has(wd),
  );
  const customCount = orderedActiveDays.filter((wd) => Boolean(daySchedules[wd]?.length)).length;

  const startCustomizing = (wd: WeekdayKey) => {
    onChange({
      ...daySchedules,
      [wd]: [{ id: uid(), startTime: defaultStartTime, endTime: defaultEndTime }],
    });
  };

  const resetDay = (wd: WeekdayKey) => {
    const next = { ...daySchedules };
    delete next[wd];
    onChange(next);
  };

  const updateSlot = (
    wd: WeekdayKey,
    slotId: string,
    patch: Partial<CoachGroupDaySession>,
  ) => {
    const current = daySchedules[wd];
    if (!current) return;
    onChange({
      ...daySchedules,
      [wd]: current.map((slot) => (slot.id === slotId ? { ...slot, ...patch } : slot)),
    });
  };

  const removeSlot = (wd: WeekdayKey, slotId: string) => {
    const current = daySchedules[wd];
    if (!current || current.length <= 1) return;
    onChange({
      ...daySchedules,
      [wd]: current.filter((slot) => slot.id !== slotId),
    });
  };

  const addSlot = (wd: WeekdayKey) => {
    const current = daySchedules[wd] ?? [];
    const window = nextSessionWindow(current, defaultStartTime, defaultEndTime);
    onChange({
      ...daySchedules,
      [wd]: [...current, { id: uid(), startTime: window.startTime, endTime: window.endTime }],
    });
  };

  return (
    <div className="rounded-2xl border border-line bg-inset/60">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs font-extrabold uppercase tracking-[0.06em] text-muted"
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate">{t.coach.groups.customizeByDay}</span>
          {customCount > 0 && (
            <span className="kh-tag flex-none" data-tone={tone}>
              {fmt(t.coach.groups.customDaysCount, { n: customCount })}
            </span>
          )}
        </span>
        <ChevronDown
          size={15}
          className={cn('flex-none opacity-55 transition-transform duration-200', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>

      <Collapse open={open}>
        <div className="space-y-2 border-t border-line p-2.5">
          {orderedActiveDays.map((wd) => {
            const slots = daySchedules[wd];
            const dayName = t.plan.weekdays[wd];

            if (!slots || slots.length === 0) {
              return (
                <div
                  key={wd}
                  className="kh-inner flex items-center justify-between gap-2 px-2.5 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-xs font-extrabold text-ink">{dayName}</span>
                    <span className="flex-none text-xs text-muted tabular-nums">
                      {defaultStartTime}–{defaultEndTime}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="kh-mini-btn pressable flex-none"
                    onClick={() => startCustomizing(wd)}
                    aria-label={`${t.common.edit} ${dayName}`}
                    title={`${t.common.edit} ${dayName}`}
                  >
                    <Pencil size={13} aria-hidden="true" />
                  </button>
                </div>
              );
            }

            const isMulti = slots.length > 1;
            return (
              <div key={wd} className="kh-inner space-y-2 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-ink">{dayName}</span>
                  <button
                    type="button"
                    className="kh-mini-btn pressable flex-none"
                    onClick={() => resetDay(wd)}
                    aria-label={t.coach.groups.resetToDefault}
                    title={t.coach.groups.resetToDefault}
                  >
                    <RotateCcw size={13} aria-hidden="true" />
                  </button>
                </div>

                <div className="space-y-2">
                  {slots.map((slot) => (
                    <div key={slot.id} className="space-y-1.5">
                      {isMulti && (
                        <input
                          type="text"
                          className="kh-input"
                          data-size="sm"
                          value={slot.name ?? ''}
                          onChange={(e) => updateSlot(wd, slot.id, { name: e.target.value })}
                          placeholder={t.coach.groups.sessionNamePlaceholder}
                          aria-label={t.coach.groups.sessionNamePlaceholder}
                        />
                      )}
                      <div className="flex items-center gap-2">
                        <div className="grid flex-1 grid-cols-2 gap-2">
                          <TimePickerField
                            value={slot.startTime}
                            onChange={(v) => updateSlot(wd, slot.id, { startTime: v })}
                            label={t.coach.schedule.startTime}
                            tone={tone}
                            size="sm"
                          />
                          <TimePickerField
                            value={slot.endTime}
                            onChange={(v) => updateSlot(wd, slot.id, { endTime: v })}
                            label={t.coach.schedule.endTime}
                            tone={tone}
                            size="sm"
                          />
                        </div>
                        {isMulti && (
                          <button
                            type="button"
                            className="kh-mini-btn pressable flex-none"
                            onClick={() => removeSlot(wd, slot.id)}
                            aria-label={t.common.remove}
                            title={t.common.remove}
                          >
                            <Trash2 size={13} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  className="kh-btn pressable w-full"
                  data-size="sm"
                  onClick={() => addSlot(wd)}
                >
                  <Plus size={13} aria-hidden="true" />
                  <span>{t.coach.groups.addSession}</span>
                </button>
              </div>
            );
          })}
        </div>
      </Collapse>
    </div>
  );
}
