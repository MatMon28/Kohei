import { BookmarkPlus, Check, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { removeById } from '../../../context/actions';
import { apparatusForCoachDiscipline } from '../../../data/apparatus';
import type { CoachGroup, CoachPlanTemplate } from '../../../types';
import { applyCoachPlanTemplate, saveCoachWeekAsTemplate } from '../../../utils/coachSchedule';
import { fmt } from '../../../utils/search';
import { offerRemovalUndo } from '../../../utils/undoRemoval';
import { Field, Segmented } from '../../common/Controls';
import { Modal } from '../../common/Modal';
import { EmptyHint } from '../../common/Tile';

function isTemplateCompatible(
  tpl: CoachPlanTemplate,
  group: CoachGroup,
  sourceGroup: CoachGroup | undefined,
  allowedSet: Set<string>,
): boolean {
  if (group.discipline === 'BOTH') return true;
  if (sourceGroup && sourceGroup.discipline !== 'BOTH' && sourceGroup.discipline !== group.discipline) {
    return false;
  }
  for (const day of tpl.days) {
    for (const s of day.sessions) {
      for (const b of s.blocks) {
        if (b.kind === 'APPARATUS' && !allowedSet.has(b.activity)) return false;
        if (b.bySubgroup) {
          for (const detail of Object.values(b.bySubgroup)) {
            if (detail.kind === 'APPARATUS' && !allowedSet.has(detail.activity)) return false;
          }
        }
      }
    }
  }
  return true;
}

function sanitizeTemplateForGroup(
  tpl: CoachPlanTemplate,
  allowedSet: Set<string>,
  fallbackApparatus: string,
): CoachPlanTemplate {
  return {
    ...tpl,
    days: tpl.days.map((day) => ({
      ...day,
      sessions: day.sessions.map((s) => ({
        ...s,
        blocks: s.blocks.map((b) => ({
          ...b,
          activity: b.kind === 'APPARATUS' && !allowedSet.has(b.activity) ? fallbackApparatus : b.activity,
          ...(b.bySubgroup
            ? {
                bySubgroup: Object.fromEntries(
                  Object.entries(b.bySubgroup).map(([k, detail]) => [
                    k,
                    detail.kind === 'APPARATUS' && !allowedSet.has(detail.activity)
                      ? { ...detail, activity: fallbackApparatus }
                      : detail,
                  ]),
                ),
              }
            : {}),
        })),
      })),
    })),
  };
}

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
  const [showAll, setShowAll] = useState(false);

  if (!group) return null;

  const allowedApparatus = apparatusForCoachDiscipline(group.discipline);
  const allowedSet = new Set<string>(allowedApparatus);
  const fallbackApparatus = allowedApparatus[0] ?? 'FX';
  const groupMap = new Map(state.coachGroups.map((g) => [g.id, g]));

  const annotatedTemplates = state.coachPlanTemplates.map((tpl) => {
    const sourceGroup = tpl.groupId ? groupMap.get(tpl.groupId) : undefined;
    const compatible = isTemplateCompatible(tpl, group, sourceGroup, allowedSet);
    return { tpl, sourceGroup, compatible };
  });

  const incompatibleCount = annotatedTemplates.filter((x) => !x.compatible).length;
  const visibleTemplates = showAll ? annotatedTemplates : annotatedTemplates.filter((x) => x.compatible);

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
            {incompatibleCount > 0 && (
              <div className="flex justify-end">
                <button
                  type="button"
                  className="kh-chip pressable !min-h-7 !px-2.5 !text-xs"
                  aria-pressed={showAll}
                  onClick={() => setShowAll((v) => !v)}
                >
                  {showAll ? t.common.all : fmt(t.training.showAllTiles, { n: incompatibleCount })}
                </button>
              </div>
            )}

            {visibleTemplates.length > 0 ? (
              visibleTemplates.map(({ tpl, sourceGroup, compatible }) => {
                const disciplineLabel = sourceGroup
                  ? sourceGroup.discipline === 'BOTH'
                    ? t.coach.groups.bothDisciplines
                    : sourceGroup.discipline
                  : undefined;
                return (
                  <div key={tpl.id} className="kh-inner flex items-center justify-between gap-2 p-3">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-extrabold text-ink">{tpl.name}</span>
                        {sourceGroup && (
                          <span className="kh-tag !text-[10px]" data-tone={sourceGroup.tone}>
                            {sourceGroup.name} · {disciplineLabel}
                          </span>
                        )}
                        {!compatible && (
                          <span className="kh-tag !text-[10px]" data-tone="FAIL">
                            {disciplineLabel ?? '≠'}
                          </span>
                        )}
                      </div>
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
                        const sanitized = sanitizeTemplateForGroup(tpl, allowedSet, fallbackApparatus);
                        mutate((s) => applyCoachPlanTemplate(s, group, sanitized, weekStart, applyTarget));
                        onClose();
                      }}
                    >
                      <Check size={14} /> {t.plan.applyAction}
                    </button>
                    <button
                      type="button"
                      className="kh-mini-btn pressable !size-8"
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
                );
              })
            ) : (
              <EmptyHint>{t.plan.emptyTemplates}</EmptyHint>
            )}
          </div>
        ) : (
          <EmptyHint>{t.plan.emptyTemplates}</EmptyHint>
        )}
      </div>
    </Modal>
  );
}
