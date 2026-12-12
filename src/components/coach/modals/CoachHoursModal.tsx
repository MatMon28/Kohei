import { RotateCcw } from 'lucide-react';
import { useMemo } from 'react';
import { useApp } from '../../../context/AppContext';
import { setCoachHourOverride } from '../../../context/actions';
import { computeCoachDayHours, computeCoachRangeHours, parseHourOverride } from '../../../utils/coachHours';
import { formatDay, todayKey } from '../../../utils/dates';
import { weekDaysOf, weekStartOf, weekdayKeyOf } from '../../../utils/planning';
import { Modal } from '../../common/Modal';
import { KeypadNumField } from '../../modals/NumericKeypadModal';

export function CoachHoursModal({
  personId,
  onClose,
}: {
  personId: string;
  onClose: () => void;
}) {
  const { state, mutate, lang, t } = useApp();
  const person = state.coachPeople.find((p) => p.id === personId);
  const weekStart = weekStartOf(todayKey(), state.settings.weekStartsOnMonday);
  const weekDates = useMemo(() => weekDaysOf(weekStart), [weekStart]);

  const weekly = useMemo(
    () => computeCoachRangeHours(state, personId, weekDates),
    [state, personId, weekDates],
  );

  if (!person) return null;

  const resetAll = () => {
    mutate((s) => {
      let next = s;
      for (const date of weekDates) {
        const wd = weekdayKeyOf(date);
        next = setCoachHourOverride(setCoachHourOverride(next, personId, date, undefined), personId, wd, undefined);
      }
      return next;
    });
  };

  return (
    <Modal
      title={t.coach.coaches.editHours}
      eyebrow={`${person.name} · ${weekly.totalHours}h`}
      tone={person.tone}
      onClose={onClose}
      footer={(
        <div className="flex gap-2">
          <button type="button" className="kh-btn pressable" onClick={resetAll}>
            <RotateCcw size={14} /> {t.coach.coaches.resetAuto}
          </button>
          <button type="button" className="kh-btn pressable flex-1" data-variant="solid" onClick={onClose}>
            {t.common.done}
          </button>
        </div>
      )}
    >
      <div className="space-y-2.5">
        <p className="text-xs font-medium text-muted">{t.coach.coaches.hoursOverrideHint}</p>
        {weekDates.map((date) => {
          const wd = weekdayKeyOf(date);
          const dayRes = computeCoachDayHours(state, personId, date);
          const hasDateOverride = Boolean(person.hourOverrides?.[date]);
          const activeKey = hasDateOverride ? date : wd;
          const rawOverride = person.hourOverrides?.[activeKey];
          const parsedOverride = parseHourOverride(rawOverride);
          return (
            <div key={date} className="kh-inner flex items-center justify-between gap-2 px-3 py-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-xs font-extrabold">
                  <span>{t.plan.weekdays[wd]}</span>
                  {hasDateOverride && (
                    <span className="kh-tag !py-0 text-[10px]" data-tone={person.tone}>
                      {formatDay(date, lang, 'tiny')}
                    </span>
                  )}
                </div>
                <div className="text-[11px] font-semibold text-muted tabular-nums">
                  {dayRes.hours}h · {dayRes.source === 'AUTO' ? t.coach.coaches.autoTag : t.coach.coaches.customTag}
                </div>
              </div>
              <KeypadNumField
                value={parsedOverride ?? undefined}
                onChange={(val) =>
                  mutate((s) =>
                    setCoachHourOverride(s, personId, activeKey, val === undefined ? undefined : String(val)),
                  )
                }
                label={`${t.plan.weekdays[wd]}${hasDateOverride ? ` (${formatDay(date, lang, 'tiny')})` : ''}`}
                placeholder={`${dayRes.hours}`}
                suffix="h"
                allowDecimal
                allowEmpty
                min={0}
                max={24}
                tone={person.tone}
                size="sm"
                className="w-24"
                ariaLabel={t.plan.weekdays[wd]}
              />
              {rawOverride && (
                <button
                  type="button"
                  className="kh-mini-btn pressable !size-8"
                  aria-label={t.coach.coaches.resetAuto}
                  title={t.coach.coaches.resetAuto}
                  onClick={() => mutate((s) => setCoachHourOverride(s, personId, activeKey, undefined))}
                >
                  <RotateCcw size={13} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
