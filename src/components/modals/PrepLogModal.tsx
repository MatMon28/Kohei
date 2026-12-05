import { Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useFocus } from '../../context/FocusContext';
import { recordPrepMru, removeById, restorePrepLog, upsert } from '../../context/actions';
import { prepCategoryName } from '../../data/prepCategories';
import type { PlannedBlock, PrepExerciseItem, PrepLog, PrepPlan, PrepPlanMode } from '../../types';
import { isoAt, nowOn, timeOf, todayKey } from '../../utils/dates';
import { uid } from '../../utils/ids';
import { computePrepDurationMinutes, prepPlanToLog } from '../../utils/prep';
import { fmt } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { useUnsavedGuard } from '../../utils/useUnsavedGuard';
import { Field, NumField } from '../common/Controls';
import { Modal } from '../common/Modal';
import { PrepCategoryPicker, PrepModePicker } from '../prep/PrepCompactPickers';
import { PrepSetRunner } from '../prep/PrepSetRunner';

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
  const { state, isCoach, t, lang, mutate, confirm } = useApp();
  const { focusActive, session, clearFlexibleTabata } = useFocus();
  const runnerId = useId();
  const runnerSourceKey = `modal:${runnerId}`;
  const handleClose = () => {
    if (session.timer.flexTabata?.sourceKey === runnerSourceKey) {
      clearFlexibleTabata();
    }
    onClose();
  };
  const existing = logId ? state.prepLogs.find((l) => l.id === logId) : undefined;
  const initialPlan = !existing && initialPlanId ? state.prepPlans.find((p) => p.id === initialPlanId) : undefined;
  const hasOpenTools = Object.values(session.toolOpen).some(Boolean);
  const focusCoexist = focusActive && !isCoach && hasOpenTools;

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
  const initialHasPresets = !existing && !initialPlan && !blockContext && !isCoach && categoryPlans.length > 0;
  const [showPicker, setShowPicker] = useState(initialHasPresets);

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

  const saveRecord = (record: PrepLog) => {
    mutate((s) => {
      let next: typeof s = { ...s, prepLogs: upsert(s.prepLogs, record) };
      if (!existing) {
        let targetRef = blockContext;
        if (!targetRef) {
          const dayPlan = next.dayPlans.find((dp) => dp.date === record.date);
          if (dayPlan) {
            const uncompleted = dayPlan.sessions.flatMap((sess) =>
              sess.blocks
                .filter((b): b is Extract<PlannedBlock, { kind: 'PREP' }> => b.kind === 'PREP' && !b.done && !b.loggedId)
                .map((b) => ({ sessionId: sess.id, block: b })),
            );
            if (record.planId) {
              const match = uncompleted.find((u) => u.block.planId === record.planId);
              if (match) targetRef = { sessionId: match.sessionId, blockId: match.block.id };
            }
            if (!targetRef) {
              const catMatches = uncompleted.filter((u) => u.block.categoryId === record.categoryId);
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
              dp.date !== record.date ? dp : {
                ...dp,
                sessions: dp.sessions.map((sess) => (
                  sess.id !== targetRef.sessionId ? sess : {
                    ...sess,
                    blocks: sess.blocks.map((b) => (
                      b.id === targetRef.blockId && b.kind === 'PREP'
                        ? { ...b, done: true, loggedId: record.id, items: record.items }
                        : b
                    )),
                  }
                )),
              }
            )),
          };
        }
      }
      return {
        ...next,
        settings: recordPrepMru(next.settings, record.categoryId, record.mode),
      };
    });
    handleClose();
  };

  const quickLogPlan = (plan: PrepPlan) => {
    saveRecord(prepPlanToLog(plan, day, uid(), nowOn(day)));
  };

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
    saveRecord(record);
  };

  const remove = async () => {
    if (!existing) return;
    if (!(await confirm({ title: t.confirm.deleteTitle, message: existing.title, danger: true }))) return;
    mutate((s) => ({ ...s, prepLogs: removeById(s.prepLogs, existing.id) }));
    offerRemovalUndo(() => mutate((s) => restorePrepLog(s, existing)), { label: t.common.deleted });
    handleClose();
  };

  const { dirty } = useUnsavedGuard({ day, categoryId, selectedPlanId, title, mode, items, durationMinutes, notes });
  const hasSetRunnerItems = !isCoach && mode === 'SETS_REPS' && items.some((it) => (it.sets?.length ?? 0) > 0);

  if (showPicker) {
    return (
      <Modal
        title={category ? prepCategoryName(category, lang) : t.prep.logTitle}
        eyebrow={t.prep.pickPresetTitle}
        onClose={handleClose}
        tone={tone}
        dockId={dockId}
        focusCoexist={focusCoexist}
      >
        <div className="space-y-2.5">
          <div className="space-y-2">
            {categoryPlans.map((plan) => {
              const dur = plan.durationMinutes ?? computePrepDurationMinutes(plan);
              const totalSets = plan.mode === 'SETS_REPS'
                ? plan.items.reduce((sum, it) => sum + (it.sets?.length ?? 0), 0)
                : 0;
              const summaryParts = [
                t.prep.modes[plan.mode],
                plan.mode === 'SETS_REPS' && totalSets > 0 ? `${totalSets} ${t.prep.sets.toLowerCase()}` : null,
                plan.items.length > 0 && plan.mode !== 'DURATION_FOCUS'
                  ? (plan.items.length === 1 ? t.prep.oneItem : fmt(t.prep.itemsCount, { n: plan.items.length }))
                  : null,
                dur > 0 ? `${dur} ${t.common.min}` : null,
              ].filter(Boolean);

              return (
                <div key={plan.id} className="kh-inner flex items-center gap-2 p-2.5">
                  <button
                    type="button"
                    className="pressable min-w-0 flex-1 rounded-xl text-left"
                    onClick={() => {
                      if (plan.mode === 'SETS_REPS') {
                        applyPlan(plan);
                        setShowPicker(false);
                      } else {
                        quickLogPlan(plan);
                      }
                    }}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="break-words whitespace-normal text-sm font-extrabold leading-snug">{plan.name}</span>
                      <span className="kh-tag" data-tone={tone}>{t.prep.modes[plan.mode]}</span>
                    </div>
                    <div className="mt-0.5 text-xs font-semibold text-muted tabular-nums">
                      {summaryParts.slice(1).join(' · ') || t.prep.modes[plan.mode]}
                    </div>
                  </button>
                  {plan.mode === 'SETS_REPS' ? (
                    <button
                      type="button"
                      className="kh-btn pressable flex-none"
                      data-size="sm"
                      data-variant="tone"
                      data-tone={tone}
                      onClick={() => quickLogPlan(plan)}
                      aria-label={`${t.prep.quickLogAction}: ${plan.name}`}
                      title={t.prep.quickLogAction}
                    >
                      <Check size={14} strokeWidth={2.8} /> {t.prep.logAction}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="kh-mini-btn pressable flex-none"
                      onClick={() => {
                        applyPlan(plan);
                        setShowPicker(false);
                      }}
                      aria-label={`${t.common.edit}: ${plan.name}`}
                      title={t.common.edit}
                    >
                      <Pencil size={14} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            className="kh-btn pressable w-full"
            data-variant="solid"
            onClick={() => setShowPicker(false)}
          >
            <Plus size={16} strokeWidth={2.8} /> {t.prep.createNewOneOff}
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      title={existing ? t.prep.editLogTitle : t.prep.logTitle}
      onClose={handleClose}
      onBack={initialHasPresets ? () => setShowPicker(true) : undefined}
      tone={tone}
      wide
      dockId={dockId}
      focusCoexist={focusCoexist}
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
          <PrepCategoryPicker value={categoryId} onChange={setCategoryId} />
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
          <PrepModePicker value={mode} tone={tone} onChange={setMode} />
        </Field>

        {mode !== 'DURATION_FOCUS' && (
          <div className="space-y-2">
            <div className="kh-label">{t.prep.exercises}</div>
            {hasSetRunnerItems ? (
              <PrepSetRunner
                items={items}
                onChange={setItems}
                tone={tone}
                sourceKey={runnerSourceKey}
              />
            ) : (
              <>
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
              </>
            )}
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
