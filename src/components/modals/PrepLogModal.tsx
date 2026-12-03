import { Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { removeById, restorePrepLog, upsert } from '../../context/actions';
import { prepCategoryName } from '../../data/prepCategories';
import type { PlannedBlock, PrepExerciseItem, PrepLog, PrepPlan, PrepPlanMode } from '../../types';
import { isoAt, nowOn, timeOf, todayKey } from '../../utils/dates';
import { uid } from '../../utils/ids';
import { computePrepDurationMinutes, PREP_PLAN_MODES, prepPlanToLog } from '../../utils/prep';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { useUnsavedGuard } from '../../utils/useUnsavedGuard';
import { Field, NumField } from '../common/Controls';
import { Modal } from '../common/Modal';
import { PrepIcon } from '../common/PrepIcon';

export function PrepLogModal({
  logId, categoryId: initialCategoryId, planId: initialPlanId, date, blockContext, dockId, onClose,
}: {
  logId?: string;
  categoryId?: string;
  planId?: string;
  date?: string;
  blockContext?: { sessionId: string; blockId: string };
  dockId?: string;
  onClose: () => void;
}) {
  const { state, t, lang, mutate } = useApp();
  const existing = logId ? state.prepLogs.find((l) => l.id === logId) : undefined;
  const initialPlan = !existing && initialPlanId ? state.prepPlans.find((p) => p.id === initialPlanId) : undefined;

  const [day, setDay] = useState(existing?.date ?? date ?? todayKey());
  const [categoryId, setCategoryId] = useState(
    existing?.categoryId ?? initialPlan?.categoryId ?? initialCategoryId ?? state.prepCategories[0]?.id ?? 'conditioning',
  );
  const [selectedPlanId, setSelectedPlanId] = useState<string | undefined>(existing?.planId ?? initialPlan?.id);
  const [title, setTitle] = useState(existing?.title ?? initialPlan?.name ?? '');
  const [mode, setMode] = useState<PrepPlanMode>(existing?.mode ?? initialPlan?.mode ?? 'SIMPLE');
  const [items, setItems] = useState<Array<PrepExerciseItem & { done?: boolean }>>(() => {
    const src = existing?.items ?? initialPlan?.items;
    return src?.length ? src.map((i) => ({ ...i, id: uid(), sets: i.sets?.map((s) => ({ ...s })) })) : [];
  });
  const [durationMinutes, setDurationMinutes] = useState<number | undefined>(
    existing?.durationMinutes ?? (initialPlan ? computePrepDurationMinutes(initialPlan) || undefined : undefined),
  );
  const [notes, setNotes] = useState(existing?.notes ?? initialPlan?.notes ?? '');

  const category = state.prepCategories.find((c) => c.id === categoryId) ?? state.prepCategories[0];
  const tone = category?.tone ?? 'COND';

  const categoryPlans = useMemo(
    () => state.prepPlans.filter((p) => !p.isArchived && p.categoryId === categoryId),
    [state.prepPlans, categoryId],
  );

  const applyPlan = (plan: PrepPlan) => {
    const draft = prepPlanToLog(plan, day, uid(), nowOn(day));
    setSelectedPlanId(plan.id);
    setTitle(draft.title);
    setMode(draft.mode);
    setItems(draft.items);
    setDurationMinutes(draft.durationMinutes);
    setNotes(draft.notes ?? '');
  };

  const addQuickItem = () => {
    setItems((list) => [...list, { id: uid(), name: '' }]);
  };

  const patchItem = (id: string, patch: Partial<PrepExerciseItem & { done?: boolean }>) =>
    setItems((list) => list.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  const removeItem = (id: string) =>
    setItems((list) => list.filter((item) => item.id !== id));

  const save = () => {
    const trimmed = title.trim();
    if (!trimmed) return;
    const plan = selectedPlanId ? state.prepPlans.find((p) => p.id === selectedPlanId) : undefined;
    const cleanItems = items
      .map((i) => ({ ...i, name: i.name.trim() }))
      .filter((i) => i.name.length > 0);
    const record: PrepLog = {
      id: existing?.id ?? uid(),
      date: day,
      loggedAt: existing ? isoAt(day, timeOf(existing.loggedAt)) : nowOn(day),
      categoryId,
      planId: selectedPlanId,
      title: trimmed,
      mode,
      items: cleanItems,
      tabata: mode === 'TABATA' ? (existing?.tabata ?? plan?.tabata) : undefined,
      circuit: mode === 'CIRCUIT' ? (existing?.circuit ?? plan?.circuit) : undefined,
      durationMinutes: durationMinutes ?? (computePrepDurationMinutes({ mode, items: cleanItems, tabata: plan?.tabata, circuit: plan?.circuit }) || undefined),
      notes: notes.trim() || undefined,
    };

    mutate((s) => {
      let next: typeof s = { ...s, prepLogs: upsert(s.prepLogs, record) };
      if (!existing) {
        let targetRef = blockContext;
        if (!targetRef) {
          const dayPlan = next.dayPlans.find((dp) => dp.date === day);
          if (dayPlan) {
            const uncompleted = dayPlan.sessions.flatMap((sess) =>
              sess.blocks
                .filter((b): b is Extract<PlannedBlock, { kind: 'PREP' }> => b.kind === 'PREP' && !b.done && !b.loggedId)
                .map((b) => ({ sessionId: sess.id, block: b })),
            );
            if (selectedPlanId) {
              const match = uncompleted.find((u) => u.block.planId === selectedPlanId);
              if (match) targetRef = { sessionId: match.sessionId, blockId: match.block.id };
            }
            if (!targetRef) {
              const catMatches = uncompleted.filter((u) => u.block.categoryId === categoryId);
              if (catMatches.length === 1) {
                targetRef = { sessionId: catMatches[0].sessionId, blockId: catMatches[0].block.id };
              }
            }
          }
        }
        if (targetRef) {
          next = {
            ...next,
            dayPlans: next.dayPlans.map((dp) => (
              dp.date !== day ? dp : {
                ...dp,
                sessions: dp.sessions.map((sess) => (
                  sess.id !== targetRef.sessionId ? sess : {
                    ...sess,
                    blocks: sess.blocks.map((b) => (
                      b.id === targetRef.blockId && b.kind === 'PREP'
                        ? { ...b, done: true, loggedId: record.id }
                        : b
                    )),
                  }
                )),
              }
            )),
          };
        }
      }
      return next;
    });
    onClose();
  };

  const remove = () => {
    if (!existing) return;
    mutate((s) => ({ ...s, prepLogs: removeById(s.prepLogs, existing.id) }));
    offerRemovalUndo(() => mutate((s) => restorePrepLog(s, existing)), { label: t.common.deleted });
    onClose();
  };

  const { dirty } = useUnsavedGuard({ day, categoryId, selectedPlanId, title, mode, items, durationMinutes, notes });

  return (
    <Modal
      title={existing ? t.prep.editLogTitle : t.prep.logTitle}
      onClose={onClose}
      tone={tone}
      wide
      dockId={dockId}
      unsaved={{ dirty, onSave: save, canSave: Boolean(title.trim()) }}
      footer={(
        <div className="flex gap-2">
          {existing && (
            <button type="button" className="kh-btn pressable" data-variant="danger" onClick={remove} aria-label={t.common.delete}>
              <Trash2 size={17} />
            </button>
          )}
          <button
            type="button"
            className="kh-btn pressable flex-1"
            data-variant="tone"
            data-tone={tone}
            data-size="lg"
            disabled={!title.trim()}
            onClick={save}
            title={title.trim() ? undefined : t.prep.needName}
          >
            {t.common.save}
          </button>
        </div>
      )}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t.common.date}>
            <input type="date" className="kh-input" value={day} onChange={(e) => setDay(e.target.value)} />
          </Field>
          <Field label={`${t.prep.durationMinutes} (${t.common.optional})`}>
            <NumField value={durationMinutes} onChange={setDurationMinutes} placeholder="15" />
          </Field>
        </div>

        <Field label={t.prep.category}>
          <div className="flex flex-wrap gap-1.5">
            {state.prepCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className="kh-chip pressable"
                data-tone={cat.tone}
                aria-pressed={categoryId === cat.id}
                onClick={() => setCategoryId(cat.id)}
              >
                <PrepIcon id={cat.icon} size={14} /> {prepCategoryName(cat, lang)}
              </button>
            ))}
          </div>
        </Field>

        {!existing && categoryPlans.length > 0 && (
          <Field label={t.prep.pickPlan}>
            <div className="flex flex-wrap gap-1.5">
              {categoryPlans.map((plan) => (
                <button
                  key={plan.id}
                  type="button"
                  className="kh-chip pressable"
                  data-tone={tone}
                  aria-pressed={selectedPlanId === plan.id}
                  onClick={() => applyPlan(plan)}
                >
                  {plan.name}
                </button>
              ))}
            </div>
          </Field>
        )}

        <Field label={t.prep.oneOffTitle}>
          <input
            type="text"
            className="kh-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t.prep.oneOffPlaceholder}
            autoFocus={!existing && !initialPlan}
          />
        </Field>

        <Field label={t.prep.mode}>
          <div className="flex flex-wrap gap-1.5">
            {PREP_PLAN_MODES.map((m) => (
              <button
                key={m}
                type="button"
                className="kh-chip pressable"
                data-tone={tone}
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
              >
                {t.prep.modes[m]}
              </button>
            ))}
          </div>
        </Field>

        {mode !== 'DURATION_FOCUS' && (
          <div className="space-y-2">
            <div className="kh-label">{t.prep.exercises}</div>
            {items.map((item) => (
              <div key={item.id} className="kh-inner flex items-center gap-2 p-2">
                <input
                  type="text"
                  className="kh-input flex-1"
                  value={item.name}
                  onChange={(e) => patchItem(item.id, { name: e.target.value })}
                  placeholder={t.prep.exercisePlaceholder}
                />
                <NumField
                  value={item.reps}
                  onChange={(v) => patchItem(item.id, { reps: v })}
                  placeholder={t.prep.repsShort}
                  className="!w-16"
                />
                <NumField
                  value={item.durationSeconds}
                  onChange={(v) => patchItem(item.id, { durationSeconds: v })}
                  placeholder={t.prep.secShort}
                  className="!w-16"
                />
                <button type="button" className="kh-icon-btn pressable" onClick={() => removeItem(item.id)} aria-label={t.common.remove}>
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            <button type="button" className="kh-btn pressable w-full" onClick={addQuickItem}>
              <Plus size={15} /> {t.prep.addExercise}
            </button>
          </div>
        )}

        <Field label={`${t.common.notes} (${t.common.optional})`}>
          <textarea
            className="kh-input min-h-[4rem]"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
      </div>
    </Modal>
  );
}
