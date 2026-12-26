import { BookmarkPlus, RefreshCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import type { CoachGroup } from '../../../types';
import { coachWeekTemplateMatchesCurrent, saveCoachWeekAsTemplate } from '../../../utils/coachSchedule';
import { fmt } from '../../../utils/search';
import { useUnsavedGuard } from '../../../utils/useUnsavedGuard';
import { Field } from '../../common/Controls';
import { Modal } from '../../common/Modal';

export interface CoachSaveWeekModalProps {
  group: CoachGroup;
  weekStart: string;
  onClose: () => void;
}

export function CoachSaveWeekModal({ group, weekStart, onClose }: CoachSaveWeekModalProps) {
  const { state, mutate, t } = useApp();

  const existing = useMemo(() => {
    const matches = state.coachPlanTemplates.filter(
      (tpl) => tpl.groupId === group.id && tpl.sourceWeekStart === weekStart,
    );
    if (matches.length === 0) return undefined;
    return [...matches].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  }, [state.coachPlanTemplates, group.id, weekStart]);

  const hasChanged = useMemo(
    () => (existing ? !coachWeekTemplateMatchesCurrent(state, group, weekStart, existing) : false),
    [existing, state, group, weekStart],
  );

  const [mode, setMode] = useState<'choose' | 'create'>(() => (existing ? 'choose' : 'create'));
  const [name, setName] = useState('');
  const { dirty } = useUnsavedGuard(mode === 'create' ? name.trim() : '');

  const handleReplace = () => {
    if (!existing) return;
    const updated = saveCoachWeekAsTemplate(state, group, weekStart, existing.name, existing.id);
    mutate((s) => ({
      ...s,
      coachPlanTemplates: s.coachPlanTemplates.map((tpl) => (tpl.id === existing.id ? updated : tpl)),
    }));
    onClose();
  };

  const saveCreate = () => {
    if (!name.trim()) return;
    const created = saveCoachWeekAsTemplate(state, group, weekStart, name);
    mutate((s) => ({
      ...s,
      coachPlanTemplates: [...s.coachPlanTemplates, created],
    }));
    onClose();
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    saveCreate();
  };

  return (
    <Modal
      title={t.coach.plan.savePlan}
      eyebrow={group.name}
      tone={group.tone}
      tall
      unsaved={{ dirty, onSave: saveCreate, canSave: mode === 'create' && Boolean(name.trim()) }}
      onClose={onClose}
    >
      {existing && mode === 'choose' ? (
        <div className="space-y-4">
          <div className="kh-inner space-y-1.5 p-3">
            {hasChanged ? (
              <>
                <div className="text-sm font-extrabold text-ink">{t.coach.plan.savedWeekChangedTitle}</div>
                <p className="text-xs font-medium text-muted">
                  {fmt(t.coach.plan.savedWeekChangedMsg, { name: existing.name })}
                </p>
              </>
            ) : (
              <p className="text-xs font-medium text-muted">
                {fmt(t.coach.plan.savedWeekUnchangedHint, { name: existing.name })}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              className="kh-btn pressable w-full"
              data-variant="tone"
              data-tone={group.tone}
              onClick={handleReplace}
            >
              <RefreshCw size={15} /> {fmt(t.coach.plan.replaceExistingPlan, { name: existing.name })}
            </button>
            <button
              type="button"
              className="kh-btn pressable w-full"
              data-variant="solid"
              onClick={() => {
                setName('');
                setMode('create');
              }}
            >
              <BookmarkPlus size={15} /> {t.coach.plan.createNewPlan}
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleCreate} className="space-y-4">
          <Field label={t.plan.templateName}>
            <input
              type="text"
              className="kh-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.coach.plan.templatePlaceholder}
              autoFocus
            />
          </Field>
          <div className="flex justify-end gap-2">
            <button type="button" className="kh-btn pressable" onClick={onClose}>
              {t.common.cancel}
            </button>
            <button
              type="submit"
              className="kh-btn pressable"
              data-variant="tone"
              data-tone={group.tone}
              disabled={!name.trim()}
            >
              <BookmarkPlus size={15} /> {t.common.save}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
