import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { todayKey } from '../../utils/dates';
import { applyPlanTemplateToDays, collectGenericSlots, weekStartOf } from '../../utils/planning';
import { useUnsavedGuard } from '../../utils/useUnsavedGuard';
import { Field, Segmented } from '../common/Controls';
import { Modal } from '../common/Modal';

export function ApplyPlanModal({
  templateId,
  defaultStartDate,
  onClose,
}: {
  templateId: string;
  defaultStartDate?: string;
  onClose: () => void;
}) {
  const { state, mutate, t, code, allSkills, skillName } = useApp();
  const template = state.planTemplates.find((entry) => entry.id === templateId);
  const mondayFirst = state.settings.weekStartsOnMonday;

  const [startDate, setStartDate] = useState<string>(() => (
    defaultStartDate ?? weekStartOf(todayKey(), mondayFirst)
  ));
  const [mode, setMode] = useState<'replace' | 'merge'>('replace');
  const [bindings, setBindings] = useState<Record<string, string | undefined>>({});

  const slots = useMemo(() => (template ? collectGenericSlots(template) : []), [template]);

  const apply = () => {
    if (!template) return;
    mutate((s) => ({
      ...s,
      dayPlans: applyPlanTemplateToDays(
        s.dayPlans,
        template,
        startDate,
        mode,
        bindings,
        s.routines,
        allSkills,
        skillName,
      ),
    }));
    onClose();
  };

  const { dirty } = useUnsavedGuard({ startDate, mode, bindings });

  if (!template) return null;

  const discipline = state.profile?.discipline ?? 'MAG';

  return (
    <Modal
      title={t.plan.applyPlanTitle}
      eyebrow={template.name}
      onClose={onClose}
      tone="HB"
      wide={slots.length > 0}
      unsaved={{ dirty, onSave: apply, canSave: Boolean(startDate) }}
      footer={(
        <button type="button" className="kh-btn pressable w-full" data-variant="solid" disabled={!startDate} onClick={apply}>
          {t.plan.applyAction}
        </button>
      )}
    >
      <div className="space-y-4">
        <Field label={t.plan.startDate}>
          <input
            type="date"
            className="kh-input"
            value={startDate}
            onChange={(e) => { if (e.target.value) setStartDate(e.target.value); }}
            aria-label={t.plan.startDate}
          />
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
                const routinesForAp = state.routines.filter(
                  (r) => r.apparatus === slot.apparatus && r.discipline === discipline && !r.isArchived,
                );
                const skillsForAp = allSkills.filter(
                  (sk) => sk.apparatus === slot.apparatus && sk.discipline === discipline,
                );
                const options = slot.kind === 'ROUTINE'
                  ? routinesForAp.map((r) => ({ id: r.id, label: r.name }))
                  : skillsForAp.map((sk) => ({ id: sk.id, label: skillName(sk) }));

                return (
                  <div key={slot.slotKey} className="space-y-1.5 rounded-2xl bg-inset p-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="kh-tag font-extrabold" data-tone={slot.apparatus}>{code(slot.apparatus)}</span>
                      <span className="truncate text-sm font-extrabold">{slot.label}</span>
                      {slot.length && <span className="kh-tag">{t.routineType[slot.length]}</span>}
                      {slot.environmentTag && <span className="kh-tag">{t.env[slot.environmentTag]}</span>}
                    </div>
                    <select
                      className="kh-input !bg-card"
                      data-size="sm"
                      value={bindings[slot.slotKey] ?? ''}
                      aria-label={slot.label}
                      onChange={(e) => setBindings((prev) => ({
                        ...prev,
                        [slot.slotKey]: e.target.value || undefined,
                      }))}
                    >
                      <option value="">{t.plan.keepGeneric}</option>
                      {options.map((opt) => (
                        <option key={opt.id} value={opt.id}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          </Field>
        )}
      </div>
    </Modal>
  );
}
