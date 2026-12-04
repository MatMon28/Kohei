import { BookmarkPlus, Check, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { removeById } from '../../../context/actions';
import { applyCoachPlanTemplate, saveCoachWeekAsTemplate } from '../../../utils/coachSchedule';
import { offerRemovalUndo } from '../../../utils/undoRemoval';
import { Field, Segmented } from '../../common/Controls';
import { Modal } from '../../common/Modal';
import { EmptyHint } from '../../common/Tile';

export function CoachPlanTemplatesModal({
  groupId,
  weekStart,
  onClose,
}: {
  groupId: string;
  weekStart: string;
  onClose: () => void;
}) {
  const { state, mutate, t, confirm } = useApp();
  const group = state.coachGroups.find((g) => g.id === groupId);
  const [newName, setNewName] = useState('');
  const [applyTarget, setApplyTarget] = useState<'OVERRIDE' | 'RECURRING'>('OVERRIDE');

  if (!group) return null;

  const saveCurrent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const tpl = saveCoachWeekAsTemplate(state, group, weekStart, newName);
    mutate((s) => ({ ...s, coachPlanTemplates: [...s.coachPlanTemplates, tpl] }));
    setNewName('');
  };

  return (
    <Modal title={t.plan.reusablePlans} eyebrow={group.name} onClose={onClose}>
      <div className="space-y-4">
        <form onSubmit={saveCurrent} className="kh-inner space-y-2.5 p-3">
          <Field label={t.plan.saveWeekAsPlan}>
            <div className="flex gap-2">
              <input
                type="text"
                className="kh-input flex-1"
                data-size="sm"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t.coach.plan.templatePlaceholder}
              />
              <button type="submit" className="kh-btn pressable" data-size="sm" data-variant="solid" disabled={!newName.trim()}>
                <BookmarkPlus size={14} /> {t.common.save}
              </button>
            </div>
          </Field>
        </form>

        <Field label={t.coach.plan.applyTargetLabel}>
          <Segmented
            value={applyTarget}
            onChange={setApplyTarget}
            label={t.coach.plan.applyTargetLabel}
            options={[
              { value: 'OVERRIDE', label: t.coach.plan.applyThisWeek },
              { value: 'RECURRING', label: t.coach.plan.applyRecurring },
            ]}
          />
        </Field>

        {state.coachPlanTemplates.length > 0 ? (
          <div className="space-y-2">
            {state.coachPlanTemplates.map((tpl) => (
              <div key={tpl.id} className="kh-inner flex items-center justify-between gap-2 p-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-extrabold text-ink">{tpl.name}</div>
                  <div className="text-xs font-semibold text-muted">
                    {tpl.days.filter((d) => !d.isRest).length} {t.coach.plan.activeDaysCount}
                  </div>
                </div>
                <button
                  type="button"
                  className="kh-btn pressable"
                  data-size="sm"
                  data-variant="tone"
                  data-tone={group.tone}
                  onClick={() => {
                    mutate((s) => applyCoachPlanTemplate(s, group, tpl, weekStart, applyTarget));
                    onClose();
                  }}
                >
                  <Check size={14} /> {t.plan.applyAction}
                </button>
                <button
                  type="button"
                  className="kh-mini-btn pressable !size-8 !text-fail-accent"
                  aria-label={t.common.delete}
                  onClick={async () => {
                    if (await confirm({ title: t.confirm.deleteTitle, message: tpl.name, danger: true })) {
                      mutate((s) => ({ ...s, coachPlanTemplates: removeById(s.coachPlanTemplates, tpl.id) }));
                      offerRemovalUndo(
                        () => mutate((s) => ({ ...s, coachPlanTemplates: [...s.coachPlanTemplates, tpl] })),
                        { label: t.common.deleted },
                      );
                    }
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <EmptyHint>{t.plan.emptyTemplates}</EmptyHint>
        )}
      </div>
    </Modal>
  );
}
