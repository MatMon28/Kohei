import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { upsertPlanTemplate } from '../../context/actions';
import type { PlannedBlock, PlanTemplate, PlanTemplateDay } from '../../types';
import { formatDay } from '../../utils/dates';
import { uid } from '../../utils/ids';
import { cloneSessionWithNewIds, weekDaysOf, weekdayKeyOf } from '../../utils/planning';
import { useUnsavedGuard } from '../../utils/useUnsavedGuard';
import { Field, SwitchRow } from '../common/Controls';
import { Modal } from '../common/Modal';

export function SaveWeekAsPlanModal({
  weekStart,
  singleDate,
  onClose,
}: {
  weekStart?: string;
  singleDate?: string;
  onClose: () => void;
}) {
  const { state, mutate, t, lang } = useApp();
  const isSingleDay = Boolean(singleDate);
  const dates = useMemo(
    () => (singleDate ? [singleDate] : weekDaysOf(weekStart ?? '')),
    [singleDate, weekStart],
  );

  const [name, setName] = useState('');
  const [selectedDates, setSelectedDates] = useState<string[]>(() => (
    singleDate
      ? [singleDate]
      : dates.filter((d) => {
          const dp = state.dayPlans.find((entry) => entry.date === d);
          return Boolean(dp && !dp.isRest && dp.sessions.length > 0);
        })
  ));
  const [makeGeneric, setMakeGeneric] = useState(false);

  const toggleDate = (date: string) =>
    setSelectedDates((prev) => (prev.includes(date) ? prev.filter((d) => d !== date) : [...prev, date]));

  const save = () => {
    const clean = name.trim();
    if (!clean || selectedDates.length === 0) return;

    const days: PlanTemplateDay[] = dates
      .filter((d) => selectedDates.includes(d))
      .map((d) => {
        const wd = weekdayKeyOf(d);
        const dp = state.dayPlans.find((entry) => entry.date === d);
        const sessions = (dp && !dp.isRest ? dp.sessions : []).map((session) => {
          const cloned = cloneSessionWithNewIds(session, true);
          if (!makeGeneric) return cloned;
          return {
            ...cloned,
            blocks: cloned.blocks.map((block): PlannedBlock => {
              if (block.kind !== 'APPARATUS') return block;
              return {
                ...block,
                routines: block.routines.map((rt) => ({ ...rt, routineId: undefined, isGeneric: true })),
                skills: block.skills.map((st) => ({ ...st, skillId: undefined, isGeneric: true })),
              };
            }),
          };
        });
        if (isSingleDay) {
          return { label: clean, sessions };
        }
        return {
          label: t.plan.weekdays[wd],
          weekday: wd,
          sessions,
        };
      });

    const template: PlanTemplate = {
      id: uid(),
      name: clean,
      discipline: state.profile?.discipline ?? 'MAG',
      shape: isSingleDay ? 'N_DAYS' : 'WEEKDAYS',
      days,
      updatedAt: new Date().toISOString(),
    };
    mutate((s) => upsertPlanTemplate(s, template));
    onClose();
  };

  const { dirty } = useUnsavedGuard({ name, selectedDates, makeGeneric });
  const canSave = Boolean(name.trim() && selectedDates.length > 0);

  return (
    <Modal
      title={isSingleDay ? t.plan.saveDayAsPlan : t.plan.saveWeekAsPlan}
      eyebrow={isSingleDay && singleDate ? formatDay(singleDate, lang) : undefined}
      onClose={onClose}
      tone="HB"
      tall
      unsaved={{ dirty, onSave: save, canSave }}
      footer={(
        <button type="button" className="kh-btn pressable w-full" data-variant="tone" data-tone="HB" data-size="lg" disabled={!canSave} onClick={save}>
          {t.common.save}
        </button>
      )}
    >
      <div className="space-y-4">
        <Field label={t.plan.templateName}>
          <input
            className="kh-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t.plan.templateNamePlaceholder}
            maxLength={60}
            autoFocus
          />
        </Field>

        {!isSingleDay && (
          <Field label={t.plan.includeDays}>
            <div className="space-y-1.5">
              {dates.map((d) => {
                const dp = state.dayPlans.find((entry) => entry.date === d);
                const checked = selectedDates.includes(d);
                const count = dp && !dp.isRest ? dp.sessions.length : 0;
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={checked}
                    onClick={() => toggleDate(d)}
                    className="kh-chip pressable flex w-full justify-between !rounded-2xl !px-3 !py-2"
                    data-tone={checked ? 'HB' : undefined}
                  >
                    <span className="capitalize">{formatDay(d, lang)}</span>
                    <span className="text-xs opacity-80">
                      {dp?.isRest ? t.plan.restDay : count > 0 ? `${count}` : '–'}
                    </span>
                  </button>
                );
              })}
            </div>
          </Field>
        )}

        <div className="rounded-2xl bg-inset p-3.5">
          <SwitchRow
            label={t.plan.convertToGeneric}
            hint={t.plan.convertToGenericHint}
            checked={makeGeneric}
            onChange={setMakeGeneric}
          />
        </div>
      </div>
    </Modal>
  );
}
