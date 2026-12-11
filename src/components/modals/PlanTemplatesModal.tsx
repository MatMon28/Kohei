import { ChevronDown, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { deletePlanTemplate, upsertPlanTemplate } from '../../context/actions';
import type { PlanTemplate, PlanTemplateDay, WeekdayKey } from '../../types';
import { cn } from '../../utils/cn';
import { uid } from '../../utils/ids';
import { orderedWeekdays } from '../../utils/planning';
import { fmt } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { useUnsavedGuard } from '../../utils/useUnsavedGuard';
import { Collapse } from '../common/Collapse';
import { Field, Segmented, Stepper } from '../common/Controls';
import { Modal } from '../common/Modal';
import { EmptyHint } from '../common/Tile';
import { PlanDayEditor } from './../plan/PlanDayEditor';

function makeDefaultSession(name: string, durationMinutes: number) {
  return [{ id: uid(), name, durationMinutes, blocks: [] }];
}

function defaultDaysForShape(
  shape: PlanTemplate['shape'],
  count: number,
  mondayFirst: boolean,
  dayLabelFmt: (n: number) => string,
  weekdayLabels: Record<WeekdayKey, string>,
  defaultSessionName: string,
  defaultSessionMinutes: number,
): PlanTemplateDay[] {
  if (shape === 'WEEKDAYS') {
    return orderedWeekdays(mondayFirst).slice(0, 5).map((wd) => ({
      label: weekdayLabels[wd],
      weekday: wd,
      sessions: makeDefaultSession(defaultSessionName, defaultSessionMinutes),
    }));
  }
  return Array.from({ length: count }, (_, i) => ({
    label: dayLabelFmt(i + 1),
    sessions: makeDefaultSession(defaultSessionName, defaultSessionMinutes),
  }));
}

function TemplateEditorModal({
  initial,
  onDone,
  onClose,
}: {
  initial?: PlanTemplate;
  onDone: () => void;
  onClose: () => void;
}) {
  const { state, mutate, t, openModal } = useApp();
  const mondayFirst = state.settings.weekStartsOnMonday;
  const discipline = initial?.discipline ?? state.profile?.discipline ?? 'MAG';

  const defaultSessionName = state.settings.sessionNameDefaults?.single || t.plan.trainingSession;
  const defaultSessionMinutes = state.settings.defaultSessionDurationMinutes;

  const [name, setName] = useState(initial?.name ?? '');
  const [shape, setShape] = useState<PlanTemplate['shape']>(initial?.shape ?? 'WEEKDAYS');
  const [days, setDays] = useState<PlanTemplateDay[]>(() => (
    initial?.days.length
      ? initial.days
      : defaultDaysForShape('WEEKDAYS', 5, mondayFirst, (n) => fmt(t.plan.dayN, { n }), t.plan.weekdays, defaultSessionName, defaultSessionMinutes)
  ));
  const [expandedDayIdx, setExpandedDayIdx] = useState<number | null>(0);
  const [expandedBlockByIdx, setExpandedBlockByIdx] = useState<Record<number, string | null>>({});

  const changeShape = (nextShape: PlanTemplate['shape']) => {
    if (nextShape === shape) return;
    setShape(nextShape);
    if (nextShape === 'N_DAYS') {
      const count = Math.max(1, Math.min(14, days.length || 5));
      setDays(days.slice(0, count).map((d, i) => ({ label: fmt(t.plan.dayN, { n: i + 1 }), sessions: d.sessions })));
    } else {
      const wds = orderedWeekdays(mondayFirst);
      setDays(days.slice(0, 7).map((d, i) => {
        const wd = d.weekday ?? wds[i];
        return { label: t.plan.weekdays[wd], weekday: wd, sessions: d.sessions };
      }));
    }
  };

  const setDayCount = (count: number) => {
    if (count === days.length) return;
    if (count < days.length) {
      setDays(days.slice(0, count));
    } else {
      const extra: PlanTemplateDay[] = Array.from({ length: count - days.length }, (_, i) => ({
        label: fmt(t.plan.dayN, { n: days.length + i + 1 }),
        sessions: makeDefaultSession(defaultSessionName, defaultSessionMinutes),
      }));
      setDays([...days, ...extra]);
    }
  };

  const toggleWeekday = (wd: WeekdayKey) => {
    const exists = days.some((d) => d.weekday === wd);
    if (exists) {
      if (days.length <= 1) return;
      setDays(days.filter((d) => d.weekday !== wd));
    } else {
      const order = orderedWeekdays(mondayFirst);
      const next = [...days, { label: t.plan.weekdays[wd], weekday: wd, sessions: makeDefaultSession(defaultSessionName, defaultSessionMinutes) }]
        .sort((a, b) => order.indexOf(a.weekday ?? 'mon') - order.indexOf(b.weekday ?? 'mon'));
      setDays(next);
    }
  };

  const save = () => {
    const clean = name.trim();
    if (!clean) return;
    const tpl: PlanTemplate = {
      id: initial?.id ?? uid(),
      name: clean,
      discipline,
      shape,
      days,
      updatedAt: new Date().toISOString(),
    };
    mutate((s) => upsertPlanTemplate(s, tpl));
    onDone();
  };

  const { dirty } = useUnsavedGuard({ name, shape, days });

  return (
    <Modal
      title={initial ? t.plan.editTemplate : t.plan.newTemplate}
      onClose={onClose}
      onBack={onDone}
      tone="HB"
      wide
      unsaved={{ dirty, onSave: save, canSave: Boolean(name.trim()) }}
      footer={(
        <div className="flex gap-2">
          {initial && (
            <button
              type="button"
              className="kh-btn pressable"
              data-size="lg"
              onClick={() => openModal({ type: 'applyPlanTemplate', templateId: initial.id })}
            >
              <Play size={15} /> {t.plan.applyToWeek}
            </button>
          )}
          <button
            type="button"
            className="kh-btn pressable flex-1"
            data-variant="tone"
            data-tone="HB"
            data-size="lg"
            disabled={!name.trim()}
            onClick={save}
          >
            {t.common.save}
          </button>
        </div>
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
            autoFocus={!initial}
          />
        </Field>

        <Field label={t.plan.templateShape}>
          <Segmented
            value={shape}
            onChange={changeShape}
            label={t.plan.templateShape}
            options={[
              { value: 'WEEKDAYS', label: t.plan.shapeWeekdays },
              { value: 'N_DAYS', label: t.plan.shapeNDays },
            ]}
          />
        </Field>

        {shape === 'N_DAYS' ? (
          <div className="flex items-center justify-between gap-2 rounded-2xl bg-inset px-3 py-2.5">
            <span className="text-xs font-extrabold">{t.plan.dayCount}</span>
            <Stepper value={days.length} min={1} max={14} onChange={setDayCount} label={t.plan.dayCount} />
          </div>
        ) : (
          <Field label={t.plan.pickWeekdays}>
            <div className="flex flex-wrap gap-1.5">
              {orderedWeekdays(mondayFirst).map((wd) => (
                <button
                  key={wd}
                  type="button"
                  className="kh-chip pressable"
                  data-tone="HB"
                  aria-pressed={days.some((d) => d.weekday === wd)}
                  onClick={() => toggleWeekday(wd)}
                >
                  {t.plan.weekdaysShort[wd]}
                </button>
              ))}
            </div>
          </Field>
        )}

        <div className="space-y-2">
          {days.map((day, idx) => {
            const open = expandedDayIdx === idx;
            return (
              <section key={day.weekday ?? idx} className="kh-card overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedDayIdx(open ? null : idx)}
                  aria-expanded={open}
                  className="flex min-h-[3.5rem] w-full items-center justify-between gap-2 px-3 py-2 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-extrabold">{day.label}</div>
                    <div className="text-xs font-medium text-muted">
                      {(() => {
                        const activeCount = day.sessions.filter((s) => s.blocks.length > 0).length;
                        return activeCount === 1 ? t.training.session : activeCount ? fmt(t.training.sessions, { n: activeCount }) : t.plan.unplannedDay;
                      })()}
                    </div>
                  </div>
                  <ChevronDown size={18} className={cn('text-muted transition-transform duration-200', open && 'rotate-180')} />
                </button>
                <Collapse open={open}>
                  <div className="border-t border-line p-3">
                    <PlanDayEditor
                      sessions={day.sessions}
                      defaultSessionMinutes={defaultSessionMinutes}
                      onChange={(sessions) => setDays((prev) => prev.map((entry, i) => (i === idx ? { ...entry, sessions } : entry)))}
                      expandedBlockId={expandedBlockByIdx[idx] ?? null}
                      onToggleBlock={(blockId) => setExpandedBlockByIdx((prev) => ({ ...prev, [idx]: prev[idx] === blockId ? null : blockId }))}
                      onExpandBlock={(blockId) => setExpandedBlockByIdx((prev) => ({ ...prev, [idx]: blockId }))}
                    />
                  </div>
                </Collapse>
              </section>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}

export function PlanTemplatesModal({ initialTemplateId, onClose }: { initialTemplateId?: string; onClose: () => void }) {
  const { state, mutate, t, confirm, openModal } = useApp();
  const discipline = state.profile?.discipline ?? 'MAG';
  const [editing, setEditing] = useState<'new' | string | null>(initialTemplateId ?? null);

  if (editing !== null) {
    const tpl = editing === 'new' ? undefined : state.planTemplates.find((entry) => entry.id === editing);
    return (
      <TemplateEditorModal
        key={editing}
        initial={tpl}
        onDone={() => setEditing(null)}
        onClose={onClose}
      />
    );
  }

  const templates = state.planTemplates
    .filter((entry) => entry.discipline === discipline)
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));

  const remove = async (tpl: PlanTemplate) => {
    if (await confirm({ title: t.confirm.deleteTitle, message: fmt(t.plan.deleteTemplateMsg, { name: tpl.name }) })) {
      mutate((s) => deletePlanTemplate(s, tpl.id));
      offerRemovalUndo(() => mutate((s) => upsertPlanTemplate(s, tpl)), { label: t.common.deleted });
    }
  };

  return (
    <Modal
      title={t.plan.reusablePlans}
      onClose={onClose}
      tone="HB"
      wide
      footer={(
        <button type="button" className="kh-btn pressable w-full" data-variant="solid" onClick={() => setEditing('new')}>
          <Plus size={16} /> {t.plan.newTemplate}
        </button>
      )}
    >
      <div className="space-y-2.5">
        {templates.length === 0 ? (
          <EmptyHint variant="inset">{t.plan.emptyTemplates}</EmptyHint>
        ) : (
          templates.map((tpl) => (
            <div key={tpl.id} className="space-y-2 rounded-2xl border border-line bg-inset/50 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-base font-extrabold">{tpl.name}</div>
                  <div className="mt-0.5 text-xs font-semibold text-muted">
                    {tpl.shape === 'WEEKDAYS' ? t.plan.shapeWeekdays : t.plan.shapeNDays} · {fmt(t.plan.daysCount, { n: tpl.days.length })}
                  </div>
                </div>
                <button type="button" className="kh-btn pressable" data-size="sm" data-variant="tone" data-tone="HB"
                  onClick={() => openModal({ type: 'applyPlanTemplate', templateId: tpl.id })}>
                  <Play size={14} /> {t.plan.applyToWeek}
                </button>
              </div>
              <div className="flex gap-2">
                <button type="button" className="kh-btn pressable flex-1" data-size="sm" onClick={() => setEditing(tpl.id)}>
                  <Pencil size={14} /> {t.common.edit}
                </button>
                <button type="button" className="kh-btn pressable" data-size="sm" data-variant="danger" onClick={() => void remove(tpl)} aria-label={t.common.delete} title={t.common.delete}>
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </Modal>
  );
}
