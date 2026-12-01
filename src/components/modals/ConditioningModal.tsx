import { Copy, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { removeById, restoreConditioningLog, upsert } from '../../context/actions';
import type { ConditioningLog, ConditioningSet } from '../../types';
import { isoAt, nowOn, timeOf, todayKey } from '../../utils/dates';
import { uid } from '../../utils/ids';
import { fmt } from '../../utils/search';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { useUnsavedGuard } from '../../utils/useUnsavedGuard';
import { Field, NumField, Segmented, Stepper } from '../common/Controls';
import { Modal } from '../common/Modal';

interface SetDraft extends ConditioningSet { key: string; hold: boolean }

const toDraft = (set: ConditioningSet): SetDraft => ({ ...set, key: uid(), hold: set.holdSeconds !== undefined });
const blankSet = (): SetDraft => ({ key: uid(), hold: false });

/**
 * Conditioning session editor.
 * Strength mode: exercise name, multi-set rows (reps or hold seconds, ± kg added / assisted, rest), duplicate last set.
 * Artistic / choreography mode: activity name and duration. Notes in both.
 */
export function ConditioningModal({ logId, date, dockId, onClose }: { logId?: string; date?: string; dockId?: string; onClose: () => void }) {
  const { state, mutate, t } = useApp();
  const existing = logId ? state.conditioningLogs.find((log) => log.id === logId) : undefined;
  const [mode, setMode] = useState<ConditioningLog['mode']>(existing?.mode ?? (state.profile?.discipline === 'WAG' ? 'ARTISTIC_CHOREO' : 'STRENGTH'));
  const [day, setDay] = useState(existing?.date ?? date ?? todayKey());
  const [name, setName] = useState(existing?.exerciseName ?? '');
  const [sets, setSets] = useState<SetDraft[]>(() => (existing?.sets.length ? existing.sets.map(toDraft) : [blankSet()]));
  const [duration, setDuration] = useState<number | undefined>(existing?.durationMinutes);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const strength = mode === 'STRENGTH';

  // Recent names of the same mode, most recent first, as one-tap suggestions.
  const suggestions = useMemo(() => {
    const seen = new Set<string>();
    return [...state.conditioningLogs]
      .filter((log) => log.mode === mode)
      .sort((a, b) => (a.loggedAt < b.loggedAt ? 1 : -1))
      .map((log) => log.exerciseName)
      .filter((entry) => (seen.has(entry) ? false : (seen.add(entry), true)))
      .slice(0, 6);
  }, [state.conditioningLogs, mode]);

  const patchSet = (key: string, change: Partial<SetDraft>) => setSets((list) => list.map((set) => (set.key === key ? { ...set, ...change } : set)));
  const pickName = (value: string) => {
    setName(value);
    // Re-using an exercise starts from the sets of its latest session.
    const last = [...state.conditioningLogs].filter((log) => log.mode === mode && log.exerciseName === value).sort((a, b) => (a.loggedAt < b.loggedAt ? 1 : -1))[0];
    if (!existing && last) {
      if (last.sets.length) setSets(last.sets.map(toDraft));
      if (last.durationMinutes !== undefined) setDuration(last.durationMinutes);
    }
  };

  const save = () => {
    const clean: ConditioningSet[] = strength
      ? sets.map((set): ConditioningSet => ({
        ...(set.hold ? { holdSeconds: set.holdSeconds } : { reps: set.reps }),
        ...(set.weightKg ? { weightKg: set.weightKg } : {}),
        ...(set.restSeconds !== undefined ? { restSeconds: set.restSeconds } : {}),
      })).filter((set) => set.reps !== undefined || set.holdSeconds !== undefined)
      : [];
    const record: ConditioningLog = {
      id: existing?.id ?? uid(),
      date: day,
      loggedAt: existing ? isoAt(day, timeOf(existing.loggedAt)) : nowOn(day),
      mode,
      exerciseName: name.trim(),
      sets: clean,
      durationMinutes: duration,
      notes: notes.trim() || undefined,
    };
    mutate((s) => ({ ...s, conditioningLogs: upsert(s.conditioningLogs, record) }));
    onClose();
  };
  const remove = () => {
    if (!existing) return;
    mutate((s) => ({ ...s, conditioningLogs: removeById(s.conditioningLogs, existing.id) }));
    offerRemovalUndo(() => mutate((s) => restoreConditioningLog(s, existing)), { label: t.common.deleted });
    onClose();
  };

  const { dirty } = useUnsavedGuard({
    mode,
    day,
    name,
    sets: sets.map(({ key: _key, ...rest }) => rest),
    duration,
    notes,
  });

  return (
    <Modal title={existing ? t.cond.editTitle : t.cond.newTitle} onClose={onClose} tone="COND" dockId={dockId}
      unsaved={{ dirty, onSave: save, canSave: Boolean(name.trim()) }}
      footer={(
        <div className="flex gap-2">
          {existing && <button type="button" className="kh-btn pressable" data-variant="danger" onClick={remove} aria-label={t.common.delete}><Trash2 size={17} /></button>}
          <button type="button" className="kh-btn pressable flex-1" data-variant="tone" data-size="lg" disabled={!name.trim()} onClick={save} title={name.trim() ? undefined : t.cond.needName}>{t.common.save}</button>
        </div>
      )}>
      <div className="space-y-4">
        <Segmented value={mode} onChange={setMode} label={t.cond.mode}
          options={[{ value: 'STRENGTH', label: t.cond.STRENGTH }, { value: 'ARTISTIC_CHOREO', label: t.cond.ARTISTIC_CHOREO }]} />

        <Field label={strength ? t.cond.exercise : t.cond.focus}>
          <input className="kh-input" value={name} onChange={(event) => setName(event.target.value)} maxLength={80}
            placeholder={strength ? t.cond.exercisePlaceholder : t.cond.focusPlaceholder} aria-label={strength ? t.cond.exercise : t.cond.focus} />
          {suggestions.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {suggestions.map((entry) => (
                <button key={entry} type="button" className="kh-chip pressable" data-tone="COND" aria-pressed={entry === name} onClick={() => pickName(entry)}>{entry}</button>
              ))}
            </div>
          )}
        </Field>

        {strength ? (
          <Field label={t.cond.sets} hint={t.cond.weightHint}>
            <div className="grid grid-cols-[1rem_4.25rem_1fr_1fr_1fr_2.25rem] gap-1.5 px-1.5 pb-1 pl-2.5 text-[0.625rem] font-extrabold uppercase tracking-[0.04em] text-muted" aria-hidden="true">
              <span>#</span><span /><span>{t.cond.reps} / {t.cond.holdUnit}</span><span>{t.cond.weight}</span><span>{t.cond.rest} ({t.cond.restUnit})</span><span />
            </div>
            <div className="space-y-1.5">
              {sets.map((set, index) => (
                <div key={set.key} className="grid grid-cols-[1rem_4.25rem_1fr_1fr_1fr_2.25rem] items-center gap-1.5 rounded-2xl bg-inset p-1.5 pl-2.5 [&_input]:!bg-card [&_input]:!px-2.5">
                  <span className="text-center text-xs font-extrabold tabular-nums text-muted">{index + 1}</span>
                  <button type="button" className="kh-chip pressable !min-h-10 justify-center !bg-card !px-1" onClick={() => patchSet(set.key, { hold: !set.hold })}
                    aria-label={`${fmt(t.cond.set, { n: index + 1 })}: ${set.hold ? t.cond.holdMode : t.cond.repsMode}`}>
                    {set.hold ? t.cond.hold : t.cond.reps}
                  </button>
                  <NumField size="sm" value={set.hold ? set.holdSeconds : set.reps} placeholder="0"
                    ariaLabel={set.hold ? t.cond.holdMode : t.cond.repsMode} onChange={(value) => patchSet(set.key, set.hold ? { holdSeconds: value } : { reps: value })} />
                  <NumField size="sm" signed value={set.weightKg} placeholder="0" ariaLabel={`${t.cond.weight} (${t.cond.weightHint})`}
                    onChange={(value) => patchSet(set.key, { weightKg: value })} />
                  <NumField size="sm" value={set.restSeconds} placeholder="0" ariaLabel={t.cond.rest}
                    onChange={(value) => patchSet(set.key, { restSeconds: value })} />
                  <button type="button" className="kh-mini-btn pressable" disabled={sets.length === 1} onClick={() => setSets((list) => list.filter((entry) => entry.key !== set.key))} aria-label={t.cond.removeSet}>
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className="kh-btn pressable" data-size="sm" data-variant="tone"
                onClick={() => setSets((list) => [...list, { ...list[list.length - 1], key: uid() }])}>
                <Copy size={14} /> {t.cond.duplicateSet}
              </button>
              <button type="button" className="kh-btn pressable" data-size="sm" onClick={() => setSets((list) => [...list, blankSet()])}><Plus size={14} strokeWidth={2.6} /> {t.cond.addSet}</button>
            </div>
          </Field>
        ) : (
          <Field label={t.cond.duration}>
            <Stepper value={duration ?? 0} onChange={(value) => setDuration(value || undefined)} step={5} max={600} suffix={t.common.min} label={t.cond.duration} />
          </Field>
        )}

        <Field label={t.common.date}>
          <input type="date" className="kh-input" value={day} onChange={(event) => { if (event.target.value) setDay(event.target.value); }} aria-label={t.common.date} />
        </Field>
        <Field label={t.common.notes} hint={t.common.optional}>
          <textarea className="kh-input" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} aria-label={t.common.notes} />
        </Field>
      </div>
    </Modal>
  );
}
