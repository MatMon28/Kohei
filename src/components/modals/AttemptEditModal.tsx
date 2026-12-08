import { Trash2 } from 'lucide-react';
import { useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { deleteAttempt, patchAttempt, restoreAttemptRecord } from '../../context/actions';
import { findAttempt, targetLabel, type AttemptKind } from '../../utils/attempts';
import { isoAt, timeOf } from '../../utils/dates';
import { offerRemovalUndo } from '../../utils/undoRemoval';
import { AttemptFields } from '../common/AttemptParts';
import { Field, Segmented } from '../common/Controls';
import { Modal } from '../common/Modal';

/** Edit any logged attempt: result, day, time and the optional details. Changes save immediately. */
export function AttemptEditModal({ kind, attemptId, onClose }: { kind: AttemptKind; attemptId: string; onClose: () => void }) {
  const { state, mutate, t, lang } = useApp();
  const attempt = findAttempt(state, kind, attemptId);
  useEffect(() => { if (!attempt) onClose(); }, [attempt, onClose]);
  if (!attempt) return null;

  const patch = (change: Parameters<typeof patchAttempt>[3]) => mutate((s) => patchAttempt(s, kind, attemptId, change));
  const remove = () => {
    const record = kind === 'routine'
      ? state.routineAttempts.find((entry) => entry.id === attemptId)
      : kind === 'vault'
        ? state.vaultAttempts.find((entry) => entry.id === attemptId)
        : state.skillAttempts.find((entry) => entry.id === attemptId);
    mutate((s) => deleteAttempt(s, kind, attemptId));
    if (record) {
      offerRemovalUndo(() => mutate((s) => restoreAttemptRecord(s, kind, record)), { label: t.common.deleted });
    }
    onClose();
  };

  return (
    <Modal title={targetLabel(state, kind, attempt.targetId, lang) ?? t.common.deletedItem} eyebrow={t.log.editAttempt} onClose={onClose} tone={attempt.apparatus}
      footer={(
        <div className="flex gap-2">
          <button type="button" className="kh-btn pressable" data-variant="danger" onClick={remove} aria-label={t.common.delete} title={t.common.delete}><Trash2 size={17} /></button>
          <button type="button" className="kh-btn pressable flex-1" data-variant="solid" onClick={onClose}>{t.common.done}</button>
        </div>
      )}>
      <div className="space-y-4">
        <Field label={t.log.result}>
          <Segmented value={attempt.nailed ? 'OK' : 'FAIL'} label={t.log.result} onChange={(value) => patch({ nailed: value === 'OK' })}
            options={[{ value: 'OK', label: `✓ ${t.common.nailed}` }, { value: 'FAIL', label: `✗ ${t.common.missed}` }]} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t.common.date}>
            <input type="date" className="kh-input" value={attempt.date} aria-label={t.common.date}
              onChange={(event) => { if (event.target.value) patch({ date: event.target.value, loggedAt: isoAt(event.target.value, timeOf(attempt.loggedAt)) }); }} />
          </Field>
          <Field label={t.common.time}>
            <input type="time" className="kh-input" value={timeOf(attempt.loggedAt)} aria-label={t.common.time}
              onChange={(event) => { if (event.target.value) patch({ loggedAt: isoAt(attempt.date, event.target.value) }); }} />
          </Field>
        </div>
        <AttemptFields attempt={attempt} onPatch={patch} />
      </div>
    </Modal>
  );
}
