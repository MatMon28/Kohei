import { Archive, ArchiveRestore, ChevronDown, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { archiveCoachInjury, deleteCoachInjury, unarchiveCoachInjury, upsertCoachInjury } from '../../../context/actions';
import { restoreCoachInjury } from '../../../context/coachUndoActions';
import { ALL_APPARATUS } from '../../../data/apparatus';
import type { Apparatus, CoachInjury } from '../../../types';
import { cn } from '../../../utils/cn';
import { todayKey } from '../../../utils/dates';
import { uid } from '../../../utils/ids';
import { offerRemovalUndo } from '../../../utils/undoRemoval';
import { useUnsavedGuard } from '../../../utils/useUnsavedGuard';
import { Collapse } from '../../common/Collapse';
import { ChipMulti, Field } from '../../common/Controls';
import { Modal } from '../../common/Modal';

export function CoachInjuryModal({
  athleteId,
  injuryId,
  dockId,
  onClose,
}: {
  athleteId: string;
  injuryId?: string;
  dockId?: string;
  onClose: () => void;
}) {
  const { state, mutate, code, confirm, t } = useApp();
  const athlete = state.coachAthletes.find((a) => a.id === athleteId);
  const existing = injuryId ? state.coachInjuries.find((i) => i.id === injuryId) : undefined;

  const [title, setTitle] = useState(existing?.title ?? '');
  const [fromDate, setFromDate] = useState(existing?.fromDate ?? todayKey());
  const [toDate, setToDate] = useState(existing?.toDate ?? '');
  const [restrictedApparatus, setRestrictedApparatus] = useState<Apparatus[]>(existing?.restrictedApparatus ?? []);
  const [notes, setNotes] = useState(existing?.notes ?? '');

  const draft = useMemo(
    () => ({ title, fromDate, toDate, restrictedApparatus, notes }),
    [title, fromDate, toDate, restrictedApparatus, notes],
  );
  const { dirty } = useUnsavedGuard(draft);

  const save = () => {
    if (!title.trim()) return;
    const next: CoachInjury = {
      id: existing?.id ?? uid(),
      athleteId,
      title: title.trim(),
      restrictedApparatus,
      fromDate: fromDate || todayKey(),
      ...(toDate ? { toDate } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      archived: existing?.archived ?? false,
      updatedAt: new Date().toISOString(),
    };
    mutate((s) => upsertCoachInjury(s, next));
    onClose();
  };

  const handleArchiveToggle = () => {
    if (!existing) return;
    if (existing.archived) {
      mutate((s) => unarchiveCoachInjury(s, existing.id));
    } else {
      const today = todayKey();
      setToDate(today);
      mutate((s) => archiveCoachInjury(s, existing.id, today));
    }
    onClose();
  };

  const remove = async () => {
    if (!existing) return;
    if (!(await confirm({ title: t.confirm.deleteTitle, message: existing.title, danger: true }))) return;
    const deleted = existing;
    mutate((s) => deleteCoachInjury(s, existing.id));
    onClose();
    offerRemovalUndo(() => mutate((s) => restoreCoachInjury(s, deleted)), { label: t.common.deleted });
  };

  return (
    <Modal
      title={existing ? t.coach.injuries.editTitle : t.coach.injuries.addTitle}
      eyebrow={athlete?.name}
      tone="FAIL"
      dockId={dockId}
      onClose={onClose}
      unsaved={{ dirty, onSave: save, canSave: Boolean(title.trim()) }}
      footer={(
        <div className="flex flex-wrap gap-2">
          {existing && (
            <>
              <button type="button" className="kh-btn pressable" data-variant="danger" onClick={() => void remove()} aria-label={t.common.delete} title={t.common.delete}>
                <Trash2 size={16} />
              </button>
              <button
                type="button"
                className="kh-btn pressable"
                onClick={handleArchiveToggle}
                aria-label={existing.archived ? t.common.unarchive : t.common.archive}
                title={existing.archived ? t.common.unarchive : t.common.archive}
              >
                {existing.archived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
              </button>
            </>
          )}
          <button type="button" className="kh-btn pressable flex-1" data-variant="solid" disabled={!title.trim()} onClick={save}>
            {t.common.save}
          </button>
        </div>
      )}
    >
      <div className="space-y-4">
        <Field label={t.coach.injuries.titleLabel}>
          <input
            type="text"
            className="kh-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t.coach.injuries.titlePlaceholder}
            autoFocus={!existing}
          />
        </Field>

        <Field label={t.coach.injuries.fromDate}>
          <input type="date" className="kh-input tabular-nums" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
        </Field>

        <Field label={t.coach.injuries.restrictedApparatus}>
          <ChipMulti
            values={restrictedApparatus}
            onChange={setRestrictedApparatus}
            label={t.coach.injuries.restrictedApparatus}
            options={ALL_APPARATUS.map((ap) => ({ value: ap, label: code(ap), tone: ap }))}
          />
        </Field>

        <InjuryAdvancedOptions
          toDate={toDate}
          setToDate={setToDate}
          notes={notes}
          setNotes={setNotes}
          t={t}
        />
      </div>
    </Modal>
  );
}

function InjuryAdvancedOptions({
  toDate,
  setToDate,
  notes,
  setNotes,
  t,
}: {
  toDate: string;
  setToDate: (v: string) => void;
  notes: string;
  setNotes: (v: string) => void;
  t: ReturnType<typeof useApp>['t'];
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-2xl border border-line bg-inset/60">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-3 py-2.5 text-left text-xs font-extrabold uppercase tracking-[0.06em] text-muted"
      >
        <span>{t.common.advancedOptions}</span>
        <ChevronDown size={15} className={cn('opacity-55 transition-transform', open && 'rotate-180')} />
      </button>
      <Collapse open={open}>
        <div className="space-y-3 border-t border-line p-3">
          <Field label={t.coach.injuries.toDate}>
            <input type="date" className="kh-input tabular-nums" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </Field>
          <Field label={t.coach.plan.notesOptional}>
            <textarea
              className="kh-input min-h-20 py-2"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t.coach.injuries.notesPlaceholder}
            />
          </Field>
        </div>
      </Collapse>
    </div>
  );
}
